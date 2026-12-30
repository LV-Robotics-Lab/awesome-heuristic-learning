# Air hockey with a three-joint arm

[Open seed 10](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hockey=improved&hockeySeed=10#air-hockey) · [Chase on seed 17](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hockey=initial&hockeySeed=17#air-hockey) · [Episode results](results.csv) · [Numerical checks](summary.json) · [Source and notices](../../docs/lab/air-hockey/NOTICE.md) · [中文说明](#中文说明)

## See where the shot comes from

The [released benchmark](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/tree/2bd51cd08927dbf120f606d974861609e8b5ed28) gives a planar arm up to 500 frames to put a puck through a 10 cm opening. On **Predict · v4**, seed 10, two different kinds of contact happen in the same run.

1. Choose **First contact** to stop at the overlap test in frame 32. The strike command is zero. Follow **Step line** through the normal, separation and relative velocity. The first new contact point is still pending when the two disks first touch.
2. Choose **Launch**. Frame 47 has a full-strength command and a real overlap. The environment sets the puck speed to 6 m/s, using its own direction toward the goal center. **Calls** follows the current invocation through `tick › step › impact`. **+1 frame** completes the suspended frame, or advances one frame from a completed one.
3. **Finish** reaches the goal at frame 53 with two contacts, one rail frame and a return of 12.238805. Choose **Explain** for three independently computed outcomes on the selected seed and a fresh 60-run comparison. **First contact** and **Launch** restart the solver. When a controller never touches the puck, **First contact** runs to the time limit.

The top view uses the current joint angles and puck coordinates. The blue circle is v4’s forecast, the orange cross is the simulator’s current arm target, and the arrow shows puck velocity direction with a compressed length. The trail contains positions from this run. Turning off **Guides** only changes drawing. At normal playback the listing shows the last completed operation, and **Calls** retains the executed steps of that cycle. **Step line** and **Line by line** expose partial updates, including each of the three joint visits. Selecting an earlier visit inspects its value while keeping the current scene.

## Which controller and physics run?

The site runs an independent [JavaScript implementation](../../docs/lab/air-hockey/kernel.js) of the [Python simulator](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/air_hockey_env.py#L182-L314) and the three policies used in the development comparison. Each run starts from the integer seed. There is no stored action sequence, trajectory or movie. The simulator advances at 30 Hz. The display starts at quarter speed so the short shots are visible.

- [Predict · v4](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/policies/air_hockey.py#L136-L272) reads mallet position, puck position and velocity from the 13-component float32 observation. It projects the moving puck up to 0.25 s ahead, approaches from behind, sometimes detours around it and decides when to strike.
- [Chase](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/policies/air_hockey.py#L78-L94) reads only puck position. It always leaves strike off.
- [Random](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/policies/base.py#L19-L30) ignores the observation and uses the separately seeded action space.

The action contains two normalized coordinates and a strike value. When strike exceeds 0.5, the environment overrides those coordinates with a point beyond the puck on a line toward goal center. The controller’s off-center aim affects approach. The environment determines the assisted launch direction. Inverse kinematics computes the three targets for links of length 22, 16 and 10 cm. Each joint moves by at most 0.2 rad per frame. The arm can miss.

The puck retains 99.3% of velocity per frame. The simulator tests disk overlap after motion and resolves separation before applying either a normal impulse or an assisted launch. Both long rails set the outgoing y velocity to a negative value in the release, so repeated lower-rail contacts are possible. Rail frames count once per step. Only the mallet collides with the puck. The decorative rink, markings, link shells and catch tray have no physical effect.

A new contact earns 1, a goal earns 10 and positive horizontal velocity contributes 0.05 × vx / 3. Each frame costs 0.01. A goal requires x ≥ 0.590 m and |y| ≤ 0.050 m after wall handling. **Chase on seed 17** times out with 22 hits and a return of 18.157756. Return and goal rate measure different things.

## Development comparison

The [published results](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/README.md#L41-L48) round the three returns to 11.86, 2.31 and −0.95. The same [20 development seeds](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/envs.py#L11-L15) produced the following measurements.

| Policy | Goals in both runs | Steps | Native mean | Chrome mean | Identical closed-loop actions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Predict · v4 | 20/20 | 989 | 11.858199088 | 11.858199088 | 989/989 |
| Chase | 1/20 | 9,531 | 2.306027188 | 2.306027105 | 8,750/9,531 |
| Random | 3/20 | 8,717 | −0.952470994 | −0.952470994 | 8,717/8,717 |

**Independent simulations.** Chrome and CPython received the same seeds and evolved their own feedback. Every initial observation, v4 branch record, contact flag, rail flag, goal, timeout and stopping step matched. The largest final return difference was 1.721 × 10⁻⁶, in Chase. Floating-point differences accumulate through repeated contacts and can change later observations. Its maximum absolute action-component difference was 6.378 × 10⁻⁶. Both other controllers matched every action, with maximum final return error below 2 × 10⁻¹⁵.

**Same observations.** In a second, isolated controller test, all 19,237 float32 action vectors agreed element by element when given Python’s own observations. These test inputs remain outside the gallery. The [per-episode table](results.csv) reports independent closed-loop results. A blank forecast column means that policy has no forecasting step. Joint speed, mallet state and puck state are separate measurements.

**Scope.** This covers the default single-arm `AirHockeyArm-v0` task, seeds 0–19. The [factory](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/policies/factory.py#L25-L35) maps `tuned` to the improved class and exposes no separate historical v1 implementation. Holdout performance, policy generation, two-player play, hardware transfer and the model XML are outside this comparison. The benchmark uses analytic planar physics.

## Reproduce the checks

The recorded configuration used arm64 macOS, CPython 3.12.15, NumPy 2.3.5, Gymnasium 1.4.0, Node 26.15.0, Playwright 1.62.1 and Chrome 159.0.8154.113. Use a Python environment with NumPy and Gymnasium and a Node environment with Playwright and a browser. Set `UPSTREAM` to a separate local copy of revision `2bd51cd08927dbf120f606d974861609e8b5ed28`. Run the following from the gallery repository root.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

In a second terminal, with `UPSTREAM` set, run the comparisons one at a time. Omit `HP_BROWSER` to use Playwright’s installed Chromium.

```sh
export SITE=http://127.0.0.1:8080/
export PYTHON=python3
export HP_BROWSER=chrome
work="$(mktemp -d)"
OUT="$work" nice -n 12 node tools/air-hockey/compare.mjs "$UPSTREAM"
SHOTS="$work/screens" nice -n 12 node tools/air-hockey/ui.mjs "$UPSTREAM"
```

- [native.py](native.py) verifies nine source hashes, runs the unmodified upstream evaluator without its output ledgers, then captures intermediate Python values in a separate traced run. It checks each score and length against the uninstrumented run.
- [compare.mjs](compare.mjs) runs the gallery’s actual runner and checks 847,736 emitted operations, including repeated servo visits and calls to inverse and forward kinematics. It verifies branch records against Python and separately supplies identical inputs. `OUT` writes [summary.json](summary.json) and [results.csv](results.csv) to the requested directory. The site reads neither file during simulation.
- [ui.mjs](ui.mjs) examines the transformed Canvas paths for all three joints, the mallet and puck against poses reconstructed from Python. The checks include all 60 resets and end states, the first frame’s 60 operations, all 53 playback frames on seed 10, pausing, line stepping, event buttons, calls, source selection, a failed digest, English and Chinese layouts and link restoration. Across 333 checked scenes the largest center error measured below 0.001 CSS pixel. The 89 layout checks cover widths from 320 to 1,376 px and expanded view. By default the optional source requests are answered with local upstream files. Set `REMOTE_SOURCE=1` to test direct GitHub retrieval as well.
- [random.js](../../docs/lab/air-hockey/random.js) implements the two independent integer-seeded PCG64 streams and reproduces single-rounding affine sampling. [bearing.js](../../docs/lab/air-hockey/bearing.js) refines the angle from `atan2` using a fixed-point residual. Math library and architecture changes can affect last digits. The assertions and numerical thresholds are visible in the test files.

## 中文说明

[打开预判策略的 10 号起点](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hockey=improved&hockeySeed=10#air-hockey) · [追球策略的 17 号起点](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&hockey=initial&hockeySeed=17#air-hockey)

选择“首次接触”，会停在第 32 帧球拍和球刚发生重叠的判定行。此时出击量为零，继续单步可看普通碰撞如何改变球速。选择“首次发射”，会停到第 47 帧，仿真器把球速设为每秒 6 米。“下一帧”会完成当前帧，若当前帧已经完成则再推进一帧。第 53 帧进球，全局接触两次，触墙一帧，总回报 12.238805。

控制器给出两个目标坐标和一个出击量。出击量超过 0.5 时，环境会主动把球拍目标改到球的前方，瞄准球门正中。只有实际接触才有辅助发射。预判策略可以通过偏瞄改变接近路径。追球策略只看球位，关闭出击。随机策略忽略观测，使用另一个独立设种的随机流。上下两条长边都按原版把纵向速度设为负值。

页面用 JavaScript 独立实现作者的解析动力学，按 30 Hz 积分，默认四分之一速显示。机械臂、球拍和球按本次计算的状态绘制。“调用”展开当前轮真实的嵌套函数、执行顺序和重复次数。“原始代码”默认跟随正在执行的 JavaScript 行，选择 GitHub 文件时才从原仓库取回 Python 文本并核验摘要。“讲解”另算三种策略的本局终点和全部开发集结果，不改变当前回合。

对照原版 Python 和 Chrome，两边各自闭环运行 20 个开发起点。预判、追球、随机分别进球 20、1、3 次。60 局的进球、触球帧、触墙帧和终止步均相同。追球策略在反复碰撞后出现微小浮点偏差，单局回报最大差约 0.00000172。单独给定同一批 Python 观测时，19,237 次动作向量全部逐项相同。17 号追球局有 22 次触球，回报 18.157756，却超时未进球，说明高回报并不等同于进球。

上方命令会重新运行原版开发集和浏览器实现。数值及画面核对限定于这三种策略、单臂解析仿真和开发种子 0 至 19。未测试保留集、双人对战或实体机器人。
