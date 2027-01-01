# Microduck Zero reproduction

[Run the demo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#microduck-zero) · [Controls and examples](../../docs/lab/microduck-zero/README.md) · [Results by trial](results.csv) · [Numerical comparisons](verification.json)

## What runs

The [upstream release at db426c0](https://github.com/nicklelu/MicroduckZero-Lab/tree/db426c01a4281271f47d683417e23248bbdf19d2) provides [Zero’s C99 controller](https://github.com/nicklelu/MicroduckZero-Lab/blob/db426c01a4281271f47d683417e23248bbdf19d2/components/microduck_zero/zero.c), Python lab, task XML and gait history. The [source manifest](../../docs/lab/microduck-zero/pin.js) pins each packaged file and both builds of the controller. The gallery covers C99 locomotion. It excludes the separate Alpha neural comparison, additional routines, audio and hardware interfaces.

The browser executes a fresh simulation on each reset. A worker runs the released Python functions in Pyodide. [The bridge](../../docs/lab/microduck-zero/bridge.py) binds their MuJoCo and dynamic library calls to double-precision MuJoCo 3.4.0 and Zero compiled to WebAssembly. The original Python model loader strips the visual meshes from physics. Four collision meshes remain. Three.js poses the 70 visual geometries from the simulator’s body transforms, reducing surface detail only for rendering. The 38 original STL files come from the [pinned Pollen Robotics release](https://github.com/pollen-robotics/microduck_rl/tree/1e79c29c97d8b38aee9eefde77a545860ba7658e/src/mjlab_microduck/robot/microduck/assets) and are checksum-verified. See [Pollen’s hardware terms](https://github.com/pollen-robotics/microduck_rl/blob/1e79c29c97d8b38aee9eefde77a545860ba7658e/README.md#license).

The app uses [tick counts](../../docs/lab/microduck-zero/ticks.json) only to size the scrubber. Scrubbing backwards starts again from the standing keyframe. Neither poses nor scores feed the controller. Side-by-side mode advances two independent controller and physics instances in one worker. Changing the active lane recomputes both up to the selected tick.

## Reading a trace

The Python AST transformation yields at observed calls, assignments, branches, loops and returns. The [C instrumentation](instrument.py) copies the pinned source into a temporary build directory and inserts observations there. Binaryen Asyncify can suspend a live C call. A standard step visits `Zero.step → zero_step → zero_step_gait → control`. Historical parameter sets call `zero_step_gait` directly. The displayed stack comes from the executed visits, including individual loop iterations and helper calls.

Each tick consumes 23 observed scalars and produces 14 position targets. Python applies those targets to four 5 ms solves. During a stop inside C, the draft reflects writes so far and the actuators still hold the previous command. During an intermediate solve a separate observer refreshes body poses without altering the trajectory. **Calls** lists the instrumented visits. The compact view selects the current joint and key operations from that sequence. The viewer treats each native MuJoCo step as one operation.

[The step test](steps.mjs) suspends at all 251 visits of the first sprint tick and compares each event with the uninterrupted call. It also checks the first airborne solve at substep 437, braking at tick 347, rewinding to the fourth joint update at line 125, switching lanes, a custom gait and resetting a suspended call. There are 40 solves with neither foot in contact in 34 stretches from 1.60 s to the first sprint crossing. The published support score samples at 50 Hz. The extra contact measurement samples at 200 Hz and uses the contact solve before integration.

## Results and limits

The [case catalogue](../../docs/lab/microduck-zero/tasks.py) reproduces 15 standard trials, 254 archived gait rounds and 448 push experiments. The first 381 cases have individual upstream records. The remaining 336 follow the three additional windows in [the author’s guide](https://github.com/nicklelu/MicroduckZero-Lab/blob/db426c01a4281271f47d683417e23248bbdf19d2/GUIDE.md#sprint). Each row below applies 0.5 N horizontally for 100 ms in four directions at 14 times spaced 20 ms apart.

| Push start range | R251 passed | R203 passed |
| --- | ---: | ---: |
| 3.60–3.86 s | 56/56 | 42/56 |
| 3.20–3.46 s | 40/56 | 34/56 |
| 4.00–4.26 s | 43/56 | 35/56 |
| 4.40–4.66 s | 50/56 | 37/56 |

All four windows informed tuning. These trials measure sensitivity to timing and direction in simulation. They do not estimate performance on unseen terrain or physical hardware. The [release’s platform note](https://github.com/nicklelu/MicroduckZero-Lab/blob/db426c01a4281271f47d683417e23248bbdf19d2/README.md#L131-L133) records 54/56 main-window sprint pushes on Ubuntu x86-64.

The reference used macOS arm64, Apple Clang 21.0.0, CPython 3.12.15, NumPy 2.2.6 and MuJoCo 3.4.0. Chrome 159.0.8154.113 ran CPython 3.14.2 with NumPy 2.4.6. The default fused multiply-add path and the forced software fallback produced identical browser results.

- Native recomputation matched all 381 published frame digests and scores. The browser and native runs agreed on pass, fall, control count and the full float32 frame archive for all 717 cases. Each frame contains 13 telemetry values and 16 body poses of seven values each. The experiments include early unsuccessful rounds. Of 717 runs, 527 passed, 189 fell and the initial shuffle missed the criteria without falling.
- Separately, the plain and traced C builds consumed each native input packet. All 4,869,760 targets and six controller status fields per tick matched native execution. The closed-loop browser checks verified nesting and reconstructed every actuator command from 76,449,688 C events. One full run covered 347,840 controller ticks and 1,391,360 physics steps.
- Across the 71 double-precision fields per tick, 21,512 tilt readings differed by at most 1.111 × 10⁻¹⁶ rad. The complete float64 logs therefore have distinct hashes. Peak tilt differed in 43 trials by at most 7.11 × 10⁻¹⁵ degrees. Middle speed differed once by 5.56 × 10⁻¹⁷ m/s or less. The CSV includes both hashes. Its `upstream_f32_record` flag indicates the availability of an individual published digest.

### Matching arithmetic

[The engine builder](engine.py) pins upstream MuJoCo and dependencies, aligns BLAS reduction and multiply-add rounding with the arm64 reference, and preserves separate product rounding over complete groups of eight followed by fused scalar operations in the solver’s Gauss sum. A runtime probe selects hardware multiply-add only when the browser returns a fused test result. Sine and cosine use the [shared compensated implementation](../mj36/trig.c).

[The azimuth helper](azimuth.h) supplies `atan2` for yaw and roll in the Python harness. [The probe](angle_probe.c) uses synthetic arguments independent of any robot files. Its coefficient search screened 100 million ratios and selected offsets +7 and −2 with evaluation scheme 6. In an additional 10 million inputs, 119 differed from the host math library by at most 4.45 × 10⁻¹⁶ rad. Agreement on this robot’s tested observations does not imply bitwise equivalence on arbitrary inputs.

## Run the checks

Start in the repository root with Git, Python 3.12, a C compiler, Node, npm and Chrome. The full comparison uses a scratch directory for pinned sources and native packet logs. The numerical assertions in `report.py` target the platform above.

```sh
T="$PWD/tools/microduck-zero"
D="$PWD/docs/lab/microduck-zero"
WORK="$(mktemp -d)"
S="$WORK/source/zero"
A="$WORK/audit"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export BINARYEN_CORES=1 EMCC_CORES=1
python3.12 -m venv "$WORK/env"
. "$WORK/env/bin/activate"
python -m pip install mujoco==3.4.0 numpy==2.2.6
python "$T/deps.py" "$WORK/source" --zero
python "$T/meshes.py" "$S" --viewer
nice -n12 python "$T/native.py" "$S" "$A" --frames

npm install --prefix "$WORK/browser" playwright
export NODE_PATH="$WORK/browser/node_modules"
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
nice -n12 node "$T/check.mjs" "$S" "$A" "$A/primary.json"
nice -n12 node "$T/check.mjs" "$S" "$A" "$A/software.json" --software
nice -n12 node "$T/steps.mjs" "$S" > "$A/steps.log"
nice -n12 node "$T/ui.mjs" "$S" "$WORK/screens"

cc -std=c99 -O3 -ffp-contract=off -fno-fast-math -I "$PWD/tools/mj36" "$T/angle_probe.c" -o "$WORK/angle"
nice -n12 "$WORK/angle" > "$A/angle.log"
python "$T/report.py" "$A" "$WORK/report"
cmp "$WORK/report/results.csv" "$T/results.csv"
cmp "$WORK/report/ticks.json" "$D/ticks.json"
```

Set `CHROME` to the desired browser executable. UI tests serve the locally verified mesh bytes inside an isolated browser. The web demo can also fetch them from upstream. For a short check, add `--cases sprint-walk push-251-back-6` to `native.py` and the same two identifiers after the output path of `check.mjs`. The summary requires both complete suites.

### Rebuild the browser modules

With WASI SDK 35.0 and the activated Emscripten 4.0.23 SDK, set `WASI_SDK_PATH` to the WASI SDK root. Use the same `WORK` and `T` variables as above. The scripts compare generated bytes by default. Use `--write --out` with a scratch path to inspect a different build.

```sh
python "$T/deps.py" "$WORK/source" --engine
nice -n12 python "$T/firmware.py" "$S" "$WASI_SDK_PATH" "$EMSDK/upstream/bin/wasm-opt"
nice -n12 python "$T/engine.py" "$EMSDK/upstream/emscripten" "$WORK/source" --arm
```

The firmware build places the supplied Binaryen tool on `PATH` for the WASI compiler’s implicit optimization. The plain module includes the unchanged Zero source. The live module adds the observation points and suspension support. The packaged source contains the original text for the reader and the browser-specific bridge files under `tools/`. [Licenses and model attribution](../../docs/lab/microduck-zero/README.md#model-and-licensing) accompany the web modules.
