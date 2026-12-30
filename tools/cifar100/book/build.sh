#!/bin/sh
# WASI SDK 35.0. The result is a self-contained SIMD module with no imports.
set -eu
cd "$(dirname "$0")"
: "${WASI_SDK_PATH:?Set WASI_SDK_PATH to an unpacked WASI SDK 35.0}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
out=../../../docs/lab/cifar100/book/vision.wasm
"$WASI_SDK_PATH/bin/clang++" -std=c++20 --target=wasm32 -ffreestanding -nostdlib -msimd128 -mbulk-memory \
  -I "${TEXTURE_PATH:-../texture}" -O3 -ffp-contract=off -fno-math-errno -fno-exceptions -fno-rtti \
  -Wl,-Map="$tmp/layout" -Wl,--no-entry -Wl,--strip-all -Wl,--export-memory \
  -Wl,--export=pixels -Wl,--export=weights -Wl,--export=filters -Wl,--export=readings \
  -Wl,--export=lay -Wl,--export=sample -Wl,--export=witness -Wl,--export=accumulate \
  -Wl,--export=normalize -Wl,--export=refine -Wl,--export=publish -Wl,--export=compress \
  -o "$out" vision.cc
chmod 644 "$out"
shasum -a 256 "$out"
python3 layout.py "$tmp/layout" "$out"
