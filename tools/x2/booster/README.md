# Booster T2 · following a reference under delay

Open [hardware simulation, seed 0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?clip=booster&condition=hardware&seed=0#cbwbt). Select **Jump to push**. At 4.52 s the evaluator adds a horizontal velocity of 0.396 m/s to the trunk. The controller has just planned a 32.3° left knee bend. The motor still holds 34.9° and the measured bend is 60.0°. Step forward to see when another command arrives. The blue robot follows the reference for the same instant. Overlay the robots to see their separation.

This is the [dedicated T2 tracker](https://github.com/fxxie2/cbwbt_blog/tree/2f02b5846564d38eb3c8d71ca83a524c323ab2f4/code_t2). The [cross-robot T2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?clip=t2&condition=hardware&seed=0#cbwbt) uses a different controller and motion. The repository supplies a 501-pose example. The LAFAN1 results in the [report](https://fxxie2.github.io/cbwbt_blog/report.pdf) involve a separate dataset.

## Inputs, output and feedback

- The first sensor packet has one row. Later packets usually have four. Each carries the trunk IMU, joint readings and access to the history of sent commands. The planner sees at most one second of future reference motion. True world state, packet loss, actual latency and the arrival queue stay inside the evaluator.
- The C estimator and planner use separate copies of the robot. Their forward passes can run many times per decision. Only the evaluator's `mj_step` advances the displayed T2. One 20 ms decision contains four 5 ms physical steps.
- The controller returns 31 target angles. The evaluator holds the two head joints at zero, applies encoder bias, admits or drops commands, and enforces speed-dependent torque limits. The displayed body error averages world-space distances at 14 body origins over completed frames. A completion requires the evaluator's survival, lift and head-contact checks.
- Live trace suspends at executed statements and branch tests. The notes identify their original lines. Calls reports Python entries and selected C call paths, with counts. Original includes the Python, C and the joint table. The 89,587 bytes count the upstream controller using `evaluate.source_bytes`. Physics, the motion and the browser packages are additional.

## Three checks

[Per-run results](results.csv) cover seeds 0, 1 and 2 under the upstream conditions `official`, `official_delay`, `hardware`, `clean`, `mismatch` and `push`. With the CPU clock off, each link retains its physical delay. Hardware simulation adds a tilted floor, motor variation, sensor errors, communication jitter, packet loss and one shove. The three hardware runs lost 1, 1 and 3 commands respectively.

1. **Closed loop.** Native Python and Chrome each completed 18/18 runs. Across the two free-running implementations, corresponding final trunk positions differed by up to 46.73 mm. The largest gap at any scoring boundary was 66.08 mm.
2. **Trace fidelity.** Run the Python evaluator a second time in Chrome without suspending statements. Position, velocity, applied targets and torque matched byte for byte over all 9,000 decision boundaries. Each digest covers 500 rows of 137 little-endian float64 values.
3. **Matched observations.** Replay the browser's IMU, joint packets and full sent-command history through native code. The controller retains its own internal state. Across 261,000 driven targets the RMS difference was 0.00690 rad. The largest difference occurred at [decision 383, seed 1 in push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?clip=booster&condition=push&seed=1&trackFrame=383#cbwbt). Left hip yaw reached −0.721605 rad in Chrome and +0.089235 rad natively. The separate closed-loop trial ended with a 9.45 mm trunk gap.

Browser live timing counts active computation, including instrumentation. Suspending a step pauses its clock. A separate smoke test of official and hardware conditions completed six runs per platform with timing enabled. Timing and numerical decisions depend on the device, compiler, math library and architecture. All tests here are in simulation.

## Reproduction

The comparison used Apple arm64, Python 3.11.18, NumPy 2.4.6, MuJoCo 3.11.0 and Apple Clang. The browser used Chrome 159.0.8154.113, Pyodide Python 3.14.2 and NumPy 2.4.6. Use a local Python environment with SciPy 1.17.1 for the motion loader and Node with Playwright. Run the site locally in another terminal with `node tools/preview.mjs 8080`.

```sh
git clone https://github.com/fxxie2/cbwbt_blog "$HOME/cbwbt_blog"
git -C "$HOME/cbwbt_blog" checkout 2f02b5846564d38eb3c8d71ca83a524c323ab2f4
T2="$HOME/cbwbt_blog/code_t2"
RUN=$(mktemp -d)
mkdir "$RUN/web"
export SITE=http://127.0.0.1:8080/ HP_BROWSER=chrome
python tools/x2/booster/native.py "$T2" "$RUN/native"
node tools/x2/booster/browser.mjs "$RUN/web" > "$RUN/web/browser.log"
node tools/x2/booster/twin.mjs "$RUN/web/browser.log" "$RUN/web" > "$RUN/web/twin.log"
python tools/x2/booster/packets.py "$T2" "$RUN/web" > "$RUN/web/matched.log"
python tools/x2/booster/compare.py "$RUN/native" "$RUN/web" "$RUN/results.csv"
python tools/x2/booster/native.py "$T2" "$RUN/timed" --timed --modes official,hardware
ROUND=wall MODES=official,hardware node tools/x2/booster/browser.mjs
```

`portable.py` moves two local GCC functions to file scope, passes their captured values explicitly and translates function-level optimization directives. The WebAssembly binding replaces the import-time Linux build, retains both private simulation states and switches the deadline clock. Native Clang and WebAssembly floating-point operations differ. The [source hashes](sources.json) cover the upstream implementation and assets.

Use the [same engine and compiler sources as the X2 build](../README.md), with `MJ`, `CCD` and `SDK` pointing at those source trees. See [notices](../../../docs/lab/x2/booster/NOTICE.md) for licenses.

```sh
python tools/x2/booster/build.py "$T2"
python tools/x2/booster/compile.py "$T2" "$MJ" "$CCD" "$SDK"
```

## 中文说明

打开[种子 0 的硬件扰动仿真](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&clip=booster&condition=hardware&seed=0#cbwbt)，点击“跳到推扰”。在 4.52 秒时，左膝规划角为 32.3°，电机设定角为 34.9°，实际角度为 60.0°。控制器只能读惯导、关节读数、已发指令和参考动作。它必须自己估计指令延迟。单步观察队列、目标更新和真实物理步，就能看见三者怎样依次变化。

关闭计时后，两端都完成了同一段 10 秒动作的 18 局测试。浏览器开启与关闭逐行跟踪的 9,000 帧记录完全相同。将相同传感器与指令历史交给原生实现，26.1 万个关节目标的均方根差为 0.00690 弧度。[差异最大的一帧](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&clip=booster&condition=push&seed=1&trackFrame=383#cbwbt)出现在推扰工况第 383 帧。两端自行闭环运行时，这局最终躯干位置相差 9.45 毫米。作者论文的动作捕捉数据评测和真机测试均不在此样例的验证范围内。
