# Reel editor

Cuts short vertical videos (1080x1920) from game footage: clips, captions, sound effects and music, all in one small JSON file.

- **By hand**: `node serve.mjs projects/NAME.json` opens the editor in a browser: a timeline to drag, trim, split and caption on.
- **By script**: `node render.mjs projects/NAME.json OUT.mp4` renders exactly what the editor shows, frame by frame.
  `--still 1.5,4` makes pictures of these seconds instead, which is the quick way to check a cut. `--from 3 --to 6` renders a part.
- **To share**: `node pack.mjs OUT_FOLDER projects/A.json projects/B.json` makes a folder that any web host can serve, media included.
- **Music**: `python3 music.py OUT.wav --style dread|chase|space --bpm 128 --drop 7.5 --seconds 24` makes an original bed.

Needs Node, Playwright with Chromium, ffmpeg, and numpy for the music.

## A project

```json
{
  "size": [1080, 1920], "fps": 30, "bpm": 128, "grade": "punch", "vignette": 0.45, "bar": false,
  "theme": { "display": "Anton", "text": "Inter", "accent": "#ff3b2f", "accentInk": "#fff" },
  "fonts": [{ "family": "Orbitron", "weight": 900, "src": "../fonts/orbitron.woff2" }],
  "media": { "horde": "../media/horde.mp4", "growl": "../media/growl.ogg", "bed": "../media/bed.wav" },
  "clips":  [{ "src": "horde", "in": 0.5, "len": 1.5, "speed": 1, "zoom": [1, 1.1], "enter": "punch" }],
  "text":   [{ "t": 0, "len": 1.5, "style": "pop", "text": "it was not *one* ship", "y": 0.3 }],
  "sounds": [{ "t": 0.2, "src": "growl", "gain": 0.8, "duck": 0.4 }],
  "music":  { "src": "bed", "gain": 0.7, "fade": 0.8 }
}
```

Paths in `media` count from the project file. Clips stand one after the other; captions and sounds have a start `t`.

| Part | Fields besides `src`, `in`, `len` |
|---|---|
| clip | `speed`, or `ramp: [2, 0.4]` from fast to slow; `zoom` a number or `[from, to]`; `pan: [[x, y], [x, y]]`; `flip`; `shake` 0 to 2; `ease: true` to start and stop a zoom or pan softly; `move: [from, to]` to keep it to those seconds; `kicks: [0.6, 1.8]` to jolt the picture at those seconds; `fade` to black at its end; `grade` none, cold, warm, punch, bright, bleak, night; `enter` cut, punch, whip, whip-up, slam, flash |
| text | `style`: **pop** big words one by one, **box** white feed captions, **stamp** slammed on (`turn`), **count** a number `from`-`to` within `run` seconds, **tag** a small label, **card** a name with `sub` and `chips`, each lit at its second in `hits: [[chip, second]]`, **title** the last card with `sub`. A pop takes `plate: true`, a dark panel for busy pictures; a count takes a `unit`. Also `x`, `y`, `size`, `color`, `stay` (no fade at the end). `*word*` takes the accent colour |
| sound | `gain`, `rate`, `loop`, `fadeIn`, `fade`, `duck` 0 to 1: how far the music gives way, for `duckLen` seconds |

Keep words between 0.12 and 0.72 of the height and off the right edge: the apps put their own buttons there.
