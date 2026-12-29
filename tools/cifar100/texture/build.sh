#!/bin/sh
# Build with WASI SDK 35.0. No imports, allocator or standard library.
set -eu
cd "$(dirname "$0")"
: "${WASI_SDK_PATH:?Set WASI_SDK_PATH to the WASI SDK 35.0 directory}"
out=../../../docs/lab/cifar100/texture.wasm
"$WASI_SDK_PATH/bin/clang++" -std=c++20 --target=wasm32 -nostdlib -msimd128 -O3 \
  -ffp-contract=off -fno-math-errno -fno-exceptions -fno-rtti -fno-builtin-memset \
  -Wl,--no-entry -Wl,--strip-all -Wl,--export-memory \
  -Wl,--export=pixels -Wl,--export=values -Wl,--export=dye -Wl,--export=sample \
  -Wl,--export=accumulate -Wl,--export=unit -Wl,--export=refine \
  -Wl,--export=position -Wl,--export=selectClues -Wl,--export=quantize \
  -o "$out" texture.cc
chmod 644 "$out"
shasum -a 256 "$out"
