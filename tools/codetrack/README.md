# CodeTrack · a G1 dance with planted feet

[Run the simulation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#codetrack) or [stop at the first side push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?condition=push&trial=44#codetrack). Choose **Unitree G1 → CodeTrack dance**, then a test condition and one of the five published seeds. **First push** stops when the external force is applied at 0.400 s. **Step line** advances the integrator to 0.401 s. In other tests, **Balance at 0.5 s** pauses after the controller computes the corrections.

[Quang Huy Dao’s CodeTrack](https://github.com/Huy-Quang-Dao/codeTrack/tree/d8d49ca71bb942029c98166ef3deeb31d15816c5) tracks 18.6 seconds of one dance. The reference is adjusted to keep both feet planted, including during two short foot lifts. The gains were selected in simulation for this clip. The author credits [Jiayi Weng’s Heuristic Learning](https://trinkle23897.github.io/learning-beyond-gradients/).

**The lab runs a simulation.** In the [author’s comparison video](https://github.com/Huy-Quang-Dao/codeTrack/blob/d8d49ca71bb942029c98166ef3deeb31d15816c5/media/sim_vs_real.mp4), the physical G1 is on the right. The author [reports two completed hardware trials](https://github.com/Huy-Quang-Dao/codeTrack/blob/d8d49ca71bb942029c98166ef3deeb31d15816c5/results/README.md), with joint errors of 7.44° and 7.39° and a peak tilt of 18.1° in both. On hardware a separate trained policy handles standing before and after tracking. That policy and the hardware logs are absent from this evaluation. The simulator starts directly in the first pose. The earlier full-sequence test with a 1 ms deadline had a different protocol and result.

## What runs in the browser

The site implements the [published fixed-foot method](https://github.com/Huy-Quang-Dao/codeTrack/blob/d8d49ca71bb942029c98166ef3deeb31d15816c5/docs/METHOD.md) independently in JavaScript. It uses the original 64 coefficients, 29 motor limits and PD tables, the same [Unitree G1 model](https://github.com/unitreerobotics/unitree_mujoco/tree/1eb6642e3f3fdfb7fb13a9794fd6a2dd93ea0e7d/unitree_robots/g1) and MuJoCo 4.2.0 WebAssembly. The shared [G1 model loader](../g1recover/README.md) reconstructs the 36 meshes and checks convex face indexing. The browser implements only the parameter branch used for this dance. It rejects unexpected parameters or input digests.

1. **Reference.** The browser separately requests the [retargeted G1 dance](https://huggingface.co/datasets/lvhaidong/LAFAN1_Retargeting_Dataset/blob/ce1572906efe6157840e8474d5a0d7aa87481e74/g1/dance1_subject3.csv) named in [the upstream setup script](https://github.com/Huy-Quang-Dao/codeTrack/blob/d8d49ca71bb942029c98166ef3deeb31d15816c5/setup.sh). It checks 1,349,707 bytes and the SHA-256 digest in [pins.json](pins.json). The 8.2–26.8 s segment is resampled from 30 Hz to 200 Hz. Inverse kinematics plants both feet and centres the mass. Smoothing, inverse dynamics and contact force allocation produce the reference in memory. It is rebuilt from the input on load.
2. **Sensors and feedback.** Every 5 ms the controller receives 29 joint angles, 29 angular rates, the IMU quaternion and three gyro rates. It estimates pelvis velocity from two foot-contact hypotheses. A damped six-joint solve per leg adjusts heading, and feedback corrects the hips and ankles. The release’s fixed-foot branch uses sample time and a 30 ms reference lookahead. The controller never reads ground contacts or simulated base translation.
3. **Command and physics.** Each update queues 29 positions, 29 stiffnesses, 29 damping gains and 29 feedforward torques. Even the nominal command has a 1 ms initial delay. The active command drives clamped PD plus feedforward torque every millisecond. The simulator advances a free-floating body. The displayed pose comes from that state, and the orange markers come from collision checks at that same pose.
4. **Score.** A pass requires reaching the last sample without a stop. The 3,721st sample is scored without taking another physics step. The joint RMSE compares true simulated angles with all 29 joints in the original resampled clip. It includes the intentional change to plant the feet. The evaluator also measures the largest true pelvis tilt at the control samples.

The left ankle readings show the sensed pitch **q**, latest issued target **cmd** and applied torque **τ**. They update at distinct operations. A pending command may differ from the one producing the current torque. **Calls** shows real function entries for the selected control cycle, including both leg solves and five torque/physics pairs. **Explain** describes the condensed statements. **Original** offers the corresponding sections of the published C++ and the currently running JavaScript. Select a single file to read it without automatic file changes.

## Fourteen conditions

Each condition runs seeds 42–46. All start in the same first pose. In the six deterministic conditions the five seeds give identical inputs. The other eight vary environmental or sensor parameters.

| URL value for `condition` | Perturbation |
| --- | --- |
| `nominal` | Original model with no additional disturbance |
| `delay10`, `delay20` | Add 10 or 20 ms to command delivery |
| `heavy` | Scale each link’s mass and inertia by 1.05 |
| `slippery` | Set sliding friction to 0.55 |
| `push` | Add 100 N along world +Y at the pelvis for 100 ms every 3 s, starting at 0.4 s |
| `noise` | Add joint, IMU and gyro noise at each sensor update |
| `friction` | Draw the sliding friction uniformly from 0.3 to 1.2 |
| `com` | Shift the torso’s local centre of mass by up to 25, 50 and 50 mm |
| `encoder` | Independent joint offsets within ±0.01 rad |
| `heading` | Heading drift with a standard deviation of 0.519°/s |
| `noise_delay20` | Sensor noise with 20 ms extra delay |
| `random` | Vary friction, torso centre of mass, noise, delay, encoder offsets and drift |
| `all` | Combine noise, 20 ms extra delay, higher mass, low friction and side pushes |

[draws.py](draws.py) regenerates the small NumPy input table. In the original evaluator the delay dictionary draws an integer even when the selected condition uses its default. That draw affects some later perturbations. Sensor noise comes from a separate MT19937 stream.

## Validation

The [per-trial results](trials.csv) and [numerical checks](report.json) separate the three execution paths. The author’s [published CSV](https://github.com/Huy-Quang-Dao/codeTrack/blob/d8d49ca71bb942029c98166ef3deeb31d15816c5/results/sim_gate_dance1_subject3.csv) provides the comparison at two decimal places for joint RMSE and one for maximum tilt.

| Execution | Completed | Joint RMSE matches | Peak tilt matches |
| --- | ---: | ---: | ---: |
| Unmodified C++ evaluator, Apple Clang | 70/70 | 51/70 | 60/70 |
| JavaScript and MuJoCo WASM in Node | 70/70 | 70/70 | 70/70 |
| JavaScript and MuJoCo WASM in Chrome | 70/70 | 70/70 | 70/70 |

**Noise order matters.** The [IMU constructor](https://github.com/Huy-Quang-Dao/codeTrack/blob/d8d49ca71bb942029c98166ef3deeb31d15816c5/sim/native.cpp#L47-L50) draws three random numbers in separate C++ arguments. Their evaluation order can vary by compiler. The unmodified native simulation matched both metrics on all 50 trials without sensor noise. Across the remaining 20, maximum differences at printed precision were 0.16° RMSE and 0.2° tilt. A second diagnostic changing only the draw order to Z, Y, X matched both metrics on all 20. The JavaScript evaluator uses this explicit order. This identifies an order consistent with the published results, without establishing the original compiler or byte-identical rollouts.

- **Reference.** Against the original Python output, 472,516 of 472,567 values were identical in Node. The other 51 were in the joint-velocity columns with maximum absolute error 1.01 × 10⁻¹⁰ rad/s or less. Every feedforward torque in the reference matched exactly.
- **Identical observations.** [paired.mjs](paired.mjs) streams each Node run’s perturbed observations and commanded values to [compare.cpp](compare.cpp). The locally compiled original C++ law carries its own state and uses the original Python reference. Across 260,470 commands and 30,214,520 scalar comparisons the maximum absolute errors were 3.10 × 10⁻¹² rad for positions, 5.69 × 10⁻¹⁴ for stiffness, 1.78 × 10⁻¹⁵ for damping and 9.01 × 10⁻¹⁰ N·m for feedforward. Both implementations also passed the eight first-command and stop checks.
- **Independent closed loops.** Chrome and Node each simulated all 1,302,000 physics steps. The largest differences in their unrounded episode metrics were below 6.7 × 10⁻¹³° for joint RMSE and 3.9 × 10⁻¹¹° for peak tilt. Chrome traversed 5,469,240 trace events. This compares the browser’s physical outcomes and operation counts. The full scalar command comparison used Node.
- **Page.** [ui.mjs](ui.mjs) tests rejection of a correct-length clip with the wrong digest, retry, step timing, pause, reset, source digests, source highlights, nested calls, both checkpoints, English and Chinese, layout from 320 to 1440 px and switching between G1 skills.

## Reproduce locally

The reported environment was Apple Silicon, Apple Clang 21, Eigen 3.4.0, Python 3.12.15, NumPy 2.3.5, MuJoCo 4.2.0, Node 26.15.0 and Chrome 159.0.8154.113. Use a private directory outside this repository for the original code, robot, motion, reference and native builds. The [original setup](https://github.com/Huy-Quang-Dao/codeTrack/blob/d8d49ca71bb942029c98166ef3deeb31d15816c5/setup.sh) provides pinned model and clip names. These commands avoid fetching the upstream video files.

```sh
export CT="$(mktemp -d)/codeTrack"
export EIGEN=/usr/include/eigen3
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
git clone --filter=blob:none --no-checkout https://github.com/Huy-Quang-Dao/codeTrack "$CT"
git -C "$CT" sparse-checkout set config include sim tests tools results
git -C "$CT" checkout d8d49ca71bb942029c98166ef3deeb31d15816c5
mkdir -p "$CT/external" "$CT/data/lafan1_g1"
git clone --filter=blob:none --no-checkout https://github.com/unitreerobotics/unitree_mujoco "$CT/external/unitree_mujoco"
git -C "$CT/external/unitree_mujoco" sparse-checkout set unitree_robots/g1
git -C "$CT/external/unitree_mujoco" checkout 1eb6642e3f3fdfb7fb13a9794fd6a2dd93ea0e7d
curl -fL --retry 3 -o "$CT/data/lafan1_g1/dance1_subject3.csv" https://huggingface.co/datasets/lvhaidong/LAFAN1_Retargeting_Dataset/resolve/ce1572906efe6157840e8474d5a0d7aa87481e74/g1/dance1_subject3.csv
nice -n 12 python3 -B tools/codetrack/native.py "$CT" "$EIGEN" --axis-order
nice -n 12 node tools/codetrack/paired.mjs "$CT"
```

Run `node tools/preview.mjs 4304` in another terminal. With Playwright available to Node and Chrome installed, run these commands in the original terminal.

```sh
HP_BROWSER=chrome nice -n 12 node tools/codetrack/browser.mjs "$CT" http://127.0.0.1:4304/
HP_BROWSER=chrome nice -n 12 node tools/codetrack/ui.mjs http://127.0.0.1:4304/
nice -n 12 python3 -B tools/codetrack/report.py "$CT"
```

The final two summary files are written under `$CT` by default. `--axis-order` builds an additional private diagnostic in the external checkout. Omitting that option leaves the unmodified native sweep and original-law comparison intact. `--pilot` on the Node or Chrome command runs just nominal 42, random 43 and all 45 and writes separate files.

## Motion and code availability

The motion is from [Ubisoft La Forge’s LAFAN1](https://github.com/ubisoft/ubisoft-laforge-animation-dataset), introduced by Harvey et al., *Robust Motion In-Betweening* (2020), and provided as the [G1 retargeting by lvhaidong](https://huggingface.co/datasets/lvhaidong/LAFAN1_Retargeting_Dataset). The dataset specifies [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/). Use the clip for noncommercial evaluation and keep the derived motion private. This site ships no clip, adapted reference, recorded rollouts, upstream CodeTrack source or compiled controller. Public files needed at runtime are fetched directly from their pinned upstream URLs with size and digest checks. The browser parses numeric tables and displays requested text. Downloaded code does not execute.

## 中文说明

浏览器用独立编写的 JavaScript 和 MuJoCo 4.2.0 复现双脚固定的 18.6 秒舞蹈。选择「宇树 G1 → CodeTrack 舞蹈」后，可切换 14 个工况和 42 至 46 号种子。动作从 LAFAN1 的 G1 重定向数据集单独下载，核对长度和摘要后在浏览器内计算参考。本站不提供原始或处理后的动作文件。

左踝面板中的 q、cmd、τ 分别表示已测角度、最新发出目标、实际施加的力矩。「首次侧推」停在 0.400 秒施力时刻，单步后物理时间推进到 0.401 秒。右侧调用记录来自实际运行的 JavaScript。「原始代码」既可查作者的 C++ 对应段落，也能跟随浏览器执行文件。

原版 C++、Node 和 Chrome 各自完成 70/70 局。Chrome 的两项指标按作者公布精度全部对齐。未改动的本机 C++ 在 20 个含噪声工况中受求值顺序影响，单独指定旋转轴采样顺序后两项指标全部对齐。完整命令逐项对照使用 Node 和原版 C++，共 260,470 条。真机完成两次来自作者报告，舞蹈前后由另外训练的站立策略接管。仿真直接从舞蹈首帧开始。
