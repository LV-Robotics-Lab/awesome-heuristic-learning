# Policy Golf · Meta-World

[Push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-push&seed=300000#golf-robot) · [Insert peg](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-peg-insert-side&seed=300000#golf-robot) · [Close drawer](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-drawer-close&seed=300095#golf-robot) · [中文示例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=mw-pick-place&seed=300000#golf-robot)

The ten standalone Python files total **417 bytes**. The physics engine, assets and observation code are separate. Choose **Policy Golf → Meta-World · Sawyer**. Each of the ten tasks accepts all 500 held-out seeds from 300000 through 300499. **Step line** suspends the current Python expression or environment operation. **Original** highlights its source span. **Find switch** runs to the first width-based change of aim. **First contact** checks for gripper contact with the moving body after each group of five physical steps. The participating gripper shapes light up in amber. The readout gives their geometry IDs and signed distances. A brief touch between checks can go unseen. **Run to end** keeps stepping the current simulator until its first success or decision 500.

十份独立程序共 **417 字节**，不含物理引擎、模型和生成观测的代码。在 **Policy Golf → Meta-World · Sawyer** 中选任务。十个任务各有 500 个测试开局。逐行暂停时，左侧显示刚读到的观测、开度判断和实际指令，原文页定位到对应表达式。绿色标记显示达标范围，橙色圆点跟踪判分点。蓝色标记指示当前读取的位置，白点表示手部指令位置。每五个物理步结束时检查夹爪接触，琥珀色高亮实际碰撞的几何体，并标明编号与有符号距离。两次采样之间的短暂接触可能被跳过。可拖动旋转或切换视角。定位切换和首次接触会从所选种子重新运行，运行到结束会从当前进度继续。

## Measurements / 核对结果

The author and native CPython 3.12.15 agreed on the outcome of every held-out start. Chrome 159.0.8154.113 completed 781,816 decisions. It agreed with native Python on **5,000 / 5,000 outcomes** and **4,816 / 5,000 stopping steps**. On the independent fixed-input run, all **781,888** raw outputs and clipped commands matched exactly.

作者与原生 Python 的逐局成败全部一致。浏览器单独跑闭环，成败一致 5,000 局，结束步数一致 4,816 局。另将原生程序见过的 781,888 个观测逐一交给浏览器，原始输出与裁剪后的四维指令均完全一致。

Each row covers 500 starts. Triples are in **author / native / Chrome** order. Same step compares the two local runs. 每项 500 局。三列数字依次对应作者、原生和 Chrome。结束同步按两个本地版本逐局比较。

| Task / 任务 | Bytes | Passes / 通过 | Mean steps / 平均步数 | Same step / 同步 |
|---|---:|---:|---:|---:|
| [Reach / 伸手](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-reach&seed=300000#golf-robot) | 31 | 500 / 500 / 500 | 236.348 / 236.348 / 236.348 | 500 |
| [Push / 推圆柱](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-push&seed=300000#golf-robot) | 62 | 500 / 500 / 500 | 98.416 / 98.422 / 98.424 | 491 |
| [Pick & place / 抓放](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-pick-place&seed=300000#golf-robot) | 68 | 500 / 500 / 500 | 144.034 / 144.046 / 144.050 | 440 |
| [Press button / 按按钮](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-button-press-topdown&seed=300000#golf-robot) | 30 | 500 / 500 / 500 | 254.056 / 254.056 / 254.056 | 500 |
| [Open window / 开窗](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-window-open&seed=300000#golf-robot) | 31 | 500 / 500 / 500 | 60.630 / 60.628 / 60.630 | 499 |
| [Close window / 关窗](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-window-close&seed=300000#golf-robot) | 28 | 500 / 500 / 500 | 278.612 / 278.612 / 278.612 | 500 |
| [Insert peg / 侧向插销](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-peg-insert-side&seed=300000#golf-robot) | 66 | 500 / 500 / 500 | 146.140 / 146.140 / 146.140 | 500 |
| [Open drawer / 拉抽屉](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-drawer-open&seed=300000#golf-robot) | 35 | 500 / 500 / 500 | 134.560 / 134.560 / 134.560 | 500 |
| [Close drawer / 关抽屉](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-drawer-close&seed=300095#golf-robot) | 23 | 499 / 499 / 499 | 42.532 / 42.532 / 42.532 | 500 |
| [Open door / 开门](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-door-open&seed=300000#golf-robot) | 43 | 500 / 500 / 500 | 168.302 / 168.432 / 168.280 | 386 |

Across the 781,628 common decision steps in closed loop, 145,992 clipped commands had a nonzero component difference. The largest first-step generalized-coordinate discrepancy was 1.41e-09. Over the common prefixes, the maximum component difference reached 1.027 in the commands and 348.41 mm in the score distance. Push, Pick & place and Insert peg made the same width-based choices at every common step.

- 逐步滚动时，浏览器和原生 MuJoCo 都从同一个重置状态开始，后续各自推进。两条轨迹都有的 781,628 步里，145,992 条裁剪后的指令至少相差一个分量，计数包括极小浮点误差。推圆柱、抓放和侧向插销的开度判断在共同步数内全部相同。
- Push [300000](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-push&seed=300000#golf-robot) first detects contact after decision 73. At the start of decision 74 the program switches to the goal based on the measured opening. 推圆柱到第 73 步结束时测得接触。第 74 步使用开度作判断，读取目标坐标。
- Close Drawer [300095](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-drawer-close&seed=300095#golf-robot) reaches 75.05 mm in Python and 75.05 mm in Chrome at decision 500. Both exceed the 65 mm limit. 关抽屉的这个种子保留了作者记录的超时。
- Open Door [300000](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-door-open&seed=300000#golf-robot) ends at decision 170 in Python and 169 in Chrome. Its first clipped action difference occurs at decision 102 (1.49e-08). 开门时可看到达标步数差异。
- The largest timing difference occurs on Open door / 开门 [300020](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-door-open&seed=300020#golf-robot). Python stops after 157 decisions and Chrome after 180. Their score distances differ by up to 348.41 mm. 这一局原生用了 157 步，浏览器用了 180 步，虽然都达标，中途的判分距离最多相差 348.41 毫米。

[Per-seed CSV](results.csv) · [Task summaries](checks.json) · [Observed call paths](profiles.json) · [Contact comparison](contacts.csv)

Try **Open window → Close window** without changing seed. Open Original and step twice to inspect the handle measurement. Or try **Insert peg** and use **Find switch** to inspect the two candidate vectors on the cycle that changes the aim. 在开窗和关窗之间切换会保留种子。侧向插销时，定位切换可看到 Python 在判断开度前已算出两个候选向量。

## Which part made contact? / 接触的是哪个部件？

Try [Open door](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-door-open&seed=300000#golf-robot), [Close window](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-window-close&seed=300000#golf-robot) and [Open drawer](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-drawer-open&seed=300000#golf-robot). Stop at **First contact**. In the first two runs the contact list identifies the base of the gripper (`right_hand`, geometry 27). For the drawer it identifies a finger (`leftclaw`, geometry 32). The [jaw geometry](https://github.com/Farama-Foundation/Metaworld/blob/b9839f6210b68c38feb2ad92df33f8fd7c38d689/metaworld/assets/objects/assets/xyz_base.xml#L121-L184) has a 1 mm contact margin. A positive signed distance within that margin can already give rise to a constraint.

在 300000 开局，开门和关窗首先碰到可动部件的是夹爪底座，编号 27。开抽屉时是左指，编号 32。由于手指有 1 毫米的接触边距，几何体还没发生穿透时就可以有接触约束。页面只检查夹爪与任务运动部件之间的接触，未将桌面等接触算入。

On [Open window 300001](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=mw-window-open&seed=300001#golf-robot) there is no qualifying pair at a decision boundary. The checkpoint runs through to the end. 开窗 300001 是一个采样边界案例。程序达标时，所有决策时刻都没测到夹爪与窗体接触，这不能排除两次采样之间发生过接触。

Four starts per task (300000, 300020, 300095 and 300499) give 40 / 40 agreements on the first contact index, including absence. Native and Chrome agree on contact presence at 6,889 of 6,890 shared decisions. Their gripper geometry sets match at 6,885 of these decisions.

每项选取四个开局，首次接触步号或均无接触的结果一致 40 / 40。在 6,890 个共同决策步中，接触有无一致 6,889 次，涉及的夹爪几何体集合一致 6,885 次。

## Scope / 范围

- The programs are [tantansir’s original Python files](https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks), preserved byte for byte under the [author’s MIT license](../../docs/lab/mw-golf/LICENSE). The [upstream evaluator](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/common.py#L78-L89) uses **info.success at any step**. An episode stops on its first hit or after 500 actions. The [author’s results](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/verified.json) give counts, failed seeds and aggregate timing. The separate per-seed step counts here are measured locally.
- Native Python constructs a fresh Gymnasium `Meta-World/MT1` for every seed. The site contains only reset data from these launches. It restores qpos, qvel, the solver warm start, controls, mocap pose, mutable model positions, goal, equality data and the first returned observation. Native reset time is the clock origin. A reset starts with the same 18 values in both frame slots. In Window Close, the first returned handle measurement precedes the final 200 mm slider update. Replacing it with a newly forwarded observation changes the policy input.
- Browser execution uses Pyodide 0.26.4, CPython 3.12.1 and NumPy 1.26.4. [trace.py](../../docs/lab/mw-golf/trace.py) inserts suspension points into the parsed lambda. On resume the exact evaluated object is supplied back. Peg insertion evaluates both alternatives before using a NumPy Boolean as a tuple index. Holding NumPy at the original version preserves this behavior.
- The [official 3.1.2 environments](https://github.com/Farama-Foundation/Metaworld/tree/b9839f6210b68c38feb2ad92df33f8fd7c38d689/metaworld/envs) supply the [observation and control conventions](https://github.com/Farama-Foundation/Metaworld/blob/b9839f6210b68c38feb2ad92df33f8fd7c38d689/metaworld/sawyer_xyz_env.py#L475-L638). A browser adapter reconstructs the 39-value state, previous frame, task geometry, clip bounds, and exact success predicate. Four float32 commands are clipped to [−1, 1]. Each XYZ target changes by at most 10 mm per axis, with the original workspace limits. Opposite gripper signs feed two actuators. [MuJoCo 3.3.0](../mj330/README.md) advances five physical steps of 2.5 ms, then forwards the model. Dense training rewards and unrelated diagnostics have no role in these programs and are omitted. Three.js draws the resulting geometry with presentation colors. Neither camera pose nor marker visibility enters the policy.
- 首帧使用原生 MT1 重置返回的观测。此后浏览器实时计算动作、接触、下一帧与判定。程序输入是 39 个状态数值，含目标位置。每次决策对应 12.5 毫秒物理时间。训练用稠密奖励未移植，评分只看原作采用的成功标志。相同输入核对单独运行，原生动作和轨迹都不会传入闭环试验。
- 伸手按双指尖中点判定，推圆柱和抓放按圆柱中心判定。插销时控制使用抓取点，判分看销头，y、z 误差加倍。窗户和门只看 x，按钮只看 z。开抽屉限 30 毫米。关抽屉的实际成功条件为继承的 50 毫米半径加 15 毫米，且把手测量点比开抽屉高 50 毫米。比较 [300094](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=mw-drawer-close&seed=300094#golf-robot) 和 [300095](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=mw-drawer-close&seed=300095#golf-robot) 可看出差异。

## Additional releases / 其他版本

The [author’s leaderboard data](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/docs/board.json) also report Close Drawer at 20 B (250/500) and 24 B (500/500), Open Drawer at 32 B (239/500) and Insert Peg at 59 B (383/500) and 65 B (491/500). The repository includes [three shared policies](https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/extra) of 40, 68 and 92 bytes. These separate variants are outside the 5,000 trials above.

作者另外公布了字节数不同的对照和三份跨任务程序。这里列出的对照成绩来自作者，浏览器核验仅计入十个主程序。其中关抽屉使用 23 字节版，保留它的失败开局。

## Reproduce

Use CPython 3.12 and the [tested package versions](../policy-golf/requirements.txt). The MT1 subset requires Gymnasium 1.4.0, Meta-World 3.1.2, MuJoCo 3.3.0, NumPy 1.26.4 and SciPy 1.17.1. Use Chrome, Playwright and Node.js for the browser checks. Keep a separate unmodified checkout of Policy Golf at `27be6f38f7f6bae18d95d5cf1020db3eb769c311`. From this repository’s root, set `PG` to that checkout and `WORK` to an empty temporary directory outside `docs`.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python -m pip download --no-deps --only-binary=:all: metaworld==3.1.2 -d "$WORK"
export WHEEL="$WORK/metaworld-3.1.2-py3-none-any.whl"
nice -n 12 python -IB tools/mw-golf/native.py "$PG" --out "$WORK/ref"
for seed in 300000 300095 300499
do
  nice -n 12 python -IB tools/mw-golf/trace_check.py "$PG" "$WORK/ref" --seed "$seed"
done
nice -n 12 python -IB tools/mw-golf/pack.py "$PG" "$WORK/ref" "$WHEEL"
```

Start a local static server such as `python -m http.server 4337 --bind 127.0.0.1 --directory docs`. In a separate shell with the same environment variables, run the checks sequentially.

```sh
export SITE=http://127.0.0.1:4337/
nice -n 12 node tools/mw-golf/compare.mjs "$PG" "$WORK/ref" "$WORK/checks"
nice -n 12 python -IB tools/mw-golf/audit.py "$PG" "$WORK/ref" "$WORK/checks"
nice -n 12 python -IB tools/mw-golf/contact_check.py "$PG" "$WORK/ref" "$WORK/checks"
nice -n 12 node tools/mw-golf/ui.mjs
```

- `native.py` checks the source SHA-256 values and records the original program’s raw output, clipped action, state, score and post-step qpos. The optional `--compare` accepts the native files from [verify.py](../policy-golf/verify.py). Use a fresh output directory when changing versions or platforms. The packer verifies the distributed program and reset files by default. Rebuilding them with `--write` is an explicit separate operation.
- `compare.mjs` runs one independent browser episode per seed in groups of ten. Each closed-loop worker sees only task and seed identifiers. In a second, isolated worker, the same instrumented program receives the original native observations. Both workers also compare the traced lambda with a separately compiled uninstrumented copy on every call. For a short run, supply a final task ID and set, for example, `COUNT=8 START_SEED=300092`. All 500 cases still require the published reset files.
- `trace_check.py` checks the expression spans, execution order and all intermediate values for one seed per task. `audit.py` checks the complete per-seed CSV against the native records, published failures, thresholds, call lists and task summaries.
- `contact_check.py` independently runs 40 native episodes. It checks all input observations and joint positions against the previous native runs, confirms active contact constraints and compares contact lists with those recorded in the separate browser tests. `contacts.csv` reports how often both sides agree that contact occurred (`same_contact`) and how often their sets of gripper geometry IDs agree (`same_geoms`), including frames without contact. The transient `contacts.json` used for this check stays outside the site.
- `ui.mjs` exercises source highlighting, trace stepping, the call list, the two checkpoint types, camera controls, seed selection, layouts in English and Chinese and a deliberately invalid source digest. Supplying an output folder captures local screenshots. `WHEEL` lets the test browser read the exact verified archive from disk via a loopback route. Unset it to exercise real public URLs.
- CSV `first_diff` is the first 1-based **clipped** action mismatch among shared decisions, or 0 for none. `max_obs` and `max_qpos` are maximum component differences in mixed units. `max_score_mm` is the largest difference in score distance over the common prefix, converted to millimetres. `fixed_*` columns concern the independent identical-input run. `first_contact` is a visual diagnostic, with −1 for no contact. If multiple geometries qualify on that step, `first_geom` gives the smallest gripper geometry ID. `first_distance_mm` gives its minimum signed distance across contact pairs. It is unused when `first_geom` is −1. `aim_changes` counts switches after the initial choice. `*_first_goal` records the first decision that selected the goal, or −1 if absent. `first_choice_diff` and `choice_diff_count` compare decisions on shared steps for the three width-based policies. Other tasks have zeros in those two columns.

## Sources and rights

[Meta-World 3.1.2](https://pypi.org/project/metaworld/3.1.2/) is an external runtime dependency under the [Meta-World Team’s MIT license](../../docs/lab/mw-golf/LICENSE-MetaWorld.txt). The site retrieves only verified archive ranges when possible. If Range is ignored it checks the entire wheel. The fallback reads the same selected files from a SHA-pinned release. All 72 MJCF, mesh and texture dependencies are checked individually. They stay upstream. The original policies are distributed with their own MIT license. The site uses the existing [Python loader](../../docs/lab/py312.js) and the [CPU MuJoCo build](../mj330/README.md).
