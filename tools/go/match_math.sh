#!/bin/sh
# Native diagnostic for Apple silicon. The four executables share player.o.
# Usage: sh match_math.sh GO_SOURCE WASI_LIBC OUT
set -eu
go=$(cd "$1" && pwd)
libc=$(cd "$2" && pwd)
mkdir -p "$3"
out=$(cd "$3" && pwd)
src="$libc/libc-top-half/musl"
# Pin the exact sources from wasi-sdk-35, including the internal math headers.
python3 - "$src" <<'PY'
import hashlib, pathlib, sys
source = pathlib.Path(sys.argv[1])
expected = '59c417ee82730088cc517ca13edfae86499192e36dec44099d74c2b038c526ce'
paths = ['src/internal/libm.h', 'arch/generic/fp_arch.h'] + [
    'src/math/' + name for name in (
        'expf.c', 'exp2f_data.c', 'exp2f_data.h', 'logf.c', 'logf_data.c', 'logf_data.h',
        '__math_divzerof.c', '__math_invalidf.c', '__math_oflowf.c', '__math_uflowf.c', '__math_xflowf.c')]
h = hashlib.sha256()
for path in paths:
    h.update(hashlib.sha256((source / path).read_bytes()).digest())
if h.hexdigest() != expected:
    raise SystemExit('Expected wasi-libc 1b72a152edb329d7b8400d03d5db85ede3dd13ac')
PY
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
# The macOS SDK exposes endian definitions via machine/endian.h. Musl’s
# visibility annotations are unnecessary for these locally linked objects.
mkdir shim
printf '#define hidden\n' >shim/features.h
printf '#include <machine/endian.h>\n' >shim/endian.h
for name in expf exp2f_data logf logf_data __math_divzerof __math_invalidf __math_oflowf __math_uflowf __math_xflowf; do
  clang -c -O3 -ffp-contract=off -std=c11 -fno-builtin -Dhidden= -Ishim \
    -iquote "$src/src/internal" -iquote "$src/arch/generic" "$src/src/math/$name.c" -o "$name.o"
done
clang++ -c -O3 -DNDEBUG -std=c++17 -ffp-contract=off -I"$go" -I"$go/6.3/selected" "$go/main.cc" -o player.o
clang++ -o "$out/system" player.o
clang++ -o "$out/log" __math_*.o logf.o logf_data.o player.o
clang++ -o "$out/exp" __math_*.o exp2f_data.o expf.o player.o
clang++ -o "$PWD/player" __math_*.o exp2f_data.o expf.o logf.o logf_data.o player.o
mv player "$out/both"
