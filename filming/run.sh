#!/bin/bash
# run.sh clockname script args...
export WARP_SHM=/tmp/clk-$1; shift
cd "$(dirname "$0")"; [ warp.so -nt warp.c ] || gcc -O2 -shared -fPIC -o warp.so warp.c -ldl; python3 -c "import warpctl;warpctl.Page('$WARP_SHM',1,True)"
LD_PRELOAD=$PWD/warp.so exec python3 -u "$@"
