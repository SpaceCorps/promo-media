# Filming without a graphics card

`warp.c` is a small library that runs a program's clock slower than real time (Linux, x86-64). When a game and its local server
share one slow clock, the computer has time to draw every frame, and the saved frames play back smoothly at full speed.

- `run.sh NAME SCRIPT.py args...` builds the library, makes a clock and runs a Python script on it. Give the script's full path.
- `warpctl.py`: `Page(path).speed(20)` makes the clock 20 times slower, `speed(1)` puts it back. Programs join the clock with
  `LD_PRELOAD=warp.so` and `WARP_SHM=path`.
