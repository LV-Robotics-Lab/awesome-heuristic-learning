# Two 998-byte traffic policies

[Highway](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?traffic=highway#drive) · [Roundabout](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?traffic=roundabout#drive) · [CarRacing-v3](../README.md) · [Source and licenses](../../../docs/lab/drive/traffic/NOTICE.md) · [Measured runs](results.csv) · [Error summary](summary.json)

## Read a decision

The highlighted yellow car decides once per second. The other vehicles have their own route, speed control and lane-change behavior. Select a task and seed above the scene. **Step line** advances to the next measured operation, **+1 frame** finishes a physical frame and **+1 s** completes the current control interval. **Finish** runs to a crash or the time limit. A seek button restarts the current seed and stops on the named branch, running to the end if that branch never occurs.

- On **Highway** seed 70040000, choose **Margin**. At 2 s the second search stage predicts a left move with −1.39 m clearance. The driver rejects this candidate. Use **Cut-in** to inspect a different branch involving the space a neighbor could gain. The dashed lines are candidate paths. Red indicates a negative margin. The solid amber trail shows recent simulated positions.
- On **Roundabout** seed 70040000, choose **Conflict**. At 0 s the forecasts for the driver and neighbor 2 end about 8.4 m apart after 1.35 s. The first clearance threshold is 10.8 m. **Inside** reaches a left request at 5 s that bypasses the arc tests. The driver’s approximate radii are 16 and 20 m. The two actual lane centers are at 20 and 24 m. The dashed arcs show the most recent pair tested, including rejected alternatives.
- **Explain** includes a crash example. Highway 70040001 reaches contact at frame 11 and roundabout 70040085 at frame 104. Continue to the decision boundary for the terminal reward. A crash can occur even when the last prediction looked safe.

The input is a normalized float32 matrix of five rows and five columns. Row 0 is the driver. Each row has a presence flag followed by x, y, vx and vy. The row number identifies a filled row in the scene, dots stand for absent rows, and hovering over a cell gives its full value. Rows are numbered afresh at each decision. A car outside the current camera may still be sensed. The table holds the decision input while the simulator advances. **Wide** and **Paths** change only the illustration.

The highway uses absolute driver features, relative neighbors and normalization scales of 200, 12, 80 and 80. The policy estimates intended lanes, retains one decision’s memory and tries three stages of simplified motion. The roundabout uses absolute features with scales of 100, 100, 15 and 15, including clipping the velocity components to ±15 m/s. Neither policy sees the scene, exact vehicle IDs or road graph. Commands 0–4 are left, hold, right, faster and slower.

## Reproduction boundary

The [release](https://github.com/ziangit/beating-driving-nns-with-1kb/tree/10c87b66fed2b8c02708f4b889f26abbb7154330) supplies the [highway](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/policies/highway.py) and [roundabout](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/policies/roundabout.py) rules. Each size refers to the Python file alone. The browser runs separately written JavaScript implementations of those algorithms and the relevant [HighwayEnv 1.12.2](https://pypi.org/project/highway-env/1.12.2/) defaults. For an optional read-only reference, select the GitHub entry under **Original**. Only that explicit selection fetches an upstream Python file, checked against a pinned SHA-256. The live source is local JavaScript.

| Environment | Cars | Physics | Limit | Target speeds |
| --- | ---: | ---: | ---: | --- |
| highway-fast-v0 | 21 | 5 Hz | 30 s | 20, 25, 30 m/s |
| roundabout-v0 | 5 | 15 Hz | 11 s | 0, 8, 16 m/s |

The browser builds each traffic scene with the seed, PCG64 draws and fixed [lane definitions](../../../docs/lab/drive/traffic/networks.js). It regenerates the initial cars and their destinations. The [dynamics](../../../docs/lab/drive/traffic/dynamics.js) update the discrete driver’s actuators, IDM following, MOBIL lane changes, bicycle motion, swept collisions and reward. The fast highway checks pairs involving the driver. The roundabout checks every pair. Scores are sums of one-second rewards. The two tasks have different reward scales and durations.

The [loop](../../../docs/lab/drive/traffic/engine.js) pauses immediately after each measured statement. **Calls** shows the suspended generators and instrumented helper invocations for that decision, including repeated projections. Skipped branches create no entries. Untagged arithmetic and individual math-library calls are omitted. Motion is drawn from the integrated poses. Color, labels, trees, viewing angle and projected paths are independent Canvas artwork. No actions, sensor frames or vehicle trajectories are loaded by the simulation.

## Measured results

Each row below is a separate set of seeds. The native run executes the original hash-checked Python policy on the installed environment, following [the heuristic part of the evaluation loop](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/evaluate.py#L45-L73). The independent page receives only a task and seed. Each column reports a mean return. Crash counts apply to both implementations.

| Task | Seeds | Python | Chrome | Crashes |
| --- | --- | ---: | ---: | ---: |
| Highway | 70040000–70040255 | 26.672494 | 26.672494 | 21/256 |
| Highway | 0–31 | 27.033726 | 27.033726 | 1/32 |
| Highway | 100–227 | 27.441261 | 27.441261 | 3/128 |
| Roundabout | 70040000–70040255 | 10.060710 | 10.060710 | 6/256 |
| Roundabout | 0–31 | 10.046875 | 10.046875 | 1/32 |
| Roundabout | 100–227 | 9.970052 | 9.970052 | 7/128 |

All 512 held-out runs matched the published [highway](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/highway256.csv) and [roundabout](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/roundabout256.csv) values for return at six decimals, mean speed at four decimals, episode length and crash flag. The [development history](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/hl_iterations.json) gives 27.24 with 3.1% crashes for highway Dev 2 and 10.12 with zero crashes for the roundabout. Those development numbers differ from these measurements. The [release summary](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/summary.json) lists DQN means of 25.8449 and 9.3455 respectively. No neural baseline was run here.

The full comparison covered 832 episodes, 16,615 discrete decisions, 128,425 physical steps, 1,619,341 vehicle states including resets, and 436,175 observation values. All discrete actions, lane IDs, target lane IDs, recorded highway memory, crash and pending-contact flags, episode lengths and stop reasons agreed. Floating-point calculations have small differences.

| Largest absolute difference | Highway | Roundabout |
| --- | ---: | ---: |
| Observation component | 5.69 × 10⁻¹⁴ | 2.99 × 10⁻⁸ |
| Position component, m | 2.28 × 10⁻¹³ | 2.61 × 10⁻⁶ |
| Heading, rad | 8.47 × 10⁻¹⁶ | 1.42 × 10⁻⁶ |
| Steering, rad | 1.68 × 10⁻¹⁵ | 2.08 × 10⁻³ |
| Return | 3.56 × 10⁻¹⁵ | 0 |

The table rounds error bounds upward. The largest steering discrepancy occurred at 0.0462 m/s on roundabout seed 70040003, frame 164. Version, platform and math-library differences can affect continuous dynamics. This check covers only the listed seeds and configurations.

## Run the checks

Use a separate trusted checkout of the pinned upstream release. The local verifier executes its two Python policies after checking their digests. It reads the result tables for comparison. Keep the temporary recordings outside the served directory. The measured environment was CPython 3.12.15 on macOS arm64, Node 26.15.0, Playwright 1.62.1 and Chrome 159.0.8154.113. Python dependencies for this run were highway-env 1.12.2, gymnasium 1.4.0, numpy 2.6.0, pandas 3.1.2, matplotlib 3.10.7 and pygame-ce 2.5.7.

From the repository root, with the dependencies installed, start a static server in a separate terminal.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Then run the native reference, full browser check and visible page tests.

```sh
UPSTREAM=/path/to/beating-driving-nns-with-1kb
OUT=$(mktemp -d)
export SITE=http://127.0.0.1:8080/
export HP_BROWSER=chrome
nice -n 12 python tools/drive/traffic/native.py "$UPSTREAM" "$OUT/native" --dev --roads "$OUT/networks.js"
cmp "$OUT/networks.js" docs/lab/drive/traffic/networks.js
OUT="$OUT/results" nice -n 12 node tools/drive/traffic/compare.mjs "$OUT/native"
CHECK_LINKS=1 nice -n 12 node tools/drive/traffic/ui.mjs "$OUT/native" "$UPSTREAM"
```

Leave `HP_BROWSER` unset to use Playwright’s Chromium. The UI test uses the local checkout for optional reference responses by default. Set `REMOTE_SOURCE=1` to exercise real GitHub reads. It also verifies rejection of a deliberately changed response. The UI test checks the actual projected outlines against native positions, the input table, forecast branches, a collision in each task, frame and line stepping, live playback, pause, source following, seed and task switching and both languages. The full layout pass covers 15 widths from 320 to 1376 pixels in four views per task and language.

## 中文说明

高速路和环岛分别运行一套 998 字节驾驶规则。字节数只计算作者的 Python 文件。浏览器执行独立编写的 JavaScript，原生核对工具在安装的 HighwayEnv 1.12.2 上执行哈希已核对的原版 Python。页面的“原始代码”默认跟随实际执行的 JavaScript，主动选择 GitHub 项才会请求固定版本的 Python 文本，核对后仅供阅读。

黄色自车每秒做一次决定。表格第一行是自车，其余四行对应可见邻车。输入还包括每行是否有效。高速路按相对位置和速度观测邻车，结合一轮记忆做三层搜索。环岛读取绝对坐标和速度，按多个时刻预测间距。环岛策略使用 16 米与 20 米的近似半径，实际车道中心半径为 20 米与 24 米。为便于核对，车辆前进时保留本次决策的输入。画面编号、车辆真实位姿、道路几何和预测图线都不会传回策略。

- 高速路 70040000 号选择“余量”，会停在第 2 秒的左移候选，第二层预测安全余量约为 −1.39 米。选择“并线”可查看邻车可能切入的判断。
- 环岛 70040000 号选择“冲突”，可见第一秒开始时对 1.35 秒后间距的预测约为 8.4 米，小于 10.8 米的门槛。选择“内圈”会停在第 5 秒，展示直接向左、跳过圆弧预测的分支。
- 在“讲解”里可分别查看高速路 70040001 号和环岛 70040085 号的实际碰撞，再继续运行到结算奖励。高速路每秒更新 21 辆车 5 次，环岛每秒更新 5 辆车 15 次。

两项共实测 832 局、16,615 条离散指令和 128,425 个物理子步。指令、车道、碰撞标记、步数与终止原因全部一致。按原始记录精度核对，留出集 512 局的回报、平均车速、步数和碰撞标记都吻合。高速路留出集均分 26.6725、碰撞 21 次，环岛均分 10.0607、碰撞 6 次。两组开发种子和作者日志有差异，详见上表。神经网络基线仅引用作者数据，未重新运行。

连续量存在细小差异。环岛坐标分量最大误差约 2.61 微米，最显著的转角差异约 0.00208 弧度，出现在车速仅 0.0462 米每秒时。复测脚本会逐个子步核对所有车辆。页面测试还会读取真正画出的车身轮廓，与原生位置投影对照，并检查逐行、暂停、播放、中英文和 15 种宽度下的布局。运行命令与依赖版本见上文。
