# Q4 · Eight flights / Q4 八项飞行

[Fly the slit][slit] · [See first contact][hit] · [Inspect an inverted pass][inverted] · [Rolling circuit](../q4flight/README.md) · [Source][project]

A 92 mm high aircraft pitches upside down to pass through a 94 mm slit. Its center does not have to touch the frame for an edge to hit. In this run the closest surfaces were **0.401 mm apart**, a quarter of a millisecond before the center crossed the gate. Set the height to **93 mm** and the body contacts the lower rail at 2.180 s. The pilot still runs the same plan.

机体高度为 92 毫米，前翻至倒置穿过 94 毫米横缝。机体中心经过门框前约 0.25 毫秒，最近的两个表面相距 **0.401 毫米**。只把门框降到 **93 毫米**，飞控仍按原方案执行，机身在 2.180 秒碰到下沿。

Use the Q4 menu to change flights. **Near gate** and **Mid-turn** integrate to a useful instant. **Narrow** changes the collision geometry and keeps the selected seed. Open the minimum distance to see which two surfaces came closest. The gate view looks along the passage. The inset uses the measured separation vector, so an overlap on screen need not be a contact.

在 Q4 菜单中切换动作，点「门前」或「翻转中」运行到关键时刻。「缩窄」只改碰撞几何，保留种子。点击最小间距查看最近点。门框视角沿通道观察，放大图沿实测距离向量所在平面投影，画面重叠时需核对实际接触记录。

| Flight / 动作 | What to inspect / 观察点 | Time / 时刻 | Perturbed starts / 扰动通过 |
| --- | --- | ---: | ---: |
| [Horizontal slit / 横缝][slit] | [First lift trials / 抬升试算][lift], then pitch 180° | 2.193 s | 1024/1024 |
| [Vertical slot / 竖缝][slot] | Roll 90° and coast / 侧身滑行 | 1.754 s | 1024/1024 |
| [Gate / 穿门][gate] | 362 mm span in a 363 mm opening / 桨盘外宽仅比开口窄 1 毫米 | 1.438 s | 1024/1024 |
| [Inverted / 倒飞][inverted] | Reverse thrust for a 2.5 s pass / 电机反转支撑倒飞 | 2.930 s | 64/64 |
| [Traveling roll / 前进横滚][forward] | Speed through the roll / 翻滚段的前向速度 | 1.825 s | 64/64 |
| [Roll / 原地横滚][roll] | Positive rotation about z / 绕 z 轴正转 | 0.725 s | 64/64 |
| [Front flip / 前空翻][front] | Positive rotation about x / 绕 x 轴正转 | 0.725 s | 64/64 |
| [Backflip / 后空翻][back] | Negative rotation about x / 绕 x 轴反转 | 0.725 s | 64/64 |

All numbers here concern ZHT1235456’s [fixed revision][project] in still air. The policy receives simulator state and knows the fixed geometry. The 3,392 tests vary initial state. They say nothing about a physical drone, camera-only flight, random courses, moving gates, wind or a change in payload.

这里测试的是 ZHT1235456 [固定版本][project]的无风仿真。飞控读取仿真状态并预先知道固定几何。3,392 次测试只改变起始状态，无法据此推断实机、仅相机输入、随机赛道、移动门框、风或变载荷下的表现。

## From a target pose to four thrusts / 从姿态到四路推力

1. **Preflight.** Open **Explain → Preflight trials**. The author’s internal aircraft model tests an approach using measured misses. The two slit plans cache their seven or eight trials. A regular turn fits two pulse gains over four trials. Inverted flight fits entry and recovery separately. The 363 mm gate also tunes entry speed with four trials.
2. **State feedback.** Pick [the start of lift][lift]. On the first lift tick, the horizontal slit code tests up to twelve lift values from a copy of the current state. Open **Calls** to inspect the actual trials. A local miss below 0.005 mm stops this search. The physical clock advances only when the real step runs.
3. **Pilot.** The scheduler calls a stage every millisecond. In this coordinate system y points up, z forward and x sideways. The attitude loop compares the measured and target quaternions, accounts for measured body rates and applies torque corrections. The mixer returns four signed thrust requests in newtons. A 13 ms motor lag makes the instantaneous thrust differ from the command.
4. **Plant.** MuJoCo 4.2.0 advances a 0.64 kg free body with four 0.25 ms RK4 substeps per call. In **Calls**, select each `mj_step` and compare the pose and motor readout. A complete tick shows mean force over four substeps. The active line during playback shows a decision or new minimum in the displayed tick. Step mode visits every exposed operation in execution order.

起飞前点「讲解 → 起飞前试算」，可查看原程序用内部模型测出的偏差与每轮修正。横缝、竖缝分别缓存七次、八次试算的结果。一般翻转用四次试算确定两段脉冲，倒飞进出分开拟合，363 毫米门框另做四次进门速度试算。[横缝抬升第一拍][lift]还按当下实测状态试调至多 12 次，局部误差小于 0.005 毫米即可停止。点「调用」可查实际次数。试算期间正式飞行时钟不动。

本例 y 向上，z 向前，x 横向。每毫秒调度当前阶段，姿态环比较实测和目标四元数，结合机体角速度校正力矩，混控器分配四路推力。电机时间常数为 13 毫秒，实际推力会滞后。MuJoCo 4.2.0 对 0.64 千克自由机体每拍执行四个 0.25 毫秒的 RK4 子步。点选四次 `mj_step` 可逐一比较位姿与实际施力，整拍结束后显示四个子步的均值。连续播放显示画面对应拍的决策或新最小值，单步则按真实执行顺序停顿。

## Acceptance / 通过条件

[The evaluator][judge] requires zero contacts, positive floor clearance, one inversion, quaternion norm error below 10⁻¹⁰ and rotor forces within 0–6.8 N. The inverted maneuver permits negative thrust down to −6.8 N. The target rotation is +360° except for the −360° backflip. The absolute error must stay below 0.1° nominally or 5° for a perturbed start. Terminal attitude error must be below 0.5°, position error below 0.1 mm nominally or 2 mm after perturbation, speed below 8 mm/s and angular speed below 2°/s.

[Seeded starts][noise] perturb each coordinate by at most 12 mm, each velocity component by 0.05 m/s, each angular rate by 0.12 rad/s and orientation by up to 3° about a random axis. The [inverted pass][inverted] must travel over 1 m with less than 18° of tilt from inverted. The [traveling roll][forward] must cover over 2 m with minimum forward speed over 3 m/s during the roll. The nominal roll measured 2.467 m and 3.833 m/s.

[原评测][judge]要求零接触、正离地间距、一次翻转、四元数模长误差小于 10⁻¹⁰，单桨推力在 0 至 6.8 牛间，倒飞可降到 −6.8 牛。后空翻目标为 −360°，其余为 +360°，总角度误差标称小于 0.1°、扰动小于 5°。终点姿态误差小于 0.5°，位置误差标称小于 0.1 毫米、扰动小于 2 毫米，速度小于 8 毫米/秒，角速度小于 2°/秒。

[扰动开局][noise]中每个轴的位置、速度、角速度最多分别变化 12 毫米、0.05 米/秒、0.12 弧度/秒，另绕随机轴最多旋转 3°。倒飞段须移动超过 1 米且偏离倒置小于 18°。前进横滚段要求前进超过 2 米且全程前向速度大于 3 米/秒，标称实测 2.467 米和 3.833 米/秒。

Each single gate also needs a clear swept path, target angle error below 0.5° and both sampled clearance and conservative swept clearance over 0.2 mm. The two measurements can differ. For the horizontal slit the nominal sampled gaps were 0.4041, 0.4012 and 0.4005 mm at integration intervals of 0.5, 0.25 and 0.125 ms. The 0.25 ms interval is the published default. The rolling circuit has its own geometry, plan and thresholds.

每个单门实验还需通过扫掠检验，目标角误差小于 0.5°，采样间距和保守扫掠净空都须大于 0.2 毫米。两种测量可以不同。标称横缝在积分间隔为 0.5、0.25、0.125 毫秒时，采样间距分别为 0.4041、0.4012、0.4005 毫米，原测试默认 0.25 毫秒。环线另有自己的几何、飞行计划和通过条件。

| Opening / 开口 | Sampled / 采样 mm | Swept / 扫掠 mm | Smallest among starts / 扰动最小 mm | First contact after narrowing / 收窄后首次接触 |
| --- | ---: | ---: | ---: | --- |
| Horizontal / 横缝 94 mm | 0.4012 | 0.3524 | [0.3975 · #905][slit905] | [93 mm · 2180 ms][hit] |
| Vertical / 竖缝 94 mm | 0.2928 | 0.2795 | [0.2710 · #628][slot628] | [93 mm · 1753.75 ms][slot93] |
| Gate / 穿门 363 mm | 0.5000 | 0.4990 | [0.3928 · #817][gate817] | [361 mm · 1329.25 ms][gate361] |

The narrowed cases change only the aperture for the nominal start. The wider gate shrinks to 361 mm because 362 mm would be exactly tangent. The original test requires penetration. In the standard gate the closest sample occurs about 53 ms after the center crosses. For the vertical slot it occurs about 31 ms before crossing.

收窄对照保持标称开局，只改开口。较宽门框缩窄到 361 毫米，避开 362 毫米恰好相切的边界，原评测要求实际穿透。普通门框的最近采样约在机体中心过门 53 毫秒后，竖缝约在中心过门 31 毫秒前。

## Independent checks / 独立核对

Compare the [author’s report][author] with [all paired starts](pairs.csv), [nominal, contact and integration checks](results.json), [seek and step checks](viewer.json) and [browser interactions](ui.json). The author supplies nominal measurements and summaries. The per-seed rows are fresh measurements from the native MuJoCo binding, headless Chrome and the official npm WASM package in Node. The three builds use the same pinned flight and scoring code.

[作者报告][author]提供标称值与扰动汇总。[逐种子数据](pairs.csv)来自原生 MuJoCo、无头 Chrome 与 Node 中的官方 npm WASM 复测。三端使用同一版本的飞行与评测代码。另见[标称、碰撞与积分核对](results.json)、[跳转和分步核对](viewer.json)、[浏览器交互核对](ui.json)。

- **Can we trust the trace?** Chrome ran each nominal flight twice in separate physics instances. The plain simulator and the viewer with line stops produced equal values for all 858,026 samples across 26 channels. The comparison covered 32,993 control ticks, 131,972 integration steps and 6,765,706 stops. Each tick also checked the dispatch, four thrust requests and four sets of applied forces.
- **How close are the engines?** The eight nominal frame buffers had identical digests in native MuJoCo and Node WASM. In Chrome 544,705 scalar values differed from native. The largest discrepancies occurred on the stationary roll, reaching 8.23 µm on one coordinate, 0.00138° in the accumulated turn and 0.000195 N in mean motor force. Across the perturbed starts, the maximum difference in the sampled gate minimum was below 1.87 × 10⁻¹¹ mm. All three builds agreed on every pass and collision.
- **What did the page show?** A separate browser test fetched source over HTTPS, stepped through all four integrator calls in a tick and checked 40 playback states, including rewinding from contact. It checked seven widths from 320 to 1,440 pixels across three views. A failed source digest blocked execution.

Chrome 在两个独立物理实例中逐拍核对八次标称飞行。直接执行与逐行停顿所得 26 通道共 858,026 个标量完全相同。共核对 32,993 个控制拍、131,972 个积分子步、6,765,706 次停顿，并在每拍核对阶段调用、四路指令和四次实际施力。

原生与 Node WASM 的八组标称帧摘要完全一致。Chrome 与原生有 544,705 个标量不同，最大差异出现在原地横滚。单坐标差异约 8.23 微米，累计转角差异约 0.00138°，电机平均推力差异约 0.000195 牛。扰动开局下，采样最小门框间距的差异低于 1.87 × 10⁻¹¹ 毫米。三端通过和碰撞判断一致。

另一项浏览器测试通过 HTTPS 取得源码，逐个查看同一拍中的四次积分，核对 40 个播放状态，包括从碰撞处倒退再前进。另在三个视图核对 320 至 1,440 像素之间的七档宽度。摘要不符时页面阻止执行。

**Does seeking change the result?** We ran all 3,392 starts again using the interactive worker’s seek and step functions. Each final score and its underlying measurements matched the independent Chrome run exactly. We checked the closest pair of surfaces in all 3,072 gate runs and repeated 424 partial flights after a rewind. In 1,019 of the 1,024 slit starts, the first lift trial was already within tolerance. Try [seed 389](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slit&q4At=1561&q4Seed=389#q4flight) to inspect 2 trials on one tick.

**跳转会改变结果吗？** 使用网页的跳转和单步函数重跑 3,392 组开局，各项末端测量与判定和独立 Chrome 运行完全一致。另核对了 3,072 次过门的最近表面对，并倒退重算 424 个中间状态。1,024 组横缝开局中，1,019 组只需试算一次就达标。用[种子 389](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slit&q4At=1561&q4Seed=389#q4flight) 可以在同一拍查看 2 次试算。

## Reproduce / 本地复测

Follow the [Q4 setup](../q4flight/README.md#reproduce--本地复测) through the native build command `sh "$T/compile.sh"`. Leave the preview at port 4306 running in another terminal. From the same scratch directory run these checks sequentially. Keep the exact revision of `reports/mujoco.json`. The comparison script verifies its digest separately.

按[环线的准备步骤](../q4flight/README.md#reproduce--本地复测)执行到 `sh "$T/compile.sh"` 原生编译命令，在另一终端保留 4306 端口的预览。继续在同一临时目录逐项执行。比对脚本会单独核验 `reports/mujoco.json` 的摘要。

```sh
cp -R "$ROOT/tools/q4-acro" tools/
A=tools/q4-acro
URL=http://127.0.0.1:4306/
mkdir -p acro
nice -n 12 node "$A/native.mjs" source state/native-acro.json native --nominal
nice -n 12 node "$A/native.mjs" source state/wasm-acro.json wasm --nominal
nice -n 12 node "$A/check.mjs" "$URL" state/chrome-acro.json --nominal
nice -n 12 node "$A/compare.mjs" source state/native-acro.json state/chrome-acro.json acro state/wasm-acro.json
nice -n 12 node "$A/check.mjs" "$URL" acro/viewer.json --viewer state/chrome-acro.json
nice -n 12 node "$A/ui.mjs" "$URL" acro/ui.json
```

`--nominal` saves the eight 26-channel frame buffers locally for comparison. Each includes both endpoints. No flight data feeds the page. HTTPS is the default. For an offline test set `Q4_CHECKOUT="$WORK/source"` in the test shell. The same 14 SHA-256 checks apply. No redistribution grant for the upstream code was found at this revision. The [source notices](../q4flight/README.md#source-and-terms--来源与许可) also cover this view.

`--nominal` 在临时目录保存八项标称飞行的 26 通道数据，包含起点与终点。页面运行不读取这些记录。浏览器验证默认通过 HTTPS 取源码，也可在测试终端设置 `Q4_CHECKOUT="$WORK/source"` 从本地取固定版本。两种方式均核验 14 个文件的 SHA-256。该版本未见程序再分发授权，沿用[环线的来源与许可说明](../q4flight/README.md#source-and-terms--来源与许可)。

[project]: https://github.com/ZHT1235456/heuristic-quadcopter/tree/78d38702f68c53f734c1dc8f324e39b186f12b88
[judge]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/tests/verify-mujoco.mjs#L21-L42
[noise]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/tests/audit.mjs#L67-L78
[author]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/reports/mujoco.json
[slit]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slit&q4At=2193&q4Cam=slot#q4flight
[slot]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slot&q4At=1754&q4Cam=slot#q4flight
[gate]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=gate&q4At=1438&q4Cam=slot#q4flight
[slit905]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slit&q4At=2193&q4Seed=905#q4flight
[slot628]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slot&q4At=1754&q4Seed=628#q4flight
[gate817]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=gate&q4At=1440&q4Seed=817#q4flight
[lift]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slit&q4At=1561#q4flight
[hit]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slit-tight&q4At=5313&q4Cam=slot#q4flight
[slot93]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=slot-tight&q4At=4670&q4Cam=slot#q4flight
[gate361]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=gate-tight&q4At=3580&q4Cam=slot#q4flight
[inverted]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=inverted&q4At=2930#q4flight
[forward]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=forwardRoll&q4At=1825#q4flight
[roll]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=roll&q4At=725#q4flight
[front]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=front&q4At=725#q4flight
[back]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?q4Mode=back&q4At=725#q4flight
