# SpaceCorps Technology AB — Our first chapter, 2026

This is the reproducible source of the **approved final professional LinkedIn reel** (not the earlier square or decorative draft).

- 23.75 seconds, 570 frames, 24 fps; 1920 × 1080 H.264 / yuv420p; no audio.
- Real company-published gameplay and product screens, original SpaceCorps zinc/emerald and Geist design system, flat full-size demos that scale into a 3×3 mosaic.
- No fake interfaces, music, unpublished game assets, personal account screens, API keys, or posting scripts.
- Approved master filename: `SpaceCorps-2026-Our-First-Chapter-Revised.mp4`. Its SHA-256, media metadata and 27 exact pre-encode frame checksums are recorded in `reference.json`. The generated master is intentionally **not committed**; this directory stores the editable source media and renderer. Existing scheduled feeds are not changed.

## Reproduce the master

Requirements: Python 3.12 (reference 3.12.16), FFmpeg and ffprobe on PATH (reference FFmpeg 7.1.6 with libx264), Pillow and NumPy pinned in requirements.txt.

From the root of `SpaceCorps/promo-media`:

```sh
cd reels/company/2026-our-first-chapter
python -m venv .venv
# Linux/macOS:
. .venv/bin/activate
# Windows PowerShell alternative:
# .\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python render.py --check
python render.py --verify-reference
python render.py --output out/SpaceCorps-2026-Our-First-Chapter-Revised.mp4
```

All inputs live in this directory; no credentials, local/private paths, external API or network downloads are required after cloning the repo and installing dependencies. The renderer refuses to overwrite an existing output. Reference verifies a selection of raw frames from the actual original final renderer (not a reconstructed storyboard); exact FFmpeg/Pillow versions matter for raw pixel matching and encoded file bytes. Review `reference.json` for the expected environment and hashed frames. Running `--verify-reference` on a changed variant is expected to fail. Check the variant independently instead.

For quick verification or iteration without running the complete export:

```sh
python render.py --stills 0.3,1.58,3.1,5.55,8.0,12.95,22.0 --stills-dir out/proof-v1
python render.py --start 2.43 --end 4.86 --output out/preview-spacecorps.mp4
ffprobe -v error -show_entries stream=codec_type,width,height,r_frame_rate,nb_frames -show_entries format=duration -of json out/preview-spacecorps.mp4
```

## Edit into a second variation (do not overwrite the master)

`project.json` is the canonical master scene manifest. It contains the timeline, titles, palette, font paths, cut times, video seek/crop settings, mosaic grid, and finale title. Copy it for a new version, and use an explicit output filename:

```sh
# Works identically on Windows / macOS / Linux:
python -c "from shutil import copyfile; copyfile('project.json','project-v2.json')"
# Edit project-v2.json and assets.json (only if adding a new public, authorized asset).
python render.py --manifest project-v2.json --check
python render.py --manifest project-v2.json --stills 0.3,3.1,5.55,12.95,22 --stills-dir out/proof-v2
python render.py --manifest project-v2.json --output out/SpaceCorps-2026-Our-First-Chapter-v2.mp4
```

Default scene length 2.43 s, hold 1.72 s, finale 4.31 s. The duration is computed from `scenes.length × scene_seconds + finale_seconds`, rounded to frame count at the specified FPS. Change order, titles, captions, source/start/crop and intermediate cuts from JSON; no need to change Python for standard reordering or adding a scene. Hold length must be lower than scene length.

| Scene ID | Primary original material | In-scene timing |
|---|---|---|
| `obop` | Actual CRM, Sales, Observability UI | CRM 0–0.78 s, Sales 0.78–1.46, Observability 1.46 onward |
| `spacecorps-2027` | Public game trailer, silent | Video source begins 0.65 s; actual gameplay crop |
| `zombies-by-sunday` | Published gameplay promo, silent | Video source begins 10.7 s; marked In development |
| `space3d` | Actual engine demo video and procedural Dubai render | video starts at 3.3 s; cut at local 1.13 s |
| `open-runner` | Published dashboard screenshot | Still, contain |
| `most-active-devs` | Published screenshot with example data | Still, top crop |
| `rusttaskmanager` | Published performance screenshot | Still, contain |
| `space3d-molecular` | Published simulated crystal visual | Still, cover |
| `obop-crm-final` | Additional original CRM screen | Extra tile only in finale |

To add a scene:

1. Put a company-owned, already-public screenshot or video-only clip in `assets/`. Source paths are relative to the project, constrained to this directory. Do not copy private screens or game files.
2. Add a unique key in `assets.json`, with `path`, `kind: image|video`, original public URL, provenance note and SHA-256. For video use only a verified picture track; remove audio before committing. Obtain SHA-256 without a dependency: `python -c "import hashlib,pathlib; print(hashlib.sha256(pathlib.Path('assets/new-demo.png').read_bytes()).hexdigest())"`. For an authorized video-only local clip, use `ffmpeg -i <file> -map 0:v:0 -an -c:v copy assets/new-demo.mp4` and verify its only stream is video.
3. Insert a unique scene ID in `project-v2.json`:
```json
{"id":"new-project","title":"New project","description":"Short truthful description","sources":[{"at":0,"asset":"new-demo","fit":"contain"}]}
```
For a source video replace `fit` with `start`, `duration`, and `crop:[width,height,x,y]`; the renderer decodes video only and scales to the stage. To cut within a scene, add later source entries with strictly ascending local `at` seconds, starting at 0. Keep early access / development claims accurate.

4. Every featured scene automatically gets a tile at its actual position when it zooms out; `mosaic.extra_tiles` adds optional stills only in finale. The default 3-column grid can fit up to 12 items. If adding more, reduce tile size, adjust origin/gap and/or columns to fit all tiles within the frame, leaving room for the title; `--check` fails if a tile is outside frame. Unique IDs are required. Title line positions/sizes/colors live in JSON.
5. Check stills across entry, hold, transition and finale; inspect a short preview; render the variant to a **new MP4**. Social publishing is explicitly outside this renderer. Do not edit the existing schedule or feed scripts.

## Files and provenance

- `render.py`: manifest-driven renderer preserving the original smooth easing/scaling, authored stage, footers, final grid and export settings.
- `project.json`: approved master scene/timing config.
- `assets.json`: exact vendored file SHA-256, origin URL and source notes. Public original source hashes are retained. The silent video copies were remuxed without re-encoding picture data. No audio streams are included in these copies, and the renderer always uses `-an`.
- `assets/`: only the already-published, company-owned project visuals used in this reel. Includes obop and Most Active Devs example interfaces; no login/session data.
- `fonts/`: original Geist Regular/Medium from the official Vercel Geist repository and its SIL Open Font License.
- `reference.json`: original approved master SHA-256, metadata and samples of raw original renderer frames for verification.
- `requirements.txt`: dependency pins. No external API or model.
- `out/`: untracked render outputs; no master or generated video checked in.

Company assets are included for this approved SpaceCorps project, without granting a new general license to underlying game assets or footage. The existing repo policy continues to apply. Font license and source are included.

## Copy/paste developer handoff

> Work in the existing SpaceCorps/promo-media repository at `reels/company/2026-our-first-chapter/`. Keep master `project.json`, source provenance and the reference checksums intact. Create a second version by copying the manifest to `project-v2.json`; modify timing, scene order/captions, original company visuals and mosaic in that copy, or extend renderer with clear independent parameters if a new effect is necessary. Use the same clean corporate style, no AI placeholder interfaces, no Swindle, no audio/music, and no new private materials. Use current product status; mark Zombies by Sunday unreleased/in development where needed. Install `requirements.txt` in a Python venv; FFmpeg/ffprobe with libx264 on PATH. First run `python render.py --check` and `python render.py --verify-reference` against the approved master. Then run `python render.py --manifest project-v2.json --check`, render selected stills with `--stills` and a short preview, and export `python render.py --manifest project-v2.json --output out/SpaceCorps-2026-Our-First-Chapter-v2.mp4`. Do not overwrite any final master or change publishing feeds, source repo visibility or other projects. Verify actual decoded frame composition, duration, resolution and absence of an audio stream. Submit source/config and a short change/test note in your own branch/PR; do not commit generated MP4s, credentials or private assets.
