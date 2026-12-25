// Draws one moment of a reel. The editor and the renderer both use this file, so what you see is what is rendered.
// A project is plain JSON; README.md describes it. Every time is in seconds, every place a part of the picture (0 to 1).
(function (root) {
  "use strict";

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const out = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const back = (t) => {
    const p = clamp(t) - 1;
    return 1 + 2.7 * p * p * p + 1.7 * p * p;
  };
  // The same number for the same seed, so that a second render is the same film.
  const noise = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };

  const speedOf = (clip) => clip.speed || 1;

  /** Clips stand one after the other: each with the second it starts at. */
  function layout(project) {
    let at = 0;
    return project.clips.map((clip, index) => {
      const placed = { clip, index, start: at, end: at + clip.len };
      at += clip.len;
      return placed;
    });
  }

  function duration(project) {
    return project.clips.reduce((sum, clip) => sum + clip.len, 0);
  }

  /** Which clip is on at this second, and which second of its film. */
  function clipAt(project, t) {
    const all = layout(project);
    const placed = all.find((p) => t < p.end - 1e-6) || all[all.length - 1];
    if (!placed) return null;
    const local = clamp(t - placed.start, 0, placed.clip.len);
    return { ...placed, local, source: sourceTime(placed.clip, local) };
  }

  /** `ramp: [2, 0.4]` goes from twice the speed to less than half; without it the speed is even. */
  function sourceTime(clip, local) {
    const from = clip.in || 0;
    if (!clip.ramp) return from + local * speedOf(clip);
    const [a, b] = clip.ramp;
    return from + a * local + ((b - a) * local * local) / (2 * clip.len);
  }

  const GRADES = {
    none: "",
    cold: "contrast(1.12) saturate(0.82) brightness(0.97) hue-rotate(-6deg)",
    warm: "contrast(1.1) saturate(1.2) sepia(0.12)",
    punch: "contrast(1.18) saturate(1.22)",
    bright: "contrast(1.1) saturate(1.25) brightness(1.28)",
    bleak: "contrast(1.25) saturate(0.45) brightness(0.92)",
    night: "contrast(1.15) saturate(0.9) brightness(1.25)",
  };

  function drawClip(ctx, project, now, picture) {
    const [W, H] = project.size;
    const { clip, local, index } = now;
    let part = clamp(local / clip.len);
    // `ease: true` starts and stops a zoom or pan softly; `move: [from, to]` keeps it to those seconds of the clip.
    if (clip.move) part = clamp((local - clip.move[0]) / (clip.move[1] - clip.move[0]));
    if (clip.ease) part = part * part * (3 - 2 * part);
    let zoom = Array.isArray(clip.zoom) ? mix(clip.zoom[0], clip.zoom[1], part) : clip.zoom || 1;
    const pan = clip.pan || [[0, 0], [0, 0]];
    let x = mix(pan[0][0], pan[1][0], part);
    let y = mix(pan[0][1], pan[1][1], part);
    let turn = 0;

    // How the clip comes in.
    const since = local;
    const enter = clip.enter || "cut";
    let smear = 0;
    if (enter === "punch") zoom *= 1 + 0.22 * (1 - out(since / 0.22));
    if (enter === "whip" || enter === "whip-up") {
      const left = 1 - out(since / 0.2);
      if (enter === "whip") x += left * 0.8;
      else y += left * 0.8;
      smear = left;
    }
    const shake = (clip.shake || 0) + (enter === "slam" ? 1.6 * (1 - clamp(since / 0.35)) : 0);
    // `kicks: [0.6, 1.8]` jolts the picture at these seconds of the clip, for a hit.
    let kick = 0;
    for (const at of clip.kicks || []) if (local >= at) kick = Math.max(kick, 1 - (local - at) / 0.3);
    if (kick > 0) {
      const step = Math.floor(local * 30) + index * 31;
      zoom *= 1 + 0.1 * kick * kick;
      x += noise(step) * 0.016 * kick;
      y += noise(step + 50) * 0.011 * kick;
    }
    if (shake) {
      const step = Math.floor(local * 30) + index * 97;
      x += noise(step) * 0.012 * shake;
      y += noise(step + 50) * 0.012 * shake;
      turn += noise(step + 90) * 0.008 * shake;
      zoom *= 1 + 0.02 * shake;
    }

    ctx.save();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    if (picture) {
      const pw = picture.videoWidth || picture.naturalWidth || picture.width;
      const ph = picture.videoHeight || picture.naturalHeight || picture.height;
      const cover = Math.max(W / pw, H / ph) * zoom;
      const grade = GRADES[clip.grade || project.grade || "none"];
      if (grade) ctx.filter = grade;
      ctx.translate(W / 2 + x * W, H / 2 + y * H);
      ctx.rotate(turn);
      if (clip.flip) ctx.scale(-1, 1);
      // Whips leave copies behind, which is cheaper than a blur and looks the same in motion.
      const copies = smear > 0.05 ? 5 : 1;
      for (let i = 0; i < copies; i++) {
        ctx.globalAlpha = 1 / (i + 1);
        const off = (i - (copies - 1) / 2) * smear * 0.09;
        const dx = enter === "whip" ? off * W : 0;
        const dy = enter === "whip-up" ? off * H : 0;
        // Repeated at both sides, so that no black edge shows while it slides in.
        for (const side of smear > 0.01 ? [0, -1, 1] : [0]) {
          const sx = enter === "whip" ? side * pw * cover : 0;
          const sy = enter === "whip-up" ? side * ph * cover : 0;
          ctx.drawImage(picture, (-pw * cover) / 2 + dx + sx, (-ph * cover) / 2 + dy + sy, pw * cover, ph * cover);
        }
      }
    }
    ctx.restore();

    if (enter === "flash" && since < 0.18) {
      ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - since / 0.18)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (clip.fade) {
      ctx.fillStyle = `rgba(0,0,0,${clamp((local - (clip.len - clip.fade)) / clip.fade)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  let shade = null;
  /** Darker corners, and a little more so where the words stand. */
  function drawShade(ctx, project) {
    const [W, H] = project.size;
    const strength = project.vignette ?? 0.45;
    if (!strength) return;
    if (!shade || shade.key !== `${W}x${H}x${strength}`) {
      const canvas = root.document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const c = canvas.getContext("2d");
      const round = c.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.68);
      round.addColorStop(0, "rgba(0,0,0,0)");
      round.addColorStop(1, `rgba(0,0,0,${strength})`);
      c.fillStyle = round;
      c.fillRect(0, 0, W, H);
      shade = { key: `${W}x${H}x${strength}`, canvas };
    }
    ctx.drawImage(shade.canvas, 0, 0);
  }

  // --- Words -------------------------------------------------------------------------------------------------------

  const theme = (project) => ({
    display: "Anton", text: "Inter", ink: "#ffffff", accent: "#ff3b2f", accentInk: "#ffffff", ...(project.theme || {}),
  });

  /** `*word*` is drawn in the accent colour. Returns lines of words, broken where they no longer fit. */
  function breakLines(ctx, text, most) {
    const lines = [];
    let strong = false;
    for (const row of String(text).split("\n")) {
      let line = [];
      let width = 0;
      const space = ctx.measureText(" ").width;
      for (const raw of row.split(/\s+/).filter(Boolean)) {
        const opens = raw.startsWith("*");
        const closes = /\*[^\w*]*$/.test(raw) && (raw.length > 1);
        if (opens) strong = true;
        const word = raw.replaceAll("*", "");
        const w = ctx.measureText(word).width;
        if (line.length && width + space + w > most) {
          lines.push({ words: line, width });
          line = [];
          width = 0;
        }
        line.push({ word, strong, w, x: line.length ? width + space : 0 });
        width = line[line.length - 1].x + w;
        if (closes) strong = false;
      }
      lines.push({ words: line, width });
    }
    return lines;
  }

  function drawWords(ctx, project, item, local) {
    const [W, H] = project.size;
    const look = theme(project);
    const left = item.len - local;
    const size = (item.size || 1) * W;
    const cx = (item.x ?? 0.5) * W;
    const cy = (item.y ?? 0.3) * H;
    const leaving = item.stay ? 0 : 1 - clamp(left / 0.12);
    const color = item.color || look.accent;
    ctx.save();
    ctx.globalAlpha = 1 - leaving;
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";

    const outlined = (word, x, y, px, fill) => {
      ctx.lineWidth = px * 0.16;
      ctx.strokeStyle = "rgba(0,0,0,0.88)";
      ctx.strokeText(word, x, y + px * 0.035);
      ctx.fillStyle = fill;
      ctx.fillText(word, x, y);
    };

    const style = item.style || "pop";
    if (style === "pop") {
      // Large words that jump in one after the other.
      const px = size * 0.125;
      ctx.font = `400 ${px}px ${look.display}`;
      const lines = breakLines(ctx, item.text.toUpperCase(), W * 0.86);
      const step = item.step ?? 0.07;
      // `plate: true` puts a dark panel behind the words, for captions over a busy picture such as a menu.
      if (item.plate) {
        const wide = Math.max(...lines.map((line) => line.width)) + px * 0.9;
        const high = lines.length * px * 1.16 + px * 0.5;
        const s = mix(0.85, 1, back(local / 0.16));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(s, s);
        ctx.fillStyle = "rgba(10,10,14,0.88)";
        ctx.strokeStyle = color;
        ctx.lineWidth = px * 0.05;
        ctx.beginPath();
        ctx.roundRect(-wide / 2, -high / 2, wide, high, px * 0.28);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      let n = 0;
      lines.forEach((line, row) => {
        const y = cy + (row - (lines.length - 1) / 2) * px * 1.16 + px * 0.42;
        for (const w of line.words) {
          const age = local - n++ * step;
          if (age < 0) continue;
          const s = mix(0.4, 1, back(age / 0.16));
          const x = cx - line.width / 2 + w.x + w.w / 2;
          ctx.save();
          ctx.translate(x, y - px * 0.4);
          ctx.scale(s, s);
          outlined(w.word, -w.w / 2, px * 0.4, px, w.strong ? color : look.ink);
          ctx.restore();
        }
      });
    } else if (style === "box") {
      // The white boxes people know from their feed.
      const px = size * 0.052;
      ctx.font = `800 ${px}px ${look.text}`;
      const lines = breakLines(ctx, item.text, W * 0.78);
      const high = px * 1.5;
      const s = mix(0.8, 1, back(local / 0.14));
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      lines.forEach((line, row) => {
        const y = (row - lines.length / 2) * high;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.roundRect(-line.width / 2 - px * 0.5, y - 1, line.width + px, high + 2, px * 0.32);
        ctx.fill();
      });
      lines.forEach((line, row) => {
        const y = (row - lines.length / 2) * high + high * 0.7;
        for (const w of line.words) {
          ctx.fillStyle = w.strong ? color : "#111";
          ctx.fillText(w.word, -line.width / 2 + w.x, y);
        }
      });
    } else if (style === "stamp") {
      // Slammed on at an angle.
      const px = size * 0.12;
      ctx.font = `400 ${px}px ${look.display}`;
      const text = item.text.toUpperCase();
      const w = ctx.measureText(text).width;
      const s = mix(2.6, 1, out(local / 0.13));
      ctx.globalAlpha *= clamp(local / 0.06);
      ctx.translate(cx, cy);
      ctx.rotate(((item.turn ?? -6) * Math.PI) / 180);
      ctx.scale(s, s);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-w / 2 - px * 0.28, -px * 0.7, w + px * 0.56, px * 1.4, px * 0.1);
      ctx.fill();
      ctx.fillStyle = item.color ? "#111" : look.accentInk;
      ctx.fillText(text, -w / 2, px * 0.43);
    } else if (style === "count") {
      // A number that runs up, with a line of words below it.
      const px = size * 0.25;
      const t = out(local / Math.max(0.1, item.run ?? item.len * 0.7));
      const number = Math.round(mix(item.from || 0, item.to || 0, t)).toLocaleString("en-US") + (item.unit || "");
      ctx.font = `400 ${px}px ${look.display}`;
      // As wide as the last number, so that it does not jump about.
      const w = ctx.measureText(number).width;
      const bump = 1 + 0.06 * (t >= 1 ? 1 - clamp((local - (item.run ?? item.len * 0.7)) / 0.2) : 0);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(bump, bump);
      outlined(number, -w / 2, px * 0.3, px, color);
      ctx.restore();
      if (item.text) {
        const small = px * 0.34;
        ctx.font = `400 ${small}px ${look.display}`;
        const text = item.text.toUpperCase();
        outlined(text, cx - ctx.measureText(text).width / 2, cy + px * 0.42 + small, small, look.ink);
      }
    } else if (style === "tag") {
      // A small label that slides in, for the name of a place or a thing.
      const px = size * 0.05;
      ctx.font = `800 ${px}px ${look.text}`;
      const w = ctx.measureText(item.text).width;
      const x = cx - w / 2 - (1 - out(local / 0.18)) * W * 0.3;
      ctx.globalAlpha *= clamp(local / 0.12);
      ctx.fillStyle = "rgba(10,10,12,0.82)";
      ctx.beginPath();
      ctx.roundRect(x - px * 0.6, cy - px * 0.85, w + px * 1.2, px * 1.7, px * 0.3);
      ctx.fill();
      ctx.fillStyle = look.ink;
      ctx.fillText(item.text, x, cy + px * 0.35);
    } else if (style === "card") {
      // Who it is and what it does: a name, and a chip for each ability that lights up at its second in `hits`.
      const px = size * 0.15;
      const come = out(local / 0.2);
      ctx.translate(cx - (1 - come) * W * 0.25, cy);
      ctx.globalAlpha *= clamp(local / 0.1);
      if (item.sub) {
        const small = px * 0.27;
        ctx.font = `800 ${small}px ${look.text}`;
        ctx.letterSpacing = `${small * 0.12}px`;
        const text = item.sub.toUpperCase();
        outlined(text, -ctx.measureText(text).width / 2, -px * 0.52, small, color);
        ctx.letterSpacing = "0px";
      }
      ctx.font = `400 ${px}px ${look.display}`;
      const name = item.text.toUpperCase();
      outlined(name, -ctx.measureText(name).width / 2, px * 0.5, px, look.ink);
      const chips = item.chips || [];
      const small = size * (item.chip || 0.04);
      ctx.font = `800 ${small}px ${look.text}`;
      const pad = small * 0.62;
      const high = small * 2;
      const gap = small * 0.4;
      const most = W * 0.8;
      const rows = [[]];
      let used = 0;
      chips.forEach((label, i) => {
        const w = ctx.measureText(label).width + pad * 2;
        if (used && (used + gap + w > most || (chips.length === 4 && i === 2))) { rows.push([]); used = 0; }
        rows[rows.length - 1].push({ label, i, w, x: used ? used + gap : 0 });
        used += (used ? gap : 0) + w;
      });
      rows.forEach((row, r) => {
        const wide = row.length ? row[row.length - 1].x + row[row.length - 1].w : 0;
        for (const chip of row) {
          const late = clamp((local - 0.08 - chip.i * 0.05) / 0.15);
          if (!late) continue;
          const hit = (item.hits || []).filter(([i, at]) => i === chip.i && local >= at).map(([, at]) => local - at).pop();
          const lit = hit !== undefined;
          const grow = mix(0.6, 1, back(late)) * (lit ? 1 + 0.32 * (1 - out(hit / 0.3)) : 1);
          ctx.save();
          ctx.translate(-wide / 2 + chip.x + chip.w / 2, px * 0.82 + high / 2 + r * (high + gap));
          ctx.scale(grow, grow);
          ctx.beginPath();
          ctx.roundRect(-chip.w / 2, -high / 2, chip.w, high, small * 0.5);
          ctx.fillStyle = lit ? color : "rgba(12,12,16,0.8)";
          ctx.fill();
          ctx.lineWidth = small * 0.07;
          ctx.strokeStyle = lit ? "#fff" : "rgba(255,255,255,0.4)";
          ctx.stroke();
          ctx.fillStyle = lit ? "#111" : "#fff";
          ctx.fillText(chip.label, -ctx.measureText(chip.label).width / 2, small * 0.36);
          ctx.restore();
        }
      });
    } else if (style === "title") {
      // The last card: the name of the game, and a line below it.
      const px = size * 0.17;
      ctx.font = `400 ${px}px ${look.display}`;
      const lines = breakLines(ctx, item.text.toUpperCase(), W * 0.9);
      const s = mix(1.25, 1, out(local / 0.25)) * (1 + local * 0.008);
      ctx.globalAlpha *= clamp(local / 0.1);
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      lines.forEach((line, row) => {
        const y = (row - (lines.length - 1) / 2) * px * 1.12 + px * 0.42;
        for (const w of line.words) outlined(w.word, -line.width / 2 + w.x, y, px, w.strong ? color : look.ink);
      });
      if (item.sub) {
        const small = size * 0.044;
        ctx.font = `800 ${small}px ${look.text}`;
        ctx.globalAlpha *= clamp((local - 0.35) / 0.2);
        const y = (lines.length / 2) * px * 1.12 + small * 1.7;
        outlined(item.sub, -ctx.measureText(item.sub).width / 2, y, small, look.ink);
      }
    }
    ctx.restore();
  }

  /** `picture(clip, second)` gives something to draw: a video, an image, or nothing while it loads. */
  function draw(ctx, project, t, picture) {
    const now = clipAt(project, t);
    if (now) drawClip(ctx, project, now, picture(now.clip, now.source));
    drawShade(ctx, project);
    for (const item of project.text || []) {
      if (t >= item.t && t < item.t + item.len) drawWords(ctx, project, item, t - item.t);
    }
    // How far the reel is, along the lower edge.
    if (project.bar) {
      const [W, H] = project.size;
      ctx.fillStyle = theme(project).accent;
      ctx.fillRect(0, H - H * 0.005, W * clamp(t / duration(project)), H * 0.005);
    }
  }

  // --- Sound -------------------------------------------------------------------------------------------------------

  /** Puts the music and all sounds of the project into an audio context, from second `from` on, `at` in its own time. */
  function schedule(audio, target, project, buffers, from = 0, at = audio.currentTime) {
    const end = duration(project);
    const nodes = [];
    const master = audio.createDynamicsCompressor();
    master.threshold.value = -9;
    master.ratio.value = 8;
    master.attack.value = 0.002;
    master.release.value = 0.12;
    master.connect(target);
    const play = (sound, start, len, gain, fadeIn, fadeOut) => {
      const buffer = buffers[sound.src];
      if (!buffer || start + len <= from) return null;
      const node = audio.createBufferSource();
      const volume = audio.createGain();
      node.buffer = buffer;
      node.playbackRate.value = sound.rate || 1;
      node.loop = !!sound.loop;
      const skipped = Math.max(0, from - start);
      const begin = at + Math.max(0, start - from);
      const value = (s) => gain * Math.min(fadeIn ? clamp(s / fadeIn) : 1, fadeOut ? clamp((len - s) / fadeOut) : 1);
      volume.gain.setValueAtTime(value(skipped), begin);
      if (fadeIn && skipped < fadeIn) volume.gain.linearRampToValueAtTime(gain, begin + fadeIn - skipped);
      if (fadeOut) {
        const falls = Math.max(skipped, len - fadeOut);
        volume.gain.setValueAtTime(value(falls), begin + falls - skipped);
        volume.gain.linearRampToValueAtTime(0, begin + len - skipped);
      }
      node.connect(volume).connect(master);
      node.start(begin, (sound.in || 0) + skipped * (sound.rate || 1));
      node.stop(begin + len - skipped);
      nodes.push(node);
      return volume;
    };
    const lengthOf = (s) => s.len || ((buffers[s.src]?.duration || 0) - (s.in || 0)) / (s.rate || 1);
    if (project.music && project.music.src) {
      const m = project.music;
      const volume = play(m, m.t || 0, end - (m.t || 0), m.gain ?? 0.8, 0, m.fade ?? 0.6);
      // The music makes room for sounds that ask for it.
      for (const s of volume ? project.sounds || [] : []) {
        if (!s.duck || s.t < from) continue;
        const begin = at + s.t - from;
        volume.gain.setTargetAtTime((m.gain ?? 0.8) * (1 - s.duck), begin, 0.02);
        volume.gain.setTargetAtTime(m.gain ?? 0.8, begin + Math.min(lengthOf(s), s.duckLen || 0.6), 0.12);
      }
    }
    for (const s of project.sounds || []) {
      play(s, s.t, Math.min(lengthOf(s), end - s.t), s.gain ?? 1, s.fadeIn || 0, s.fade ?? 0.05);
    }
    return () => nodes.forEach((n) => { try { n.stop(); } catch { /* has not begun */ } });
  }

  /** What is wrong with a project, in words; an empty list when it can be rendered. */
  function check(project, media = {}) {
    const wrong = [];
    if (!Array.isArray(project.size) || !(project.fps > 0)) wrong.push("size and fps are missing");
    (project.clips || []).forEach((c, i) => {
      if (!project.media?.[c.src]) wrong.push(`clip ${i + 1} uses ${c.src}, which is not in media`);
      if (!(c.len > 0)) wrong.push(`clip ${i + 1} has no length`);
      const last = sourceTime(c, c.len);
      const has = media[c.src];
      if (has && last > has + 0.05) wrong.push(`clip ${i + 1} needs ${last.toFixed(2)} s of ${c.src}, which has ${has.toFixed(2)}`);
    });
    for (const s of [...(project.sounds || []), ...(project.music?.src ? [project.music] : [])]) {
      if (!project.media?.[s.src]) wrong.push(`sound ${s.src} is not in media`);
    }
    return wrong;
  }

  root.Reel = { draw, layout, duration, clipAt, sourceTime, schedule, check, GRADES: Object.keys(GRADES),
    STYLES: ["pop", "box", "stamp", "count", "tag", "card", "title"], ENTERS: ["cut", "punch", "whip", "whip-up", "slam", "flash"] };
})(typeof window === "undefined" ? globalThis : window);
