# Pixel Code Policy · Push-T

[Run seed 1001](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushSeed=1001#pixel) · [Try a timeout](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushSeed=1179#pixel) · [Original videos](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-pixel) · [Results by seed](results.csv) · [Versions and counts](summary.json) · [Source notices](../../docs/lab/pixel/NOTICE.md)

A blue disc must push a T onto the green target. The controller gets **one 96 × 96 RGB observation and two measured disc coordinates**. It estimates the T from image evidence and fits a soft silhouette with SciPy. A learned contact model predicts how potential pushes would move it. The next camera observation can cause a new plan, a retreat or an escape from an overlap.

The [authors' release](https://github.com/Jianghanxiao/PixelCodePolicy/tree/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f) includes the [Push-T controller](https://github.com/Jianghanxiao/PixelCodePolicy/tree/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f/sim_tasks/push_t) fitted from 206 demonstrations. This example runs that published program on a simulated benchmark. It does not repeat program discovery, train another model, run Diffusion Policy, exercise physical hardware or reproduce the other Pixel Code Policy tasks.

## Reading the experiment

- **Call** advances one selected Python return. **Target** advances through the next simulated command. **Run** continues the episode. **Review** seeks within the operations computed in this session. At the end **Replay** revisits that history and **Reset** reruns the controller from the seed.
- The large canvas uses the actual post-solve body poses. The green region is the true benchmark target. Blue dots show upcoming disc targets and the orange cross marks the current command. The dashed orange contour is a visual estimate or model prediction, depending on the highlighted operation.
- **RGB** holds the last frame used for a decision. The disc can move between decisions. **Δ** shows the controller's returned brightness evidence, mapped to grayscale before masking. The numbers beside the board show live simulation values. Neither block coordinates nor coverage are passed to the policy.
- **Live trace** lists selected returns in order. Its row numbers index visits within a decision. The source button below the listing identifies the actual caller file and line. **Calls** uses Python frame ancestry and retains repeated fits. Choose a visit to restore the corresponding scene. **Targets** distinguishes the first eight rows from the unused lookahead. **Original** follows source and exposes the fitted JSON and all 9,216 float32 background values.

## Comparison

The [published evaluator](https://github.com/Jianghanxiao/PixelCodePolicy/blob/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f/claude_exploration_setup/push_t/eval_pusht.py) receives 16 XY targets at each prediction and issues at most the first eight at 10 Hz. Each command advances ten 10 ms physics ticks. Success requires strictly more than 95% coverage. Episodes stop on success or at 300 commands. Reward is the smaller of 1 and coverage divided by 0.95. A seed's score is its highest reward.

The [reported reference](https://github.com/Jianghanxiao/PixelCodePolicy/blob/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f/claude_exploration_setup/README.md#push-t) and two independent local runs agree on success counts. Each browser episode starts from the seed. The browser never receives the native trajectory or a solution.

| Seeds, inclusive | Reported success | Native success | Chrome success | Same verdict | Same step count | Same complete command sequence |
|---|---:|---:|---:|---:|---:|---:|
| 1000–1499 | 495/500 | 495/500 | 495/500 | 500 | 477 | 472 |
| 100000–100049 | 50/50 | 50/50 | 50/50 | 50 | 49 | 48 |

The native and Chrome mean peak rewards were both 0.9919874178 on the first set and 1.0 on the second. Both timed out on 1179, 1378, 1426, 1442 and 1467. The browser issued 69,922 commands across 8,972 decisions. The trace recorded 98 escapes, 167 hold plans and 148 calls to the second-push lookahead. The 550 per-seed outcome, step and action-comparison records were unchanged when recording was disabled.

**Trajectory differences matter.** Thirty seeds produced at least one different command. For seed 1000 the first difference in the 16-row predictions was at decision index 12. The first changed command had index 104 and the first changed image was frame 105. Both runs still completed in 154 steps. Native CPython and browser Pyodide have different numerical library builds. These tests do not isolate a single numerical routine as the cause. The CSV uses zero-based indices, frame 0 for reset and −1 for no difference. Each changed image stream was preceded by a command difference.

**Environment check.** Separately, the Node test feeds the original native commands to the same WebAssembly engine. This isolates the environment from differences in closed-loop predictions. All 70,495 RGB frames including resets matched byte for byte. The test compares 700,000 snapshots at 100 Hz including 550 initialization ticks. The disc coordinates, velocity and accumulated contact counts matched exactly. Maximum absolute error over the remaining body fields was below 8 × 10⁻¹². Maximum coverage error was 1.86 × 10⁻¹⁴ or less. The closed-loop results in the table come from fresh browser decisions. Separately, a second native run on 1000 and 1001 gave byte-identical images and body snapshots and the same actions. Native coverage and reward values varied by up to 3.34 × 10⁻¹⁶ between processes.

## Implementation

The [manifest](../../docs/lab/pixel/release.json) pins the Python sources, fitted files and configuration. [runtime.js](../../docs/lab/pixel/runtime.js) verifies their SHA-256 values before restoring the upstream layout in Pyodide. The authors' bundle loader separately verifies the three artifacts. The original policy code receives its observations through the released runtime. The site shares the existing PyBot interpreter and HL-Image wheels. A cold visit transfers around 43 MB before HTTP compression.

[evaluate.py](../../docs/lab/pixel/evaluate.py) supplies the Gym adapter and inserts four suspension points into the in-memory evaluator, after reset, after prediction, before a physics step and after a physics step. [observe.py](../../docs/lab/pixel/observe.py) records selected PY_RETURN events and reads caller file names, line numbers and returned values. The gallery keeps the unmodified original evaluator available in the source viewer. [integrity.mjs](integrity.mjs) compares a second unsuspended run of that exact function and tests the effect of withholding the first camera frame in an isolated diagnostic.

On seeds 1000, 1001, 1179 and 100019, the unsuspended and interactive browser evaluators gave identical SHA-256 digests for the complete RGB stream and the issued XY and coverage arrays. In the diagnostic on seed 1001, the original camera frame produced `push` with first target (385.486, 480.025). Replacing only that frame with white while holding the initial physics state fixed produced `search` with target (415, 443), the disc’s current position. The gallery never substitutes images during episodes.

The environment is a port of the `pixels_agent_pos` mode of gym-pusht 0.1.5. [world.c](world.c) links the actual Chipmunk2D source shipped in Pymunk 6.11.1. It preserves the legacy position-before-angle initialization, the offset centre of gravity, the crossbar's repeated inertia term, the kinematic disc, zero damping and default shape friction. [engine.js](../../docs/lab/pixel/engine.js) applies the reference proportional and derivative gains of 100 and 20. The two convex pieces of each T permit pairwise intersection clipping for coverage. [camera.c](camera.c) renders the debug shapes in physics-engine order, including outlines, rounded caps and contact marks, then samples the 512 × 512 image with fixed-size OpenCV-compatible bilinear weights.

### Repeating the checks

Use CPython 3.10 for the native run. `unpack.py` restores the minimal release from the included byte-exact copies. An independent checkout at the pinned commit also works as the source directory. The headless comparator needs the RGB environment only. The dependency list uses headless OpenCV and omits the optional keypoint pipeline. Run from the repository root.

```sh
work="$(mktemp -d)"
python3.10 -m venv "$work/py"
"$work/py/bin/python" -m pip install -r tools/pixel/requirements.txt
"$work/py/bin/python" -m pip install --no-deps gym-pusht==0.1.5
"$work/py/bin/python" tools/pixel/unpack.py "$work/source"
nice -n 12 "$work/py/bin/python" tools/pixel/native.py "$work/source" "$work/ref" --seeds 1000:1500
nice -n 12 "$work/py/bin/python" tools/pixel/native.py "$work/source" "$work/ref" --seeds 100000:100050
```

Use Node 26 with Playwright and Chrome. Start `python3 -m http.server 8080 --bind 127.0.0.1 --directory docs` in a separate terminal. Run the following in the same shell as the native commands. A short comparison accepts a final list of seeds such as `1000 1001 1179`. The full run uses both sets above.

```sh
export SITE=http://127.0.0.1:8080/ HP_BROWSER=chrome
nice -n 12 node tools/pixel/compare.mjs "$work/ref" "$work/checked"
nice -n 12 node tools/pixel/integrity.mjs
nice -n 12 node tools/pixel/ui.mjs "$work/screens"
```

To rebuild the included physics module, use Python 3.12 or later, [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) and the [Pymunk source distribution](https://pypi.org/project/pymunk/6.11.1/#files). The build checks the archive hash. It does not require a Python installation of Pymunk.

```sh
python3.12 tools/pixel/build.py "$WASI_SDK_PATH" "$work/pymunk-6.11.1.tar.gz" --out "$work/world.wasm"
cmp "$work/world.wasm" docs/lab/pixel/world.wasm
```

## 中文说明

[从种子 1001 开始](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&pushSeed=1001#pixel) · [查看未完成案例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&pushSeed=1179#pixel) · [原作视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pixel)

浏览器运行作者公开的 Push-T 策略和拟合文件。策略读取一张 96 × 96 的 RGB 图和实测圆盘坐标，用视觉估计 T 块位姿，用拟合接触模型筛选可行推法。每次预测 16 对目标坐标，以 10 Hz 最多执行前 8 个。大图显示实际接触仿真，小图保留最近一次决策读取的图像。橙色虚线显示当前视觉拟合或模型预测。策略看不到仿真器内部的方块位姿、接触或覆盖率。

点击“调用”前进到下一次记录的函数返回，点击“单步”执行到下一个物理动作。回看滑块只访问本轮现场计算出的记录。“原始代码”可以查看完整 Python、拟合参数和背景亮度数组。任务结束后，“回放”重看本轮记录，“重跑”用同一种子重新计算。

另取种子 1000、1001、1179、100019，在浏览器里直接调用原始评估函数。它与可暂停版本的相机图像序列、下发坐标和覆盖率逐值相同。独立测试中保持种子 1001 的初始状态不变，只将首帧换成白图，策略从推向 (385.486, 480.025) 转为搜索，并保持在 (415, 443)。演示始终使用真实仿真相机图。

两端留出集均为 495/500，标准集均为 50/50。550 个种子的成败逐一一致，完整下发坐标序列有 520 个种子逐值一致。余下 30 个种子出现动作差异。种子 1000 在两端都用 154 步完成，但第 105 个动作已经不同。未通过的种子是 1179、1378、1426、1442 和 1467。成功要求覆盖率严格大于 95%，上限为 300 个动作。

为单独核验环境，另将原生动作输入同一 WebAssembly 物理模块，比对含复位在内的 70,495 张 RGB 图以及 700,000 个物理状态。相机图逐字节相同，覆盖率绝对误差不超过 1.86 × 10⁻¹⁴。两次原生运行种子 1000 和 1001 时，图像、物理状态和动作相同，覆盖率和奖励的浮点数值有不超过 3.34 × 10⁻¹⁶ 的差异。上表成功率由浏览器自行闭环决策得到。本例只核验这项仿真任务的已发布策略，不涵盖训练、程序发现、其他任务或实体机器人实验。
