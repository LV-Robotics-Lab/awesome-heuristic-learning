# MMPGA · Moving the headphones / 耳机抓放

[Original project by york1to](https://github.com/york1to/mmpga/tree/5ab57a37461845c04f8f3c87f26457f51fcfa64a) · [Author’s video](https://x.com/york1to/status/2138310778579198407) · [MIT notice](../../docs/lab/mmpga/LICENSE)

Open `#mmpga` for way 2 or `?way=1#mmpga` for way 1. Select **Check** in each run and inspect the contact markers. Both land within 6 mm of the requested horizontal position. Only way 2 senses support when the controller checks.

默认 `#mmpga` 执行方案 2。用 `?way=1#mmpga` 打开方案 1，分别点「验支撑」查看触点。两次的水平落点误差都小于 6 毫米，只有方案 2 在规定时刻检测到支撑。

## Why the first attempt fails / 首次尝试为何失败

The [original placement test](https://github.com/york1to/mmpga/blob/5ab57a37461845c04f8f3c87f26457f51fcfa64a/robot_tools.py#L2024-L2029) saves the result of [`stands`](https://github.com/york1to/mmpga/blob/5ab57a37461845c04f8f3c87f26457f51fcfa64a/robot_tools.py#L2070-L2076) after the downward probes. At least one contact must involve the headphones and a body outside the robot, with negative contact distance and an absolute vertical normal component above 0.5. In Chrome, way 1 had none and way 2 had two. The controller then waits 100 ticks (0.2 s) before opening the jaws. Landing later cannot change that saved result.

原程序在下探结束时查找耳机与机器人以外物体的接触，要求接触距离为负且法线竖直分量的绝对值大于 0.5。浏览器中方案 1 有 0 个合格触点，方案 2 有 2 个。程序记录结果，再等待 100 个物理步（0.2 秒）后松手。此后即便落稳也不会改判。

After retreat and tuck, the bottom must be within 30 mm of 0.714 m, the horizontal centre within 80 mm of (−1.14, −0.14) m and the up-axis dot product with the grasp pose at least 0.87. The [outer check](https://github.com/york1to/mmpga/blob/5ab57a37461845c04f8f3c87f26457f51fcfa64a/tries.py#L47-L73) also limits base lean to 0.08 and checks displacement and tipping of other objects. Both routes satisfy these geometric and stability tests.

松手退回后还要求底面距目标高度 0.714 米的误差不超过 30 毫米，中心距目标平面坐标 (−1.14, −0.14) 米不超过 80 毫米，与抓取时竖向轴的点积至少为 0.87。最后检查机身倾斜量不超过 0.08，并按原规则排查周围物体的位移和倾倒。两次都满足这些几何与稳定性条件。

## What runs where / 运行边界

- **Native planning.** The [Python planner](https://github.com/york1to/mmpga/blob/5ab57a37461845c04f8f3c87f26457f51fcfa64a/tries.py#L94-L105) reads exact simulator state. With one worker, these are the first two candidate jobs for `put headphones=-1.14,-.14,.714`. Both use chance 0. Way 1 starts directly. Way 2 asks for the start pose again, adding a brake and hold. [native.py](native.py) executes both jobs in process, including the original grasp search, paths, inverse kinematics and control. It omits the scheduler, process time limit and interprocess transfer. [plans.json](../../docs/lab/mmpga/plans.json) holds 73 and 74 high-level instructions, arm targets, constants and local clearance samples near the paths.
- **Browser execution.** A JavaScript port of the controller for these two fixed plans recomputes path following, wheel steering, joint rates, paired-finger pressure, load compensation, stopping and contact tests at a 2 ms physics timestep. The worker starts from the original model each time, settles it for 250 steps and advances MuJoCo 4.2.0 with all 695 bodies, 1,946 geoms and 31 actuators. Friction and contact carry a single 30 g collision box. The apparent empty space between the fingers and headphone mesh comes from that original collision approximation. Toggle collision shapes to see it. No suction, weld, recorded states, video or per-tick commands drive the run.
- **Scope.** The browser covers this task with its two starting choices. It does not search for another plan, solve new IK, infer poses from RGB, simulate the separate cloth task or reproduce the entire apartment-cleaning session. If the controller leaves the available route corridor it stops. The rendering shows the relevant work area. Headphones, desk, chair and shelves use 21 original display meshes fetched on demand. Other visible props use the model’s primitives, with secondary clutter hidden in close-ups. Changes of camera or rendering mode leave all physics intact.
- **Inspection.** The trace visits executed JS control blocks, with calls collected as the functions run. Selecting an earlier event uses the current run’s in-memory history. A jump to an unreached event computes the intervening physics. The original Python panel links the corresponding algorithm lines for comparison. The Python planner does not run in the browser. The simulation rate is 500 Hz of simulated time. Wall time depends on the device.

原生 Python 从仿真器读取精确状态，离线计算抓取候选、底盘路线和逆运动学。单进程顺序执行前两个候选，共 73 和 74 条高层指令。方案 1 直接开始，方案 2 先重新请求同一开局姿态，增加停车和等待。导出内容包括关节目标和路径附近的净空采样。此处省略上游调度器、进程超时及跨进程传输。

浏览器用 JavaScript 移植的控制器现场重算跟踪、转向、关节限速、夹爪压力、负载补偿和判定。每次从原场景重新开始，先稳定 250 步，再以 2 毫秒步长推进完整物理场景。耳机沿用原作的 30 克单个碰撞盒，靠双指接触摩擦夹持，因此外观网格与手指之间可能留有空隙。「碰撞体」可以看到实际形状。画面聚焦操作区，按需读取耳机和主要家具的原始网格，周围杂物采用原模型几何，近景时隐藏部分遮挡物。显示切换不改变物理。

逐步查看的是浏览器实际执行的控制代码块和调用。回看读取本次运行的内存记录，跳到尚未到达的阶段会先算完中间步骤。原始 Python 行仅供对照。本页只覆盖该任务的两份固定计划，超出已有路线范围就停止。浏览器不做重新规划、逆运动学搜索、RGB 感知或额外的布料模拟。500 Hz 表示仿真步频，实际耗时取决于设备。

## Native and browser comparison / 原生与浏览器对照

Values below come from [native.json](native.json) and [browser.json](browser.json). Counts and timestamps exclude the initial 0.5 s. Position errors are relative to the target at the original placement check. These are two diagnostic cases, with no implied success rate.

| Way / 方案 | Native → Chrome ticks / 步数 | Support tick / 检查步 | XY error / 水平误差 (mm) | Both outcomes / 两端判定 |
|---|---:|---:|---:|---|
| 1 | 26,690 → 26,682 | 22,294 → 22,288 | 5.864 → 5.643 | No support / 未感到支撑 |
| 2 | 26,781 → 26,778 | 22,385 → 22,380 | 5.910 → 5.862 | Pass / 通过 |

At the 149 paired action boundaries including the two end states, jaw contact agreed 149 times. The instantaneous support flag agreed 141 times, including both formal tests. The largest absolute error of any headphone coordinate was 0.313 mm or less. Through release, the corresponding hand-site error stayed below 0.304 mm. During retreat it reached 5.302 mm. The first timing shift occurred while following the second base path. Chrome finished 16 and 6 ms earlier. For 53,460 shared tick indices the maximum absolute coordinate differences were 3.302 mm or less for the headphones and 15.919 mm or less for the hand site. Steering, actuator commands, sleeping contacts and action durations can differ. The JSON reports those differences. The numerical regression thresholds in [compare.mjs](compare.mjs) are separate from the task’s acceptance tests.

剔除初始 0.5 秒后，按动作边界及终态对齐 149 处，手部接触 149 处一致，瞬时支撑 141 处一致，两次正式判定均一致。边界上耳机单坐标误差最大 0.313 毫米以内，手部测量点到松手时不超过 0.304 毫米，回撤中达 5.302 毫米。第二段底盘跟踪开始出现时间偏差，浏览器分别早 16 和 6 毫秒结束。若按两端共有的 53,460 个物理步索引直接对齐，耳机和手部单坐标误差最大分别在 3.302 和 15.919 毫米以内。舵轮、驱动指令、休眠接触与动作时长存在差异。此处仅验证两个案例，不据此估算成功率。

## Reproduce / 复核

Use a clean checkout of the linked revision and a separate output directory. The measured native environment was Python 3.12.15 on Darwin arm64 with MuJoCo 4.2.0, NumPy 2.5.5, SciPy 1.18.1, scikit-image 0.26.0 and Numba 0.68.1. Follow the upstream project for its dependencies. The browser tests use Node.js, Playwright and an installed Chrome (here 159.0.8154.113). Run from the gallery repository root. Set `PLAYWRIGHT` to an absolute module directory if needed.

```sh
export UPSTREAM=/absolute/path/to/mmpga
export OUT="$(mktemp -d)"
export JOBS=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 NUMBA_NUM_THREADS=1
test "$(git -C "$UPSTREAM" rev-parse HEAD)" = 5ab57a37461845c04f8f3c87f26457f51fcfa64a
python -IB tools/mmpga/native.py "$UPSTREAM" "$OUT" --all-steps
python -IB tools/mmpga/robot_pack.py "$UPSTREAM" "$OUT"
cmp "$OUT/plans.json" docs/lab/mmpga/plans.json
cmp "$OUT/assets.js" docs/lab/mmpga/assets.js
python -m http.server 4331 --bind 127.0.0.1 --directory docs
```

In another terminal, set the same `UPSTREAM` and `OUT` values. The first four tests use the verified checkout for upstream requests. The last checks public downloads in a fresh profile without request overrides.

```sh
SITE=http://127.0.0.1:4331
node tools/mmpga/compare.mjs "$SITE" "$UPSTREAM" "$OUT"
node tools/mmpga/screen.mjs "$SITE" "$UPSTREAM" full
node tools/mmpga/screen.mjs "$SITE" "$UPSTREAM" fallback
node tools/mmpga/screen.mjs "$SITE" "$UPSTREAM" corrupt
node tools/mmpga/online.mjs http://mmpga.localhost:4331/
```

[hashes.json](hashes.json) pins native inputs. The local `.f64` files contain independent native samples solely for the numerical comparison. Keep them outside the site. `compare.mjs` intercepts its measurement requests inside Playwright on localhost. The gallery never reads these files or the validation reports to run the simulation. If the plan digest changes, review dependency and planner differences before comparing.

The robot pack indexes the original robot’s 79 STL components. The apartment XML, scene metadata, display meshes and original Python are requested by immutable revision and checked against SHA-256 at use time. No apartment scan, textures, photos or recorded run are packaged. Brand names and package artwork remain with their owners. The controller adaptation and robot mesh pack retain the [original notice](../../docs/lab/mmpga/LICENSE).

以上命令在独立目录复算原生规划并保存仅供本地对照的逐步数据。核对计划与资源摘要后，再开启页面与浏览器测试。页面不会读取验证结果或逐步数据。机器人网格包只含原作 79 个机器人部件。公寓场景、物体网格和上游 Python 均按固定版本按需读取并校验 SHA-256。这里不分发住宅扫描、纹理、照片或原始演示录像。
