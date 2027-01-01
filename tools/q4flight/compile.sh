#!/bin/sh
# Invoke from a private scratch directory with MuJoCo 4.2.0 installed.
set -eu
mj=$("${PYTHON:-python3}" -c 'import pathlib,mujoco as m; assert m.mj_versionString()=="4.2.0";print(pathlib.Path(m.__file__).parent)')
inc=${NODE_INC:-$(dirname "$(command -v node)")/../include/node}
case "$(uname)" in
  Darwin) lib="$mj/libmujoco.4.2.0.dylib"; flags="-bundle -undefined dynamic_lookup";;
  Linux) lib="$mj/libmujoco.so.4.2.0"; flags="-shared -fPIC";;
  *) echo 'Use macOS or Linux and a local MuJoCo 4.2.0 wheel' >&2;exit 2;;
esac
"${CXX:-c++}" -O2 -std=c++17 $flags -I"$inc" -I"$mj/include" "$(dirname "$0")/bridge.cc" "$lib" "-Wl,-rpath,$mj" -o q4.node

if [ "$(uname)" = Darwin ]; then
  id="$(otool -D "$lib" | tail -n 1)"
  if [ "$id" != "$lib" ]; then
    install_name_tool -change "$id" "$lib" q4.node
    codesign -f -s - q4.node
  fi
fi
