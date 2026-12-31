# G1-WorldBench · Support at release and lift-off

Two independent experiments from [kaku-san](https://github.com/kaku-san/g1-photoreal-bench/tree/83185b52689bfb80c1d2c90032ad96faea07c86b) use a Unitree G1 and Dex3 hands. The gallery runs the original Python control functions against MuJoCo 3.3.2 in a worker. The 3D view reads the solver’s body transforms. It draws the experiment geometry without the author’s Blender scenery.

* In [the cup experiment](../../docs/index.html?cup=2&cupMode=gentle#g1world), choose **Landing**, run to tick **247**, then switch to 0 mm. The original loses support for samples 247 and 248 even though the cup eventually settles upright with all 28 beads. The revised setting keeps the fingers in contact as the cup meets the platform. Try 12 mm to see the effect on landing force.
* In [the carton experiment](../../docs/index.html?carton=302&cartonMode=tactile#g1world), run to tick **1211** and compare the wrist-load rule. The baseline loses support at 1211 and 1224, even though the box ends up on the shelf. On 303, both rules still fail. A tap on the gap counter after a loss returns to the first missing step.

切换同一任务的策略会从同一开局重算到当前拍。放杯选 2 号开局、落点视角、第 247 拍，可见原版杯底还在台面上方时手指已经松开。搬箱选 302 号、第 1211 拍，先比较双掌是否都提供支撑，再看最终入架是否通过。303 号两版都失败。核对页中的作者、原生和浏览器记录只作对照，本次判定来自本次执行。

## What changed

The [cup study](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/heuristic-results/README.md) explicitly credits GPT-6.3 Astra with offline program revision based on simulated outcomes. The hand already used [a mug profile](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/skills.json) derived from 134 public demonstrations. A separate profile for 167 bottle demonstrations is unused here. The controller reads simulated cup and wrist positions. A seven-sample history affects finger closure and release timing. The torso and arms have 31 position drives in total. The pelvis and legs are fixed. The open cup and 28 granular proxies move freely. This test has no liquid dynamics.

On eight development starts, the largest last-contact cup-base height was 9.257 mm. The [fit rule](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/heuristic_fit.py) rounded up and added a 2 mm allowance, capped at 12 mm. The [second revision](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/heuristic.py) removed the allowance to reduce impact. Both change the desired wrist height. The [recorder](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/core/v1_record.py) settles for 300 physics steps, then samples 337 times from 0 through 5.6 s. Each 60 Hz decision spans ten 600 Hz steps. A clean landing can fail verification if the robot loses support early, touches the cup again or fails to release and withdraw. The finger-contact overlap test and sampled peak normal force are separate diagnostics. They can miss substep events.

The [warehouse report](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/results/warehouse_discovery/README.md) describes a local control change informed by diagnostics on seeds 100–109. It does not identify an agent as the author of this revision. The [baseline](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/worlds/warehouse/physics.py) balances on its feet with 43 motors. Inputs are the robot’s 50 position coordinates and 49 velocities plus two wrist force vectors. The controller has no box dimensions, mass or camera input. It infers the wrist span from bilateral pressure, updates its targets every fifth tick and controls every tick. The [load rule](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/scripts/warehouse_discovery.py#L47-L52) uses the previous filtered vertical loads after subtracting hand weight. Each newton above 6 N adds 0.35 N of grip, capped at 6 N per palm and gated by the usual squeeze schedule. The [judge](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/worlds/warehouse/audit.py) reads all 4,380 physics steps. When deck and shelf together provide less than 0.1 N, both opposing hands must each provide at least 0.1 N. A single missed step fails the run. Torque limits, standing, unassisted support, trolley tilt, the start and landing, and at least 300 steps of opposing lift are also checked.

Neither test queries a model while running. The separate [live Astra conditions](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/V1.md#two-ways-of-using-astra), vision supervision, other workcells and hardware are outside these measurements.

## Matched starts

Published, native and Chrome verdicts matched on all 84 runs. [Per-run measurements](compare.csv) and [aggregate metrics](summary.json) retain the failed trials. Source data come from [cup samples](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/heuristic-results/trials.csv), [warehouse pilot](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/results/warehouse_discovery/paired.json) and [warehouse repeat](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/results/warehouse_discovery/repeat.csv).

| Cup starts | Wrist descent | Verified in all three | Median peak in author and native runs | Median peak in Chrome |
|---|---:|---:|---:|---:|
| 1–8 | 0 mm | 0/8 | 7.6835 N | 8.529 N |
| 1–8 | 12 mm | 8/8 | 14.7955 N | 14.4855 N |
| 1–8 | 10 mm | 8/8 | 8.259 N | 8.1295 N |
| 9–12 | 0 mm | 0/4 | 8.261 N | 8.261 N |
| 9–12 | 10 mm | 4/4 | 9.3965 N | 9.3965 N |

The frozen 10 mm correction and baseline are the only variants on starts 9–12. The sample is small. All three variants on 6, 7 and 8 had different sampled peaks in Chrome. The largest difference was 3.064 N on baseline seed 7. Across 10,784 cup samples, the largest absolute control difference from native was 0.000540 rad. The maximum cup-base separation was 0.424 mm rounded up. The largest component difference in the full position vector was 0.4863 on a free bead quaternion. That number is dimensionless. The 32 published initial hashes and detailed pre-change trajectory hashes differ from the native run. Within each implementation the paired prefixes agree across variants on all 12 starts.

| Carton starts | Policy | Verified in all three | Total unsupported ticks in all three |
|---|---|---:|---:|
| 220–225 | Tactile | 4/6 | 7 |
| 220–225 | Load-sensitive | 5/6 | 1 |
| 300–319 | Tactile | 11/20 | 33 |
| 300–319 | Load-sensitive | 16/20 | 5 |

All 52 support counts matched individually. Starts 302, 305, 315, 316 and 317 improved. The revised controller still failed 303, 314, 318 and 319. At the 22,776 archived 60 Hz timestamps, the maximum absolute native-to-Chrome differences were below 3 × 10⁻¹³ in position coordinates and 1.34 × 10⁻¹³ in control targets. The compared samples are steps 0, 10, …, 4370 after the corresponding integrations. The support test separately covers every 600 Hz step.

For the 26 carton pairs, prefix checks cover complete ten-step bins before the first positive adjustment. Native compares the authors’ position, velocity, control and wrist sensor fields. For the 12 cup sets native uses the authors’ full prefix through the start of the adjustment window. In both experiments the Chrome pairing test compares only position and control bytes at the same pre-change timestamps. The browser and native build can diverge numerically. The comparison checks exact in-engine pairing and reports cross-engine errors separately.


## Browser execution and attribution

The [manifest](../../docs/lab/g1world/sources.json) pins revisions, lengths and SHA-256 hashes for the program, evidence and [Lucky Robots’ G1 model](https://github.com/luckyrobots/g1-manipulation-challenge/tree/0e9d1f9b61772905c9f7997b527f221dc7800fc9). On selection, the worker verifies 18 public source and configuration files and 50 model files directly from GitHub. The XML and 49 meshes alone require 144,416,102 bytes before transport compression. The Python and engine packages are additional. A working connection to GitHub raw and enough memory to compile the meshes are required. The gallery does not redistribute the upstream programs or assets. See the [authors’ credits](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/V1.md#credits) and [source demonstration credits](https://github.com/kaku-san/robot-manipulation-bench/blob/df18da60c8bb45929b3d31cca029cd93f0068dd5/cafe/ten/CREDITS.md). Use the originals under their own terms.

The [worker](../../docs/lab/g1world/worker.js) runs Python 3.14.2, NumPy 2.4.6 and SciPy 1.18.0 through Pyodide. The original Python constructs the MJCF. [Bindings](../../docs/lab/g1world/bindings.py) connect the live state, inverse kinematics state and proprioceptive reconstruction to the compiled MuJoCo engine. Network APIs are disabled in the worker after the required files arrive. The renderer merges fine tessellation in the G1 display meshes to reduce drawing cost. The full-resolution model remains in the physics engine. Orange markers draw selected loaded contacts. Measured actuator torques and commanded positions are distinct.

The [driver](../../docs/lab/g1world/driver.py) adds a yield to the original loop at the measurement boundary, skips the native binary model cache and avoids saving archives. Coffee uses the original recorder’s verdict in the browser. The native run also checks it with the separate auditor. Warehouse capture writes all watched contacts and body poses, then passes the arrays directly to the original warehouse judge. Both controllers use exactly the archived variants. No saved control sequence, outcome or demonstration movie enters the dynamics.

The inspector records Python call parents, actual executed lines in first-visit order within each call, selected inputs and return values for the displayed tick. Repeated visits to one line are folded. Solvers, external libraries, geometry setup and archive I/O are outside this source view. Step advances one cup decision or one carton physics step. Automatic playback and run-to-end perform intervening physics and feedback updates, then trace the last displayed tick of each batch. Review uses bounded in-memory snapshots from this run. A request for an older tick absent from the snapshots starts a new integration. The menu shortcuts identify convenient numeric inspection ticks. Phase transitions can vary with the start.

The author’s [project description](https://github.com/kaku-san/g1-photoreal-bench/blob/83185b52689bfb80c1d2c90032ad96faea07c86b/README.md#credits-and-scope) credits the work of Frank Dou and Jiayi Weng as inspiration. These tests belong to kaku-san’s separate simulated tasks.

## Repeat locally

Use Python 3.12, Node with Playwright and a locally installed Chrome. Measurements here used Python 3.12.15 on arm64 and Chrome in an isolated temporary context. If the package is outside Node’s normal search path, set PLAYWRIGHT to its absolute package directory. Use fresh output directories for each environment. Inspect the verified inputs before running the original code.

~~~sh
work=$(mktemp -d)
python3.12 -m venv "$work/venv"
py="$work/venv/bin/python"
nice -n 12 "$py" -m pip install mujoco==3.3.2 numpy==2.5.5 scipy==1.18.1
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 "$py" -B tools/g1world/obtain.py "$work/src" --download
nice -n 12 "$py" -B tools/g1world/obtain.py "$work/src"
nice -n 12 "$py" -B tools/g1world/native.py "$work/src" "$work/native.json" --checkpoints "$work/states"
~~~

Serve docs on loopback with the following command in another terminal.

~~~sh
python3 -m http.server 4371 --bind 127.0.0.1 --directory docs
~~~

Then run the production worker and both page checks sequentially. The browser obtains all public files through their original URLs. The binary state files are local test output only. Completed cases are skipped on resume.

~~~sh
origin=http://127.0.0.1:4371/
nice -n 12 node tools/g1world/browser.mjs "$origin" "$work/browser"
nice -n 12 "$py" -B tools/g1world/compare.py "$work/src" "$work/native.json" "$work/states" "$work/browser" "$work/results" --ui "$work/checks.json"
export GW_BASELINE="$work/browser"
nice -n 12 node tools/g1world/ui.mjs "$origin" en
nice -n 12 node tools/g1world/ui.mjs "$origin" zh
~~~

For just the moving cup and one carton pair, append **--cases original-2 gentle-2 tactile-302 load_grip-302** to the native command. Append the same identifiers without the flag to the browser command. Pass **--partial** in place of the UI export to compare the subset. The full page tests require the full baseline if GW_BASELINE is set. A separate GW_SHOTS directory enables local screenshots.

## Rebuild the worker engine

Follow [the shared build instructions](../mj330/README.md) for Emscripten 4.0.23 and dependency checkouts, replacing the mj checkout with [MuJoCo 3.3.2](https://github.com/google-deepmind/mujoco/tree/1dc5bcb04a51dd1140a2b742353b3446698997f2). [build.py](build.py) reuses [the gallery toolchain](../dishes/build.py), [world.c](../mj330/world.c) and [extra.c](extra.c). The default check compares the decompressed WebAssembly and other artifacts. The optional --write flag regenerates them. Engine SHA-256 is 382a4a3bedbf379bbf51d60c05ade3f7eb19d8124e74521bf9e5a5aa66303867.

~~~sh
export EMCC_CORES=1 BINARYEN_CORES=1
nice -n 12 python3 -IB tools/g1world/build.py "$EMSDK/upstream/emscripten" /tmp/mj-sources
~~~

Keep the [engine and its notices](../../docs/lab/g1world/mj332) together. Includes Qhull from C. B. Barber and The Geometry Center, with [source and documentation](http://www.qhull.org/). MarchingCubeCpp uses its [public domain option](https://github.com/aparis69/MarchingCubeCpp/blob/f03a1b3ec29b1d7d865691ca8aea4f1eb2c2873d/README.md).
