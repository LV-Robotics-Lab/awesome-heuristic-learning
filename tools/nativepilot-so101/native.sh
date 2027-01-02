#!/bin/sh
# Use the original macOS loader with the 4.2.0 pip distribution.
set -eu
: "${MJ:?Set MJ to the Python mujoco package directory}"
: "${UP:?Set UP to the NativePilot checkout}"
dir=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
work=$(cd "$1" && pwd)
cd "$work"
mkdir -p third_party/mujoco.framework/Versions/A assets/so101
ln -sf "$MJ/libmujoco.4.2.0.dylib" third_party/mujoco.framework/Versions/A/
cp "$UP/scenes/so101_pick_place.xml" assets/so101/
cp "$dir/../../docs/lab/nativepilot-so101/source/so101_new_calib.xml" assets/so101/
python3 "$dir/meshes.py"
build(){
  clang++ -std=c++23 -O3 -I"$UP/include" -I"$MJ/include" -include vector \
    "$UP/src/sim/so101_mujoco_sim.cpp" "$UP/policies/so101_policy.cpp" "$dir/verify.cpp" "$@"
}
build -o default
./default >default.jsonl
build -ffp-contract=off -o reference
./reference >reference.jsonl
