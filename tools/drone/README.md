# LSY Drone Racing · 无人机竞速

[Run the race](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=drone&policy=live&seed=250000#kori-locomotion) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&control=drone&policy=live&seed=250000#kori-locomotion) · [Released controller](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/drone/racer.py) · [Study protocol](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/drone/USAGE.md) · [Licenses and model credits](../../docs/lab/drone/NOTICE.md)

The course has four gates. A lap requires five forward crossings in the order **1 → 2 → 3 → 4 → 2**. A gate or pole reveals its true location once the aircraft comes within 70 cm horizontally. The controller remembers the measurement. Both versions follow a clamped cubic spline and use feedback from position, velocity and tilt. **Update** also uses the measured geometry to bend the reference line near the gates and make room around poles. **Fixed** keeps the map-based line throughout the flight.

在种子 **250000** 下，点 **查看 2 号门**，程序会暂停在门位修正处。橙色虚线框是标称门位，实际门心偏离 16.3 厘米。打开 **原始代码**，查看第 170 行如何读取三轴偏移。点 **逐行**，继续看平滑插值、加速度前瞻和姿态指令。切换到固定路线后，飞控仍然使用位置、速度和姿态反馈，目标路线则保持不变。该次飞行在 4.20 秒撞上 2 号门。修正版在 11.52 秒完成第五次穿越。种子 **250087** 保留了修正版未完赛的实例。

## Read the flight

Select **Gate 2** on seed **250000**. At 3.60 s, the Update pilot reads the measured shift of approximately **[+9.0, +12.4, −5.5] cm** on line 170. It weights that shift around the scheduled crossing. The orange dashed square marks the nominal opening. The overhead map shows the pilot’s known geometry, the 70 cm sensing circle, the trajectory so far and a crosshair for the current target. The main 3D scene shows the true physical course throughout.

Switch to Fixed and run the same start. The aircraft hits the frame of gate 2 at 4.20 s. Update clears all five gates in 11.52 s. LSY then takes one more decision to disable the finished aircraft, so the simulation ends at 11.54 s. A red wire box shows the collision shape on impact. If the aircraft hits gate 1, **Gate 2** stops at that earlier termination. Seed **250087** is the one Update failure in the 100-start race panel. The aircraft passes gate 3 and then hits its frame.

Use **Chase**, **Course** or **Close** to change the camera. Drag to orbit, zoom to inspect the airframe, or reset the camera to resume the automatic chase. **Original** follows executed Python source lines. **Calls** preserves both calls to the route planner and each of the ten onboard control and integration pairs per decision. **Explain** describes the units, measurements and branches. A step in the pilot consumes no simulation time. Each integration advances the clock exactly 2 ms.

## Published flights and comparisons

The [published flights](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/drone/flights.csv) include 152 runs of `racer.py`. All 152 matched the native rerun and Chrome on gate counts, every crossing step and the stopping step. All 698 [published crossings](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/drone/crossings.csv) also met the study’s independent geometric check. LSY tests a forward plane crossing inside a 45 cm square and checks contacts separately. The study interpolates the centre at the gate plane and requires each transverse coordinate to be within ±20 cm, matching the physical opening.

| Study starts | Seeds | Policy | Finished | Mean lap on finishes |
|---|---|---|---:|---:|
| Paired | 250000–250019 | Fixed | 3/20 | 11.5533 s |
| Paired | 250000–250019 | Update | 20/20 | 11.5240 s |
| Race | 250000–250099 | Update | 99/100 | 11.5232 s |
| Standard | 701000–701031 | Update | 32/32 | 11.5219 s |

The first 20 Update starts are included in the 100-start race. The separate frozen PPO waypoint experiment reported 3/32 to 26/32 on the standard panel. This viewer runs the racing controller with its own reference line, speed factor of 1.28 and pole corrections.

[Published comparisons](results.csv) and [additional Fixed runs](extra.csv) are separate. The additional Fixed runs finished 14 of 80 remaining race starts and 8 of 32 standard starts. These 112 results were obtained here using identical resets and noise keys across the two policies. The authors supplied no Fixed results on those starts.

原始飞行表中有 152 条竞速飞控记录。前 20 个竞速起点包含在 100 个起点内，不能重复相加。原生复跑和 Chrome 的过门次数、每次过门步数、终止步数均与原表一致。浏览器另补齐了 112 次固定路线对照，结果单独存入 [extra.csv](extra.csv)。此处使用独立的竞速飞控，冻结 PPO 并修正十个航点的试验另见作者说明。

## What runs locally

- The source file is the released 8,953-byte Python program. The browser verifies the file and its adapter by SHA-256 before executing the Pilot class in Pyodide. [bridge.py](../../docs/lab/drone/bridge.py) supplies the used SciPy and LSY interfaces, including a clamped tridiagonal spline solve, analytic derivatives, quaternion conversion, nominal mass and a no-op base initializer. The class computes the current target and the 110 ms acceleration preview from the same observation. Breakpoints suspend the actual Python frames. The validation worker compares the instrumented and plain classes on every observation.
- Native Level 2 resets supply position, orientation, gate and pole geometry, randomized mass, inertia and inverse inertia, plus the post-reset random key. Each start occupies 272 bytes. The browser derives disturbances anew. Neither CSV nor reference trajectories enter the site worker. The 3D renderer sees the whole course, while the Python pilot receives only the masked fields it uses.
- [dynamics.js](../../docs/lab/drone/dynamics.js) specializes the 500 Hz Crazyflow first-principles equations to one cf21B_500. A 50 Hz pilot command is clipped and perturbed once. The onboard Mellinger controller, motor lag, rotor thrust and drag, angular momentum, external forces and explicit Euler updates then run ten times. [contact.js](../../docs/lab/drone/contact.js) checks the oriented box against gate boxes and pole capsules at decision boundaries. LSY disables a vehicle on contact. The viewer retains the final physical pose when LSY moves the disabled body off course.
- The simulator in Chrome is a numerical port. The native baseline uses JAX and MuJoCo MJX. Across **264 flights, 116,239 decisions and 1,162,390 physics steps**, Chrome matched all crossing and terminal steps and both object-visibility masks. The largest absolute position component difference was below **0.0006 mm** on active states. The largest angle-command difference was below 0.00000245 rad and the thrust difference below 0.00000150 N. The reference targets agreed after float32 rounding. Other platforms may differ, especially near contacts.
- CSV columns without a prefix record the native rerun. The `reference_` fields identify the authors’ counts and timing. `max_event_error_m` compares both native gate-frame endpoints with the published crossing file. `chrome_` fields identify browser outcomes and the number of crossings satisfying the tighter check. `jump` is 1 when the gate-2 inspection point was reached. `mask_diffs` counts differing sensor, crossing-count or termination flags. Remaining maxima are absolute component errors against the native 50 Hz records. Disabled sentinel positions are excluded. Angular rates use radians per second.

## Reproduce the checks

Run from the repository root. The first command checks both CSV files, all start fingerprints, source digests and the packed meshes with Python’s standard library.

```sh
python3 tools/drone/summary.py
```

The native run used CPython 3.12.15 on Apple silicon, JAX CPU, [LSY Drone Racing](https://github.com/learnsyslab/lsy_drone_racing/tree/b68b703351f7c964197a1bf8e2d871dc7079674e) and [Crazyflow 0.4.0](https://pypi.org/project/crazyflow/0.4.0/). The requirements target the CPU racing path. Import the LSY checkout directly so the Level 2 configuration stays beside it. The GPU Warp backend and the PPO training extras are unused.

```sh
work=$(mktemp -d)
git clone https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$work/study"
git -C "$work/study" checkout --detach 1eee18e784b768a96a762386da5f245502f4fa72
git clone https://github.com/learnsyslab/lsy_drone_racing.git "$work/lsy"
git -C "$work/lsy" checkout --detach b68b703351f7c964197a1bf8e2d871dc7079674e
python3.12 -m venv "$work/env"
. "$work/env/bin/activate"
python -m pip install -r tools/drone/requirements.txt
export PYTHONPATH="$work/lsy" SCIPY_ARRAY_API=1 JAX_PLATFORMS=cpu JAX_NUM_CPU_DEVICES=1
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export TF_NUM_INTEROP_THREADS=1 TF_NUM_INTRAOP_THREADS=1
export XLA_FLAGS="--xla_cpu_multi_thread_eigen=false --xla_force_host_platform_device_count=1 --xla_cpu_parallel_codegen_split_count=1 intra_op_parallelism_threads=1"
python -B "$work/study/extensions/drone/check.py"
nice -n 12 python -B tools/drone/native.py "$work/study" "$work/original"
```

The native script checks source and Level 2 configuration hashes. It writes reset data, a summary and per-decision arrays into a fresh output directory. The validation worker never receives those arrays. For a short native test pass `--quick` to both native.py and browser.mjs. Use the full native run for a complete comparison.

The browser tests used Chrome 159.0.8154.113, Node 26.15.0, Playwright Core 1.56.1, the site’s Pyodide Python 3.14.2 and NumPy 2.4.6. Start this server in a second terminal from the same repository root.

```sh
python3 tools/drone/serve.py --port 8000
```

In the first terminal, run the numerical, asset and interface checks sequentially.

```sh
npm install --prefix "$work/js" --ignore-scripts playwright-core@1.56.1
export PLAYWRIGHT_CORE="$work/js/node_modules/playwright-core"
nice -n 12 node tools/drone/browser.mjs http://127.0.0.1:8000/ "$work/original" "$work/browser"
nice -n 12 node tools/drone/assets.mjs http://127.0.0.1:8000/docs/
nice -n 12 node tools/drone/ui.mjs http://127.0.0.1:8000/docs/ "$work/views"
```

The browser runner executes both policies directly, compares all trajectories in Node and writes the two resulting tables under the specified output directory. The asset check blocks external requests and verifies that a changed source, adapter or airframe is rejected. The interface check exercises both languages, 11 viewport widths, two policies, four seeds, all three camera modes, pause and reset, a gate inspection, live Python source positions, nested calls, a collision and a completed lap. Add `--guide` to check the experiments-page link too.

Only when rebuilding the packaged data, use the following commands. They write the local site modules and licenses.

```sh
python tools/drone/pack.py "$work/study" "$work/original"
assets=$(python -c 'import crazyflow, pathlib; print(pathlib.Path(crazyflow.__file__).parent/"drones/assets/cf21B")')
python tools/drone/mesh.py "$assets"
```
