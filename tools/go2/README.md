# Unitree Go2 · Walk two metres and hold / 两米行走与停车

[Angrycain’s experiment](https://github.com/Angrycain/heuristic-learning-go2/tree/5599d31bf30da8f6bc467f6326dea7eef5cded64) uses a floating-base model in MuJoCo 4.2.0. All results here cover simulation only. The author reports zero hardware trials.

[Main trial](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?test=main&version=3&seed=1558805872#go2) · [Same case with timed gait](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?test=main&version=2&seed=1558805872#go2) · [V3 with +15 cm](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?test=offset&sensor=plus15&version=3&seed=3930861555#go2) · [V4 with +15 cm](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?test=offset&sensor=plus15&version=4&seed=3930861555#go2) · [V4 with drift](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?test=offset&sensor=drift&version=4&seed=3930861555#go2)

## What the controller receives / 控制器实际读到了什么

Use **Step** to inspect the first reading. In offset trial 3930861555 the true X is 0.046675 m. Adding 0.15 m changes only the sensor copy to 0.196675 m. V3 uses that value. V4 stores the first reading and subtracts it from each reading, so its first input to V3 is exactly 0 m. This removes the constant error and also discards the true initial X. The initial X is within 5 cm of zero. A bias growing at 2.5 cm/s survives the subtraction. Y and yaw remain ideal.

先选「X 偏差」下的[首局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&test=offset&sensor=plus15&version=4&seed=3930861555#go2)，点击「单步」逐行查看真实 X、传感器 X、校正 X 和控制输入。切换 V3、V4 会保留同一开局。点「到横推」会从头实际计算，在 k = 552（界面第 553 拍）的推力写入处暂停。此时仿真经过 2.208 秒，世界 Y 方向施力 −30.10 N，随后才积分。再次单步，物理时钟推进到 2.212 秒，X 栏仍保留刚才 2.208 秒的读数。回看时可以点击读数，返回该拍对应的原代码行。

The 250 Hz controller receives the clock, base pose and velocity, and joint angles and velocities. The evaluator withholds the pulse schedule. V0–V2 use joint feedback and time the gait. V3 steers and brakes using the pose. V4 wraps V3. **Details** shows targets, torque requests or bounded commands once computed. **Run to end** executes the remaining expressions and displays all five checks. The blue, amber and green dots track the sampled true X, sensor X and controller X. The shaded band is the X projection of the 15 cm target circle. The scorer uses the true planar position, including Y.

## Measured results / 实测

| Public test / 公开组别 | V0 | V1 | V2 | V3 | V4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main / 主测 | 0/100 | — | 24/100 | 100/100 | — |
| Low friction, strong push / 低摩擦强推 | 0/30 | — | 0/30 | 30/30 | — |
| Probe without push / 探索，无横推 | — | — | — | 100/100 | — |
| Probe +10 cm / 探索 | — | — | — | 100/100 | — |
| Probe +15 cm / 探索 | — | — | — | 0/100 | — |
| New draw, ideal X / 新开局，准确读数 | — | — | — | 100/100 | 100/100 |
| New draw, +15 cm / 固定偏高 | — | — | — | 0/100 | 100/100 |
| New draw, −15 cm / 固定偏低 | — | — | — | 100/100 | 100/100 |
| New draw, +2.5 cm/s / 持续漂移 | — | — | — | 0/100 | 0/100 |
| Development / 开发集 | 0/20 | 0/20 | 8/20 | 20/20 | — |

[Main protocol](https://github.com/Angrycain/heuristic-learning-go2/blob/5599d31bf30da8f6bc467f6326dea7eef5cded64/PROTOCOL.md) · [Offset protocol](https://github.com/Angrycain/heuristic-learning-go2/blob/5599d31bf30da8f6bc467f6326dea7eef5cded64/OFFSET.md) · [Author’s records](https://github.com/Angrycain/heuristic-learning-go2/tree/5599d31bf30da8f6bc467f6326dea7eef5cded64/results)

The main and stress tests have 390 runs. The 300 exploratory runs reuse the main seeds. The 800 follow-up runs use a separate 100-seed draw. There are 80 additional development runs. The 1,570 runs cover 250 distinct seeds and 21 test–version–sensor combinations. Each column of the table agrees across the released records and both reruns. Dashes indicate combinations outside the release.

每局固定 10 秒，共 2,500 个控制周期，每周期执行两个 2 毫秒物理步。除无推力对照外，外力持续 25 个控制周期。全部 2,501 帧都须满足机身高度至少 18 厘米、倾角不超过 40°。第 9 至第 10 秒含首尾的 251 帧均须离目标不超过 15 厘米、绝对偏航不超过 12°、水平速度不超过 10 厘米每秒。主测、强推、事后探索、另抽种子的偏差实验和开发集分别统计。以上为仿真结果，未测实机。

- [Native](native.json) used CPython 3.12.15, NumPy 2.2.4 and MuJoCo 4.2.0 on macOS arm64. All 1,570 state-and-torque SHA-256 values matched the author’s records. The author used Python 3.12.3.
- [Chrome](browser.json) used Chrome 159.0.8154.113, Pyodide Python 3.14.2, NumPy 2.4.6 and MuJoCo 4.2.0 WASM. It matched all 1,570 verdicts and failure reasons. None of the 1,570 complete hashes matched across the two runtimes. The largest difference in final distance was 4.32 × 10⁻¹⁴ m. Tracing retained identical Chrome hashes for 27 runs covering the first case in every group and the cases within 2 mm of the hold-distance limit.
- [Pointwise comparison](trajectory.json) covers the first draw of each main, stress and offset combination, 14 runs in total. It checks 1,295,518 state entries and 420,000 command entries from native and traced Chrome execution. The maximum absolute base-coordinate error was 1.74 × 10⁻¹⁴ m and the maximum absolute motor command error was 7.06 × 10⁻¹² N·m, both rounded up.

原生复算的全部状态和力矩摘要逐局匹配。Chrome 的浮点计算有末位差异，跨端整段摘要均不同，成败和失败原因逐局一致。浏览器端 27 局启用与关闭追踪的结果摘要一致。另对 14 局逐值比较了状态与力矩，见上方链接。

## Execution and rights / 执行方式与来源

The public project does not declare a root code license. The site requests five Python files and two seed manifests at the pinned revision on demand. It verifies [SHA-256 pins](../../docs/lab/go2/pin.js) before use. No upstream controller, draw file, recorded command stream or movie is bundled here. Trials stop if source verification fails.

The browser runs the original arena, controllers and single-case sensor functions. It omits the batch drivers and maps MuJoCo calls to WASM. The browser compiles the original XML after the arena removes display meshes, resets physics and applies the sampled contact friction each trial. [Trace instrumentation](../../docs/lab/go2/observe.py) suspends the Python program after selected statements. The call panel uses Python function entry events. In continuous mode the viewer can group up to five control ticks. The step button advances one selected expression. Seeking inspects computed states. Each drawn frame reads the current pose through a separate kinematic data buffer.

The [Unitree Menagerie model](https://github.com/google-deepmind/mujoco_menagerie/tree/6da8b971844845de6ab27315aacc3a3fea4ddb8e/unitree_go2) and the original [Unitree license](../../docs/lab/go2/UNITREE-LICENSE.txt) accompany the display. The 16 mesh files retain all triangles. Display vertices are quantized at 0.02 mm resolution and vertex normals at 1/127. A side projection of computed joints is available without WebGL 2. Neither display path changes contacts.

上游仓库没有根目录代码许可证。页面按需从固定提交读取五个 Python 文件和两份开局清单，逐份核验后运行。随包附带的是保留许可声明的宇树模型、展示网格、运行桥和核验工具。浏览器使用原评测器、控制器及单局传感器函数，通过 WebAssembly 调用 MuJoCo。仿真求解和画面渲染分别使用独立的数据缓冲区。页面只显示本次执行所得的状态。

## Recheck / 复核方法

Use an inspected clean copy of the pinned upstream revision. The command-line checks need Python 3.12 with the two pinned scientific packages, Node, Playwright and Chrome. Set `PLAYWRIGHT` to the installed package path if it is outside Node’s search path. Serve the gallery’s `docs` directory on loopback. The browser harness intercepts only the pinned input files from that inspected copy and blocks external requests. It tests the browser computations and interface independently of upstream network availability.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export REPO=/path/to/heuristic-learning-go2
export SITE=http://127.0.0.1:8000
export OUT=/tmp/go2-new
nice -n 12 python3.12 -IB tools/go2/native.py "$REPO" "$OUT"
nice -n 12 node tools/go2/browser.mjs "$SITE" "$REPO" "$OUT" "$OUT/browser.json" all
nice -n 12 node tools/go2/trajectory.mjs "$SITE" "$REPO" "$OUT" "$OUT/trajectory.json"
nice -n 12 node tools/go2/screen.mjs "$SITE" "$REPO" full
nice -n 12 node tools/go2/screen.mjs "$SITE" "$REPO" fallback
nice -n 12 node tools/go2/screen.mjs "$SITE" "$REPO" corrupt
nice -n 12 python3 -IB tools/go2/pack.py /path/to/mujoco_menagerie/unitree_go2
```

Use a new `OUT` directory for each run. Add `--first` to the native command for a quick check of 21 combinations. The browser command accepts `first` for the representative subset or `trace` to trace every selected row. The last command checks the display pack against [the pinned mesh hashes](visuals.json). No external data is needed by the controller after initialization.

本地验收时，浏览器只从已检查的固定提交读取源码和初值，外网请求全部拦截。原生输出目录需为空且尚未创建。使用原生脚本的 `--first` 可快速复核每个分组的第一局。

### Public-source check / 直接读取上游

To check source delivery, `node tools/go2/online.mjs` opens the published gallery in a fresh Chrome context. To test a local build without selecting a local archive, use `node tools/go2/online.mjs http://go2.localhost:8000/`. The script installs no request handlers. It checks the hashes of the actual public responses, then runs the +15 cm pair through the page. The seven inputs and both outcomes were verified this way against a local build. A browser needs access to GitHub raw sources or the pinned CDN mirror.

公开源码检查使用全新浏览器会话，不拦截请求。脚本核验七份公开响应和两次完整执行。若只命中本地存档，脚本会报告未通过在线来源核验。
