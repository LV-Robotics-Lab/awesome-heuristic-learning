#!/usr/bin/env bash
# Setup and pinned sources in docs/lab/g1-wbc/NOTICE.md.
set -euo pipefail
if [[ $# != 2 ]]; then
  echo "Usage: WASI_SDK_PATH=/path/to/wasi-sdk PYTHON=/path/to/python bash $0 UPSTREAM_SOURCE NEW_BUILD_DIR" >&2
  exit 2
fi
T=$(cd "$(dirname "$0")" && pwd -P)
WORK=$(cd "$1" && pwd -P)
W=$(cd "${WASI_SDK_PATH:?Select WASI SDK 35.0}" && pwd -P)
cc="$W/bin/clang++"
PYTHON=$("${PYTHON:-python3}" -c 'import sys; print(sys.executable)')
PREFIX=$("$PYTHON" - "$WORK" <<'PY'
import hashlib, pathlib, sys, sysconfig
from importlib.metadata import version
for package, expected in [('pin','2.7.0'),('cmeel-boost','1.83.0'),('cmeel-eigen','3.4.1'),('numpy','1.26.4')]:
    if version(package) != expected:
        raise SystemExit(f'Expected {package}=={expected}')
src=pathlib.Path(sys.argv[1])
h=hashlib.sha256()
for p in sorted((src/'native').rglob('*')):
    if p.is_file() and p.suffix in ('.cpp','.hpp'):
        h.update(p.relative_to(src).as_posix().encode()+b'\0'+hashlib.sha256(p.read_bytes()).digest())
if h.hexdigest() != 'c1ea4ccdc9c99bffe7fcadf6c205a32a132bf18b21b9f42dc7267ed1ba77c5bc':
    raise SystemExit('Use a clean code-as-wbc checkout at 42b3141eac8be0b60760e02482e30dc8bb58161f')
print(pathlib.Path(sysconfig.get_path('platlib'))/'cmeel.prefix')
PY
)
grep -q '^35\.0' "$W/VERSION"
grep -q '^llvm: 5b10d2d74929' "$W/VERSION"
grep -q '^wasi-libc: 1b72a152edb3' "$W/VERSION"
mkdir "$2"
cd "$2"
mkdir wasm
"$PYTHON" "$T/model.py" "$WORK" wasm
"$PYTHON" "$T/adapt.py" "$WORK" wasm
flags=(-std=c++17 -fwasm-exceptions -mllvm -wasm-use-legacy-eh=false
  -ffp-contract=off -DNDEBUG -O2 "-I$WORK/native/include" -Iwasm "-I$WORK/native/src"
  -isystem "$PREFIX/include" -isystem "$PREFIX/include/eigen3"
  -DBOOST_MPL_LIMIT_LIST_SIZE=30 -DBOOST_MPL_LIMIT_VECTOR_SIZE=30
  -DBOOST_DISABLE_THREADS -DBOOST_NO_CXX11_HDR_MUTEX)
for f in balance controller equipped damped suspension; do
  case "$f" in
    balance|controller) source_file="wasm/$f.cpp" ;;
    *) source_file="$WORK/native/src/$f.cpp" ;;
  esac
  "$cc" "${flags[@]}" -c "$source_file" -o "wasm/$f.o"
done
"$cc" "${flags[@]}" -mexec-model=reactor -Wl,-z,stack-size=4194304 -Wl,--strip-all \
  -Wl,--export=wbc_input -Wl,--export=wbc_output -Wl,--export=wbc_run \
  -Wl,--export=wbc_trace -Wl,--export=wbc_state "$T/bridge.cpp" \
  wasm/{controller,equipped,damped,suspension,balance}.o -lunwind -o wasm/wbc.wasm
node <<'JS'
const bytes = require('node:fs').readFileSync('wasm/wbc.wasm');
const mod = new WebAssembly.Module(bytes);
const exportsByName = new Set(WebAssembly.Module.exports(mod).map(e=>e.name));
for (const key of ['memory','_initialize','wbc_input','wbc_output','wbc_run','wbc_trace','wbc_state']) {
  if (!exportsByName.has(key)) throw new Error('Missing export '+key);
}
console.log(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),' wasm/wbc.wasm');
JS
