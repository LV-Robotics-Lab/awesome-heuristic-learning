# Go2 LiDAR navigation

[Run the three-box corridor](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lidarCourse=corridor_3box&lidarSeed=813701#go2-lidar) · [Inspect a failure](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lidarCourse=clutter&lidarSeed=813701#go2-lidar) · [Upstream simulation](https://github.com/sunyuan1111/go2-hl/tree/c900d51a3d4314f53b402c1e0dc22e63c82f83ac) · [All 220 paired results](results.csv)

Each run starts from the published home pose. The simulated Go2 measures its surroundings and chooses a direction ten times per second while its 12 motors receive commands at 500 Hz. Try **Next scan**, then **Step** to see how the controller scores each permitted direction. Blue dots show planar returns in the world at the last scan. Green lines show tested clearances. Select **Score** at the end to check each pass condition. In the failure linked above, Go2 clears the obstacles but strays 1.703 m from the centerline. That course requires less than 1.65 m.

## What runs

- The original C++ sensor samples the ground and 107 × 16 directions through MuJoCo 3.10.0 ray queries. The floor and obstacles participate. The sensor adds noise, rejects ground returns and applies dropout. It passes body-frame points to the original planner. The controller also reads simulated inertial and joint data.
- [build.py](build.py) compiles the pinned planner, gait, range sensor and motor loop to WebAssembly with trace calls. [bridge.cpp](bridge.cpp) connects them to the [physics host](../../docs/lab/go2-lidar/engine.js). The host handles reset, synchronization, MuJoCo stepping, and measurement. [criteria.js](../../docs/lab/go2-lidar/criteria.js) implements the checks from `long_eval.success` and `avoid.passed` on the eleven published courses.
- The worker records every tenth 2 ms control cycle plus the final cycle. This includes all scans and all directions that reached scoring. The leg example follows the left front leg. The viewer draws the previous and resulting poses from each sampled tick. Its extra kinematics computation uses separate display data, leaving the sensor state untouched. Rendering reuses the gallery's Go2 meshes. MuJoCo collision shapes come from the author's scene generator.
- Only the scenario inputs are taken from the saved trials. The web bundle contains no recorded verdicts, paths or commands. The viewer covers the simulation benchmark only.

## Verification

The Node WebAssembly and macOS arm64 native runs both passed 211 of 220 starts and agreed on all 220 binary decisions. Each scan issued 1,713 ray queries. For 206 starts all nine final fields agreed within `1e-7 + 1e-6 × abs(native)`. The largest differences in final X and Y were 7.1 mm and 21.4 mm rounded up. The original CLI prints nine significant digits.

The author's saved report also has 211 passes. Five slalom results (813704, 813711, 813713, 813716, 813718) and one clutter result (813701) changed verdict compared to that report. The exact cause of the differences is unknown. Preserve the individual results when comparing platforms.

## Reproduce

Run from this directory with Python 3.12, MuJoCo 3.10.0, a C++17 compiler, WASI SDK 35, and Node 26. Change the SDK location in the command. The example linker command assumes the macOS Python wheel. On Linux link the wheel's `libmujoco.so.3.10.0` directly with an rpath to its directory.

```sh
work=$(mktemp -d)
git clone https://github.com/sunyuan1111/go2-hl "$work/src"
git -C "$work/src" checkout c900d51a3d4314f53b402c1e0dc22e63c82f83ac
MJ=$(python3 -c 'import pathlib,mujoco; print(pathlib.Path(mujoco.__file__).parent)')
mkdir -p "$work/mujoco.framework/Versions/A"
ln -s "$MJ"/libmujoco*.dylib "$work/mujoco.framework/Versions/A/"
clang++ -I"$MJ/include" -std=c++17 -O3 -ffp-contract=off "$work/src/real/arena_long.cpp" "$MJ"/libmujoco*.dylib -Wl,-rpath,"$work" -o "$work/arena"
python3 source.py "$work/src" "$work/arena" > "$work/native.json"
python3 build.py "$work/src" /path/to/wasi-sdk-35
node test.mjs > "$work/wasm.json"
python3 report.py "$work/src" "$work/native.json" "$work/wasm.json" > "$work/results.csv"
```

The Python tools check [source digests](pins.json) before using the original scene and scoring functions. The native runner starts the unmodified executable once per case. The WebAssembly test uses the same engine as the browser worker. It checks trace positions, scan timing, ray counts and candidate counts. Pass `1` to `node test.mjs` for the first case alone. The comparison script expects all cases.

For a browser check, serve the gallery's `docs` directory over localhost. With Playwright and Chrome installed, run `node ui.cjs http://localhost:4322/`. This exercises the English desktop and Chinese mobile layouts, switching courses, stepping through a scan, the call list, the source pane and end-of-run checks.

## Credits

[Original software and trial data](../../docs/lab/go2-lidar/LICENSE.txt) · [DLS model](../../docs/lab/go2-lidar/MODEL-LICENSE.txt) · [Unitree display meshes](../../docs/lab/go2/UNITREE-LICENSE.txt) · [MuJoCo and dependencies](../../docs/lab/g1-cem-walk/licenses/) · [WASI runtime notices](../go/notices/) · [Three.js](../../docs/lab/vendor/three-LICENSE.txt)
