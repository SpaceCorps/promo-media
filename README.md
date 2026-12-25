# SpaceCorps 2027 promo media: videos, pictures and RSS feeds

Finished promo videos and picture posts of [SpaceCorps 2027](https://play.spacecorps.tech/), and the feeds the
publishing service reads. SpaceCorps 2027 is a free space MMO for Windows, macOS and Linux.

[Videos and pictures](https://github.com/SpaceCorps/promo-media/releases) · [Play the game](https://play.spacecorps.tech/) · [Discord](https://discord.gg/VjW67tkrTb)

## What is here

- Releases `v<version>` hold the videos, release `cards` the picture posts.
- `schedule.json`: every post of the history series with its day and hour (Europe/Stockholm).
- `feeds/*.xml`: one RSS feed per channel. `.github/workflows/feeds.yml` adds each post at its hour (`scripts/feeds.py`).
- `reel-editor/`: the editor that cuts short vertical videos from game footage, by hand or by script.
- `reels/`: how each finished reel was cut. The videos themselves are in release [`reels`](https://github.com/SpaceCorps/promo-media/releases/tag/reels).
- `filming/`: slows a program's clock, so that a game films smoothly on a computer without a graphics card.
