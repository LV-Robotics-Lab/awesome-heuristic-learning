# G1 snowboard · G1 单板滑雪

[Open the experiment · 运行实验](../../docs/index.html#g1-snowboard) · [kk-wjl’s source](https://github.com/kk-wjl/g1-snowboard/tree/6eee3bf96bb6d6d53bae92a89a0b18e22588d968) · [Author’s post](https://x.com/kfortuan/status/2138171275092590655) · [18 paired runs · 配对结果](results.json)

## Try a landing

Start with **Double frontflip**. On the 40° course the board turns almost 760° before landing. Change to **38° fixed** and watch the same controller hit the snow. Then try **38° linear** at the same speed. The latter gets the true slope once at setup. It adjusts how much each knee extends and delays the opening of the tuck. During the run, all controllers read only time, joint angles and angular velocities.

The menu includes ten configurations on a 34.992° landing and four on a 40° landing. Nominal speed is 16 m/s. The slope button changes angle, speed and sliding friction on either or both surfaces. Linear and nearest calibration are available for the four steep profiles between 38° and 40°. Those settings are supplied by the experimenter.

Select a joint to see measured angle → target and requested torque before motor limits. Orange denotes a request outside the motor range. A torque can be pending while a function is returning a new target. The course view draws the path of the board center up to the selected stop. Open the final verdict for heading, grip time, contact, ride-out distance and the separate long-exit test. Rewinding shows only executed stops. A new run resets the simulation.

## 观察落地

选 **双前空翻**，先在标准 40° 坡运行，再试 **38° 固定** 和 **38° 插值**。后两局初速度相同。插值版在出发前接收一次真实坡度，调整双膝伸展差和展开时刻。控制器在运动中只读时间、关节角和角速度。程序没有从画面或接触力估算坡度。

动作菜单包含 34.992° 坡的十个配置和 40° 坡的四个配置。初速度默认为 16 米/秒。点角度按钮可改坡度、初速度和起跳台或着陆坡面的滑动摩擦倍率。四种陡坡动作在 38° 到 40° 范围允许线性插值或最近邻标定。

选择任一关节可看实测角、目标角和限幅前的请求力矩。橙色表示请求超出电机范围。目标角刚算好时，力矩可能还在等待计算。全景轨迹只画到当前停点，点终局判定可查朝向、抓板时长、接触力和滑出距离。回看只用本局已算出的数据，重跑会重新执行物理和控制。

## Results · 复现范围

The native and browser runs agree on the verdict and every failed check in 18 paired trials. The 14 nominal rows also passed the author’s native checker and browser comparison. These settings test specific launches. The authors report 16/48 fixed versus 34/48 calibrated in their separate holdout at 16 m/s, and 10/48 versus 17/48 with speed offsets. Those [holdout results](https://github.com/kk-wjl/g1-snowboard/blob/6eee3bf96bb6d6d53bae92a89a0b18e22588d968/README.md#L56-L61) are outside this rerun.

| Configuration · 配置 | Native · 原生 | Browser · 浏览器 | What changed · 观察 |
|---|---|---|---|
| Nominal · 标准 | 14/14 | 14/14 | Four steep long exits · 四个陡坡配置均通过额外的长距离稳定性检查 |
| Double front · 双前翻 38° fixed | Fail | Fail | 2.502 s landing, −702.29° flip · 着陆时翻转不足 |
| Double front · 双前翻 38° linear | Pass | Pass | 2.516 s landing, −748.72° flip, 39.05 m ride-out |
| Double back · 双后翻 39.5° nearest | Fail | Fail | 663.55° at landing · 翻转不足 |
| 360° + Mute · 抓板 16.16 m/s | Pass | Pass | Launch friction ×1.1 · 起跳台摩擦倍率 1.1，左手接触 0.422 s |

**Crash divergence.** At 38° fixed the two runs match closely through the first landing contact. Both fail heading, body, stance and flip. Afterward the native and browser results differ in final heading (−91.28° and −128.01°), peak body contact force (7,953.4 and 12,713.2 N) and horizontal ride-out (36.63 and 36.27 m). Small numerical differences can change later collisions. The author simplifies board contact and self-collision. Indy and Mute are finger touches with a duration threshold. This is a simulated task.

**摔倒后的偏差。** 38° 固定版两端首次触地时刻、朝向和翻转角一致，都未通过朝向、身体触地、站姿和翻转四项检查。碰撞后的终点朝向、身体接触力峰值和滑出距离出现上述差异。原作简化了板面接触和自碰撞，抓板按指定手指的有效接触时长计分。标准配置 14/14 仅说明指定条件下的表现。作者另测的 48 组留出条件中，16 米/秒时固定版和插值版分别通过 16 和 34 组，改变初速度则为 10 和 17 组。本页没有重测整套留出条件。

## Execution · 执行路径

* [Source pins](../../docs/lab/g1-snowboard/pins.json) identify the 13 project files used in the browser. The loader requests the pinned GitHub files at runtime, with a pinned CDN fallback, and verifies SHA-256 before use. Source availability is required. The project’s Python, parameters and custom MJCF remain upstream. The gallery packages the 59 Unitree meshes losslessly under the [BSD 3-Clause notice](../../docs/lab/g1-snowboard/UNITREE-LICENSE.txt). See the [author’s provenance](https://github.com/kk-wjl/g1-snowboard/blob/6eee3bf96bb6d6d53bae92a89a0b18e22588d968/ASSETS.md).
* Pyodide runs the original Python path through `benchmark.evaluate`, `verify.run` and the selected controller. A narrow Python bridge passes the generated MJCF, friction settings and arrays to MuJoCo 3.15.0 WebAssembly. Each 500 Hz control update commands 29 motors and advances two 1 ms physics steps. A separate kinematic copy computes the 61 display poses from just-integrated positions without altering verification contacts. The cameras, snowbanks and markers belong only to the viewer. Devices without WebGL 2 show a side projection of the same measured body positions.
* Python tracing captures selected function returns and completed simulation operations. Motion stops sample every tenth control update, the final update and first threshold crossings for contact channels. The controller stops at the initial command and every fiftieth update. Force values average the two physics steps. Peak values cover the interval since the previous motion stop. Call counts are grouped between stops. JSPI suspends the active stack. Without JSPI, the worker recomputes a prefix for each request. Run to end batches requests.
* 网页逐个核验上游 13 个文件的摘要，由原作生成场景、控制 29 个电机并执行判定。每秒 500 次控制、1,000 次物理推进。另一份仅供显示的状态按刚积分出的位姿计算 61 个刚体的坐标，视图不参与评分。无需录像或预存轨迹。
* 每 10 次控制展示一个运动停点，末步及首次接触另行停下。启动和每 50 次更新展示目标角及控制函数返回值。每次控制的力取两个物理步的均值，峰值在相邻运动停点之间取最大值。调用次数统计两次停点间的实际调用。支持 JSPI 时可在 Python 栈内暂停，其余浏览器会重算至所选停点，运行到结束可合并多步。

## Recheck locally · 本地核对

Use a clean checkout of the pinned revision for `SOURCE`, a Python environment with MuJoCo, NumPy and SciPy, and Playwright with desktop Chrome. Run from the gallery root. Use a new output directory. In a second terminal serve the local site only on loopback.

```sh
export SOURCE=/path/to/g1-snowboard
export OUT="$(mktemp -d)"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 python -I tools/g1-snowboard/native.py "$SOURCE" "$OUT/native.json.gz"
nice -n 12 python -I tools/g1-snowboard/pack.py "$SOURCE" "$OUT/meshes"
cmp "$OUT/meshes/meshes.json" docs/lab/g1-snowboard/meshes.json
python -m http.server --bind 127.0.0.1 --directory docs 4316
```

```sh
nice -n 12 node tools/g1-snowboard/browser.mjs http://127.0.0.1:4316/ "$SOURCE" "$OUT/native.json.gz" "$OUT/results.json"
```

`native.py` checks source and asset hashes, compares each instrumented outcome with a fresh uninstrumented run, and runs the author’s `check_results.compare` on the nominal set. `browser.mjs` provides the same source files to the local worker. No native trajectories or author results enter the worker. It compares native and web results using the published nominal tolerances of 4 ms, 0.2° and 0.1 m. The scripts save the separate scores and measured differences.

Across 18 pairs, 5,166 ordered stops agreed in file, line, event, caller and time. The browser counted 34,125 motor updates, 68,250 physics steps and 38,977 contact-force queries. Across the **14 nominal trials** the largest absolute differences at stops were 2.0 × 10⁻¹⁰ for `qpos`, 6.31 × 10⁻⁸ N·m for torque requests and 1.05 × 10⁻⁶ N for force channels. Native NumPy emitted matrix-multiplication warnings. The measured states, forces and computed orientation arrays were finite and the traced verdicts equaled their untraced counterparts. Exact versions and warnings are in [results.json](results.json).

原生脚本先验源文件和机器人网格，再对每项分别执行带跟踪与不带跟踪的原程序，并调用作者的标准核对器。浏览器脚本用同一份源码，不向页面提供原生轨迹或预期成绩。两端 18 局共 5,166 个停点的文件名、行号、事件、调用路径和时刻均一致。原生 NumPy 报过矩阵乘法警告，状态、力和旋转数组检查为有限值，开启跟踪未改变任何一次判定。可从结果文件查看逐局误差。
