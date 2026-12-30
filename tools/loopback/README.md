# Loopback HL in the browser

[Fly the lander](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#loopback) · [Rounding failure](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?bench=corridor&controller=candidate&stress=round&seed=101#loopback) · [Source and license](../../docs/lab/loopback/NOTICE.md) · [Episode scores](results.csv) · [Audits](audit.csv) · [中文](#中文说明)

## Two experiments to try

- Choose **Power loss** on the default flight. The engine efficiency falls on step 19. Step through `obs`, `predict_raw`, `select_action` and `eff_thrust`. The orange rocket uses the compiled controller. The pale outline uses the original anchor. On seed 102 their final scores are 0.6895 and 0.1123. Both rockets finish above the pad. The benchmark gives a continuous score and has no landing-success flag.
- Open the [submarine with the rejected update](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?bench=corridor&controller=candidate&stress=round&seed=101#loopback). Choose **First 161** and follow the second `delta` to `if px >= 162.0`. On seed 101 this candidate scores 0.7893 under clean sensing and 0.0034 with rounding. The retained program scores 0.6186 under both settings.

The instances share the seed and disturbance settings. Each controller observes its own evolving state. The pale comparison runs the anchor unless you choose **Anchor** or **Rejected trial**, in which case it runs **Compiled**. **Finish** computes the remaining steps. Event buttons restart the two simulators and run to the selected operation. The yellow cross in **Sensor noise** marks the last measured position. The line to it starts at the true position when sampled, before the actuator update.

## Which physics runs?

The browser runs the original standard-library Python evaluators in [Pyodide 314.0.8](https://github.com/pyodide/pyodide/releases/tag/314.0.8). The Canvas scenes and the playback clock are gallery additions. They draw current state, commands, targets and past positions from this execution. The vehicle outlines do not participate in collision detection.

| Release task | Steps | Observations → action | What changes the result |
|---|---:|---|---|
| [sensor_fusion_lander](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/loopback_hl/complex_tasks.py#L108-L216) | 40 | 10 → throttle and torque | Wind, tilt, gravity, damping and engine efficiency. The flame shows effective thrust. There is no fuel state. Altitude is bounded below by zero. |
| [quantized_corridor](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/loopback_hl/tasks.py#L794-L858) | 30 | 6 → 3 scores → one thrust setting | Lateral current and momentum. Outside ±0.55, the step reward drops to one fifth. The two lanes visualize one axis. |
| [sticky_navigation](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/loopback_hl/tasks.py#L984-L1057) | 32 | 8 → two thrust components | Inertia and goal distance. Entering the disk of radius 0.36 accumulates a penetration cost. The point vehicle may cross it. |
| [regime_stabilizer](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/loopback_hl/tasks.py#L1205-L1268) | 36 | 6 → one signed force | Each rail shows a nonlinear 1D oscillator. Gain switches on step 19. Position, speed and changes in applied control affect reward. |

The lander score combines 65% mean tracking reward and 35% terminal accuracy, less penalties, with a floor of zero. Across the 96 lander runs below, the lowest observed post-step altitude was 0.2566. A better score does not establish touchdown. These are software simulations. The experiment measures neither hardware performance nor language-model inference time.

## How the programs were obtained

[Stefan Rohringer’s release](https://github.com/StefanRohringer/loopback-hl/tree/e61c144dabfe36b26b4c840a96a801c1f357a0b1) is pinned at `e61c144dabfe36b26b4c840a96a801c1f357a0b1`. [prepare.py](prepare.py) uses the author’s [two-step recipe](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/benchmarks/verify_v11_proof.py#L85-L92) in native Python. The original `CAISHarness`, `SequenceBuilder`, sandbox gate and auditor process `default_candidate_proposals("loopback_demo")`. The [four hash-chained ledgers](ledgers/) retain the proposal source, decisions and scores. The browser only loads the resulting fixed Python programs. There are no prompts, model requests or visitor-supplied programs.

**Anchor** compiles the original starting policy alone. **Compiled** and **Dynamic** are the two [release Python export modes](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/benchmarks/verify_v11_proof.py#L615-L638). The lander has one available correction and the builder repeats it. Both copies pass, giving coefficients 0.5625 and 0.75. Each other task keeps one correction weighted 0.75. Dynamic routing recomputes weights while preserving their sum. With one correction or two identical ones, the actions agree to rounding precision.

Four additional exports show what the selection step does. **First update** compiles only the accepted first lander record. **Rejected trial** reconstructs the second proposal on top of the first accepted record for each other task, using the [harness’s temporary candidate](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/loopback_hl/harness.py#L749-L865) and original weights. Its temporary export metadata permits both terms to run. The decision of record remains `REJECTED_AUDIT` in the saved ledger. Navigation failed the training-improvement check. The submarine and oscillator improved on training but exceeded the robustness limits.

The displayed byte count includes each complete Python artifact, its manifest, golden probes and self-test. [The published report](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/benchmarks/results/v11_multitarget_proof.json) compares targets on six probes per task and times inference. These are local compiler outputs. New ledger timestamps change the hash chain and the exported file hashes. All four static Python sizes match that report. Dynamic lander and rail files are 15,059 and 13,669 bytes here versus 15,061 and 13,670 in the report. The episode checks below compare identical local files across runtimes.

## What the audit measures

**Explain** computes the original [perturbation audit](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/loopback_hl/audit.py#L217-L298) for both programs, separately from the live episodes. Each program uses six settings with four seeds apiece.

- **Clean**, **Rounding**, **Sensor noise**, **Sticky actions** and **Wide starts** use 101–104. **Seed shift** uses 201–204.
- The simulator quantizes selected sensor channels in rounding mode. Where a half-pixel is present it rounds downward with probability 0.85. The observation noise scale is 0.06 with channel-specific factors. The sticky condition has a 25% chance to repeat the previous applied action after the first step. Wide starts use the original scale parameter 1.75.
- Robustness is half the sum of the mean and the minimum of the five perturbed class means. A proposed change must gain at least 10⁻⁹ on clean training, keep clean held-out score minus perturbed mean at most 0.20 and lose at most 10⁻⁶ in robustness relative to the preceding accepted version.

| Robustness | Anchor | Compiled | Dynamic | First update | Rejected trial |
|---|---:|---:|---:|---:|---:|
| Rocket | 0.0484 | 0.4967 | 0.4967 | 0.4242 | — |
| Submarine | 0.4056 | 0.6191 | 0.6191 | — | 0.2308 |
| Navigation | 0.2399 | 0.6240 | 0.6240 | — | 0.5597 |
| Stabilizer | 0.4784 | 0.9172 | 0.9172 | — | 0.1524 |

## Code, calls and visual checks

[The loader](../../docs/lab/loopback/python.js) checks the SHA-256 digests of five original modules and 16 Python exports. Each selected program runs its own `self_test()`. [The observer](../../docs/lab/loopback/observe.py) inserts Python generator suspension points into the evaluator and policy in memory. An active row shows a completed assignment, a tested condition or an evaluated return expression. The observer evaluates each condition and returned value once. To suspend inside nested calls it expands the compiler’s single-clause `weighted` list comprehension into its equivalent loop. **Original** follows the corresponding lines in the unchanged files. **Calls** reports nested Python owners and selected helper calls observed during execution. It covers the foreground program and its evaluator. Its outer `tick` is the gallery runner.

[verify.py](verify.py) uses native line, return and profiler events on the original functions to check the observer. Across 384 episodes, all 406,053 selected operations matched in order, value and owning call path. The 240,650 selected helper paths also matched in order. This check passed under native CPython 3.12.15 and 3.14.11. [compare.mjs](compare.mjs) then exercises the actual browser runner. With `TRACE_FILE` it compares one digest per episode covering source files, line numbers, function paths, Boolean outcomes and the helper-call sequence. All 384 digests matched the original CPython execution. It also checks the highlighted rows, repeated residual calls, observations, control vectors, dynamics and rewards. In Pyodide, each displayed final score also matched direct execution of the original functions exactly.

[The browser comparison](summary.json) used CPython 3.12.15 and Chrome 159.0.8154.113 with CPython 3.14.2 in WebAssembly. The 16 programs × 6 conditions × 4 seeds cover 384 foreground episodes and 13,248 decisions. The second simulator is checked against its own native run. All 16 audit outcomes and all 556 repeated actions agreed. The maximum absolute differences were 7.22 × 10⁻¹⁶ for applied commands, 1.08 × 10⁻¹⁰ for dynamics and 3.06 × 10⁻¹² for final scores, rounded up. [ui.mjs](ui.mjs) checks both languages, stepping, pause, play, source following, branch jumps, layout from 320 to 1,376 pixels and 44 pairs of actual Canvas transforms plus ten sensor-marker positions against native state. With `PLAY=1` it also samples all 138 control steps and the four final score panels in ordinary 1× playback, one episode per task.

## Run the checks

Use a clean Python environment with the standard library, Node.js and Playwright with Chromium or Chrome. Start a static server in one terminal at the repository root.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

In another terminal, point `PYTHON` to the native interpreter. Leave `HP_BROWSER` unset to use Playwright’s Chromium. Set it to `chrome` for installed Google Chrome.

```sh
work=$(mktemp -d)
export SITE=http://127.0.0.1:8080/ PYTHON=python3
"$PYTHON" -B tools/loopback/verify.py --paths "$work/paths.json"
TRACE_FILE="$work/paths.json" OUT="$work/results" node tools/loopback/compare.mjs
PLAY=1 node tools/loopback/ui.mjs
```

To rebuild, set `LB` to a checkout of the pinned upstream revision. The [upstream file digests](upstream.json) are checked first. The first command runs two proposal rounds afresh. The second uses the saved ledgers and compares the generated file hashes with those shipped here. For a byte-exact rebuild use the original platform and Python math library, macOS arm64 with CPython 3.12.15. Golden probe constants can vary in the final digits across platforms.

```sh
"$PYTHON" -B tools/loopback/prepare.py "$LB" --dest "$work/fresh"
"$PYTHON" -B tools/loopback/prepare.py "$LB" --frozen-ledgers --dest "$work/frozen"
```

## 中文说明

[启动火箭实验](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#loopback) · [观察被拒候选](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&bench=corridor&controller=candidate&stress=round&seed=101#loopback)

四个场景运行 Loopback HL 1.1.0 原版 Python 评测器。橙色物体执行当前选择的策略，浅蓝轮廓执行对照策略。两个模拟器使用相同种子，各自计算状态、观测、动作和奖励。黄色十字表示最近送进控制器的含噪观测，短线另一端是采样当时的真实位置。跳转按钮从起点算到指定事件，终局按钮会算完余下步骤。

- 火箭默认种子为 102。点“效率下降”可停在第 19 步，再逐行检查风、油门、力矩和有效推力。编译策略与基础策略的终局分数为 0.6895 和 0.1123。原任务没有燃料库存或着陆成功标志，96 局中的最低步后高度约为 0.2566。得分改善不代表已触地。
- 潜艇的被拒候选在种子 101 上，常规得分为 0.7893。开启取整扰动后为 0.0034。点“首次 161”可看到像素阈值如何改变第二项的分支。保留策略在两种条件下均为 0.6186。
- 导航任务以质点表示载具，进入橙色圆盘会累加风险代价。滑车展示一维非线性振子，第 19 步切换增益。图形是展示页绘制的状态示意，物理更新和计分都由原程序完成。

原版构建器在本地运行两轮内置候选。火箭两次采用相同修正，另外三项只采用第一条。页面保留了火箭的第一次更新，并单独导出另外三项被拒的第二个候选用于诊断。程序在浏览器里固定执行，不调用大模型。原文跟随当前执行位置，调用面板显示前景程序的实际函数路径。讲解页另外运行 24 局扰动审核。每种条件取四局平均，稳健性是五类扰动均分与其中最低分的平均值。

原生 Python 和 Chrome 共比较 384 局、13,248 个控制步。16 项审核结果及 556 次动作沿用全部一致，整局得分最大绝对误差小于 3.06 × 10⁻¹²。原生逐行核对覆盖 406,053 个停点和 240,650 次辅助调用。384 局的浏览器代码行、函数路径、分支结果和调用顺序摘要都与原生执行相同。以上结果针对固定程序的仿真与执行轨迹，不涉及实机或模型推理速度。复核命令见上方。
