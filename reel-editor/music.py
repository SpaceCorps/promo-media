#!/usr/bin/env python3
"""Makes an original music bed, so that no reel is muted for somebody else's song.

    python3 music.py OUT.wav --style dread|chase|space --bpm 120 --seconds 24 --drop 8 [--seed 1]

Bars before --drop (in seconds, put on a beat) build up; then drums and bass come in. Cut on the beat: 60 / bpm seconds.
"""
import argparse, wave
import numpy as np

R = 48000
p = argparse.ArgumentParser()
p.add_argument("out"); p.add_argument("--style", default="dread", choices=["dread", "chase", "space"])
p.add_argument("--bpm", type=float, default=120); p.add_argument("--seconds", type=float, default=24)
p.add_argument("--drop", type=float, default=8); p.add_argument("--seed", type=int, default=1)
a = p.parse_args()
rng = np.random.default_rng(a.seed)
beat = 60 / a.bpm
drop = round(a.drop / beat) * beat
n = int(a.seconds * R)
mix, wet = np.zeros((n, 2)), np.zeros((n, 2))

def put(at, sound, gain=1.0, pan=0.0, send=0.0):
    i = int(at * R)
    if i >= n or i < 0: return
    s = sound[: n - i]
    lr = np.stack([s * np.cos((pan + 1) * np.pi / 4), s * np.sin((pan + 1) * np.pi / 4)], 1) * gain * 1.41
    mix[i:i + len(s)] += lr
    if send: wet[i:i + len(s)] += lr * send

def t(s): return np.arange(int(s * R)) / R
def low(x, hz):
    f = np.fft.rfft(x, len(x) + 4096); q = np.fft.rfftfreq(len(x) + 4096, 1 / R)
    return np.fft.irfft(f / (1 + (q / hz) ** 4))[: len(x)]
def high(x, hz): return x - low(x, hz)
def note(k): return 440 * 2 ** ((k - 69) / 12)
def saw(f, s, spread=0.004):
    x = t(s); return sum(2 * ((f * d * x + rng.random()) % 1) - 1 for d in (1 - spread, 1, 1 + spread)) / 3

def kick():
    x = t(0.4); return np.tanh(2.2 * np.sin(2 * np.pi * (48 * x + 22 * (1 - np.exp(-x * 28)) )) * np.exp(-x * 9)) + 0.3 * np.exp(-x * 400) * rng.standard_normal(len(x))
def snare():
    x = t(0.3); return high(rng.standard_normal(len(x)), 1200) * np.exp(-x * 17) * 0.6 + np.sin(2 * np.pi * 190 * x) * np.exp(-x * 26) * 0.7
def hat(d=60):
    x = t(0.12); return high(rng.standard_normal(len(x)), 7000) * np.exp(-x * d)
def boom():
    x = t(2.4); return np.tanh(1.8 * np.sin(2 * np.pi * (34 * x + 14 * (1 - np.exp(-x * 7)))) * np.exp(-x * 1.7))
def riser(s):
    x = t(s); w = x / s
    return (high(rng.standard_normal(len(x)), 1500) * 0.25 + 0.3 * np.sin(2 * np.pi * (180 * x + 420 * s * w ** 3 / 3))) * w ** 2.2

root = {"dread": 38, "chase": 40, "space": 45}[a.style]
line = {"dread": [0, 0, 1, 0, 0, 0, -2, -4], "chase": [0, 0, 3, 0, 0, 5, 3, -2], "space": [0, 7, 12, 7, 3, 10, 15, 10]}[a.style]
chords = {"dread": [[0, 7, 13], [0, 6, 12]], "chase": [[0, 7, 12], [-4, 3, 8]], "space": [[0, 7, 16], [-3, 4, 12], [-7, 0, 9], [-5, 2, 11]]}[a.style]
K, S, H = kick(), snare(), hat()

# A bed under everything: long chords, two bars each.
bar = 4 * beat
for i in range(int(a.seconds / (2 * bar)) + 1):
    s = 2 * bar + 0.4; x = t(s); env = np.minimum(1, x / 0.5) * np.minimum(1, (s - x) / 0.4)
    for j, k in enumerate(chords[i % len(chords)]):
        put(i * 2 * bar, low(saw(note(root + 12 + k), s, 0.006), 700 if a.style != "space" else 1500) * env, 0.11, [-0.6, 0, 0.6][j], 0.6)

beats = int(a.seconds / beat)
for b in range(beats):
    at = b * beat
    if at < drop - 1e-6:
        # A clock that ticks faster and faster, and a heart.
        for e in range(1 if at < drop / 2 else 2): put(at + e * beat / 2, hat(120), 0.12 + 0.18 * at / max(drop, 1), 0.3 if e else -0.3, 0.3)
        if b % 2 == 0: put(at, K, 0.35); put(at + beat * 0.35, K, 0.22)
        continue
    four = a.style != "dread"
    if four or b % 4 in (0, 3): put(at, K, 0.8)
    if a.style == "dread" and b % 4 == 1: put(at + beat / 2, K, 0.6)
    if b % 4 == 2 if a.style == "dread" else b % 2 == 1: put(at, S, 0.5, 0, 0.25)
    for e in range(4): put(at + e * beat / 4, H, [0.16, 0.08, 0.2, 0.08][e], 0.35 * (-1) ** e)
    # The bass, or the notes that run up and down.
    steps = 2 if a.style == "dread" else 4
    for e in range(steps):
        s = beat / steps * 0.92; x = t(s)
        k = root + line[(b * steps + e) % 8]
        if a.style == "space":
            put(at + e * beat / 4, low(saw(note(k + 12), s), 2600) * np.exp(-x * 9), 0.22, 0.4 * (-1) ** e, 0.5)
            if e == 2: put(at + beat / 2, low(saw(note(root - 12), s * 2), 320), 0.55)
        else:
            put(at + e * s / 0.92, np.tanh(3 * low(saw(note(k - 12), s, 0.008), 420)) * np.minimum(1, (s - x) / 0.02), 0.34)
    if (b - round(drop / beat)) % 16 == 0: put(at, boom(), 0.7, 0, 0.3)
if drop > 0:
    s = min(drop, 2 * bar); put(drop - s, riser(s), 0.5, 0, 0.4)
put(0, boom(), 0.6 if drop <= 0 else 0.25, 0, 0.3)

# A room around it.
m = int(1.8 * R); tail = rng.standard_normal((m, 2)) * np.exp(-np.arange(m) / R * 3.6)[:, None]
size = n + m
for c in range(2):
    mix[:, c] += 0.035 * np.fft.irfft(np.fft.rfft(wet[:, c], size) * np.fft.rfft(tail[:, c], size), size)[:n]
# What builds up is quiet at first, so that the drop is felt.
before = int(max(drop, 0) * R); mix[:before] *= np.linspace(0.45, 0.9, before)[:, None]
mix = np.tanh(mix * 1.15); mix *= 0.89 / np.abs(mix).max()
mix[-int(0.05 * R):] *= np.linspace(1, 0, int(0.05 * R))[:, None]
with wave.open(a.out, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(R); w.writeframes((mix * 32767).astype("<i2").tobytes())
print(f"{a.out}: {a.seconds} s, {a.bpm:g} bpm, a beat every {beat:.4f} s, the drop at {drop:.3f} s")
