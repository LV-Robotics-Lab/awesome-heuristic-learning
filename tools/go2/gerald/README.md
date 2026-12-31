# Go2 · rise, walk, brake and protect

[Open the simulation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=gerald&test=main&seed=5000000#go2) · [Original controller](https://github.com/geraldpeng6/robot-homework/blob/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/walk/zou4.py) · [English comments](https://github.com/geraldpeng6/robot-homework/blob/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/walk/zou4_en.py) · [Exam](https://github.com/geraldpeng6/robot-homework/blob/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/walk/EXAM.md) · [Local comparison](browser.json)

Gerald's [robot-homework walking program](https://github.com/geraldpeng6/robot-homework/tree/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/walk) is a simulation study. The author developed the controller against this exam, using failures to change the code. The author reports no hardware trials. These tests provide no assurance of safe hardware operation or superiority over differently trained policies.

Open **Go2 · Rise & walk** in the walking menu. Use the seed selector for the two author self-checks or any published trial in the current test. **＋** accepts an integer seed from 0 to 4,294,967,295. Changing test keeps the seed. The source menu exposes the controller and exam files used by the worker. Original opens the pinned source at the current statement. Calls follows actual Python calls within a decision. Step advances by one marked operation. On uncomputed steps the worker resumes the suspended program. When revisiting steps, the viewer uses the values already computed during this trial. Play groups physical ticks and pauses at branch changes. Use the jump menu and ↦ to compute up to a decision or revisit one already calculated. A missing event leads to the final verdict.

## What to look for

* At **First sample**, inspect joint q, dq, angular velocity, acceleration, packet age and desired speed. These are the complete policy inputs. The simulator's base position, attitude, true velocity, ground contacts, mass, seed and future disturbances go to the display or judge only.
* At **Weigh**, the controller uses the relationship between the previous target and the measured angles to estimate foot loads. It waits for 250 stable samples before starting. **Foot plan** shows a diagonal trot, three evaluations of P.plan and three inverse solves for swing compensation. The orange markers show the four planned foot positions before the subsequent attitude and load corrections.
* At **Shove** or **Twist**, the orange arrow depicts the actual external load. Green rings show recorded floor contacts. The distance markers refer to the initial walking frame. The target band marks 4–6 m, the lateral lines ±1 m. After braking the small ring shows the 5 cm displacement tolerance. All are display overlays.
* **Motors** separates the latest target from the command already delivered. In the standard model the judge uses requested torque before the speed curve and strength factors. Joint velocities and requested torque are compared with the original limits on each physical step.
* **Score** distinguishes the live verdict from the author's record. The weaker walked flag ignores only torque and speed failures for walking tests. The protection tests have separate rules. A score shown for a custom seed comes entirely from the browser run.

## What executes

The page loads the 11,269-byte frozen Python file, NumPy and the original exam functions locally in a dedicated worker. The controller SHA-256 is 5b45d134b80f85218161f65b754f5ffc9dbc1ddf83b71757e8754b20298bcad0. The two source languages have identical executable syntax after removing docstrings. The executed file is zou4.py. The menu also contains zou4_en.py for reading.

The worker calls run.init followed by run.one, as the original batch driver would for a single episode. It does not start a process pool. The browser adapter supplies exactly the MuJoCo calls used in those tests. The physical engine is MuJoCo 4.2.0 WASM. The direct comparison compiles the original sources verbatim. The interactive version adds Python generator suspensions after selected statements and delegates the same nested calls through yield from. Monitoring records entries into the exam, controller, helper and physics functions, with call paths from the active Python frames. NumPy and solver internals do not have separate stops.

* For main, push, sensor_blink, sensor_dead, topple and slip the pinned [Menagerie model](https://github.com/google-deepmind/mujoco_menagerie/tree/3b78155ed197a4dd19a744dafb7a1144631165bf/unitree_go2) uses a 2 ms step. The adapter maps the build calls in kao.py to MJCF, including the 161 × 161 height field, floor, light and IMU sensors. The original seed draws the terrain, mass, centre shift, gains, offsets, noise and command delay. The original mutates the live model arrays and tilts gravity to simulate a slope. Slip invokes kao3 with moren to set a pyramidal cone and impratio 1.
* For official2 and official5, fang3.py uses the pinned [Unitree XML](https://github.com/unitreerobotics/unitree_mujoco/tree/1eb6642e3f3fdfb7fb13a9794fd6a2dd93ea0e7d/unitree_robots/go2), a plane and an offline 0.5 ms scheduler. Model steps and packets are 2 or 5 ms, motor updates are 2 ms and the controller runs every 4 ms once a packet exists. The program reorders the SDK joints. Its age argument remains zero even for a stale sensor array. The bridge does not open DDS, a network interface or a hardware driver.
* The two simulation XMLs use explicit link inertias and contact primitives. The worker omits the non-contact visual meshes. The renderer reuses the existing [Go2 display geometry](../visuals.json) and the transforms in the selected XML. The renderer’s shared Menagerie manifest has the same SHA-256 hashes for its XML and all 16 displayed OBJ files. All 16 Unitree mesh hashes match as well. A separate MjData computes the link transforms from the actual post-step qpos. Reading those transforms does not refresh the simulator's intentionally older sensor or orientation arrays. The settle clock runs for 1 s before the exam clock starts.
* No recorded action, sensor packet or trajectory is used to advance the robot. The comparison table is a separate index of expected.json and 2,600 Exam 4 rows. It contains published scores only and stays on the display thread. The historical crouched-start exam, old policies and neural-network comparisons are outside this reproduction.

## Published evidence

The [Exam 4 records](https://github.com/geraldpeng6/robot-homework/tree/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/walk/results/exam4) include all failures. The following counts come from those files.

| Exam | Published passes | What changes |
|---|---:|---|
| main | 1,000 / 1,000 | Rise unassisted, walk, brake and hold |
| push | 491 / 500 | A 0.1 s horizontal shove |
| topple | 188 / 200 | External torque and damping response |
| sensor_dead | 198 / 200 | Freeze the last sensor packet |
| sensor_blink | 200 / 200 | Ten short packet gaps |
| slip | 229 / 300 | Pyramidal cone and impratio 1 |
| official2 | 100 / 100 | Unitree timing at 2 ms |
| official5 | 100 / 100 | Unitree timing at 5 ms |

Slip missed the author's target of 270/300. In 68 trials the failed rules included motion after the stop. The controller lacks a direct measurement of motion shared by all four slipping feet.

## Independent checks

Both runners received only the test name and integer seed. The comparison used the original Python on an arm64 Mac (CPython 3.12.15, NumPy 2.6.0) and the website in Chrome 159.0.8154.113 (Pyodide Python 3.14.2, NumPy 2.4.6). Both used MuJoCo 4.2.0. The [per-trial evidence](browser.json) covers a targeted sample of forty runs across the eight tests.

| Inputs | Local check |
|---|---|
| Two self-check seeds per test | Both runtimes met all 16 expected.json checks. The author requires the correct verdict and absolute errors below 0.02 on the available forward, torque-ratio and damping-delay values. |
| 20 Exam 4 seeds | Both runtimes matched the published verdict and ordered failure list in all 20. All shared score fields matched on 20 native runs and 17 Chrome runs. The sample takes the first pass and the first occurrence of each distinct failure list in each test. |
| Four same-seed main runs | Both runtimes passed three. These four main runs have no corresponding main score in Exam 4. |
| Visual geometry omitted from the solver | Feeding the two browser XML strings to native MuJoCo reproduced the complete native state digests for all 40 runs. |
| Browser stops enabled | All 40 browser state digests and verdicts matched the uninstrumented browser program. The trace contains 3,426,713 marked operations, 183,283 decisions and 2,199,396 target angles. |

**All 40 verdicts and ordered failure lists matched across platforms.** There were 27 passes and 13 failures in each runtime. Both took 369,399 physical steps, including settling. The reported score fields matched exactly in 35 trials. Across the other five the largest differences were 0.005 m forward, 0.002 m sideways, 0.001 m stop displacement, 0.03° yaw and 0.017 torque ratio. All 40 state digests differed across platforms. The first unequal sample was step 1 in each case. All generated height fields matched byte for byte.

The author’s unmodified check.py also passed locally. Its negative control, a controller returning the observed joint positions, failed both main starts as expected.

The trace check also compared every drawn root transform with the corresponding simulated position and quaternion. The largest absolute component difference after conversion to float32 was below 2.39 × 10⁻⁷. Non-physics events preserved both the previous pose and the physical clock. The checks cover packet age, repeated observations during a freeze, delayed command order, the damping latch, three calls to plan and three swing inverse solves at their respective stops.

The digest covers the float64 positions, velocities, controls, sensor values and applied body forces after every solver step. At 14,830 common checkpoints the largest component errors were 4.92 mm in base position, 0.00866 rad in joint angle, 0.521 rad/s in joint speed and 0.951 N·m in motor commands, rounded up. Checkpoints include step 1, every 25th step and the end. Contact dynamics can amplify small numerical differences. The sample deliberately includes failures. It cannot estimate a pass rate or validate the other 2,580 published seeds.

A separate [seed check](draws.json) called the original kao.draw in both Python environments. All 2,400 archived randomization records matched at the four decimal places saved by the author. Those 17 fields cover 136,800 scalar values. The 200 Unitree logs lack a drawn field. This check covers initial draws only. It does not test contact dynamics, the sensor streams or the verdicts on the remaining trials.

### Try the paired starts

* [Slip 69612941](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=gerald&test=slip&seed=69612941#go2) walked 5.351 m in ten seconds, then drifted 7.4 cm after the braking interval. [Main with the same seed](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=gerald&test=main&seed=69612941#go2) walked 5.080 m and drifted 1.6 cm. Jump to Stand still to watch the displacement cross the 5 cm circle.
* [Push 287266739](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=gerald&test=push&seed=287266739#go2) missed the distance target at 3.932 m. [The same start without the push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=gerald&test=main&seed=287266739#go2) also missed it at 3.871 m on native Python and 3.876 m on Chrome. This seed lies outside the published main set.
* [Topple 437259662](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=gerald&test=topple&seed=437259662#go2) switched to damping 12 ms before the judge measured a 60° tilt but exceeded the torque limit afterwards. [Frozen input 592760941](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=gerald&test=sensor_dead&seed=592760941#go2) switched after 52 ms but tilted past 45°. Both seeds passed the ordinary main exam locally.

## Reproduce the comparison

Use Python 3.12 with the upstream [requirements](https://github.com/geraldpeng6/robot-homework/blob/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/walk/requirements.txt), Node, Playwright and Chrome. Serve the repository's docs folder locally on port 4314. The commands use a fresh scratch directory. prepare.py verifies every raw download against frozen.json. The optional --source argument points to a local copy of the pinned walk directory. No model weights or hardware interface are required.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
dest=$(mktemp -d)
runner=tools/go2/gerald
url=http://127.0.0.1:4314
nice -n 12 python3 -B "$runner/prepare.py" "$dest/walk"
JOBS=1 nice -n 12 python3 -B "$dest/walk/check.py"
nice -n 12 python3 -B tools/go2/pack.py "$dest/walk/exam/moxing"
PYTHON=python3 nice -n 12 node "$runner/draws.mjs" "$url" "$dest/walk" "$dest/draws.json"
nice -n 12 python3 -B "$runner/native.py" "$dest/walk" "$dest/native.jsonl"
nice -n 12 node "$runner/browser.mjs" "$url" "$dest/native.jsonl" "$dest/out" all
nice -n 12 python3 -B "$runner/native.py" "$dest/walk" "$dest/trimmed.jsonl" --models "$dest/out/models"
nice -n 12 python3 -B "$runner/compare.py" "$dest/native.jsonl" "$dest/out" "$dest/browser.json" --trimmed "$dest/trimmed.jsonl"
nice -n 12 node "$runner/screen.mjs" "$url" push 5000000 1440 en full
nice -n 12 node "$runner/screen.mjs" "$url" official5 5000001 390 zh full
nice -n 12 node "$runner/screen.mjs" "$url" slip 69612941 1440 en full
nice -n 12 node "$runner/screen.mjs" "$url" topple 437259662 390 zh full
nice -n 12 node "$runner/screen.mjs" "$url" sensor_dead 592760941 1100 zh full
nice -n 12 node "$runner/screen.mjs" "$url" sensor_blink 316933497 320 en full
nice -n 12 node "$runner/screen.mjs" "$url" main 5000000 390 en fallback
nice -n 12 node "$runner/screen.mjs" "$url" push 5000000 390 en tamper
```

Use a new output directory after any code change. The browser script resumes finished cases in the same directory. The native script's default sample includes both self-check seeds, the first occurrence of each published failure list and a published pass per test, then four nominal counterfactuals. Its --mode published selects the entire 2,600-row archive. Browser modes none, one and all control whether zero, one per test, or every case also runs with tracing. All three run the original uninstrumented program.

## 中文导读

Gerald 的程序在作者设计的仿真考场里从趴姿起身，以每秒 0.5 米的指令速度行走，随后刹车并站稳。程序在开发时用过这套考场。作者没有报告真机运行，网页也不连接硬件。八种测验分别按照自身的规则计分，不能凭此比较其他训练条件下的策略。

选择「Go2 · 起身行走」，通过下拉菜单选取原作自测或公开记录。「＋」可输入自选种子。切换考场保留种子，便于对照同一个开局。按 ↦ 运行到指定决策，再用「单步」逐条查看。滑块回看本次已经计算的事件。实际执行文件是 zou4.py。执行面板跟随当前语句，「调用」显示这次决策发生的函数关系，「原始代码」可切换作者的中英文文件。

「观测」分开显示策略读数、估计值和仿真真值。控制器每秒运行 250 次，只读取十二个关节角、十二个关节速度、三轴角速度、三轴加速度、帧龄和速度指令。机身坐标、真值姿态、质量、扰动时间表和种子都不输入策略。开局先落定一秒，再用 500 帧估计陀螺仪偏差。站立阶段用足端载荷估算整体重量和重心。进入小跑后，可以在「电机」核对十二个目标角、延迟后实际收到的目标、请求力矩和送入仿真器的控制值。

主卷、受推、推翻、冻结、短暂断帧及打滑均运行 Menagerie 模型和原始随机化。重力方向表示坡度，出力曲线和传感器偏差按局抽取。另两卷运行宇树的模型与离线报文调度，物理步长分别为 2 与 5 毫秒。网页用独立的运动学数据绘图，保留原仿真传感器相对积分的时序。

「判分」同时列出网页新算的结果和作者记录。前表为原作 2,600 局统计。打滑卷未达到作者设定的 270 局目标，其中 68 局出现停车后继续移动。保护卷分别审查推翻或冻结时进入阻尼的延迟以及后续状态。浏览器的接触轨迹可能因浮点运算而改变，局部实测范围和差异见上方独立核验。

独立核验在八种测验中共选 40 局，含 16 局原作自测、20 局公开记录与 4 个相同种子下的主卷对照。原生 Python 与 Chrome 均通过 27 局、失败 13 局，判定和失败原因逐局一致。35 局计分值全部相同，5 局略有差异，前进距离最大相差 5 毫米。两端从第一步就有浮点差异。网页分别打开与关闭逐步追踪，40 局、369,399 个物理步的状态摘要全部一致。核对了 183,283 次决策。没有推进物理的语句保留原位姿和时钟。另用两个环境重新调用原始抽样函数，2,400 组参数的 136,800 个数值都与作者保留的四位小数相符。未复跑其余 2,580 局的完整物理过程。

可以直接打开[打滑卷的第 4 局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&walk=gerald&test=slip&seed=69612941#go2)，选择「停稳」再按 ↦。机器人十秒走了 5.351 米，刹车后又漂移了 7.4 厘米，超过圆环表示的 5 厘米上限。换到同种子主卷，停车后只移动 1.6 厘米。另一个种子 [287266739](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&walk=gerald&test=main&seed=287266739#go2) 即使不受推也走不够四米，它不在作者的主卷千局中。

## Notices

* Gerald's source and published records are covered by the [MIT license](../../../docs/lab/go2/gerald/source/LICENSE.txt).
* The [Menagerie Go2 model](../../../docs/lab/go2/UNITREE-LICENSE.txt) and [Unitree model](../../../docs/lab/go2/gerald/UNITREE-LICENSE.txt) carry separate BSD 3-Clause notices.
