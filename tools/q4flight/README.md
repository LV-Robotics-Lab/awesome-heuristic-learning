# Q4 · Rolling through tilted gates / 四旋翼连续穿越斜门

[ZHT1235456’s controller][repo] flies a 24 s circuit through 16 gates while rolling 101 times. Its [calibration loop][tune] uses the offsets measured at the gates to revise six acceleration coefficients. The controller reads the simulated pose and velocity each millisecond. The gate positions stay fixed.

[作者的四旋翼程序][repo]一圈飞行 24 秒，穿过 16 道斜门，同时横滚 101 周。[校正程序][tune]用每道门处测得的机体包络偏差，反复调整六个加速度系数。飞控每毫秒读取仿真位姿和速度，门框始终固定。

[Eight additional Q4 flights](../q4-acro/README.md) share this selector. A 94 mm slit in a straight run and a 94 mm opening on the rolling circuit have different controllers, orientations and initial conditions.

[八项单独飞行动作](../q4-acro/README.md)共用同一菜单。直线航道的 94 毫米横缝和环形赛道的 94 毫米开口采用不同飞控、角度和初始条件。

## Try the comparison / 亲自对照

- Open `#q4flight`. Select gate 1 to integrate to its scheduled time. While paused, choose **No trim** or **94 mm**. Each change restarts the physical model, applies the selected perturbation and runs to the requested millisecond or the first contact. The controller settles a separate aircraft for two laps to obtain each flying start. A matched seed keeps the same additive perturbation. Changing the coefficients also changes the settled state.
- Open `?q4At=2687&q4Cam=slot#q4flight`. Gate 2 is tilted −67.5°. The center crosses its plane at 2.640625 s. Rotor 3 comes closest to the bottom rail later, at 2.687 s. The gate view projects along the normal. The magnifier projects the actual closest points and the two collision shapes onto a plane containing their separation. The scale bar spans 5 mm. Overlap in the gate view alone cannot establish contact.
- Choose **Step line** for a single measured statement. **+1 ms** completes the current control cycle. **Calls** lets you revisit each of the four MuJoCo integrations with its own pose, including fractional times. While running, the trace lists the final displayed cycle and highlights an executed branch or measurement. Repeated queries are counted between stops. Backward seeks restart and integrate again. Use **Explain** to open the matching source line or the calibration script.
- Select **M1** through **M4** to revisit a motor write. **Request** is the pilot’s command. The motor model accounts for lag before line 103 queues a signed thrust for each rotor. Line 105 applies all four thrusts and advances the pose by 0.25 ms. At the end of each 1 ms cycle, **Step 4/4** shows the last substep and **Mean** averages the four applied forces for each motor over time.
- **Refit** reruns the original four calibration trials. Click a trial to test its unrounded coefficients in MuJoCo. **Tuned** uses the rounded coefficients selected by the author. The trial ranking depends on which clearance measure you use.

打开 `#q4flight` 后点 **1**，积分至第一道门的计划时刻。暂停时切换 **无补偿** 或 **94 mm**，会从所选起点重新积分，若撞框则停在首次接触。原程序先让另一架仿真飞机飞两圈，得到稳定的飞行初态。相同种子使用同一组扰动，修改系数也会改变预飞终态。

打开 `?lang=zh&q4At=2687&q4Cam=slot#q4flight`，可观察倾斜 −67.5° 的第二道门。质心在 2.640625 秒穿过门框中面，第三个桨盘在 2.687 秒才最接近下沿。正视图沿门法线投影，单凭画面重叠无法判定碰撞。点击间距可看最近点与碰撞体在分离方向上的投影，标尺长 5 毫米。

**逐行**停在实际执行过的语句。**+1 ms** 完成本拍，**调用**可单看四次物理积分及对应姿态。连续运行显示该帧最后一拍，突出实际走到的分支或测距语句。重复调用按停顿之间的次数计数。回退时从起点重算。**讲解**可定位原文或校正脚本。**重拟合**重新执行四轮试飞，点选一轮可在 MuJoCo 试其未舍入系数。**校正**选项使用作者最终舍入值。

点击 **M1** 至 **M4** 查看该桨最近一次写入。**指令**来自飞控。电机模型计入转速滞后，第 103 行逐桨写入本子步的带符号推力。第 105 行同时施加四路推力，位姿推进 0.25 毫秒。每拍结束后，**子步 4/4** 显示最后一次施力，**均值**为每台电机在本拍四个子步内的平均推力。

## Results / 结果

The [published circuit report][reported] and [calibration record][cal] give the reference values. We reran the [original tests][test] in three configurations. **Native** uses the original TypeScript under Node with the native MuJoCo C library. Node WASM uses the upstream npm runtime. Chrome uses the gallery worker. All three run MuJoCo 4.2.0 with four RK4 substeps per millisecond. The original JS aircraft model is also exercised separately in each run.

对照值取自[原环线记录][reported]和[原校正记录][cal]。三端重跑同一套[原始测试][test]。原生端用 Node 执行原 TypeScript，通过本目录的 Node-API 接口调用原生 MuJoCo 动态库。Node WASM 使用作者指定的 npm 运行时。Chrome 执行展示页所用的工作线程。三端均为 MuJoCo 4.2.0，每毫秒用 RK4 积分四次，并分别核验作者的内置 JS 动力学。

| Circuit / 环线 | Author / 作者 | Native / 原生 | Node WASM | Chrome |
|---|---:|---:|---:|---:|
| Perturbed laps / 扰动开局 | 64/64 | 64/64 | 64/64 | 64/64 |
| Minimum over perturbations / 扰动组最小间距 | 2.882 mm | 2.882 mm | 2.882 mm | 2.882 mm |
| Nominal sampled minimum / 标称最小采样间距 | 2.929 mm | 2.929 mm | 2.929 mm | 2.929 mm |
| Continuous passes / 连飞 100 圈穿门 | 1,600 | 1,600 | 1,600 | 1,600 |
| Inversions / 倒置计数 | 10,100 | 10,100 | 10,100 | 10,100 |
| Contacts over 100 laps / 连飞接触次数 | 0 | 0 | 0 | 0 |
| No trim, body hits top / 零补偿机身撞上沿 | 1,117 ms | 1,117 ms | 1,117 ms | 1,117 ms |
| 94 mm, rotor 1 hits top / 窄门首桨撞上沿 | 1,088.75 ms | 1,088.75 ms | 1,088.75 ms | 1,088.75 ms |

- The [perturbations][seeds] use seeds 0–63. The maximum magnitudes are 12 mm per position axis, 0.05 m/s per velocity axis, 3° of rotation about a sampled axis and 0.12 rad/s per rate axis. In our runs seed 54 gave the smallest sampled gap. The endurance run retains all state for 2,400 s, including 9,600,000 MuJoCo integrations. The final position was 0.158 mm from the starting point.
- The [author’s acceptance tests][test] check finite aperture crossings, continuous motion and roll, the return to the nominal state, bounded motor forces, clearances and contacts. In the interactive one-lap view, “Lap clear” describes the swept check, 16 crossings, 101 inversions and no contact. Only the separate batch uses the full published acceptance tests. A contact depth comes from the first MuJoCo contact. The distance query used for the inset can differ because it is a separate geometric measurement.
- The four internal lower bounds were −9.017, 0.653, 2.122 and 2.090 mm. Trial 3 wins by that criterion. Our additional browser runs with the unrounded coefficients of trials 2–4 gave sampled minimum gaps of 1.387, 2.930 and 3.129 mm. Trial 4 led on this second measure for the nominal start. No robustness ranking was tested for the raw trials.
- The sampled minimum changes with the integration interval. The three intervals of 0.5, 0.25 and 0.125 ms gave 2.935, 2.929 and 2.928 mm. The internal model’s swept lower bound is a different quantity. The 94 mm counterexample changes the 120 mm height of the 400 mm wide tilted circuit. Straight-line slit experiments use a different trajectory.
- [Model limits][scope] include ideal full-state feedback, reversible thrust, linear drag and a first-order motor lag. Wind, sensor noise, ground effect and blade flex are absent. All measurements refer to simulation.

[初态扰动][seeds]覆盖种子 0–63，每轴位置、线速度和角速度的扰动幅度上限为 12 毫米、0.05 米每秒和 0.12 弧度每秒，另有绕随机轴最多 3° 的姿态偏差。复测中种子 54 最紧。连续 100 圈保留全部仿真状态，2,400 秒共积分 960 万个 MuJoCo 子步，终点距初始位置 0.158 毫米。

[原判据][test]同时检查穿门、前进、横滚、回到标称状态的误差、推力、净空和接触。互动单圈的“全圈无接触”检查扫掠包络、16 次穿门、101 次倒置与零接触。完整验收条件由批量测试执行。接触深度取首个接触点，放大图使用另一次几何距离查询，两者可有偏差。

四次校正的内置净空下界为 −9.017、0.653、2.122、2.090 毫米，第三轮最优。本页另测第 2 至 4 轮未舍入系数，其标称 MuJoCo 最小采样间距分别为 1.387、2.930、3.129 毫米，按此指标第四轮领先。未对各轮原始系数做鲁棒性排名。积分间隔取 0.5、0.25、0.125 毫秒时，最终控制器的标称最小采样间距依次为 2.935、2.929、2.928 毫米。

94 毫米反例将斜门环线的 400 × 120 毫米开口改成 400 × 94 毫米，和原作的直线横缝属于不同任务。[该模型][scope]假设理想全状态反馈、可逆推力、线性阻力及一阶电机滞后，未模拟风、传感器噪声、地面效应或桨叶变形。以上只适用于仿真。

## Evidence / 可核数据

[Per-seed and lap values](verified.csv) contain the nominal run, 64 perturbed starts and 100 consecutive laps for each model. The [16 nominal crossings](portals.csv) include the author’s measurements. [Comparison details](comparison.json) contain the per-engine calibration, integration intervals, checkpoint errors and trace coverage. [Interface checks](ui-checks.json) cover two languages at seven viewport widths, 320–1440 px, source navigation, conditional calls, stepping, both collisions, calibration, autoplay, switching to the X2 and back, and rejection of modified source.

The native and Chrome MuJoCo runs differ by at most 5.15 × 10⁻⁸ mm across individual gate minima for 65 starts. At 25 whole-second checkpoints per start, the largest absolute coordinate deviation was 8.89 × 10⁻¹⁵ m or less. Native and Node WASM nominal frame buffers shared a digest on this host. The Chrome digest was different.

In Chrome, separate plants with the normal controller and with suspension points compared 24,000 control cycles. All 696,000 scalar values agreed exactly within Chrome. Each cycle compared pose, linear and angular velocities, phases, shaft speeds, mean forces and four requests. All three roll branches ran. The measured trace comprised 5,637,654 stops and 96,000 physical steps. A second check exercised the page’s mixed seek and step logic on all 65 starts. All 1,040 gate minima agreed with the browser verifier. Measuring the separation endpoints for the inset does not feed the controller.

[逐种子与逐圈明细](verified.csv)列出两套动力学各自的标称、64 次扰动与 100 圈连续积分结果。[16 道门](portals.csv)逐门列出作者与三端的穿越时刻和间距。[详细核对](comparison.json)保存各端校正、积分步长、误差与执行分支统计。[界面核对](ui-checks.json)覆盖中英文、320 至 1440 像素七种宽度、原文定位、调用选择、分步、两个碰撞、重新校正、自动运行、与 X2 互切及改动源文件后拒绝执行。

65 组开局中，原生与 Chrome 的 MuJoCo 逐门最小间距最大绝对差低于 5.15 × 10⁻⁸ 毫米。每组取 25 个整秒时刻，单坐标最大绝对差低于 8.89 × 10⁻¹⁵ 米。本机原生与 Node WASM 的标称帧摘要相同，Chrome 摘要不同。

Chrome 另用独立物理实例逐拍对照普通执行与逐行停顿，24,000 拍共 696,000 个标量全部相同。每拍核对位姿、线速度、角速度、桨叶相位、转速、平均力和四路指令。三种横滚分支均已触发，共 5,637,654 个停顿、96,000 次积分。再用界面的跳转与分步方式核验 65 个开局，1,040 个逐门最小值与浏览器原测试完全一致。放大图读取的端点不参与控制。

## Reproduce / 本地复测

Use an empty scratch directory, Node 26.15.0 with C headers, a C++17 compiler, Python with MuJoCo 4.2.0 and Chrome. The recorded runs used macOS arm64, Chrome 159.0.8154.113 and Playwright Core 1.56.1. Run the following from the gallery checkout in a shell that supports POSIX commands. Start `node tools/preview.mjs 4306` in a separate terminal in the checkout.

在图库仓库根目录另开终端运行 `node tools/preview.mjs 4306`。以下命令在独立临时目录中读取公开版本并顺序测试。所需版本见上文。原生桥接库需要 Node 的 C 头文件，非标准安装可设置 `NODE_INC`。本次实测平台为 macOS arm64。

```sh
set -eu
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
ROOT="$PWD"
WORK="$(mktemp -d)"
echo "$WORK"
cd "$WORK"
mkdir -p docs/lab tools state
cp -R "$ROOT/tools/q4flight" tools/
cp -R "$ROOT/docs/lab/q4flight" docs/lab/
git init -q source
git -C source remote add origin https://github.com/ZHT1235456/heuristic-quadcopter.git
PIN=78d38702f68c53f734c1dc8f324e39b186f12b88
git -C source fetch --filter=blob:none --depth=1 origin "$PIN"
git -C source checkout "$PIN" -- src/sim tests/audit.mjs tests/verify-circuit.mjs tests/verify-mujoco.mjs scripts/tune-circuit.mjs reports/mujoco.json reports/circuit.json reports/circuit-tuning.json
npm install --ignore-scripts --no-audit --no-fund --no-save three@0.188.0 @mujoco/mujoco@4.2.0 playwright-core@1.56.1
python3 -m venv .venv
.venv/bin/python -m pip install 'mujoco==4.2.0'
T=tools/q4flight
node "$T/prepare.mjs" source state/pins.js
cmp docs/lab/q4flight/pins.js state/pins.js
PYTHON="$WORK/.venv/bin/python" sh "$T/compile.sh"
nice -n 12 node "$T/node.mjs" source state/native.json native --nominal
nice -n 12 node "$T/node.mjs" source state/wasm.json wasm --nominal
nice -n 12 node "$T/check.mjs" http://127.0.0.1:4306/ state/chrome.json
node "$T/compare.mjs" source state results
nice -n 12 node "$T/ui.mjs" http://127.0.0.1:4306/ results/ui-checks.json
nice -n 12 node "$T/motor-ui.mjs" http://127.0.0.1:4306/ results/motors.json
```

The browser tests use a new headless profile and one worker. The default source is public HTTPS. Set `Q4_CHECKOUT="$WORK/source"` to serve the matching local files during a test. The hash checks stay enabled. `--quick` on the Node and browser calculation scripts is for small checks only. The full comparison rejects partial results. `Q4_SCREEN` optionally saves interface images.

浏览器使用临时无头进程和单一工作线程。默认通过公开 HTTPS 读取原文，测试可指定 `Q4_CHECKOUT="$WORK/source"` 读取本地同版本文件，仍核验摘要。计算脚本的 `--quick` 仅用于小样，汇总脚本拒绝不完整结果。`Q4_SCREEN` 可选存放界面截图。

The [motor check](motors.json) compares the display with one complete control cycle from each of the nine flights. At `?q4At=2687#q4flight`, select **M3**. Its command is 1.87463 N. The fourth substep queues 0.82388 N while the third substep’s 0.80770 N is still visible. Step through the next integration to see the pose change. In the 94 mm circuit, contact at 1,088.75 ms ends the cycle after three substeps. The display keeps the last applied values.

[旋翼核对](motors.json)逐项比对九个飞行任务各一拍的执行记录与界面读数。打开 `?lang=zh&q4At=2687#q4flight`，点 **M3**。飞控指令为 1.87463 牛，第四个子步写入的待施力为 0.82388 牛，第三个子步的施力仍为 0.80770 牛。逐行走到下一次积分即可看到位姿变化。环线的 94 毫米开口在 1,088.75 毫秒发生接触，该拍只完成三个子步，面板保留最后一次施力。

## Source and terms / 来源与许可

The pinned [repository][repo] lists third-party notices. We found no root redistribution grant for its original code. The page retrieves 14 files on demand from the pinned GitHub URLs or the same revision on jsDelivr, verifies each SHA-256 before importing it, erases TypeScript types and adds observable generator variants. The original view shows the verified files. Command-line output goes to memory during checks. The adapters leave the controller and physical equations in those files. Geometry in the viewer is newly constructed from measured dimensions and the original runtime’s shape descriptions. No upstream source, flight records, desktop assets or video are bundled as runtime inputs.

[固定版本][repo]列出第三方许可，未见作者程序的根目录再分发授权。页面按需从固定 GitHub 地址或同一提交的 jsDelivr 读取 14 个源文件，逐一核验 SHA-256，再去除类型并加入可停顿的执行分支。原文面板显示已核验文本。批量测试将原命令行的文件输出改存内存，控制与动力学公式均取自原文件。展示几何依据尺寸和运行时给出的碰撞体自建。运行包未内置作者源码、飞行记录、桌面素材或视频。

The [Three.js r188 math subset](../../docs/lab/q4flight/math188.js) keeps its [MIT notice](../../docs/lab/q4flight/THREE-LICENSE.txt). The site’s shared MuJoCo binary uses the [Apache-2.0 license](../../docs/lab/vendor/mujoco-LICENSE.txt) and the upstream [third-party notices][third]. To rebuild the math module in the same scratch installation, run the following after the comparisons.

```sh
npm install --ignore-scripts --no-audit --no-fund --no-save three@0.188.0 esbuild@0.25.12
echo "export { Vector3, Quaternion, Matrix4 } from 'three';" | node_modules/.bin/esbuild --loader=js --bundle --format=esm --target=esnext --minify-whitespace --minify-identifiers --legal-comments=inline --outfile=state/math188.js
cmp docs/lab/q4flight/math188.js state/math188.js
```

[repo]: https://github.com/ZHT1235456/heuristic-quadcopter/tree/78d38702f68c53f734c1dc8f324e39b186f12b88
[tune]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/scripts/tune-circuit.mjs#L11-L40
[test]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/tests/verify-circuit.mjs#L15-L162
[seeds]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/tests/audit.mjs#L67-L78
[scope]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/README.md#L130-L134
[reported]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/reports/circuit.json
[cal]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/reports/circuit-tuning.json
[third]: https://github.com/ZHT1235456/heuristic-quadcopter/blob/78d38702f68c53f734c1dc8f324e39b186f12b88/licenses/MuJoCo-Third-Party.txt
