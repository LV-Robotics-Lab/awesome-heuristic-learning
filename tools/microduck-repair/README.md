# Microduck under six faults

[Run both robots](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#microduck-repair) · [Experiment](https://github.com/joeldushouyu/microduck-heuristic-repair-test/tree/ad958ba62356bf3d98886f8129f7e361fb1317e3) · [Exam archive](https://github.com/joeldushouyu/microduck-heuristic-repair-test/releases/tag/v0.1) · [Licenses](../../docs/lab/microduck-repair/THIRD_PARTY.md)

What makes the original walk fall when the IMU is tilted? Try **IMU offset**, **Walk · 0.20**, **1000**. Select **Run both robots**, **Reset**, then **Tick**. The two robots start in the same pose. Their true initial pitch is 0.064°. The original estimates 4.071° and the selected repair estimates 0.025°. Already on the first tick they command different left ankle angles, 0.326 and 0.185 radians.

Open **Calls** and choose `find_mount`. Try 3 uses leg angles to refine an assumed mounting direction once at set-down. Each 20 ms, it applies the stored rotation to gravity and angular velocity before estimating tilt. The robot starts with a 4° pitch error and a 3° roll error in the sensor mounting. The original falls at 1.36 s. Try 3 finishes the 5 s walk at a mean 0.1882 m/s, with 8.63° peak heading drift and 9.80° peak tilt.

## Test results

Each cell shows seeds passed by the frozen program and by the repair selected for that fault and skill. Each row uses public seeds 1000 to 1009. The author selected a separate program for each of the 18 cells. In five cells the selection kept the original. The small set of faults and the public seeds limit what this says about future environments.

| Setting | Walk | Sit and stand | Beak reach |
| --- | --- | --- | --- |
| Worn gears | 0 → 0 | 4 → 4 | 0 → 0 |
| Tilted IMU | 0 → 10 | 0 → 10 | 0 → 10 |
| 6° uphill | 0 → 8 | 0 → 7 | 0 → 0 |
| Ice | 0 → 0 | 10 → 10 | 10 → 10 |
| Weak knee | 0 → 0 | 10 → 10 | 10 → 10 |
| 120 g payload | 0 → 0 | 0 → 10 | 0 → 10 |
| **All 60 conditions** | **0 → 18** | **24 → 51** | **20 → 40** |

A walk seed must pass all four trials. These are 5 s at 0.10, 0.15 and 0.20 m/s and 10 s at 0.20 m/s. The [judge](https://github.com/joeldushouyu/microduck-heuristic-repair-test/blob/ad958ba62356bf3d98886f8129f7e361fb1317e3/src/duck_lab/v2/verifier.py) checks survival, mean speed within 30% and maximum absolute heading drift within 30°. `ground_pick` scores a downward beak reach near the ground, peak head contact force and return to standing. There is no object to grasp. Open **Scorecard** for the thresholds and this browser’s measurements beside the published seed result.

The published decisions, our native run and our Chromium run agreed on **720 of 720 trials**, including every failure. End times also agreed to 1 ms. Floating-point results differed. The largest score gap on the 0–100 scale was 1.3064 points between native and Chromium, 1.3097 between the archive and Chromium and 0.0622 between the archive and native. The largest browser discrepancies came from the 10 s walk with the tilted IMU. Across the 72 trajectories saved for seed 1000 the largest absolute target-angle gap between native and Chromium reached 0.2232 rad. The same judgment can hide appreciable phase drift over a long contact sequence.

- [Per-trial scores and decisions](results.csv) for 6 faults × 10 seeds × (4 walks + sit and stand + beak reach) × 2 controllers.
- [Seed totals](judgments.csv), [aligned trajectory differences](aligned.csv) and [summary](verification.json). For each saved trajectory, `max_q` compares the raw MuJoCo `qpos` entries, a mix of displacements, angles and quaternion components. The other columns compare target angles in radians, gyro in rad/s, projected gravity and supply voltage.
- These runs re-evaluate frozen programs in simulation. They exclude the agent search, deployment on hardware and the project’s separate neural baselines.

## Browser execution

The solver receives all 39 unmodified Pollen Robotics STL files after a click. They total 24.6 MiB. Fetches use fixed GitHub and jsDelivr URLs, byte lengths and SHA-256. **Use local STLs** accepts only the matching files. Local files stay on the device. Only the display simplifies meshes. Python, NumPy, Three.js and MuJoCo come from the site.

The browser runs each controller's original `step(obs, mem)` in a dedicated worker. From the current gravity, gyro, encoder values, previous targets, time and requested speed it returns 15 target angles. A 50 Hz tick includes four MuJoCo solves at 200 Hz. The original BAM actuator model accounts for torque, drag, voltage sag and command delay. Each robot has independent state and delay history. The shared model restores mutable damping and friction before each robot advances.

**Live trace** selects executed lines from the current tick. **Calls** shows instrumented Python entries, nested calls and the four solver boundaries in execution order. **Step line** advances through the Python line events and solver boundaries, including repeated lines. **+5 ms** advances to the next solve. **Tick** completes a pending tick or advances one. The view stays at the last solved pose while the next command is being computed. **Original** exposes either full controller and marks adapted support modules. The monitor excludes Python and NumPy internals and native solver internals. The full batch recorded 137,467 control ticks and 549,868 MuJoCo solves. A fallen robot stays at its last state while its partner continues.

The [build](pack.py) uses the upstream world specifications. It restores full precision where XML export rounds constants, then checks the numeric model arrays against the native builds. The frozen and selected program files are pinned separately in [pins.json](pins.json). A selected controller comes from the recorded `locked_try` in the [v0.1 release](https://github.com/joeldushouyu/microduck-heuristic-repair-test/releases/tag/v0.1). The native test replaces the sandbox transport with a local call to the same policy loader for those verified programs only. The browser adaptation uses the same observation conversion and judge with yield points for monitoring. Never use this helper as a sandbox for untrusted programs.

## Reproduce the comparison

Run these commands from the repository root on a machine with Python 3.12, Node and Chromium. The recorded run used CPython 3.12.15, NumPy 2.6.0 and MuJoCo 4.2.0 on the host. The worker used CPython 3.14.2, NumPy 2.4.6 and MuJoCo 4.2.0 in Chromium 159.0.8154.113. Source files and mesh digests are in [inputs.json](inputs.json). The release archive is 392,083,843 bytes. The setup script checks its SHA-256 and reads only the pinned controllers and exam records.

```sh
work=$(mktemp -d)
tools="$PWD/tools/microduck-repair"
site="$PWD/docs/lab/microduck-repair"
python3.12 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install mujoco==4.2.0 numpy==2.6.0 colorama==0.4.6
npm install --prefix "$work" playwright@1.62.1
export NODE_PATH="$work/node_modules"
"$work/node_modules/.bin/playwright" install chromium
export MICRODUCK_RL_DIR="$work/microduck_rl" DUCK_LAB_ROOT="$work/src"
export PYTHONPATH="$work/src/src:$work/bam" PYTHONDONTWRITEBYTECODE=1
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
nice -n 12 "$py" "$tools/setup_inputs.py" "$work"
nice -n 12 "$py" "$tools/native.py" "$work" "$work/audit/native"
nice -n 12 node "$tools/browser.mjs" "$work/audit/chrome"
nice -n 12 "$py" "$tools/report.py" "$work" "$work/audit/report"
nice -n 12 node "$tools/ui.mjs" "$work/audit/ui"
```

The comparison is in the temporary workspace under `audit/report`. Pass a second path to `report.py` to write elsewhere. For a smaller run append `--env env_02 --job walk --seed 1000` to the native command and `env_02` to the browser command. The full report requires all rows. The browser command skips existing trial files, so use an empty destination for a fresh comparison. Set `CHROME` to a specific Chromium executable to select a different build. The UI test normally serves the original, verified meshes over loopback. Set `LIVE=1` on that command to test the public fetch path.

To verify the browser package independently, prepare a clean directory with only the Python bridge and rerun the model compiler.

```sh
mkdir "$work/build"
cp "$site/bridge.py" "$work/build/"
nice -n 12 "$py" "$tools/pack.py" "$work" "$work/build"
cmp "$site/pin.js" "$work/build/pin.js"
```

The first digest in `pin.js` identifies the uncompressed bundle. Compiler output can depend on the host architecture, Python and MuJoCo build. Check the native model-array comparison and the measurements whenever changing versions.
