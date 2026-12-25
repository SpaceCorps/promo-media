# Reels

Finished reels, 1080x1920 with sound, in [`videos/`](videos), and how they were cut.
Each JSON file is a project for the [reel editor](../reel-editor/README.md).

| Reel | Project |
|---|---|
| [`spacecorps-ships.mp4`](videos/spacecorps-ships.mp4): 23 ships and their abilities | `spacecorps/ships.json`, written by `ships_reel.py` |
| [`spacecorps-builds.mp4`](videos/spacecorps-builds.mp4): slots, modules, drones and builds of one ship | `spacecorps/builds.json`, written by `builds_reel.py` |
| [`one-zombie.mp4`](videos/one-zombie.mp4): Zombies by Sunday, the horde | `zombies/one-zombie.json` |
| [`lootable.mp4`](videos/lootable.mp4): Zombies by Sunday, every building | `zombies/lootable.json` |

- `spacecorps/takes/*.json`: for each filmed clip, the seconds at which its abilities went off. The cut lights the captions and plays the sounds there; `hand.py` has the few that were read off the picture.
- `spacecorps/slots/`: the animated item-slot scenes. `node film.mjs OUT_FOLDER` films `slots.html` frame by frame.

Not in this repository: the filmed clips (`takes/`, `footage/`), the games' own sounds, music and pictures (`sounds/`, `media/`, `music/`, `slots/icons/`),
and the scripts that stage scenes inside the games. A project renders again once its media files are in place.
