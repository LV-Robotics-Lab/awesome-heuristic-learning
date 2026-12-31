#!/bin/sh
set -eu
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
to="$here/../../docs/lab/so101/raster.wasm"
"${CC:-clang}" -std=c11 -O3 -ffp-contract=off -Werror -Wall -mexec-model=reactor -Wl,--strip-all -Wl,--threads=1 "$here/raster.c" -o "$to"
shasum -a 256 "$to"
