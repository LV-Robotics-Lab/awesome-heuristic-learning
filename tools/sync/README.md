# Does the highlighted operation match the moving robot?

[Browser check](browser.mjs) · [Run details](report.json)

The browser test pairs a real module worker with a second simulation in the same browser. Both use the site's assets and WebAssembly. The second simulation advances each task's generator directly, bypassing the site's playback scheduler. It independently counts the physics steps on every operation. The two simulations share the controller and evaluator, so this checks synchronization. For native comparisons, see the notes for [Wuji](../wuji/), [PiPER](../copula/), [Five Demos](../fivedemos/), [Revo3](../ball/) and [the pen](../pen/).

## Run locally

Serve the `docs` directory and use Node.js 22.18+ with Playwright. These commands assume Google Chrome is installed. Omit `HP_BROWSER=chrome` to use Playwright's Chromium instead. The URL can also be a deployed site root ending in a slash.

~~~sh
python3 -m http.server 4348 --bind 127.0.0.1 --directory docs
~~~

From a second terminal in the repository root, run all 30 cases or select a subset by regular expression.

~~~sh
HP_BROWSER=chrome HP_REPORT=/tmp/sync.json node tools/sync/browser.mjs http://127.0.0.1:4348/
HP_CASE='wuji-pinky|copula-disturb|five-disturb' HP_BROWSER=chrome node tools/sync/browser.mjs
~~~

The harness mounts the production worker, Three.js stage, code rows and trace panel in a local test page. It sends the same messages as the playback controls. This isolates the simulation, line trace and renderer from page routing, network latency and animation-frame timing.

## What gets checked

- Each yield must account for all elapsed simulation time through its logged `mj_step` calls. Returning from a generator cannot advance physics silently. A value assignment can change a target without moving an object. The test checks both the simulated time and the pose before and after such lines.
- At the sampled frames the worker must match the direct simulation's operation sequence, nested calls, line, values, visits, completion state, readout and task-specific observations. Expanded trace rows must match that packet. The test recomputes positions in a separate MuJoCo data buffer from integrated joint positions and compares every worker position and rotation at Float32 precision.
- After each draw, the test compares every articulated mesh or body group's world matrix against the matching transform. It also checks that the approach changes the canvas, that a pause keeps the canvas fixed, and that reset restores the initial image.
- The sequence exercises slow mode just before and after its 520 ms threshold, single-line stepping, pause, ordinary playback with a controlled time budget, jumps to decisions, finish and reset. Simulators execute all intervening physics steps. Only the selected states are rendered for comparison.

## Coverage

The [recorded run](report.json) used Chrome 159.0.8154.113. Counts include the partial runs before resets. Operator visits and physics steps refer to the direct simulation. Frames count the worker snapshots compared to it.

| Family | Cases | Operation visits | Physics steps | Frames checked | World matrices |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wuji | 4 | 460,375 | 66,224 | 113 | 2,650 |
| INTACT-Zero-HL | 10 | 395,887 | 51,761 | 339 | 7,397 |
| Five Demos | 9 | 27,380 | 54,046 | 190 | 14,494 |
| Revo3 | 3 | 141,074 | 20,153 | 66 | 3,894 |
| Dex5-S | 4 | 72,176 | 48,096 | 98 | 4,704 |
| Total | 30 | 1,096,892 | 240,280 | 806 | 33,139 |

Specific checks include Pinky's first sensor branch at 0.710 s, all 20 Wuji targets per command, the PiPER force window and both recovery paths, a three-policy comparison that leaves the live world untouched, the recorded-command control in Five Demos, all 21 Revo3 wave outputs and the 22 decoded Dex5-S targets. The Five Demos control must report the tape header without advancing time, exactly 120 two-step settling visits and one stationary scoring visit. Expected task failures are part of the test. A failed grasp and a mismatched frame have different meanings.

## 中文说明

测试让网页的真实仿真线程与另一份逐行运行的仿真并行对照。逐次检查每条指令记录的物理步数是否与时间增量一致，并在指定时点核对当前行、变量、调用链、传感器、物体位姿与 Three.js 实际绘制时的世界变换矩阵。暂停必须保持画面不动，重置必须恢复初始画面。30 组用例共抽查 806 个渲染状态，覆盖单步、慢放、普通播放、关键分支与结束判定。两份仿真共用策略和评测实现，原生结果对照见各实验的复现说明。
