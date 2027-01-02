# Can the arm get there without hitting a neighbor?

[Run Eight Arms](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#eight-arms) · [Try Panda 6](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?eaPlan=proposal&eaArm=6&eaTarget=0#eight-arms) · [Inspect the blocked route](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?eaPlan=proposal&eaArm=2&eaTarget=0&eaAt=6&eaMesh=1&eaView=touch#eight-arms) · [Inspect a cuArms contact](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?eaCell=cuarms9&eaPlan=cuarms&eaAt=1196&eaArm=1&eaMesh=1&eaView=touch#eight-arms)

In Cell 0, Panda 6 and Panda 2 can both reach target T0. With Panda 6, the [short planner](https://github.com/robotlearning1234/eight-arms/blob/519ad928d0720bf5acde4689d128479584b2d08e/planner_short/policy.py#L16-L132) finds a clear first path. For Panda 2, the collision meshes of its fifth link and Panda 6’s sixth link overlap by 3.44 mm along the first path. Another approach may work. A robot that can reach the goal still needs a route to get there.

Pick **Solve one** to test an arm from its initial pose. Other arms stay at their starting angles during this experiment. The orange arm shows the current guess. The planner tests position, orientation and clearance, then adjusts seven joint angles. A gold ring marks the current target. If a collision blocks the approach, **Detail** zooms to the failing pose. Switch arms with the same target selected.

## What the agent learned from failures

The [Eight Arms development logs](https://github.com/robotlearning1234/eight-arms/tree/519ad928d0720bf5acde4689d128479584b2d08e/reproduce/authoring) document a specific failure. The first planner checked every 100 ms. Arms could touch between those poses. The next task required 20 checks inside each step. The authors also tightened the hold and speed checks. Later programs aimed for 2 mm clearance and inspected finished plans every millisecond.

The [full planner](https://github.com/robotlearning1234/eight-arms/tree/519ad928d0720bf5acde4689d128479584b2d08e/planner) searches for assignments, routes and timing. Waiting can let one tool pass while another finishes a hold. The short planner shares the task and limits but spends less code coordinating routes. The authors used six concurrent searches with wall-clock budgets. A fresh planning run can choose different routes.

## What runs in this browser

- **Full plan** and **Short plan** start with the authors’ saved 10 Hz joint velocity commands. The browser recomputes motion with the RoboBallet kinematic environment and MuJoCo 3.3.4. It applies the speed and acceleration limits, reserves targets, enforces holds, handles the return home and checks moving intervals for contacts. The parallel search that produced the commands ran offline.
- **Solve one** runs the short planner’s wrist filter, first inverse kinematics attempt and first direct route in this browser. It uses the actual site Jacobian and bounded quadratic solve in MuJoCo. The route test checks intermediate poses every 5 ms. This experiment stops before random retries and multi-arm scheduling.
- **cuArms check** uses the ten supplied time-stamped plans. The browser reorders arms by base position and interpolates their joints every millisecond. MuJoCo tests the RoboBallet collision geometry. The GPU planner and its sphere test ran separately in the original study.

Gold points are available. Blue points are held by an arm. Green points have passed the 500 ms hold, within 25 mm and 15° of the requested pose. A first hit starts a five-step stop request. Velocity limits can keep the tip moving after that request. When every target has an owner, the environment takes over the last part of each arm’s return within 0.25 radians of home. A timeout can include idle time. The scored finish time counts motion, required holds and braking.

**Live trace** follows browser operations and points to the matching original Python lines. **Calls** lists the operations for the current sample, grouping repeated collision queries. **Step line** advances one operation at a time. The pose stays put during calculations that do not move it. The original referee checks a finished trajectory. The browser performs the same hold and collision checks as each interval becomes available. **Original** includes both planners, the environment, the referee and the browser ports.

## Paired results

[Per-plan results and missed targets](results.csv) · [First-route attempts](proposals.csv) · [cuArms paths](reference.csv)

Each row covers one saved plan per method per cell. The finish times below are averages over those plans. They exclude planning, rendering and any idle timeout.

| Cells | Full targets | Full finish | Short targets | Short finish |
| --- | ---: | ---: | ---: | ---: |
| Ten benchmark cells | 400/400 | 8.36 s | 400/400 | 13.43 s |
| Twelve validation cells | 435/484 | 9.80 s | 426/484 | 18.53 s |
| Three four-arm cells | 92/120 | 10.57 s | 92/120 | 13.10 s |

All 50 plans returned home with no detected contact. The [original report](https://github.com/robotlearning1234/eight-arms/blob/519ad928d0720bf5acde4689d128479584b2d08e/README.md) averages eight planning runs per cell and reports **8.29 s and 13.27 s** on the benchmark. The authors used the twelve validation cells to compare versions. Some targets there may be unreachable. [Cell 9004](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?eaCell=cells9004#eight-arms) is one concrete difference. The full plan holds 51 of 52 targets and the short plan holds 48.

Native Python and Chrome 159.0.8154.113 produced matching joint angles, velocities, target ownership and hold counters at all 14,584 sampled boundaries, including the initial states. The browser made 613,618 extra contact checks across moving intervals. It stops with an error if an unexpected endpoint collision requires the environment’s random rollback branch. None of these 50 plans entered that branch.

For **Solve one**, 2,296 arm-target pairs passed the 902 mm wrist filter. Both implementations accepted the same 1,536 first inverse kinematics attempts and 874 direct routes. Across 37,351 trial poses the largest joint difference was 1.10 × 10⁻⁵ rad or less. For accepted paths it stayed below 1.91 × 10⁻⁶ rad. These counts describe first attempts. The full planner can try other seeds and detours.

### Why the collision verdict changes

The Eight Arms authors report that the **cuArms sphere model** accepted all ten paths. The [separate RoboBallet mesh check](https://github.com/robotlearning1234/eight-arms/blob/519ad928d0720bf5acde4689d128479584b2d08e/bench/run.py#L87-L117) is the one reproduced here. Of 138,944 millisecond samples, 2,824 showed contact across 58 distinct 100 ms intervals and eight paths. Cells 1 and 4 had none. The deepest overlap was **13.05 mm at 1.196 s in Cell 9**. Native Python and the browser agreed on which samples had contact. Their maximum distance difference was below 6 × 10⁻¹⁶ m.

The two checks use different approximations of robot geometry. The colored contact marker comes from MuJoCo. Switch on **Meshes** to inspect the collision shapes. Rendered exteriors do not determine either verdict. These results are for simulation.

## Reproduce the checks

The published browser inputs are sufficient to run the page. To compare them with native Python, work in an empty directory. The commands below assume a local checkout of this gallery, Node, Playwright with Chromium or a local Chrome executable, and Python 3.10. Set `CHROME` to a local executable if Playwright does not provide Chromium. The reference run used Python 3.10, NumPy 1.26.4, SciPy 1.12.0 and MuJoCo 3.3.4. The upstream hash lock targets Linux x86-64. The pinned `requirements.in` lists direct versions for other hardware.

```sh
export GALLERY=/absolute/path/to/awesome-heuristic-learning
export DOCS="$GALLERY/docs"
export TOOLS="$GALLERY/tools/eight-arms"
export PYTHONHASHSEED=0 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
export MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 NUMEXPR_NUM_THREADS=1
git clone --no-checkout https://github.com/robotlearning1234/eight-arms.git src
git -C src checkout --detach 519ad928d0720bf5acde4689d128479584b2d08e
python3.10 "$TOOLS/pinned.py" src
python3.10 -m venv .venv
.venv/bin/python -m pip install --require-hashes -r src/requirements.txt
mkdir -p audit generated
.venv/bin/python "$TOOLS/prepare.py" src generated audit
.venv/bin/python "$TOOLS/propose.py" src audit
.venv/bin/python "$TOOLS/reference.py" src generated audit
node "$TOOLS/verify.mjs" audit
node "$TOOLS/ui.mjs" audit
```

`prepare.py` reruns the released referee and samples the environment at the initial pose and after each step. `propose.py` verifies the exact short-planner file, exposes its local solver and calls the first route attempt. `reference.py` uses the original cuArms comparison routine. The browser verifier uses an isolated loopback server to read these private comparison arrays. The public page reads only the model, scene inputs, command arrays, comparison trajectories, source files and navigation metadata. No server executes uploaded code. The verification inputs include the premeasured episode lengths and deepest-contact time for seeking, and the browser recomputes the score at the requested point.

### Rebuild the WebAssembly and data

Set `WASI` to an unpacked [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35). Continue in the same directory. `pinned.py` checks the source trees before compilation.

```sh
git clone --depth 1 --branch 3.3.4 https://github.com/google-deepmind/mujoco.git mj334
git clone --no-checkout https://github.com/danfis/libccd.git ccd
git -C ccd checkout --detach 7931e764a19ef6b21b443376c699bbc9c6d4fba8
.venv/bin/python "$TOOLS/pinned.py" src --wasm
sh "$TOOLS/build.sh"
.venv/bin/python "$TOOLS/visual.py" src generated
export OVERLAY="$PWD/site"
mkdir -p "$OVERLAY/lab"
cp -R "$DOCS/lab/eight-arms" "$OVERLAY/lab/"
export DEMO="$OVERLAY/lab/eight-arms"
cp cell.wasm "$DEMO/engine.bin"
cp generated/* "$DEMO/data/"
node "$TOOLS/verify.mjs" audit
.venv/bin/python "$TOOLS/bundle.py" src "$DEMO" audit reports
node "$TOOLS/ui.mjs" audit
```

The C bridge compiles the original kinematic and collision routines. Model headers use 32-bit sizes for WebAssembly, and model payloads are stored as compressed bases and byte differences. The visual meshes use separate indexed buffers. Comparison angles retain their original float64 precision. The script emits one CSV per comparison in `reports/`. For the full six-worker planning experiments, see the upstream [reproduction instructions](https://github.com/robotlearning1234/eight-arms/blob/519ad928d0720bf5acde4689d128479584b2d08e/REPRODUCE.md).

## Credits and use

[Eight Arms](https://github.com/robotlearning1234/eight-arms/tree/519ad928d0720bf5acde4689d128479584b2d08e) provides the original planners and results. [RoboBallet](https://doi.org/10.1126/scirobotics.ads1204) provides the workcells and robot geometry © 2025 Google LLC under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). **Use the cuArms material and its derivatives only for non-commercial research and evaluation** under the [NVIDIA License](../../docs/lab/eight-arms/data/LICENSE.txt). See the [component notices](../../docs/lab/eight-arms/NOTICE.txt) and [original data credits](../../docs/lab/eight-arms/data/CREDITS.md).
