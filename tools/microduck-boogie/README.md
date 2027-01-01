# Can a dancing Microduck keep its balance?

Itay Kadosh’s [Heuristic Duck](https://github.com/Optimax14/heuristic-duck/tree/0559297c9b6017750df6134665d70e9fe6cfd5f9) mixes choreography with live balance control. Select **Microduck · Dance** under **Legged walking**. Start with seed 200000. Run it once normally, then select **IMU off** with the same seed. The rhythm and joint pose table stay in place. Both balance corrections disappear.

## What the controller reads

The [244-byte function](https://github.com/Optimax14/heuristic-duck/blob/0559297c9b6017750df6134665d70e9fe6cfd5f9/boogie.py) receives a tick number and 61 sensor and state values every 20 ms. It reads three observation channels. Gyroscope roll rate adjusts both hips. Gyroscope pitch rate and the forward component of normalized gravity adjust the ankles in opposite directions.

The 32-symbol sequence selects a column of ten leg offsets from a 50-byte table. Each symbol lasts twelve ticks, or 240 ms. The head rolls with a period of four beats. The full dance spans three 7.68-second cycles. The function returns 14 position offsets. The environment clips them, adds the home pose, inserts a neutral mouth command and applies a randomized lag before computing torque. The code floor shows the rhythm byte in green and the ten selected pose bytes in orange.

## What counts as a finish

The [original test](https://github.com/Optimax14/heuristic-duck/blob/0559297c9b6017750df6134665d70e9fe6cfd5f9/run.py#L14-L21) checks the pose after each group of four 5 ms physics steps. The duck falls if the vertical component of its trunk’s up axis drops below 0.6 or the base falls below 5 cm. Completing 1,152 control ticks takes 23.04 seconds of simulation. The score measures survival. It gives no points for style or realism. The [author reports](https://github.com/Optimax14/heuristic-duck/blob/0559297c9b6017750df6134665d70e9fe6cfd5f9/README.md#please-dont-run-it-on-a-real-duck-yet) that each leg presses against the body for more than a third of the dance. Some commanded angles exceed the joint limits. The demonstration is confined to simulation.

Every column uses seeds 200000 through 200399. Odd seeds select a model with play in the gears. Normal uses disturbance scale 0.5 and Hard uses 1. Both vary the battery, mass, center of mass, ground friction, offsets and sensor errors. Each physics step samples a delay from three to six steps. IMU off uses the Normal disturbance scale and zeroes the first six sensor channels after sampling.

| Completed out of 400 | Normal | Hard | IMU off |
| --- | ---: | ---: | ---: |
| [Author](https://github.com/Optimax14/heuristic-duck/blob/0559297c9b6017750df6134665d70e9fe6cfd5f9/README.md#results) | 369 | 272 | 0 |
| Native CPython | 363 | 269 | 0 |
| Chrome 159 | 360 | 265 | 0 |

The published totals differ from the local run. The public release gives aggregate counts, so we cannot identify the specific trials responsible for that gap. [Paired trial outcomes](browser.csv) record both local runtimes. The `native_fall` and `browser_fall` columns use the zero-based tick index `i` from the evaluator. The displayed simulation time at that failure is `(i + 1) / 50` seconds. Empty fall fields mean the duck finished.

The native and browser runs agreed on the outcome in 389 Normal, 370 Hard and all 400 IMU-off trials. They agreed on the exact stopping tick or both finished in 380, 336 and 400 trials respectively. Select **Scores** after a trial to see how that seed performed in both recorded tests. The simulation worker never receives those scores.

### Where trajectories diverge

The browser test used Chrome 159.0.8154.113. On the first tick of the first two seeds in each setting, all 61 observations and 14 output angles matched the native run exactly. The largest absolute differences in generalized positions and torque commands were below 1.12 × 10⁻¹⁶ and 1.27 × 10⁻¹⁶ respectively. The same two engines can produce different outcomes over a long series of contacts.

| Seed | Condition | First tick with any action difference above 10⁻⁶ rad | Native | Browser |
| --- | --- | ---: | --- | --- |
| 200004 | Normal | 626 | Finished | Fell at 20.62 s |
| 200017 | Hard | 340 | Fell at 19.58 s | Finished |
| 200000 | IMU off | None | Fell at 2.50 s | Fell at 2.50 s |

The tick column counts decisions from one. [The comparison](drift.mjs) follows each trajectory up to the earlier stop. These examples show when the differences become measurable. They cannot explain the author’s totals without the corresponding per-trial logs.

## What runs in the browser

The browser executes Python 3.14.2 and NumPy 2.4.6 in a Pyodide worker. MuJoCo 3.10.0 WebAssembly drives the original robot descriptions at 200 Hz. The code preserves the seeded draws, paired gear configurations, battery sag and both XL330 motor models. The original setup calls `mj_setConst` before randomizing model arrays. The worker keeps that order. It also carries the 0.5 mm correction from the final contact check in `Duck.stand` into the first solver step. During packing, both converted scenes matched all 468 checked NumPy model arrays against the native setup. The renderer consumes the transforms MuJoCo exposes immediately after each solver call. It leaves the dynamics untouched.

[The bridge](../../docs/lab/microduck-boogie/bridge.py) probes individual expressions in the original one-line function. It records the exact byte slices, corrections, targets, delay, torque and four physical steps. Selecting an event in **Calls** restores the solver pose recorded at that visit. **Step line** moves through real events. At **0.01×**, each decision takes two seconds on screen and the trace visits each operation in sequence. Higher speeds sample the stream at display frames. **Explain** provides the reading guide. **Original** shows the unmodified policy and the upstream simulation and test scripts. [Third-party terms](../../docs/lab/microduck-boogie/THIRD_PARTY.md) cover the model, scripts and runtime.

## Repeat the comparison

These commands use Python 3.12 on a POSIX host, Git, Node.js with Playwright, and Chromium or Chrome. Run from this directory. Set `WORK` to an empty local folder outside the repository. The local run used Python 3.12.15. The upstream robot helper imports ONNX Runtime. The dance uses no ONNX policy.

```sh
export WORK="$(mktemp -d)"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python3.12 -m venv "$WORK/venv"
. "$WORK/venv/bin/activate"
python -m pip install numpy==2.6.0 mujoco==3.10.0 onnxruntime==1.32.0 colorama==0.4.6
git clone https://github.com/Optimax14/heuristic-duck "$WORK/duck"
git -C "$WORK/duck" checkout 0559297c9b6017750df6134665d70e9fe6cfd5f9
git clone --filter=blob:none --sparse https://github.com/pollen-robotics/microduck_rl "$WORK/duck/microduck_rl"
git -C "$WORK/duck/microduck_rl" checkout 5cb94acc14fdaeca0e0e2b20e076b18761db0aaf
git -C "$WORK/duck/microduck_rl" sparse-checkout set scripts src/mjlab_microduck/robot/microduck
git clone https://github.com/Rhoban/bam "$WORK/bam"
git -C "$WORK/bam" checkout 7aa9bb8c2d6d926fb60972e3de121893a3d7d6ec
export PYTHONPATH="$WORK/bam"
export DUCK_SRC="$WORK/duck/microduck_rl/src/mjlab_microduck/robot/microduck/assets"
python -B pack.py "$WORK/duck"
python -B first.py "$WORK/duck"
for mode in normal hard blind
do
  nice -n 12 python -B native.py "$WORK/duck" "$mode"
done
nice -n 12 node browser.mjs 200000 400 normal,hard,blind browser.csv
python -B score.py
nice -n 12 node drift.mjs "$WORK/duck"
nice -n 12 node ui.mjs "$WORK/screens"
```

Set `CHROME` to the browser executable to use a local Chrome installation. The test server runs on loopback. The browser tests supply the verified meshes from `DUCK_SRC`. The tests run offline after setup. Local interactive runs can also use **Use local STLs** to load those same 39 files.

[inputs.json](inputs.json) lists the required revisions, byte counts and SHA-256 values. The native harness checks the files before importing the original evaluator. Each run uses one process per condition, in series. `pack.py` recreates the browser archive and checks the model conversion. `first.py` records independent first-step reference values for both gear configurations in all three settings. The browser test checks probes on every tick of those six trials, then repeats each trial without probes to check the endpoint. For the remaining trials the same probes run but only the final tick crosses the worker boundary for verification. The interface check uses the same worker as the gallery.
