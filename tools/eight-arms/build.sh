#!/bin/sh
# Run from a directory with the pinned MuJoCo and libccd trees.
set -eu
c="$(dirname "$0")/bridge.c"
cc="$WASI/bin/clang"
build=$(mktemp -d ./ea-build.XXXXXX)
trap 'rm -rf "$build"' EXIT
mkdir -p "$build/ccd"
echo '#define CCD_DOUBLE' > "$build/ccd/config.h"
for file in mj334/src/engine/*.c ccd/src/*.c "$c"; do
  o="$build/$(basename "$file" .c).o"
  "$cc" -std=c11 -O3 -ffp-contract=off -fno-fast-math -fvisibility=hidden -DNDEBUG -D_GNU_SOURCE -D_POSIX_C_SOURCE=200809L -Imj334/src -Imj334/include -Iccd/src -I"$build" -Wno-unused-function -c -o "$o" "$file"
done
"$cc" -O3 "$build"/*.o -mexec-model=reactor -Wl,--allow-undefined -Wl,-z,stack-size=2097152 -Wl,--initial-memory=16777216 -Wl,--strip-all -o cell.wasm
node -e 'console.log(WebAssembly.Module.imports(new WebAssembly.Module(require("fs").readFileSync("cell.wasm"))).map(x=>x.name).join(" "))'
