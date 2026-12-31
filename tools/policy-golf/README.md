# How much code does a robot need?

[Policy Golf](https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311) asks a coding agent to keep shortening a program while it still solves a task. The 26 [main files][final] contain 2,579 bytes of Python in total, including their constants and imports. This count excludes the simulator, observation pipeline and search process.

**Try Push-T.** [360 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=360#pixel) reads the disc coordinates and a 96 × 96 image. [257 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=257#pixel) gets the disc and T poses directly. The [283 B hold variant](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=283&pushSeed=100468#pixel) has a different objective. Run to the first crossing, then finish the episode. On this start coverage falls from 95.18% to 90.41%. [Check the browser against native Python](../push-golf/).

**Change one action.** Balance a [pole on a cart](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=cart&policy=golf&start=300172#classic), go to step 417 and check which way it moves. You can replace one command, then let the same program control both branches. [Five classic tasks](../classic-golf/) use the original Python dynamics.

**Try a robot.** On [FetchReach](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=reach&seed=300049#golf-robot), switch between 26 and 30 bytes. Both versions finish inside the target on all 500 starts. The extra four bytes reduce median time to first contact with the goal region from 33 to 4 decisions. On [Shadow Hand](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=hand&seed=300016#golf-robot) the program has to turn the cube and keep it aligned. [See what changes across five tasks](fetch/).

**Thread a square nut onto a peg.** On [seed 300098](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300098#golf-robot), the arm lifts the nut and seats it at decision 118. On [300097](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300097#golf-robot) the hole lines up, but the nut stays too high. Step through [the torque updates](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-Lift&seed=300000&servo=1#golf-robot) to see how the robot executes one command. The [four Panda tasks](../rs-golf/) each have 500 starts.

**Watch a grasp change the next command.** [Sawyer pushes a cylinder](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-push&seed=300000#golf-robot) with 62 bytes of Python. The policy checks the gripper opening. Once it narrows, the next target moves from the cylinder to the goal. The [ten Meta-World tasks](../mw-golf/) include all 500 starts each, including the [drawer that times out](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-drawer-close&seed=300095#golf-robot).

A [later 25-byte leaderboard entry](../ip-golf/README.md) balances a MuJoCo inverted pendulum. [Intervene at step 850 or 851](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?policy=golf&env=inverted&start=851027616#classic) to see the one-point difference at the pass threshold. Its 500 starts use a separate seed range and are excluded from the totals below.

## What changes on a second machine?

Each program ran once per seed from 300000 through 300499 with the original [episode function][rules]. These are public evaluation starts. They provide a repeatability check on known problems.

| Family | Programs | Success criterion | Published | Native Python |
|---|---:|---|---:|---:|
| Classic control | 5 | Return threshold or upright Pendulum at rest | 2,458 | 2,458 |
| Fetch | 4 | Last action, step 50 | 1,979 | 1,980 |
| Shadow Hand | 1 | Last action, step 100 | 449 | 449 |
| Meta-World | 10 | Any step through 500 | 4,999 | 4,999 |
| robosuite | 4 | Any step through 500 | 1,982 | 1,982 |
| Push-T | 2 | Overlap above 95% within 300 steps | 997 | 997 |
| **Combined** | **26** | **500 starts each** | **12,864** | **12,865** |

Counts use the [original results][scores] for the published column. Each family has a different task definition. Adding passes across tasks gives a way to reconcile the records. It does not measure a single policy or predict how it will work on hardware.

- [FetchSlide](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/fetch-slide.py) finishes successfully in 480 trials against 479 published. Ten published misses become successes and nine passes become misses. The object reaches the target at some point on 483 native runs. Three then leave it.
- [Push-T from RGB and position](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/pusht-pixels.py) has 497 successes on both machines. Seed 300326 changes to a miss and 300486 changes to a pass. Chrome independently passes 498. The separate hold variant is excluded from the table.
- [Shadow Hand](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/readable/hand-rotz.py) reaches its rotation tolerance in 455 episodes and finishes there in 449. The program reads the block and target orientations, selects one of two packed finger motions and adjusts the wrist near the end.

[Task totals](tasks.csv) match 25 published success counts, 24 ordered lists of reported failures and 17 mean step counts. Even when these numbers agree, the trajectory can differ. The upstream table lists only the first 40 misses on each task. [Individual trials](results.csv) leave the published label empty after the last listed failure on Acrobot and Shadow Hand, where there were more than 40 misses. We can compare 12,882 individual verdicts. The `steps` column follows the author’s counter. For Fetch and Shadow it records the first hit or the horizon even though the score uses the last step.

## Why a byte can matter

The [size comparison][frontier] contains two FetchReach programs only one byte apart. One transforms the target coordinates by taking a remainder. The other subtracts the current gripper position from the target. The discrepancy in length hides a change in feedback. Both receive the same flat observation vector. Only the first three outputs move the hand. The environment ignores the fourth.

[All four variants](reach.csv) reproduce the published totals on the same 500 starts. A 25 B program visits the goal on 31 starts but remains there on only 16. The 26 B feedback rule succeeds on all 500, reaching the 5 cm tolerance after a median of 33 actions. Multiplying the error by nine brings the median down to 4 actions with the same final score.

| Bytes | Rule | Reached at least once | Inside at step 50 |
|---:|---|---:|---:|
| 21 | Zero command | 12 | 12 |
| 25 | Remainder of target coordinates | 31 | 16 |
| 26 | Goal minus gripper | 500 | 500 |
| 30 | Nine times that difference | 500 | 500 |

## Repeat the check

Use Python 3.12 with the [tested packages](versions.json). The full [environment lock](requirements.txt) includes macOS-specific input libraries. On other platforms install the portable package versions in the JSON file instead. Clone trusted upstream code into a separate checkout. The verifier checks the [file digests](sha256.json) before loading the benchmark and policy functions. Keep line endings intact.

```sh
git clone https://github.com/tantansir/policy-golf.git /tmp/policy-golf
git -C /tmp/policy-golf checkout --detach 27be6f38f7f6bae18d95d5cf1020db3eb769c311
python3.12 -m venv /tmp/golf-env
source /tmp/golf-env/bin/activate
python -m pip install -r requirements.txt
nice -n 12 python -IB verify.py /tmp/policy-golf --out /tmp/golf-runs
python -IB report.py /tmp/policy-golf /tmp/golf-runs
python -IB reach.py /tmp/policy-golf
```

The check runs one worker at a time. Use `--resume` with the same versions and output directory after an interruption. For a short test add `--task fetch-reach --count 3` to `verify.py` and choose a separate directory. The full verifier also evaluates the hold variant on 300000–300499. The author’s 496/500 hold figure is on 100000–100499. The [paired check](../push-golf/results.csv) uses both sets.

## 中文说明

[后续榜单的一份 25 字节程序](../ip-golf/README.md)控制 MuJoCo 倒立摆。[在第 850 或 851 步改一次动作](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&policy=golf&env=inverted&start=851027616#classic)，可以看到判定线两侧相差的一分。这 500 个开局使用独立种子，不计入原研究 26 项任务。

26 个主程序各跑 500 个公开开局。[逐项记录](tasks.csv)中 25 项通过数相同，24 项公开的失败列表一致，17 项平均步数相同。滑块任务看起来只多过一局，按种子配对却有 19 局变化。机械手转方块有 455 局曾经转到位，到最后仍达标的只有 449 局。作者的失败列表每项最多保留 40 个种子，[逐局记录](results.csv)中无法确定的原作者结果留空。

[同样 500 个伸手任务开局](reach.csv)，25 字节策略只对目标坐标取余，第 50 步达标 16 局。26 字节策略读出目标和手爪的坐标差，500 局全过。30 字节策略把位移放大九倍，成绩不变，首次进入目标区的中位步数从 33 降至 4。

[蓝盘推 T](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&pushPolicy=283&pushSeed=100468#pixel)可以把两个标准直接看出来。先停在首次超过 95% 的时刻，再运行到第 300 步。这个开局最后只剩 90.41%。这版 283 字节的保持策略单独统计，不计入 26 项主结果。

[final]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/final.json
[rules]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/common.py
[scores]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/verified.json
[frontier]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/frontier.json
