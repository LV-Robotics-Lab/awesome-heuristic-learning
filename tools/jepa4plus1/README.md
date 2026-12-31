# PzMNo1 · Five PiPER tasks across two releases

[Run the comparison](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#jepa4plus1) · [Trial records](results.csv) · [Checks and digests](checks.json) · [中文说明](#中文说明)

PzMNo1 wrote two Python controllers for [Copula Lab’s reconstruction](https://github.com/copula-lab/intact-zero-hl) of the five JEPA tasks. Each program observes joint positions, velocities, object centers and rotations at 500 Hz. It knows the task, robot model, bases and goals. The evaluator alone knows whether and when to push. Each program includes its inverse kinematics and exceeds 5 KB. The results apply to this simulated setup with direct state observations.

| Program | Original source | Published test | Native Python | Chrome |
|---|---|---|---|---|
| v1 | [20,956 bytes](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/004333a71b88c6891b05b093addd19d3206a730b/sim/policy.py) | [499/500](https://github.com/PzMNo1/solved-jepa-4plus1-hl/tree/004333a71b88c6891b05b093addd19d3206a730b/results/holdout) | 499/500 | 499/500 |
| v2 | [23,423 bytes](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/5a00756bd0161f524bd21f2a29b2ae99c5649360/sim/policy.py) | [500/500](https://github.com/PzMNo1/solved-jepa-4plus1-hl/tree/5a00756bd0161f524bd21f2a29b2ae99c5649360/results/holdout_v2) | 500/500 | 500/500 |

The two published sets contain **1,000 distinct seeds**. The [v2 README](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/5a00756bd0161f524bd21f2a29b2ae99c5649360/README.md#L51-L58) makes conflicting statements about a new draw. The two checked-in plans give different seeds and bind each release to its own policy digest. The [v2 results](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/5a00756bd0161f524bd21f2a29b2ae99c5649360/RESULTS.md#L12-L19) describe a fresh draw. These files establish the two samples, but cannot independently establish the tuning history. A difference of one pass across different samples does not estimate the effect of the code changes.

## What to inspect

Choose **Tabletop → PzMNo1 · 4+1**. The two menus for program and starting position are independent. Set 1 belongs to v1 and set 2 to v2. Each set has 100 starts per task. Switching programs preserves the object layout. Each controller chooses its own initial wrist angles.

| Task | Example | Visible decision |
|---|---|---|
| Cube | [v1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&draw=v1&layout=57&revision=v1#jepa4plus1) · [v2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&draw=v1&layout=57&revision=v2#jepa4plus1) | Find turn pauses after the rotation is planned. Finish both versions to compare the locally measured grip counts. |
| Letters | [v2, set 2, start 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&draw=v2&layout=1&revision=v2#jepa4plus1) | Before transfer the second program checks pad clearance at two finger gaps and verifies that the letter rose at least 50 mm. |
| Push | [Active letter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&draw=v1&layout=1&revision=v1#jepa4plus1) · [After placement](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&draw=v1&layout=5&revision=v1#jepa4plus1) | A 110 ms push interrupts one approach. On the second start, the controller discovers the displaced letter when it checks the row again. |
| Markers | [v2, set 2, start 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker&draw=v2&layout=1&revision=v2#jepa4plus1) | The left arm transfers the first pen to the cup before the right arm inserts the second. Watch the four load indicators. |
| Earbud | [v2, set 2, start 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods&draw=v2&layout=1&revision=v2#jepa4plus1) | The program measures the earbud position after transfer and corrects the descent over the open case. |

### Why the old cube attempt fails

The default is v2 on **set 1, cube 57**, seed 1778688832831675. This is an extra cross-check on v1’s single published miss. The first program aims at fixed world points and closes for 190 steps. The second uses measured hinge coordinates, a different wrist orientation, 240 steps to close and a different withdrawal. Both allow 700 steps for the turn.

The [evaluator](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/5a00756bd0161f524bd21f2a29b2ae99c5649360/sim/eval.py#L130-L202) counts a step when the controller is turning and both grippers simultaneously load their respective pieces. Each required fingertip must exceed 0.002 N. The masks must be [3, 12] for at least 540 steps in total. Turn angle alone cannot pass the trial.

| Policy | Turn in Chrome | Published grip | Native grip | Chrome grip | Verdict |
|---|---:|---:|---:|---:|---|
| v1 | 90.416° | 288 | 287 | 288 | Fail |
| v2 | 90.401° | Outside set 2 | 700 | 700 | Pass |

The v2 cross-check is separate from both 500-trial totals. Its published columns are empty in [results.csv](results.csv). Other program/set combinations remain interactive and outside these totals. The demo covers the JEPA word and the five original tasks. The additional vocabulary and forced empty-grasp checks are separate upstream experiments.

## What runs live

The browser verifies and runs the original Python bytes with Pyodide. MuJoCo 4.2.0 WebAssembly computes inverse kinematics, Jacobians and geometric distances in scratch data, while a second data object maintains the live dynamics and contact forces. The [adapter](../../docs/lab/jepa4plus1/bridge.py.txt) exposes the API subset called by the two programs. [Task inputs](prepare.py) are generated from the original scene builder, placement draws and force parameters. The [browser evaluator](../../docs/lab/copula/trial.js) implements the release criteria. The viewer reuses the PiPER meshes on live body transforms. The orbit camera has no effect on control.

One call to the original step method computes all 14 actuator targets. Python monitoring records the source locations, call paths and intermediate values during that call. **Step** advances between recorded operations of the current call, grouping repeated inner iterations such as numerical solves. **Original** highlights the corresponding Python line. Some stops are function entries or returns. On the separate actuator-write and physics operations the policy cursor clears. Each physics step advances the clock by 2 ms. The inspection buttons recompute from reset and stop at an observed branch or motion. Finishing executes the remaining operations and evaluates the resulting state. Only terminal results from both programs on the same layout appear together.

## Independent checks

Native Python matched the published verdict and stop time on all 1,000 paired tests. Chrome matched 1,000 verdicts and 1,000 stop times over 6,048,286 physics steps. Native Python matched all published evaluator fields on 465 starts and Chrome on 461. Numerical differences can accumulate through contact. The largest difference in final position error between the independent browser and native runs was 0.352 mm. Import seed values as text in spreadsheet software to preserve every digit.

For 14 further checks, native Python read the exact observation sequences captured during the live Chrome trials, in order. Across 86,372 commands, all 328 recorded changes in motion phase or item agreed, including initial selections. The largest absolute actuator difference was 1.73e-13. The check also inspected 584,174 operation boundaries. The simulated positions and velocities changed only at the physics operation, and actuator targets changed only at the write. Observation captures live in the temporary verification directory only. The demo loads no trajectories, scores or prerecorded commands.

## Reproduce

Use the two release snapshots from a trusted checkout of [PzMNo1’s repository](https://github.com/PzMNo1/solved-jepa-4plus1-hl). Run from this gallery’s root. Set PZM_REPO to that checkout. The tested native environment used Python 3.12.15, MuJoCo 4.2.0 and NumPy 2.6.0. Browser checks used Node 26.15.0, Playwright Core 1.56.1 and Chrome 159.0.8154.113. Set PLAYWRIGHT_CORE to the absolute package directory if using playwright-core instead of playwright. The bundled browser runtime used Python 3.14.2 and NumPy 2.4.6.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1
work=$(mktemp -d)
mkdir -p "$work/up/v1" "$work/up/v2"
git -C "$PZM_REPO" archive 004333a71b88c6891b05b093addd19d3206a730b | tar -x -C "$work/up/v1"
git -C "$PZM_REPO" archive 5a00756bd0161f524bd21f2a29b2ae99c5649360 | tar -x -C "$work/up/v2"
nice -n 12 python tools/jepa4plus1/prepare.py "$work/up"
nice -n 12 python tools/jepa4plus1/native.py "$work/up" "$work/native.jsonl"
```

Start the gallery in a separate terminal from the same root and leave it running during the checks.

```sh
python -m http.server 47317 --bind 127.0.0.1 --directory docs
```

Use the first terminal again. The headless batch bypasses drawing. The separate screen check loads the actual gallery, including the renderer and bilingual controls.

```sh
nice -n 12 node tools/jepa4plus1/batch.mjs "$work/chrome" all
nice -n 12 python tools/jepa4plus1/actions.py "$work/up" "$work/chrome" "$work/actions.json"
nice -n 12 python tools/jepa4plus1/report.py "$work/up" "$work/native.jsonl" "$work/chrome" "$work/actions.json" "$work/report"
nice -n 12 node tools/jepa4plus1/screen.mjs
```

Use the sample mode in a fresh output directory for just the 14 action checks. The full report requires all 1,001 trial rows. Batch mode can resume an interrupted run in the same environment. Audit mode reruns the 14 detailed cases and verifies both their results and compressed capture bytes against that run. To regenerate the site inputs intentionally, pass --write to prepare.py. The default compares the installed input files with both snapshots.

## 中文说明

在「桌面操作」中选择 PzMNo1 · 4+1。默认是第 1 组魔方第 57 局，新版程序 v2。用「定位转动」看抓持姿势，再跑到终局，点「试 v1」切回旧版并再次跑到终局。两版使用相同魔方布局，手腕起始角度由各自程序决定。两次实测完成后会并列显示得分。

原始控制器直接读取物体位姿和关节状态，每 2 毫秒给出 14 个执行器目标。推移时刻只有评测端知道。单步按本次 Python 调用实际记录的操作前进，逆解中的重复迭代合并显示。写入电机目标后，仿真在 mj_step 才向前走。可在「原始代码」查看执行位置。「定位」会从初态重算至目标操作。「运行至终局」继续计算物理和判分。

两套各 500 局的留出测试使用不同种子。每版每项 100 局，覆盖拼字、受扰拼字、转动单层魔方、按顺序插入两支笔、单耳机归仓。v1 公开 499/500，v2 公开 500/500。原生逐局判定与终止时间全部一致，Chrome 判定与公开结果一致 1,000 局。两版均超过 5 KB。作者对第二套留出种子的描述有矛盾，独立计划和结果文件证实两组种子不同，无法据此证明调参顺序。

旧程序在第 1 组第 57 局转到了 90.416°，但双爪同时有效受力在 Chrome 只有 288 步，原生为 287 步，均低于 540 步。新版贴合实测转轴、改变腕部姿态并延长合爪时间，两端均为 700 步。这个新版同布局试验单独列在逐局表，不计入作者的新一组 500 局。

## Credits

[PzMNo1’s MIT license](../../docs/lab/jepa4plus1/LICENSE.txt) covers both original policy files. See the [third-party notices](../../docs/lab/jepa4plus1/THIRD_PARTY_NOTICES.md), [Copula Lab’s MIT license](../../docs/lab/jepa4plus1/Copula-LICENSE.txt) and [AgileX PiPER model license](../../docs/lab/jepa4plus1/PiPER-LICENSE.txt). The browser uses the existing [gallery PiPER assets](../copula/README.md) for drawing.
