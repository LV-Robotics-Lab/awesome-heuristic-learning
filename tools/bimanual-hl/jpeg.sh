#!/bin/sh
set -eu
src="$1"
sdk="$2"
out="$3"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cmake -S "$src" -B "$scratch" \
    -DCMAKE_TOOLCHAIN_FILE="$sdk/share/cmake/wasi-sdk-p1.cmake" \
    -DCMAKE_BUILD_TYPE=MinSizeRel -DCMAKE_C_FLAGS="-ffunction-sections -fdata-sections" \
    -DWITH_SIMD=OFF -DWITH_TOOLS=OFF -DWITH_TESTS=OFF -DWITH_TURBOJPEG=OFF \
    -DENABLE_SHARED=OFF -DENABLE_STATIC=ON -DREQUIRE_SIMD=OFF -DWITH_JAVA=OFF
cmake --build "$scratch" --target jpeg-static -j1
"$sdk/bin/clang" -Oz -I"$src/src" -I"$scratch" -mexec-model=reactor -Wl,--strip-all \
    "$(dirname "$0")/decode.c" "$scratch/libjpeg.a" -o "$out"
