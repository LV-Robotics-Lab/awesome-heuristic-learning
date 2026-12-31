#!/usr/bin/env bash
# Work only in a scratch directory populated by fetch.py.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
: "${WASI:?Set WASI to the unpacked wasi-sdk-35.0 directory}"
py=${PYTHON:-python3}
mkdir -p overlay/vamp/collision
sed 's/throw std::bad_array_new_length();/__builtin_trap();/' \
    vamp/src/impl/vamp/collision/capt.hh >overlay/vamp/collision/capt.hh
grep -q '__builtin_trap' overlay/vamp/collision/capt.hh
"$py" -B "$here/inject.py" compact/baxter.cpp traced.cpp
printf '#include "compact/baxter.cpp"\n#include "audit.cpp"\n' >plain.cpp
printf '#include "audit.cpp"\n' >>traced.cpp
common=(-std=c++17 -ffp-contract=off -O3 -DNDEBUG -Ivamp/src/impl -Ideps/pdq -Ideps/nigh/src -Ideps/eigen -I"$here")
wasm=(-Ioverlay -fno-exceptions -D__EMSCRIPTEN__ -msimd128 -mexec-model=reactor
      -Wl,--export=plan,--export=bounds,--export=valid,--export=malloc,--export=free,--strip-all
      -Wl,-z,stack-size=2097152 -Wl,--export=balls,--export=audit)
shared=-shared
if [[ $(uname -s) == Darwin ]]; then shared=-dynamiclib; fi
"${CXX:-clang++}" "${common[@]}" "$shared" -fPIC plain.cpp -o plain.so
for build in plain traced; do
  "$WASI/bin/clang++" "${wasm[@]}" "${common[@]}" "$build.cpp" -o "$build.wasm"
done
