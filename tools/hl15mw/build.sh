#!/bin/sh
set -eu
dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
dest="$dir/../../docs/lab/hl15mw/raster.wasm"
"${CC:-clang}" -std=c11 -O3 -ffp-contract=off -Werror -Wall -mexec-model=reactor -Wl,--strip-all -Wl,--threads=1 "$dir/raster.c" -o "$dest"
shasum -a 256 "$dest"
