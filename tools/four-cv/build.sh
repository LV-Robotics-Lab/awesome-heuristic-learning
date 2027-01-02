#!/bin/sh
set -eu
cd "$(dirname "$0")"/../..
"${WASI_SDK_PATH:?Set WASI_SDK_PATH to WASI SDK 35}/bin/clang++" tools/four-cv/fashion.cpp \
  -std=c++17 -O3 -ffp-contract=off -msimd128 -mbulk-memory -fno-exceptions \
  -fno-rtti -fno-math-errno -Wall -Wextra -mexec-model=reactor -Wl,--strip-all \
  -o docs/lab/four-cv/fashion.wasm
