# G1 Code as Policy · navigation

[Open the low beam at scan 23](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=beam&navTick=322&navAt=scan#g1nav) · [Inspect a prediction on the three-stop course](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=tour&navTick=385&navAt=predict&navView=map#g1nav) · [Original release](https://github.com/linjiw/g1-code-as-policy/tree/bbb4c14813ee74eff933e6ed7e826fcf060d1727) · [Original films](https://linjiwang.com/g1-code-as-policy/#watch)

Joey Wang's G1 starts from rest with an obstacle map and a goal. The planner chooses a motion such as ducking under a beam or placing a foot on a stone. The tracker uses odometry, noisy joint and inertial signals, and a head-mounted range sensor. Change the view to **Overhead** to compare the planned route with the path actually walked.

Wang [credits Jiayi Weng's essay](https://x.com/joey_buffay/status/2138542223688175787). The [release notes](https://github.com/linjiw/g1-code-as-policy/blob/bbb4c14813ee74eff933e6ed7e826fcf060d1727/REPRODUCING.md) describe two failures on standing turns, followed by a longer weight transfer and a predictive check. Who made those revisions remains undocumented. These experiments measure simulated navigation. A claim about an agent's learning process or transfer to hardware needs separate evidence.

## Following the actual execution

- **Next scan** stops at the next call that obtains a range image, every 15 ticks. Choose a pixel to see its position in the 3D scene. **Points** displays the most recent returns at the sensor pose at capture. Millimetre rounding is for the display. The controller uses the original measurements.
- **Side gap** stops one tick after a scan, once for each side. [Inspect the left arm under the beam](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=beam&navTick=302&navAt=tuck#g1nav). At 6.02 s, a point 17.34 cm to the left produces the maximum request. The [upper-body clearance rule](https://github.com/linjiw/g1-code-as-policy/blob/bbb4c14813ee74eff933e6ed7e826fcf060d1727/g1nav/hl_rooms/stack.py#L79-L103) uses the third closest qualifying point by lateral distance. The point is marked in yellow. During compact gaits the controller filters these requests before changing arm posture.
- The planner's new motion reaches the tracker after ten 20 ms ticks. The tracker predicts four steps in its own copy of the simulation. During these predictions the measured clock stands still. The cyan ring marks a prediction.
- **Physics step** advances to the next executed `mj_step` in [Plant.step](https://github.com/linjiw/g1-code-as-policy/blob/bbb4c14813ee74eff933e6ed7e826fcf060d1727/g1nav/plant.py#L300). The robot moves 5 ms per step. There are four such steps per control tick. **Joints** shows all 29 joint targets, measured angles and last torque commands. Select a joint to locate it on G1 and follow the timestamps of the last updates.
- **By line** stops at every instrumented statement. **Calls** shows selected nested calls observed between those stops. The row number links to the exact original source. The trace exposes Python call boundaries, including calls into MuJoCo. It does not enumerate instructions inside the compiled kernels. The scrubber revisits only computed events.
- To share a stop set `course`, `navSeed`, `navSense`, `navTick` and `navAt` before `#g1nav`. Slalom also accepts `navPace=0.6`. The worker runs up to the first matching visit at or after that control tick. Positions include `plan`, `gait`, `scan`, `gap`, `tuck`, `predict`, `target`, `torque`, `step`, `gate` and `goal`.

## Public courses

Each course uses seeds 42–44 and 1788451625–1788451634. The default requests 0.9 m/s with both depth and LiDAR. The original termination logic checks for a reset, low pelvis, excessive tilt, a body–obstacle contact over 5 N and timeout. A clean finish additionally requires a maximum point force of at most 15 N. G1 must stay within 0.4 m of each goal for five ticks at up to 2 m/s. The three-stop route requires 50 ticks at up to 0.1 m/s per stop, with no reset between goals.

| Course | Seed 42 time in both runs | Native clean | Chrome clean | Identical arrival tick |
| --- | ---: | ---: | ---: | ---: |
| Slalom | 12.38 s | 13/13 | 13/13 | 13/13 |
| Low beam | 12.70 s | 13/13 | 13/13 | 13/13 |
| Threshold | 12.66 s | 13/13 | 13/13 | 13/13 |
| Tight turn | 3.90 s | 13/13 | 13/13 | 13/13 |
| Three stops | 46.38 s | 13/13 | 13/13 | 11/13 |
| Rubble | 15.84 s | 13/13 | 13/13 | 13/13 |

[Per-start results](trials.csv) · [Event and call counts](verification.json)

On the three-stop course, [seed 43](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=tour&navSeed=43&navView=map#g1nav) took 46.00 s natively and 46.72 s in Chrome. [Seed 1788451627](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=tour&navSeed=1788451627&navView=map#g1nav) took 46.30 and 46.02 s respectively. Peak horizontal pelvis differences at matching ticks were 413.43 and 174.40 mm. The distance compares synchronized samples until the earlier run ends, so a timing shift also increases this number. The other 76 starts stayed within 0.08 mm. The two platforms have different floating-point libraries.

On each default start we independently ran the browser with and without the trace loader. All 129 binary64 numbers at every tick matched bit for bit within Chrome. These include 36 positions, 35 velocities, 29 motor commands and 29 targets. The browser recorded 67,663 control ticks, 270,652 scored physics steps, 270,652 tracker predictions, 4,552 scans and 1,782,572 trace stops. Python also invoked 147,056 simulation steps for candidate motions on turns and rubble. Internal steps in compiled forecasts are outside that count.

The original `examples/turns.py` check also passed 100/100 natively with its default master seed. This separate check draws its own speeds and starting conditions. The author's [V12 trials](https://linjiw.github.io/g1-code-as-policy/results.csv) and videos use a different benchmark. The embedded public courses cannot establish the V12 score.

## Which settings change the walk?

We repeated the same 78 starts at three requested speeds with three sensor configurations. Each of the nine combinations produced 78 clean finishes on both platforms. This paired comparison measures changes on 78 distinct starts. The planner still receives the obstacle map and at least one range sensor.

| Change | Starts with a different trajectory | Peak XY shift in Chrome | Peak XY shift in native MuJoCo |
| --- | --- | ---: | ---: |
| Depth only | 9 thresholds, 13 tours | 0.471 mm | 0.489 mm |
| LiDAR only | 11 thresholds, 13 tours | 0.017 mm | 0.017 mm |
| Request 0.6 m/s | 13 slaloms | 692.322 mm | 692.322 mm |
| Request 1.2 m/s | None | 0 mm | 0 mm |

Each sensor row compares against both sensors at the same speed. The last two rows use 0.9 m/s and the same sensors as the baseline. We flag a trajectory if its length changes or if any of the 129 recorded values differs at any tick. XY shift measures the largest horizontal pelvis displacement at the same time over the common duration. A slower walk can therefore show a large shift along the same path. [Compare the slower slalom](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=slalom&navPace=0.6#g1nav) with the [default pace](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=slalom&navPace=0.9#g1nav).

[Per-run values and first differing ticks](modes.csv) · [Grouped results](modes.json)

## Reproduce

Use the pinned release and a C++17 compiler. Native verification used macOS arm64, Python 3.11, NumPy 2.4.6, SciPy 1.15.3 and MuJoCo 3.13.0. The upstream Linux loader expects `libmujoco.so.3.13.0`. On macOS a symbolic link in the installed `mujoco` directory to `libmujoco.3.13.0.dylib` supplies that name. The browser uses this site's Pyodide runtime with Python 3.14.2, NumPy 2.4.6, SciPy 1.18.0 and MuJoCo 3.13.0 compiled to WebAssembly.

```sh
# Run from the root of this gallery. Pick an empty directory for WORK.
WORK="$(mktemp -d)"
SRC="$WORK/upstream"
git clone https://github.com/linjiw/g1-code-as-policy.git "$SRC"
git -C "$SRC" checkout --detach bbb4c14813ee74eff933e6ed7e826fcf060d1727
python3.11 -m venv "$WORK/env"
PY="$WORK/env/bin/python"
"$PY" -m pip install "$SRC"
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
"$PY" -m g1nav.robot
"$PY" -I "$SRC/examples/turns.py" > "$WORK/turns.jsonl"
"$PY" -B tools/g1nav/native.py "$SRC" "$WORK/run/native"
```

In a second terminal run `node tools/preview.mjs 4292`. The browser tests need Node, Playwright and Chrome. Use `HP_BROWSER` to select another installed Playwright channel. Keep the paths under `WORK` outside the web root.

```sh
BASE=http://127.0.0.1:4292/
node tools/g1nav/browser.mjs "$WORK/run/trace" "$BASE" trace
node tools/g1nav/browser.mjs "$WORK/run/plain" "$BASE" plain
"$PY" -B tools/g1nav/report.py "$WORK/run" "$WORK/report"
node tools/g1nav/ui.mjs "$BASE"
```

To reproduce the comparison, run the remaining paired settings after the default runs above.

```sh
for pace in 0.6 0.9 1.2; do
  for mode in both depth lidar; do
    [ "$pace-$mode" = 0.9-both ] && continue
    OUT="$WORK/extra/$pace-$mode"
    "$PY" -B tools/g1nav/native.py "$SRC" "$OUT/native" --speed "$pace" --sensor "$mode"
    node tools/g1nav/browser.mjs "$OUT/trace" "$BASE" trace 13 "$pace" "$mode"
  done
done
"$PY" -B tools/g1nav/extra.py "$WORK" "$WORK/report"
```

The browser programs load compiled models for the exposed starts. [pack.py](pack.py) uses the upstream model adapter and checks every shared mesh byte, then stores the remaining model bytes as lossless differences. At runtime the worker regenerates the scene, verifies it against the compiled layout, checks the reconstructed model hash and runs the original solver. The package contains no recorded trajectories. [Instrumentation](../../docs/lab/g1nav/trace.py) adds generator methods on the live call chain. The plain test imports the original methods.

To verify the binaries, point `MJ` to [MuJoCo 3.13.0](https://github.com/google-deepmind/mujoco/tree/3.13.0), `CCD` to [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) and `SDK` to [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35). Compilation uses serial dispatch, disables floating-point contraction and links the release's two C++ forecast kernels. Run these checks with the same system and versions used for packaging. Add `--write` only to deliberately rebuild the assets.

```sh
"$PY" tools/g1nav/build.py "$SRC" "$MJ" "$CCD" "$SDK"
"$PY" tools/g1nav/pack.py "$SRC"
"$PY" tools/g1nav/seal.py
```

[Licenses and adaptations](../../docs/lab/g1nav/NOTICE.md)
