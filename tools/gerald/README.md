# Four PiPER policies from geraldpeng6

[Open the comparison](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube_turn&layout=1&revision=small#jepa1827) and switch between **Small**, **Robust**, **Masked** and **Adapt**. All four programs solve five tasks from on-demand images of the current scene. The starting pose, sensor seeds and object parameters stay fixed when you switch. This is Brian Muen’s reconstruction of the challenge in simulation. Hardware and geraldpeng6’s separate four-task push experiment are outside this comparison.

[Changing the table and lighting](LOOKS.md) covers the fourth program, another 2,000 starts and the two yellow A failures. [Open the color test](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=all-299&revision=adapt#jepa1827) and select **To wrist A**.

[桌面与灯光对照](LOOKS.md)包含第四份程序、另外 2,000 个开局和两次黄 A 失手。[打开换色实验](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=all-299&revision=adapt#jepa1827)，点击「到黄 A 腕图」。

## What to try

- **Cube, #1.** Step through Small’s first operation and enlarge the camera inset. Small asks for the head camera immediately. Robust sends 60 parked targets before that first image, or 120 ms of simulated time.
- **Cube, #674.** Robust uses the right gripper to move the cube to the center before the left gripper picks it up. Watch the two hands and the dual-grip check.
- **Cube, +5 mm #5.** In the tested Chrome run, Small entered the lettering code at line 103 and missed. Robust selected the cube branch and passed. The branch caption comes from Python’s executed lines, so it can disagree with the selected task.
- **Recovery, #12.** The environment decides when to move a block by inspecting the current gripper and block positions. Watch the two interventions and the controller’s new image requests.
- **Markers, #757.** The published Robust run failed. The local native and Chrome runs passed. See the comparison below.

The start menu uses zero-based indices in each of the three main plans. A plain number selects the original ±0.65 rad range. The ±180° group widens rotation. The +5 mm group widens position as well. Each task has 500 starts per group. Links use `layout=674`, `layout=wide-3` or `layout=plus-5` and `revision=small` or `revision=robust` before `#jepa1827`.

## What runs

The browser verifies the exact [Small](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/five/small.py), [Robust](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/five/robust.py), [Masked](https://github.com/geraldpeng6/robot-homework/blob/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/five/robust.py) and [Adapt](https://github.com/geraldpeng6/robot-homework/blob/e713c1adc845c9e34559db93e5a2fa65f9a0c313/five/robust.py) submissions. It extracts each Latin-1 literal as data, bounds the raw DEFLATE output and checks SHA-256 again before running the reviewed Python in Pyodide. **Original** displays that exact executable payload. The separate `robust_src.py` differs from the submitted payload.

| Program | Submission | Executed Python |
| --- | ---: | ---: |
| Small | 1,827 B | 3,711 B |
| Robust | 2,862 B | 6,571 B |
| Masked | 2,880 B | 6,606 B |
| Adapt | 2,974 B | 6,696 B |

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

## The gripper in the picture

[Brian Muen asked what happens when the arms change color](https://x.com/brianmuen/status/2138530462100308079). Try [a white gripper with Robust](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=airpods_insertion&layout=first-2&revision=robust&arm=white#jepa1827). Run to the end and open **Wrist mask**. The left camera sees white fingers on both sides of a white earbud. Robust takes every pixel with red intensity above 120. The fingers overwhelm the earbud and pull the grasp away from it.

Switch to [Masked on the same start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=airpods_insertion&layout=first-2&revision=masked&arm=white#jepa1827). The [18-byte increase](https://github.com/geraldpeng6/robot-homework/commit/79ec72b625eaf351ff47323ec15c6a394c5cc908) lets the policy ignore the two lower corners. At row 179 and below it keeps only the middle 140 columns. The crosshair marks the commanded grasp after the policy estimates the direction of the earbud. In our Chrome run at step 885, the filter kept 471 of 4,972 bright pixels and moved the target by 142 mm. The gripper picked up the earbud and the simulator accepted the placement.

The inset holds the exact RGB input to that decision, even after the arm moves. Green marks retained pixels and orange marks excluded bright pixels. The viewer cross-checks its pixel count against the running Python code. Switching arm colors changes the rendered robot in the scene and all three sensors. The targets and contacts still come from the live simulation.

We ran all 200 earbud starts from [the two color plans](https://github.com/geraldpeng6/robot-homework/tree/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/results/arm-colour) with identical seeds for both revisions and both coatings. Each program receives fresh camera frames as it moves. Differences in rendered edges can change a grasp, so the [paired records](arm-results.csv) keep each runtime separate.

| Arm | Program | Native MuJoCo | Chrome |
| --- | --- | ---: | ---: |
| Original | Robust | 200/200 | 200/200 |
| Original | Masked | 200/200 | 200/200 |
| White | Robust | 24/200 | 6/200 |
| White | Masked | 200/200 | 200/200 |

Across the 200 white-arm pairs the grasp point moved in 197 cases, with a median displacement of 138.4 mm. With the original coating the grasp point stayed put in all 200 pairs. For each pair we compared the two reported wrist targets in the table plane. Both versions requested the same camera sequence at the same steps.

A separate spot check used the first layout of each task in each color plan. Both runtimes agreed. On red, yellow and green arms, Robust missed all 12 lettering and recovery cases and Masked passed all 12. With blue, light gray or black arms, both programs passed the 18 cube, marker and earbud cases. These small groups illustrate individual failures.

The two runtimes agreed on 842 of the 860 trials. All 18 disagreements occurred with the original Robust code and white fingers. In 221 cases the author published a matched outcome. Native Python agreed on 221 and Chrome on 216. We used Chrome 159.0.8154.113 with SwiftShader and MuJoCo 4.2.0.

The extra layouts use the original ±0.65 rad range. Select **Color test A** or **Color test B** in the start menu. Each plan contains 100 layouts per task. The number after `first-` or `final-` is the zero-based row in the full plan, so a task's numbers can have gaps. Blank published fields mean the author did not report that combination of plan, seed, coating and revision. All results measure simulation.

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

The four submissions are covered by [geraldpeng6’s MIT notice](../../docs/lab/gerald/LICENSE-Gerald.txt). The shared PiPER geometry retains [RosenYin’s MIT notice](../../docs/lab/jepa2265/LICENSE-PiPER.txt). Brian’s simulator has no repository-wide license at the pinned revision. Its Python source is supplied by the reproducer’s own checkout.

### Repeat the color comparison

Keep the original two checkouts defined above and use a separate checkout for the newer submission and plans.

```sh
export UPDATED=/path/to/robot-homework-updated
test "$(git -C "$UPDATED" rev-parse HEAD)" = 21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c
python tools/gerald/arm.py "$BRIAN" "$GERALD" "$UPDATED" pack
for batch in ear spot; do
  python tools/gerald/arm.py "$BRIAN" "$GERALD" "$UPDATED" "$batch" > "$work/$batch.csv"
  node tools/gerald/arm-browser.mjs http://127.0.0.1:8080/ "$work/$batch.csv" > "$work/$batch-chrome.csv"
done
python tools/gerald/arm-compare.py "$UPDATED" "$work" "$work/arm-results.csv"
```

## 中文速读

试试把机械臂换成白色，在耳机入盒的 A 组第 2 号开局跑到最后。打开「腕部掩码」，旧版 Robust 会把指尖当成耳机的一部分。换成遮角版再跑一次，同一画面中，选中的像素从 4,972 个减到 471 个，抓取点移了 142 毫米。白色机械臂的 200 个开局里，旧版原生通过 24 个，Chrome 通过 6 个。遮角版两端都通过了 200 个。

在同一开局切换 Small 与 Robust，观察它们何时请求头部或腕部图像。相机小窗显示程序实际收到的像素，任务名、物体位置和关节状态均不传给程序。转方块的 `plus-5` 能看到 Small 误入拼字分支。拼字恢复的 `12` 能看到外来手两次移动字母。每次操作后，左侧场景都从当前 MuJoCo 状态更新。

三套计划共 7,500 个初始状态，逐一核对了初始化。两种程序各独立跑完 20 个选定开局，浏览器和原生判定 40/40 一致。30 组有作者成绩，29 组判定相符。Robust 第 757 号笔入杯在作者记录中失败，本地两端都通过。图像边缘、动作时序和接触轨迹存在差异。Small 的两组扩大范围测试由本站补做，作者只公布其常规范围成绩。以上结果均为仿真。
