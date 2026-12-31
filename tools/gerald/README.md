# Two PiPER policies from geraldpeng6

[Open the comparison](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube_turn&layout=1&revision=small#jepa1827) and switch between **Small** and **Robust**. Both programs solve five tasks from on-demand images of the current scene. The starting pose, sensor seeds and object parameters stay fixed when you switch. This is Brian Muen’s reconstruction of the challenge in simulation. Hardware and geraldpeng6’s separate four-task push experiment are outside this comparison.

## What to try

- **Cube, #1.** Step through Small’s first operation and enlarge the camera inset. Small asks for the head camera immediately. Robust sends 60 parked targets before that first image, or 120 ms of simulated time.
- **Cube, #674.** Robust uses the right gripper to move the cube to the center before the left gripper picks it up. Watch the two hands and the dual-grip check.
- **Cube, +5 mm #5.** In the tested Chrome run, Small entered the lettering code at line 103 and missed. Robust selected the cube branch and passed. The branch caption comes from Python’s executed lines, so it can disagree with the selected task.
- **Recovery, #12.** The environment decides when to move a block by inspecting the current gripper and block positions. Watch the two interventions and the controller’s new image requests.
- **Markers, #757.** The published Robust run failed. The local native and Chrome runs passed. See the comparison below.

The start menu uses zero-based indices in each of the three frozen plans. A plain number selects the original ±0.65 rad range. The ±180° group widens rotation. The +5 mm group widens position as well. Each task has 500 starts per group. Links use `layout=674`, `layout=wide-3` or `layout=plus-5` and `revision=small` or `revision=robust` before `#jepa1827`.

## What runs

The browser verifies the exact [Small](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/five/small.py) and [Robust](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/five/robust.py) submissions. It extracts each Latin-1 literal as data, bounds the raw DEFLATE output and checks SHA-256 again before running the reviewed Python in Pyodide. **Original** displays that exact executable payload. The separate `robust_src.py` differs from the submitted payload.

| Program | Submission | Executed Python |
| --- | ---: | ---: |
| Small | 1,827 B | 3,711 B |
| Robust | 2,862 B | 6,571 B |

Only 320 × 240 RGB from the head or a wrist reaches the program. The policy receives no task identity, object poses, joint states or success flag. The inset shows the noisy frame sent to Python. A 14-value control advances MuJoCo by 2 ms. Image requests take no physics time. Motion between requests uses the program’s internal state. The viewer offers an independent orbit camera.

**Live trace** follows generator sends, image capture, actuator writes, integration and scoring. **Calls** tracks program frames with CPython start and resume callbacks. In **Original**, a step highlights the innermost suspended `yield` and marks lines visited in that cycle. **Run to end** executes the remaining operations in the worker. Initializers contain pose and environment data only. Neither the policy nor the scorer reads the comparison CSV or recorded actions.

The build verified all 7,500 initializations against the patched native simulator, including mass and inertia draws, friction, camera jitter, pose data and the random state. The browser reuses the [shared PiPER scene, optics and instrumentation](../../docs/lab/jepa2265/) with the wider placement and intervention ranges. The five task templates retain collision and control dynamics. The viewer stores display triangles separately.

## What was measured

[Per-run measurements](results.csv) and [summary with archive hashes](checks.json) distinguish the [published plans and ledgers](https://github.com/geraldpeng6/robot-homework/tree/4da5b97aa21bb40cde0b867089b57970fafcbe5c/results/five) from two independently executed rollouts per trial. The 20 selected starts include the first row per task in each range and one additional original row per task. Both policies ran on each start. The sample deliberately includes difficult cases and cannot estimate a population success rate.

| Policy | Range | Published | Native sample | Chrome sample |
| --- | --- | ---: | ---: | ---: |
| Small | Original | 2,500/2,500 | 10/10 | 10/10 |
| Robust | Original | 2,499/2,500 | 10/10 | 10/10 |
| Small | ±180° | Unreported | 0/5 | 0/5 |
| Robust | ±180° | 2,500/2,500 | 5/5 | 5/5 |
| Small | ±180° +5 mm | Unreported | 1/5 | 1/5 |
| Robust | ±180° +5 mm | 2,500/2,500 | 5/5 | 5/5 |

All 40 native and Chrome verdicts agreed. Of the 30 runs with published records, 29 matched the published verdict. For [Robust #757](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/results/five/robust-orig.jsonl#L758) all three runs used one head image and 4,740 controls. The recorded final red-marker height was 66.130 mm, compared with 67.996 mm locally. The record does not isolate the failing condition. The archive check also covers the author’s 2,500 Brian baseline rows. Those baseline rows are excluded from the 40 local trials.

- **Independent images and motion.** Each runtime delivered 247 images. Complete camera schedules matched in 20/40 runs. Among 134 pairs matching request number, camera and physics step, mean absolute channel error was 1.016 on a 0–255 scale. None were byte-identical. WebGL approximates native off-screen OpenGL. Step counts differed in 24/40 runs. The largest gap was 1,543 controls on Small `plus-0`, a miss in both runs. The CSV’s `live_*` differences compare the common time prefix.
- **Identical images.** A separate validation passed the browser images to CPython. All 463,701 control vectors matched to a maximum absolute difference of 1.11 × 10⁻¹⁵. The 463,948 suspended line numbers and camera schedules matched exactly. Per-path counts matched for 1,203,975 Python function starts and resumes. Each Chrome check also repeated the first 240 trace events after reset and checked when images, steps and the verdict appeared.
- **Identical actions.** A second validation sent the browser targets to the native scene. All 400 checked initial arrays matched exactly. Every twentieth step yielded 23,164 sampled states. The largest absolute component difference was 0.0004061 for the 16 arm and gripper coordinates and 0.07392 across the whole state. These coordinates mix radians, meters and quaternion components. Contact trajectories diverged while all 40 terminal verdicts agreed.

## Reproduce

Use clean local checkouts at the pins below. The [author’s evaluator](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/check.py) specifies [Brian Muen’s benchmark](https://github.com/brian-muen/2265/tree/b1e4271737ced929d0bee74a064f362596ab4372/benchmark) and [the range patch](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/patches/brian-wider-range.patch). The local tools verify the source and assets, then apply the patch only to a temporary copy. Keep Latin-1 policy bytes intact. The scripts use Git, an OpenGL-capable MuJoCo installation, Node and Chrome. The comparison used Python 3.13.18, NumPy 2.6.0, MuJoCo 4.2.0, Node 26, playwright-core 1.56.1 and Chrome 159. The site bundles Python 3.14.2 and NumPy 2.4.6 for WebAssembly.

Start a loopback server from the gallery repository in one terminal.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Run the following in a second terminal from the same repository. The optional rebuild rewrites this module’s generated assets. Keep run buffers outside the served directory. The two sets of temporary buffers total about 224 MiB.

```sh
export BRIAN=/path/to/2265
export GERALD=/path/to/robot-homework
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
test "$(git -C "$BRIAN" rev-parse HEAD)" = b1e4271737ced929d0bee74a064f362596ab4372
test "$(git -C "$GERALD" rev-parse HEAD)" = 4da5b97aa21bb40cde0b867089b57970fafcbe5c
work=$(mktemp -d)
# Optional rebuild
python tools/gerald/pack.py "$BRIAN" "$GERALD"
python tools/gerald/native.py "$BRIAN" "$GERALD" "$work/native"
node tools/gerald/browser.mjs http://127.0.0.1:8080/ "$work/web"
HP_BROWSER=chrome node tools/gerald/ui.cjs http://127.0.0.1:8080/
python tools/gerald/compare.py "$BRIAN" "$GERALD" "$work/native" "$work/web" "$work/report"
```

For a quick check, append `--only 1,757` to both `native.py` and `compare.py`, and `1,757` to `browser.mjs`. Set `PLAYWRIGHT_CORE` to an installed module directory if Node cannot resolve it. Preserve the `seed` column as text when opening the CSV in a spreadsheet.

The two submissions are covered by [geraldpeng6’s MIT notice](../../docs/lab/gerald/LICENSE-Gerald.txt). The shared PiPER geometry retains [RosenYin’s MIT notice](../../docs/lab/jepa2265/LICENSE-PiPER.txt). Brian’s simulator has no repository-wide license at the pinned revision. Its Python source is supplied by the reproducer’s own checkout.

## 中文速读

在同一开局切换 Small 与 Robust，观察它们何时请求头部或腕部图像。相机小窗显示程序实际收到的像素，任务名、物体位置和关节状态均不传给程序。转方块的 `plus-5` 能看到 Small 误入拼字分支。拼字恢复的 `12` 能看到外来手两次移动字母。每次操作后，左侧场景都从当前 MuJoCo 状态更新。

三套计划共 7,500 个初始状态，逐一核对了初始化。两种程序各独立跑完 20 个选定开局，浏览器和原生判定 40/40 一致。30 组有作者成绩，29 组判定相符。Robust 第 757 号笔入杯在作者记录中失败，本地两端都通过。图像边缘、动作时序和接触轨迹存在差异。Small 的两组扩大范围测试由本站补做，作者只公布其常规范围成绩。以上结果均为仿真。
