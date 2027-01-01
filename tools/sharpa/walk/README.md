# Walking on five fingers · Sharpa Wave 01

[Run F3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#sharpa-walk) · [B0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gait=B0#sharpa-walk) · [C0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gait=C0#sharpa-walk) · [A1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gait=A1#sharpa-walk) · [中文](#五指行走)

A single unladen right hand rests on a plane. Its base is free. A program commands 22 finger joints, while the contact solver determines where the hand goes. Try **B0** on the default surface and choose **Path**. Then change to **C0**, preserving the same surface. The [development log](https://github.com/HaoFangHowFun/sharpa_wave_locomotion/blob/9f28473aea67b2cacf35610435ca9c7add3c706b/research_log.md) reports 22.39 cm of peak drift for B0 and 0.77 cm for C0. The latter adds feedback from the orientation and lateral position of the free base. A1 tips over before one second.

The menu includes all 37 saved controllers from [HaoFangHowFun’s experiment](https://github.com/HaoFangHowFun/sharpa_wave_locomotion/tree/9f28473aea67b2cacf35610435ca9c7add3c706b). A and B follow clock-indexed joint targets. C adds steering. D penalizes slip, E selects on two surfaces and F adds five independently phased second harmonics. The author logged 2,145 development episodes, including short searches. [F3](https://github.com/HaoFangHowFun/sharpa_wave_locomotion/blob/9f28473aea67b2cacf35610435ca9c7add3c706b/freeze/nominal/policy.py) is the frozen submission with 26 gait parameters and 2,345 bytes of Python. Changing friction μ leaves the other model settings and the starting pose intact. The controller never receives μ.

## What the scene shows

- Follow the diamond on the floor. It projects the whole hand’s centre of mass onto the ground. The dashed lines mark ±5 cm from its initial lateral position. **Path** fits the full measured trail. Drag to orbit and scroll to zoom.
- Coloured dots show positive normal forces at ground contacts. The short tangents show current slip velocities scaled to 25 ms. The left panel sums normal force in newtons at the distal link of each finger. Tap it for one target per finger, channels 0, 7, 11, 15 and 20. During an offset calculation it displays Δ in radians.
- **To 5 s** starts fresh and computes the first half or stops earlier on a fault. **+10 ms** completes a decision. **Step** suspends an actual expression or physics operation. The Python bridge splits the clock lookup for A/B and records assignments, conditionals, function calls and returns for later versions. **Original** shows the verified source. The additional observation, validation, integration and scoring lines describe the evaluator.
- A 10 s run takes 1,000 controller decisions and 10,000 MuJoCo steps. The [task](https://github.com/HaoFangHowFun/sharpa_wave_locomotion/blob/9f28473aea67b2cacf35610435ca9c7add3c706b/TASK.md#initial-acceptance-criteria) requires at least 10 cm of net +X motion, at least 3 cm in each half, peak lateral displacement ≤5 cm and positive palm clearance at each sample. A warning, invalid number or clock fault stops the run. **Numerical passes still need a separate normal-speed review** to rule out sliding, rolling or launching. Contact loads alone do not prove sustained walking.

## Comparison

[Per-trial measurements](comparison.csv) · [Summary](summary.json) · [Call counts](traces.json) · [Published report](https://github.com/HaoFangHowFun/sharpa_wave_locomotion/blob/9f28473aea67b2cacf35610435ca9c7add3c706b/REPORT.md)

| Comparison | Trials | Passed, left / right | Verdicts in agreement | Largest net distance difference |
|---|---:|---:|---:|---:|
| Published v local Python | 329 | 274 / 274 | 329 | 10.77 mm |
| Published v Chrome | 329 | 274 / 274 | 329 | 17.05 mm |
| Local Python v Chrome including the extra trials | 349 | 294 / 294 | 349 | 9.43 mm |

All three comparisons also agree on when to stop. In Chrome, F3 reached the numerical threshold in 41/41 development conditions and 20/20 extra conditions. Median distances for these groups were 1.227 m and 1.210 m. On [the 0.81 floor](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walkMu=81#sharpa-walk), use **Find dip**. The force sum drops below 0.1 N at 9.58 s in this run. Advance another 10 ms to see support return. The button searches the measured forces in the current trial.

In [eleven published recordings](archive.json), all 10,088 actions could be recomputed on the saved inputs within 2.23 × 10⁻¹⁶ rad per component. None of the eleven arrays reproduced every state and force bit for bit in fresh local simulations. Feeding local observations into the browser policy separately gave 260,998 identical 22-angle vectors out of 330,447, all within the same tolerance. In independent simulations the peak per-finger load difference between Python and Chrome reached 37.49 N on [F7 at 1.17](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gait=F7&walkMu=117#sharpa-walk). Contact-sensitive trajectories can diverge even with the same final verdict. The full Chrome run used the fused engine. A separate [scalar check](scalar.json) covers six trials.

The standard scene is μ = 1.00. Each controller has five comparison settings, including the standard scene. E2, F3, F6 and F7 also have 36 intermediate values each. These give 329 distinct version/surface pairs. The 20 [extra draws](extra.json) were sampled uniformly between 0.80 and 1.20 with the OS random source after F3 was frozen, before running this comparison. They are now public and reproducible. They cover the same range as development, with no new terrain, payload or initial pose. All verdicts here are numerical only.

Distances in the CSV are metres. `x` is net progress, `y` the peak absolute lateral deviation, `dy` the final signed deviation and `clear` the minimum height of the palm collision mesh. Half-way scores are blank for early stops. `steps` counts 1 ms physics steps. `slip` is the author’s load-weighted horizontal contact speed estimate in m/s. `flight` counts the fraction of samples under 0.1 N of total distal support. `browser_anchor_fraction` counts samples with some fingertip carrying over 1 N and slipping below 1 cm/s. Several simultaneous contacts on the same tip share a summed force and the last tangential speed, as in the reference evaluator.

[Native Python](reference.py) imports the pinned evaluator and runs the untouched controller with a fresh Ground and a fresh Policy per trial. [Chrome](browser.mjs) drives a new policy instance and resets MuJoCo to the same stand keyframe, including solver memory. The simulation receives only outputs of its own policy. The harness compares every common sample with native Python. Then a separate controller receives native observations in chronological order to isolate command arithmetic from contact divergence. `matched_*` measures this second pass in radians, with one count per 22-angle vector. `rollout_max_*` covers independent simulations and common times only. No state or action files enter the gallery.

## 五指行走

[运行 F3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#sharpa-walk) · [B0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&gait=B0#sharpa-walk) · [C0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&gait=C0#sharpa-walk) · [A1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&gait=A1#sharpa-walk)

一只空载右手在平面上行走，没有连接机械臂。程序控制 22 个手指关节，掌部位移来自重力与触地反力。在同一地面观察 B0 和 C0 的「轨迹」。作者记录的最大横偏从 22.39 厘米降至 0.77 厘米。切换到 A1，可以观察不到一秒便掌部触地的失败。

- 37 个版本均可选择。A、B 只按时钟查目标角，C 根据基座朝向和横移纠偏。D 的筛选加入滑移惩罚，E 在两种摩擦条件下筛选，F 进一步为五根手指分别加入二次谐波。2,145 局开发记录包含大量短时搜索。定版 F3 有 26 个步态参数，原始 Python 文件共 2,345 字节。
- 菱形是整手质心在地面的投影。两条虚线各距起始中线 5 厘米。彩色圆点显示有正向支撑力的接触位置，短线按 25 毫秒的尺度标出瞬时滑移速度。左侧读数为各指末节的法向力总和，点击可查看每根手指一个目标角或正在计算的角度偏移。摩擦系数 μ 只传给环境。
- 「至 5 秒」重新从标准站姿算到半程，遇到故障会提前停止。「+10 ms」完成一拍决策。「单步」可停在真实执行的语句或仿真操作后。「原始代码」保留完整策略，另列观测、检查、积分和评分步骤方便跟踪。
- 10 秒内需净前进至少 10 厘米，前后半程分别至少 3 厘米。每次采样都要求横偏不超过 5 厘米且掌部离地。仿真警告、非有限数值和计时异常会停止本次运行。**所有通过数仅指仿真数值达标**。判定持续行走还需原速观看完整过程，排除单纯滑行、滚动和弹射。

作者记录、本机 Python 和 Chrome 在 329 组公开对照中逐一同判，274 组达标、55 组失败，停止时刻全部一致。净位移与作者最大相差 10.77 毫米和 17.05 毫米。F3 在 41 组公开条件和另抽的 20 组中都达到了数值门槛，Chrome 净位移中位数分别为 1.227 米和 1.210 米。试试[摩擦系数 0.81](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&walkMu=81#sharpa-walk)，点击「查低支撑」会从当次测量中寻找五指总力低于 0.1 牛的第一拍。本次为 9.58 秒，再推 10 毫秒便恢复支撑。

以作者[十一份已公开记录](archive.json)的观测值重算，10,088 组动作的分量最大误差小于 2.23 × 10⁻¹⁶ 弧度。重新仿真时，十一份记录都存在状态或接触力数值差异。349 组本机观测送入浏览器重算，330,447 组动作中有 260,998 组的 22 个角度完全相同，其余也在上述误差范围内。各自推进物理时，两端净位移最大相差 9.43 毫米，[F7 在摩擦系数 1.17 下](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&gait=F7&walkMu=117#sharpa-walk)的单指瞬时载荷最大相差 37.49 牛。全量核验使用支持融合乘加的 Chrome，另有[六组标量引擎核验](scalar.json)。

公开对照包括标准摩擦 μ = 1.00。每版有五档，E2、F3、F6、F7 再各加 36 档，共 329 组。F3 定版后，本次复测前另用系统随机源在同一区间均匀抽取 20 个值，现已公开。没有改变初始姿态、地形或负重。CSV 的距离单位为米，`x` 是净前进，`y` 是最大绝对横偏，`dy` 是最终有向横移，`clear` 是掌部最低离地高度。中途停止不填半程成绩。`steps` 按 1 毫秒物理步计。`matched_*` 用原生逐拍观测单独核对动作。`rollout_max_*` 只对照各自积分的共同时间段。

## Reproduce · 复现命令

Use Node with `playwright-core` and Chrome. From the gallery root, start `node tools/preview.mjs 4292` in another terminal. The default `smoke` suite has six trials. `core` checks 97 and `all` checks 349. Use a new scratch folder for a different gallery revision.

在图库仓库根目录执行。先安装 Node、`playwright-core` 和 Chrome，另开终端运行 `node tools/preview.mjs 4292`。可把 `all` 改成 `smoke` 做六项检查，或改为 `core` 做 97 项检查。切换源码版本时使用新临时目录。

```sh
work=$(mktemp -d)
git clone --no-checkout https://github.com/HaoFangHowFun/sharpa_wave_locomotion "$work/upstream"
git -C "$work/upstream" checkout --detach 9f28473aea67b2cacf35610435ca9c7add3c706b
python3.12 -m venv "$work/env"
py="$work/env/bin/python"
"$py" -m pip install numpy==1.26.4 mujoco==3.6.0
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
tool=tools/sharpa/walk
"$py" -I -B "$tool/reference.py" "$work/upstream" "$work/run" --suite all
node "$tool/browser.mjs" http://127.0.0.1:4292/ "$work/run"
"$py" -I -B "$tool/summary.py" "$work/run" "$work/result"
# Requires the complete all suite.
"$py" -I -B "$tool/archive.py" "$work/upstream" "$work/run" "$work/result/archive.json"
node "$tool/screen.mjs" http://127.0.0.1:4292/ "$work/shots"
```

The author’s [development environment](https://github.com/HaoFangHowFun/sharpa_wave_locomotion/blob/9f28473aea67b2cacf35610435ca9c7add3c706b/REPORT.md#reproduction) used Python 3.10.20, MuJoCo 3.6.0 and NumPy 1.26.4. The original task template specified Python 3.12 and MuJoCo 3.4.0. We follow the published runs’ 3.6.0 physics. The browser uses Python 3.12.1 and NumPy 1.26.4 via [Pyodide 0.26.4](../../../docs/lab/py312.js) in a dedicated worker. The WebAssembly engine probes fused multiply-add support and falls back to a scalar build. To test the fallback, append `scalar` to the browser command and `--scalar` to the summary command with a separate output directory.

作者实际开发使用 Python 3.10.20、MuJoCo 3.6.0、NumPy 1.26.4，任务模板规定 Python 3.12、MuJoCo 3.4.0。本复测按已发布实验使用 3.6.0 物理引擎。浏览器独立工作线程使用 Python 3.12.1 与相同 NumPy 版本。

An optional build uses the [3.6 compiler and library revisions](../../mj36/README.md) and the existing [Sharpa assets](../README.md). The walking model reuses matching byte ranges of the hand meshes from the lift scene. On reconstruction the worker verifies the full compiled walking model against its SHA-256 before loading any physics state. Use the same upstream directories and compiler to rebuild the binaries.

```sh
"$py" -I -B "$tool/build.py" "$work/upstream" \
  --cc /path/to/wasi-sdk/bin/clang --mujoco /path/to/mujoco --ccd /path/to/libccd
```

[Checksums](sources.json) cover the upstream inputs. Each selected program loads from its pinned public origin, with a SHA-256 and byte-length check before execution. Model attribution and terms are in [Sharpa’s licence](../../../docs/lab/sharpa/LICENSE.txt), the [notice](../../../docs/lab/sharpa/NOTICE.txt) and [Apache 2.0](../../../docs/lab/sharpa/Apache-2.0.txt). See [MuJoCo](../../../docs/lab/vendor/mujoco-LICENSE.txt), [libccd](../../../docs/lab/vendor/mj36/libccd-LICENSE.txt) and [third-party notices](../../../docs/lab/vendor/mj36/LICENSES_THIRD_PARTY.md) for the solver. The hand geometry follows the walking scene. The floor annotations, views, force display and trace instrumentation were added for this gallery.

所选程序按固定提交从公开原址加载，执行前检查 SHA-256 和字节长度。模型沿用 Sharpa 授权及声明，物理引擎许可见上方链接。手部几何来自该行走场景，地面标线、镜头、测力显示与执行跟踪由图库添加。
