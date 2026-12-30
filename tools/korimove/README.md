# Kori · Locomotion

[Run Quadruped](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#kori-locomotion) · [Run Swimmer](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=swim#kori-locomotion) · [中文](#中文说明)

These are two of the [39 experiments](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72) by BIGPINE6000 / koriyoshi2041. The gallery groups both under MuJoCo. Swimmer also offers the existing EnvPool program with its own starts.

Both Kori tasks run the published Python policy on live MuJoCo 4.2.0 observations. The viewer runs the task loop and scoring in JavaScript. Its inputs are source, coefficients, compiled physical models and seeded reset draws. The verification tables are outside the browser package. **Quadruped contact trajectories differ between WebAssembly and native MuJoCo.** The live score belongs to the run on screen.

## Quadruped Run

[Program](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/quadruped/restart.py) · [Procedure](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/quadruped/USAGE.md) · [Published rows](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/supplement/quadruped.csv) · [120 paired runs](quadruped.csv)

Choose a drop and press **Go to fault**. The simulation starts at reset and advances to 10.000 s. Step through the switch, watch the controller compute a gait command, then see `return command` replace it. Changing the controller keeps the selected seed.

| Restart | Study and native recoveries | Chrome recoveries | Native return after release | Chrome return after release |
| --- | ---: | ---: | ---: | ---: |
| Continue | 2/40 | 1/40 | 26.48 | 22.01 |
| Recover | 37/40 | 37/40 | 305.79 | 295.55 |
| Ease | 40/40 | 40/40 | 347.34 | 353.83 |

Returns are means. All seven published numeric metrics matched the native evaluation for every row. Chrome and native agreed on **113 of 120** individual recovery outcomes. Six drops changed in Recover even though its total stayed the same.

| Mode | Seed | Native regain, s | Chrome regain, s |
| --- | ---: | ---: | ---: |
| Continue | 3441302041 | 0.06 | — |
| Recover | 3627844478 | — | 2.82 |
| Recover | 3844868925 | 4.92 | — |
| Recover | 3632944942 | 2.34 | — |
| Recover | 3707598541 | — | 2.48 |
| Recover | 3982123374 | — | 3.12 |
| Recover | 3363017203 | 2.86 | — |

- The task is Control Suite `quadruped_run` with a random drop. The browser normalizes four standard normal draws with the arm64 reference reduction order. It searches upward in 1 cm increments until the original model reports zero contacts. Torso alignment and the IMU feed the policy. Absolute position and diagnostic velocity stay out of the controller.
- The program builds a diagonal trot from 20 parameters and a roll sequence from 48. Its clock counts 25 decisions per second. The environment holds each 12-component action for two 20 ms steps. Each step follows the Control Suite legacy split integration with four 5 ms Euler substeps.
- All policies start in `Ready`. On decision step `t = 500`, Continue and Ease switch to `Restart`, carrying the current phase, clock and completed rolls. Continue disables subsequent fall recovery. Recover keeps `Ready`. Ease reduces trot amplitude to 65% for 15 decisions and ramps up over 25 more.
- All variants compute their underlying command through the fault. `faults()[30]` takes over during `500 ≤ t < 540` for 20 decisions and 40 environment steps. Remaining return sums rewards at frames 541 through 1,000.
- The reward is the product of linear tolerances for uprightness and body-frame speed. Regain requires at least 46 samples in a 50-step window with torso alignment over 0.8 and local forward speed over 1 m/s. It reports the first sample time in that window relative to release. The viewer waits for the entire window before showing a result. An em dash in the table means no qualifying window, encoded as −1 in the CSV.

The browser and unmodified native controller agreed within 4.45 × 10⁻¹⁶ per command on the same observations across 60,000 decisions. These comparisons do not imply identical trajectories. For seed 3897762284, the first command difference at step 65 was 2.22 × 10⁻¹⁶. The resulting two simulations later moved through different contact configurations. See the trajectory errors in the CSV.

## Swimmer-v5

[Program](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/swimmer/policy.py) · [Procedure](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/swimmer/USAGE.md) · [240 paired runs](swimmer.csv)

Keep a seed fixed while changing the controller. The dashed line passes through the initial lateral position. The thin trail follows the actual planar translation of the model.

| Policy | Observation terms | Holdout mean return | Replication mean return | Replication peak drift, mean m |
| --- | --- | ---: | ---: | ---: |
| Steer | Heading, two joint angles, three rates | 356.12 | 355.95 | 0.84 |
| No heading | Two joint angles and three rates | 150.26 | 150.28 | 1.68 |
| Clock only | None | −49.32 | −49.39 | 1.32 |

Each cell averages 40 starts. Chrome and native values agree at the precision shown. The publication includes Steer on [holdout](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/swimmer/holdout.csv) and all three policies on [replication](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/swimmer/replication.csv). The 80 additional ablations on holdout are local tests. The source reports a separate tuned wave and a Minari SAC comparison. Neither baseline runs in this viewer.

The 671-byte program forms eight features with sine and cosine clock components, multiplies them by a 2 × 8 gain matrix and clips to ±1. No heading zeros the first column. Clock only zeros the first six. These are the `blind` and `pulse` changes specified in the source guide. All actions and observations retain double precision. The browser maps ten uniform samples per seed to the symmetric interval [−0.1, 0.1) using `(u - 0.5) * 0.2`, which rounds once on the source generator’s 53-bit grid. Each 40 ms decision advances four 10 ms MuJoCo RK4 steps and updates constraint forces. Each reward is forward speed minus 0.0001 times the squared action norm. The horizon is 1,000 decisions.

The 160 published rows agreed with native within 1.14 × 10⁻¹³. Across all 240 runs the largest return difference between Chrome and native was 5.33 × 10⁻¹⁰ or less. Re-evaluating the original native controller on the same 240,000 browser observations gave a largest per-component difference of 3.56 × 10⁻¹⁵ or less.

## Execution and checks

[Original source and licenses](../../docs/lab/korimove/NOTICE.md) · [Python execution bridge](../../docs/lab/korimove/bridge.py) · [Environment loop](../../docs/lab/korimove/world.js)

**Original** shows the Python source and active coefficient changes or the gait file. **Live trace** shows executed policy statements and selected task-loop operations. The latter summarize the JavaScript adapters in Python notation. At a step-line stop the highlighted operation has just completed. Pending motor targets can change while all poses still refer to the preceding step. The pose advances at the physics line. Reward accounting runs next.

The Python bridge checks the expected functions before inserting generator stops in memory at assignments, condition tests and returns. Delegated action calls retain the live caller chain. CPython monitoring records function starts and selected helpers. The current suspended frame supplies each row owner. Held steps skip the Python policy. At normal speed the trace shows visits in the latest cycle. The status bars show the current control vector, or the pending vector immediately before integration. Orange is positive, turquoise negative.

The reference machine used macOS arm64, CPython 3.12.15, NumPy 2.6.0, Gymnasium 1.4.0, dm-control 1.0.54, MuJoCo 4.2.0 and Chrome 159.0.8154.113. The browser used the site's Pyodide CPython 3.14.2, NumPy 2.4.6 and MuJoCo 4.2.0 WebAssembly builds.

Run from the project root with Python 3.12 and Node.js. Install Playwright for Node and a compatible Chromium. Set `HP_BROWSER=chrome` to select a local Chrome installation. The browser scripts read `SITE` and default to `http://127.0.0.1:4348/`. Keep working traces outside the site.

```sh
export SOURCE=/path/to/heuristic-learning-experiments
export OUT="$(mktemp -d)"
python3.12 -m venv "$OUT/env"
export PY="$OUT/env/bin/python"
"$PY" -m pip install -r tools/korimove/requirements.txt
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
git -C "$SOURCE" rev-parse HEAD
nice -n 12 "$PY" tools/korimove/native.py "$SOURCE" "$OUT/native"
```

The source revision is `1eee18e784b768a96a762386da5f245502f4fa72`. The scripts check individual source hashes. Serve `docs` locally in a second terminal with `python3 -m http.server 4348 --bind 127.0.0.1 --directory docs`.

```sh
export SITE=http://127.0.0.1:4348/
nice -n 12 node tools/korimove/browser.mjs "$OUT/browser"
nice -n 12 node tools/korimove/worker.mjs "$OUT/browser"
nice -n 12 "$PY" tools/korimove/compare.py "$SOURCE" "$OUT/native" "$OUT/browser" --write "$OUT/tables"
nice -n 12 node tools/korimove/ui.mjs "$OUT/screens"
```

- `native.py` runs the source programs and native environments. `browser.mjs` recomputes all decisions with the real stepper and checks a second, untouched Python instance on each identical observation. Equality inside the browser is exact. `worker.mjs` separately runs the normal production worker and compares every terminal statistic with that test.
- `compare.py` verifies the same-input native commands, score reconstruction, holds, override commands and starts. The CSV columns starting with `trajectory_` compare two independent simulations. `same_observation_action_max` compares controllers on the same input. `study_` values come from the source tables. Empty study cells indicate local-only tests. `--strict` checks the specific reference results reported above. Other platforms may yield different contact outcomes.
- `ui.mjs` checks the selected line, call path, simulation step, pause, resume, reset, held action, override and all displayed geometry matrices. It checks both languages, the original EnvPool selector, experiment-index links and control placement at widths from 320 to 1,440 CSS pixels.
- For one seed per panel, add `--limit 1` to `native.py` and `compare.py`, and pass `1` after the output directory to `browser.mjs`. To rebuild the assets, run `"$PY" tools/korimove/pack.py "$SOURCE"`. This overwrites the packaged models, programs, reset draws and source hashes. The renderer uses its own materials in place of texture pixels.

## 中文说明

[四足奔跑](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#kori-locomotion) · [游动转向](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&control=swim#kori-locomotion)

两个实验都在浏览器内运行作者的 Python 策略和 MuJoCo 4.2.0 模型。环境循环与评分由 JavaScript 按原流程实现。初始数据只包含模型、参数和用于重置的随机数。每步都由当前观测生成指令，画面使用本轮仿真的几何位置与旋转。

**四足奔跑**。固定种子，点“跳到干扰”可从头计算到第 10 秒。控制器每秒决策 25 次，每次指令持续两个环境步。第 10 至 10.8 秒，底层策略继续运行，电机指令由固定干扰覆盖。恢复判据要求连续 50 个样本中至少 46 个满足直立度大于 0.8、前进速度大于 1 米每秒。界面在收齐整段窗口后显示窗口起点相对干扰结束的时间。

原生评测在全部 120 局上复现了作者公布的七项指标。继续、恢复、缓启三种策略分别有 2、37、40 局达标，每种策略共 40 局。Chrome 中为 1、37、40 局。上表列出了 7 个判定不同的种子。在相同观测下，60,000 次决策的单项动作差异小于 5 × 10⁻¹⁶。接触轨迹会逐渐分开，浏览器画面中的成绩以本次计算为准。

**游动转向**。三段式游泳机器人的控制器读取三个角度、三个角速度和两个时钟信号。可切换为去掉朝向反馈或仅靠时钟。每次决策包含四个 10 毫秒积分步。保持同一个起点，比较 40 秒后的回报和侧向漂移。作者公布了 160 局，另有 80 局是对留出集补做的反馈消融。全部 240 局的浏览器回报与原生回报最大差异小于 6 × 10⁻¹⁰。独立调参的波形与 Minari SAC 仅见于作者的对照表，本页未运行这两个基线。

**逐行检查**。原始代码页展示策略原文、步态参数或所选消融改动。逐行模式记录实际经过的语句和调用栈，并用 Python 记法概括部分环境操作。动作返回后可以先看到待执行指令，直至物理积分行才改变姿态。橙色表示正指令，青色表示负指令。只保持上一动作的步骤不会调用策略。上面的复现命令可生成独立对照表，并检查每个几何体的显示矩阵、暂停、单步和中英界面。
