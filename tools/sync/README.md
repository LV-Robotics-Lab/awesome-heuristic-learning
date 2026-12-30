# Does the highlighted operation match the moving robot?

[Browser check](browser.mjs) · [Run details](report.json)

The browser test pairs a real module worker with a second simulation in the same browser. Both use the site's assets and WebAssembly. The second simulation advances each task's generator directly, bypassing the site's playback scheduler. It independently counts the physics steps on every operation. The two simulations share the controller and evaluator, so this checks synchronization. For native comparisons, see the notes for [the Gymnasium tasks](../lbg/), [EnvPool](../envpool/), [G1](../g1walk/), [Hopper](../hopper/), [Wuji](../wuji/), [PiPER](../copula/), [Five Demos](../fivedemos/), [Revo3](../ball/) and [the pen](../pen/).

## Run locally

Serve the `docs` directory and use Node.js 22.18+ with Playwright. These commands assume Google Chrome is installed. Omit `HP_BROWSER=chrome` to use Playwright's Chromium instead. The URL can also be a deployed site root ending in a slash.

~~~sh
python3 -m http.server 4348 --bind 127.0.0.1 --directory docs
~~~

From a second terminal in the repository root, run all 52 cases or select a subset by regular expression.

~~~sh
HP_BROWSER=chrome HP_REPORT=/tmp/sync.json node tools/sync/browser.mjs http://127.0.0.1:4348/
HP_CASE='wuji-pinky|copula-disturb|five-disturb' HP_BROWSER=chrome node tools/sync/browser.mjs
~~~

The harness mounts the production worker, Three.js stage, code rows and trace panel in a local test page. It sends the same messages as the playback controls. This isolates the simulation, line trace and renderer from page routing, network latency and animation-frame timing.

## What gets checked

- Each yield must account for all elapsed simulation time through its logged physics calls. In Ant and HalfCheetah, a call to `d.step()` or `data.step()` advances five MuJoCo steps. Ant's candidate trajectories run on a scratch state. Each of the 96 rollouts takes 50 steps and leaves the displayed robot still. Returning from a generator cannot advance physics silently. A value assignment can change a target without moving an object. The test checks both the simulated time and the pose before and after such lines.
- At the sampled frames the worker must match the direct simulation's operation sequence, nested calls, line, values, visits, completion state, readout and task-specific observations. Expanded trace rows must match that packet. The test recomputes positions in a separate MuJoCo data buffer from integrated joint positions and compares every worker position and rotation at Float32 precision.
- After each draw, the test compares every articulated mesh or body group's world matrix against the matching transform. It also checks that the approach changes the canvas, that a pause keeps the canvas fixed, and that reset restores the initial image.
- The sequence exercises slow mode just before and after its 520 ms threshold, single-line stepping, pause, ordinary playback with a controlled time budget, jumps to decisions, finish and reset. Simulators execute all intervening physics steps. Only the selected states are rendered for comparison.

## Coverage

The [recorded run](report.json) used Chrome 159.0.8154.113. Counts include the partial runs before resets. Operator visits and physics steps refer to the direct simulation. Frames count the worker snapshots compared to it.

| Family | Cases | Operation visits | Physics steps | Frames checked | World matrices |
| --- | ---: | ---: | ---: | ---: | ---: |
| G1 | 1 | 400,072 | 19,051 | 39 | 1,365 |
| Hopper backflip | 4 | 33,469 | 16,236 | 113 | 452 |
| Ant | 3 | 19,215 | 10,045 | 65 | 845 |
| EnvPool | 14 | 106,401 | 49,953 | 307 | 2,881 |
| Wuji | 4 | 460,375 | 66,224 | 113 | 2,650 |
| INTACT-Zero-HL | 10 | 395,887 | 51,761 | 339 | 7,397 |
| Five Demos | 9 | 27,380 | 54,046 | 190 | 14,494 |
| Revo3 | 3 | 141,074 | 20,153 | 66 | 3,894 |
| Dex5-S | 4 | 72,176 | 48,096 | 98 | 4,704 |
| Total | 52 | 1,656,049 | 335,565 | 1,330 | 38,682 |

The physics totals count only the world visible on the left. For Ant MPC and the staged HalfCheetah search, the frame test covers candidate evaluation and the first committed decision through resets. All other cases also run to their terminal state. The [Ant trajectory check](../lbg/ant-check.mjs) accepts separate native fixtures for full episodes.

Specific checks include Pinky's first sensor branch at 0.710 s, all 20 Wuji targets per command, the PiPER force window and both recovery paths, a three-policy comparison that leaves the live world untouched, the recorded-command control in Five Demos, all 21 Revo3 wave outputs and the 22 decoded Dex5-S targets. The Five Demos control must report the tape header without advancing time, exactly 120 two-step settling visits and one stationary scoring visit. Expected task failures are part of the test. A failed grasp and a mismatched frame have different meanings.

## Other checks

Run these from the repository root. The Classic tests load the SHA-256 checked Acrobot tree from a local archive when available and otherwise use the pinned upstream copy. The Python tests require Chrome with JSPI and access to the classifier and its dependencies.

~~~sh
SITE=http://127.0.0.1:4348/
export HP_BROWSER=chrome
node tools/sync/controllers.mjs
node tools/sync/classic.mjs
node tools/sync/classic-ui.mjs "$SITE"
node tools/sync/flow.mjs
node tools/sync/flow-ui.mjs "$SITE"
node tools/sync/compact.mjs "$SITE"
node tools/sync/python.mjs "$SITE"
~~~

- [Controllers](controllers.mjs) checks the order of observation, calculation and physics in the 14 EnvPool controllers. [Classic](classic.mjs) checks all 15 policy choices. Set `BASELINE` to the `docs/lab` directory of another checkout for an additional trajectory comparison.
- [Classic UI](classic-ui.mjs) clicks Step until the third decision in each policy. It checks the code, values, action label and the transforms actually drawn by Three.js and Canvas. In the recorded browser, 393 visits produced 1,236 checked transforms. The 30 pending discrete actions were still waiting for `env.step`.
- [Flow](flow.mjs) checks controller decisions against separate calls to the same solvers. [Flow UI](flow-ui.mjs) uses Chrome software rasterization for exact pixel comparisons. It checks both drawn fields through the sloshing height stop and around the first change of vortex phase interval. The English and Chinese runs sampled 472 canvases across 580 Step clicks.
- [Compact](compact.mjs) checks digit recognition, speech, language identification and tank predictions against the visible output. [Python](python.mjs) compares PyBot and HL-ImageNet pauses, call trees and review steps with events sent by their workers. While Python is paused, selecting a future line must leave the current line, values and call path intact.

## 中文说明

测试让网页的真实仿真线程与另一份逐行运行的仿真并行对照。逐次检查每条指令记录的物理步数是否与时间增量一致，并在指定时点核对当前行、变量、调用链、传感器、物体位姿与 Three.js 实际绘制时的世界变换矩阵。暂停必须保持画面不动，重置必须恢复初始画面。52 组用例共抽查 1,330 个渲染状态和 38,682 个世界变换矩阵，覆盖单步、慢放、普通播放、关键分支与结束判定。Ant MPC 和分阶段搜索的 HalfCheetah 抽查到第一次提交动作，其余任务也运行到终止条件。Ant 的候选轨迹在独立状态中计算，物理步数只统计左侧可见的仿真。两份仿真共用策略和评测实现，原生结果对照见各实验的复现说明。
