# PenRehearsal · 试算选招

[ArtificialZeng’s PenRehearsal](https://github.com/ArtificialZeng/PenRehearsal/tree/6616530a650d6fbe1a734e5c7d988b2031fe4b55) adds a [3,189-byte planner](https://github.com/ArtificialZeng/PenRehearsal/blob/6616530a650d6fbe1a734e5c7d988b2031fe4b55/rehearse.py) around [Jiayi Weng’s 365-byte control loop](https://github.com/Trinkle23897/beating-neural-nets/blob/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree/365b.py). Both use a fixed-wrist Unitree Dex5-S hand, 22 finger joints and the supplied 16 mm pen. The planner also needs the simulator, the hand model, NumPy and the published release distribution. These are simulation results. This experiment does not test hardware.

在「转笔」里选「16 mm · 试算选招」。切换两套程序保留种子和松笔条件。「查看选招」从头计算，停在正式执行前。「讲解」里点一个完成的格子，可以查看该次假设、末态和失败原因。最初的 365 字节程序决定八个手势的起拍。额外的 3,189 字节规划器依赖它，还要调用仿真器和手部模型。

## Try a paired release · 同一开局换程序

| Release | What to inspect | 观察重点 |
| --- | --- | --- |
| [845230](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse&seed=845230#pen) | The original timing passes all seven short tests. | 原始相位的七次试算都通过，搜索停止。 |
| [845241](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse&seed=845241#pen) · [365 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse-base&seed=845241#pen) | The original hits the floor at 0.515 s. Candidate #2 shifts by −2 ticks and reaches 30.72 effective turns. | 原程序在 0.515 秒触地，起拍偏移 −2 拍后转完 60 秒。 |
| [845231](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse&seed=845231#pen) · [365 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse-base&seed=845231#pen) | Candidate #1 passes 7/7 forecasts but drops at 35.780 s. The original passes. | 七次试算全通过，正式运行仍在 35.780 秒掉笔。原程序成功。 |
| [845321](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse&seed=845321#pen) | Watch early pruning and eight-tick holds across 60 forecasts. | 查看停留八拍的候选与提前退出，共 60 次试算。 |
| [179299](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse&seed=179299#pen) | The first 19 targets use a multiplier of 0.78. | 前 19 拍目标角缩放到原来的 0.78 倍。 |

## Information flow · 观测与计分

The [evaluator](https://github.com/Trinkle23897/beating-neural-nets/blob/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree/eval.py) generates a true pose and a noisy palm-frame reading. The browser reuses the gallery’s first 128 release draws. [releases.py](releases.py) generates only the extra 256 initial poses and camera perturbations. Every read is recomputed from the current release plus those perturbations. The first three values encode a center position using tanh. The last three describe a noisy unit direction. Only this vector is passed to the program. The seed, exact initial pose, contacts, future states and verdict remain in the evaluator.

程序拿到的只有带噪的六维观测。它知道模型和投放范围，能在自己的场景副本中读取试算状态，得不到正式场景的真实开局、种子和后续接触。画面在「试算」阶段跟随副本，并为每个假设重新计时。正式计时从动作选定后开始。计分器才会使用真实接触和笔的高度。

1. Invert the noisy projection and intersect an assumed ±8 mm error interval with the allowed range on each axis. Form seven poses from the midpoint estimate and three pairs of signed offsets. The camera’s actual positional bias spans ±8 mm with a further ±2 mm of jitter. The midpoint can be wrong.
2. Construct 11 action sequences from the original eight poses. Candidate IDs 0–4 select offsets 0, +2, −2, +4 and −4. IDs 5–8 hold one row for eight ticks with lags −1, +1, −3 and +3 relative to the estimated arrival. IDs 9–10 scale the first 19 rows by 0.78 or 1.16. Python evaluates the list in full, then iterates a fresh generator in `choose`. Both runs of the 365 B controller use the same observation.
3. Run up to 52 control ticks in an independent MuJoCo world for each test. Reject a center below 100 mm immediately. At 1.04 s require the signed projected-axis sum below −1.27, |y| below 45 mm, |x + 105 mm| below 47 mm and z above 113 mm. The first failed condition labels the cell. Stop that candidate when misses reach the previous best. Ties keep the earlier candidate. Zero misses end the search.
4. At 50 Hz the scored simulation executes 30 opening commands and cycles the following 48 rows. The unmodified 365 B alternative just repeats its own 48 rows. Every command has four 5 ms substeps with velocity-dependent friction. A pass requires a stable run, hand contact, no floor contact and at least ten effective turns in 60 s. The evaluator accumulates signed pairwise cross products of the projected shaft axes, takes the absolute value and divides by 2π. Floor contact stops credit. Physics continues through all 12,000 steps.

位置测量有 ±8 毫米偏差及另加的 ±2 毫米扰动。程序只按 ±8 毫米估计。短试算每拍只检查一次笔心高度，最长 1.04 秒。正式判定按物理子步检查整支笔的最低点，反向旋转抵消正向旋转。需要触手、全程未落地、仿真稳定并达到 10 个有效圈。两种程序在开局之后都不再接收传感器输入。

## Paired results · 配对结果

The [analysis plan](https://github.com/ArtificialZeng/PenRehearsal/blob/6616530a650d6fbe1a734e5c7d988b2031fe4b55/PLAN.md) distinguishes a public set from a second set selected by the author for validation. Both sets are now public. The [published comparison](https://github.com/ArtificialZeng/PenRehearsal/blob/6616530a650d6fbe1a734e5c7d988b2031fe4b55/report.json) is a self-evaluation. We froze the same release, reran both programs and retained the split. Each pair shares one true initial pose and the same camera perturbation. Arrows indicate results for the 365-byte program followed by PenRehearsal.

| Seeds | Author | CPython | Chrome | Rescue / loss | Two-sided paired sign test |
| --- | ---: | ---: | ---: | ---: | ---: |
| 845230–845357 (128) | 111 → 114 | 111 → 114 | 111 → 114 | 6 / 3 | 0.5078125 |
| 179201–179456 (256) | 222 → 241 | 222 → 241 | 222 → 241 | 23 / 4 | 0.00031075 |

The sign test counts only opposite outcomes. In the 128 public releases just nine pairs differed, so the small gain here is inconclusive. In the additional 256 the gain was 19 passes. Scores cannot be interpreted as hardware reliability.

原作者把公开 128 组和追加 256 组分开报告。两组均由作者自行验证，现已公开。保持这个划分，比较同一开局中原程序和试算版能否转满 60 秒并符合计分要求。公开组多成功 3 局，其中 6 局挽回、3 局退步。追加组多成功 19 局，其中 23 局挽回、4 局退步。符号检验只用通过和失败互换的开局。公开组的差距不足以确认改进。

### Observations and choices · 输入与选招

The two runs use CPython 3.12.15 with NumPy 2.2.6 on macOS arm64 and Chrome 159.0.8154.113 with CPython 3.14.2 and NumPy 2.4.6 in WebAssembly. Both use MuJoCo 3.15.0. All native pass labels and effective turns exactly match the four upstream CSVs. Browser and native runs agree on all 768 pass labels, first floor steps and action arrays, including 405,504 targets returned by the original and 658,944 returned by the planner. Every final failure in this run is a floor contact.

| Original start or decision | Public | Additional |
| --- | ---: | ---: |
| Distinct original starts out of 48 | 43 | 48 |
| Selected the unmodified loop (#0) | 85 | 171 |
| Selected a candidate that passed 7/7 | 118 | 234 |
| Passed all seven and later dropped | 8 | 11 |
| Short forecasts executed | 1,715 | 3,350 |
| 20 ms forecast ticks | 82,950 | 163,898 |

The trial clocks stop at exactly the same ticks and with the same first failed conditions in native and browser runs. The same input case can be used in more than one candidate. The [author’s two illustrations](https://github.com/ArtificialZeng/PenRehearsal/blob/6616530a650d6fbe1a734e5c7d988b2031fe4b55/examples.json) match all 21 executed forecasts on 845241 and all 14 on 845231, including both choices. Empty cells stay empty when the search prunes a branch.

两端保留全部 384 组开局的真实位姿。每组的初始相位和最终候选一致，合计比较 1,064,448 个返回目标角。两套程序共 768 局，全部判定和落地步一致。5,065 次短试算执行 987,392 个物理步，退出条件及拍数也全部相同。即使七次短试算都通过，仍有 19 次正式运行掉笔。

### What differs numerically · 数值差异

Both programs see the same browser reading on a given seed. Against the native reading, the largest absolute difference in one component was 1.11 × 10⁻¹⁶. The seven trial poses differed in a component by at most 4.45 × 10⁻¹⁶. The camera adapter combines the two position perturbations at preparation time and uses JavaScript `Math.tanh` at release. The original evaluator adds each separately and uses NumPy. Exact positions and the noise draws themselves never enter the program.

Small numerical differences can grow during contact. On [179337](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse&seed=179337#pen), inspect candidate #1, guess 2. In this ninth short trial the projected sum was −2.617812 natively versus −2.882992 in Chrome. The final center height was 116.34 versus 121.24 mm. Both passed. These were the largest absolute differences across all forecasts in the sum and in a single center coordinate.

| Scored run | Maximum absolute difference in turns | Largest sampled center distance | Largest sampled angle between pen axes |
| --- | ---: | ---: | ---: |
| Public · 365 B | 0.0259963 | 12.60 mm | 6.35° |
| Public · Rehearsal | 0.0314555 | 20.30 mm | 12.82° |
| Additional · 365 B | 0.0187397 | 17.10 mm | 9.71° |
| Additional · Rehearsal | 0.0212224 | 14.80 mm | 9.41° |

保留两位小数时，365 字节原程序有 10 局、试算版有 13 局的有效圈数在两端不同。单个观测分量的最大偏差约 1.11 × 10⁻¹⁶。开局 179337的第九次短试算中，笔心高度相差约 4.89 毫米，两边仍都满足该判据。表中位姿比较只覆盖下列采样时刻。

### Where the long run separates · 长时轨迹的分歧

[Seed 845246](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rehearse&seed=845246#pen) ends with 30.799088 turns in native MuJoCo and 30.767633 in Chrome. The [per-step check](drift.json) compares every target, friction coefficient, position, velocity and acceleration after every scored step. All 264,000 applied target angles agree. At step 1,709, joint index 5 first shows a friction difference of 2.78 × 10⁻¹⁷. The previous velocity is identical. Applying the browser’s exponential to that same velocity reproduces the browser coefficient. The first difference in generalized position appears at step 1,713. At 60 s the pen centers differ by 20.30 mm. Both runs pass.

[drift.py](drift.py) observes the frozen evaluator immediately after each solver step. [drift.mjs](drift.mjs) compares only after the browser chooses its own sequence and advances its own state. The temporary arrays are excluded from the gallery. The browser sums the same signed cross products in order as it plays. Native NumPy performs a reduction after the run. This can also affect the last digits of a turn count.

在开局 845246，正式运行每个物理步所用的 22 个目标角完全相同。第 1,709 个子步首次看到某个关节摩擦系数的末位差别，第 1,713 个子步的广义位置才首次不同。60 秒时两端笔心相差 20.30 毫米，圈数相差约 0.03146 圈。两次都通过，但轨迹并不重合。这个逐步对照只在独立核验工具中读取原生参考值。

### Check the stops against plain source · 对照未插入停点的原文

[direct.mjs](direct.mjs) loads both original Python files untouched with `run_path` and observes the returns of `choose` and `test` through CPython monitoring. It gives each call only the six-number measurement. The checker then compares the resulting choice, number of forecasts, actions, test outcomes and terminal values. It uses the same model adapter as the interactive version.

* [With the browser measurements](direct.json), all 384 choices, 5,065 test results and 658,944 target angles matched the single-step version. The maximum difference for both the signed sum and each trial’s final x, y and z was zero.
* [With measurements from native CPython](native-eye.json), the plain browser run agreed with native on all the same discrete results and target arrays. The maximum difference was 0.0306481 in the signed sum and 2.122 mm in one center coordinate. Even with identical input, the simulator and math libraries can diverge. Recorded measurements are only used in these separate diagnostics. The live page always observes its own release.

[worker.mjs](worker.mjs) checks frames from the real gallery worker on seed 845241. It interrupts the first trial, resets, steps through selection, plays into scoring, recomputes the choice and runs to the verdict. In [all 3,063 frame messages](worker.json), the displayed pen center matched the float32 projection of the active world’s coordinates. The maximum coordinate rounding error was 2.77 × 10⁻⁸ m. The check also pairs the latest trace entry with each displayed operation and checks the trial and scoring clocks. This counts worker messages, independently of how many images a display paints.

在 Chrome 中直接执行未插入停点的原始 Python，逐个输入同一批浏览器观测，最终动作、各次试算判断、拍数、末态坐标和旋转累计量与单步版本完全一致。另把原生端的观测交给原文执行，同样通过全部离散决策及动作对照，仍测得末态单坐标最大约 2.122 毫米的差异。录下的观测只进入核验程序，交互页在自己的场景内实时测量。独立检查工作线程返回的 3,063 个画面消息时，每个笔心都与当下使用的那副手的物理坐标按 float32 转换后吻合。

## How the trace works · 执行路径

[rehearse.py.txt](../../../docs/lab/pen/rehearsal/rehearse.py.txt) contains the 3,189-byte MIT file without edits. The SHA-256 is `3d5218dd506557da323759ff1b09b1c2a0077984a830248950c8796c185af24d`. The 365-byte dependency is checked against `03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b`. The gallery requests those 365 bytes from the pinned upstream or an existing local archive. A bad digest stops execution.

The [Python bridge](../../../docs/lab/pen/rehearsal/bridge.py.txt) supplies the MuJoCo calls used by this controller. It packs the original 16 mm binary model and the original static, dynamic and speed terms into an in-memory archive for `plant`. Its [JavaScript end](../../../docs/lab/pen/rehearsal/source.js) loads a separate instance of the [3.15.0 Wasm build](../../mj315/README.md) for the short tests. The two 22-value friction arrays retain the original float32 type through subtraction. Speed is float64. Their concatenated bytes are checked against `7271b42dd3fd034ec1e38d102575b7c430f477cb15f6f88e11b099ce8bbeaf03` in dynamic, static, speed order. The forecast model’s friction and the policy’s model cache reset on each release. Arrays for control and friction cross the interface before each step. Positions and velocities return after each step. The browser simulator uses a separate render state for drawing.

For line stepping the bridge changes a verified copy **in memory**. Generator stops surround original statements and preserve the original eager list, lazy second pass, ordering and early exits. For a forecast, one `mj_step ×4` stop covers the four physics calls for that 20 ms command. The scored simulation stops after each 5 ms step and measurement. The Calls panel receives real Python frames and JavaScript invocation records. A cycle groups a forecast, the final output or a scored control tick. It is independent of the trial and scoring clocks. Trial playback is accelerated by default. Clicking **See choice** recomputes from the same release and pauses with the chosen 30 + 48 rows. The paired results under the demo reflect only runs completed in the current page.

The original source view highlights the selected file while the policy runs. The last five trace rows describe the evaluator. At the next step after the policy returns, the raw policy view shows **Evaluator** and clears the program highlight. The explanatory table decodes eight targets per joint, shows the measured angle and labels untested cells. The true initial center in the expandable comparison comes from the first rendered frame. It is only used for inspection.

两组摩擦参数按原始 float32 保存并先以此精度求差，速度常量为 float64。页面校验后在内存副本中插入生成器停点。原始程序的两次候选生成方式保持不变。短试算把一拍中的四个物理步合并成一个停点，正式计分逐个物理步展示。画面加速展示试算，物理步长始终是 5 毫秒。「调用」记录 Python 实际调用帧和 JavaScript 的执行步骤，一轮可以是一条试算、一次规划输出或正式控制的一拍。「原始代码」只在策略实际运行时高亮。正式执行时由评测器负责写动作和计分。讲解中的真实初始坐标取自第一帧，仅供读者查看。

The [original notice](../../../docs/lab/pen/rehearsal/NOTICE.md) limits the [MIT grant](../../../docs/lab/pen/rehearsal/LICENSE) to ArtificialZeng’s own contributions. See the [Unitree notices](../../../docs/lab/pen/rehearsal/notices/) and [shared model terms](../../../docs/lab/pen/LICENSE.txt). The 365-byte file, original challenge evaluator and full scene archive are fetched separately for verification.

## What the rows mean · 数据说明

* [pairs.csv](pairs.csv) gives one row per seed and policy, including the published and recomputed result, original starting phase, selected candidate, effective turns and first floor step. `ours` is the name used for PenRehearsal in the upstream CSVs. Compare the complete action arrays as little-endian binary64, in row and joint order. Both row count and opening length are checked separately.
* [phase.csv](phase.csv) groups by the 48 original starting ticks and, separately, by the 11 selected candidates. The labels come from the native run. Counts of short tests include every candidate tried on those releases. A candidate with no wins in the **selection** table might still have been tested many times.
* [trials.csv](trials.csv) shows the visited candidates and the seven possible test positions. Each cell has the first failed condition or `ok`, followed by the elapsed number of 20 ms ticks. A blank means the search skipped that test. Candidate boundaries follow the pruning rule applied to the recorded returns, checked against the actual count and chosen candidate.
* [results.json](results.json) includes paired outcomes, source versions, turn differences and pose comparisons. Poses are sampled after physics steps 4, 40, 80, 208, 312, 400, 2,000 and 12,000 only if the pen has yet to touch the floor on both sides. The shaft angle ignores axial roll. The quaternion chord is the shorter distance to either equivalent quaternion. Sample maxima do not bound the error between samples.

[原作者的两个示例](https://github.com/ArtificialZeng/PenRehearsal/blob/6616530a650d6fbe1a734e5c7d988b2031fe4b55/examples.json)还给出了搜索结束后的候选结果。页面只运行实际访问的候选，空格表示原程序跳过。短试算的失败原因按程序顺序归类，`drop` 是笔心过低，`spin` 是指定方向的累计旋转不足，`y`、`x`、`z` 依次表示末态超出各自限制。正式运行的 `floor` 则表示笔的最低点碰地。相位表按原程序起拍和最终选定的候选分别分组，每组统计这些开局尝试过的全部方案。

## Browser checks · 网页抽验

The full comparison used the gallery’s accelerated fused multiply-add path. In a separate check we forced its software fallback on six complete pairs. [fallback.json](fallback.json) compares the two browser runs, including every sampled pose, the terminal tests and both action digests. All 12 runs and 183 short forecasts agreed on every recorded field except the two fields excluded from comparison, elapsed wall time and the engine selector. The [screen test](screen.mjs) exercises pause, single step, reset, raw source, live calls, truth versus estimate, the 176 decoded values, jump to decision, finish and paired switching. The interaction check used 1440 px English and 390 px Chinese views in local Chrome. No physical phone is covered.

完整对照采用浏览器加速路径。另将 6 组配对开局强制切到软件实现，12 局及 183 次短试算的所有对照字段均相同，排除了墙钟耗时和实现标识。桌面和窄屏交互测试均在同一台电脑的 Chrome 中进行。未验证手机硬件和其他浏览器。

## Reproduce · 复核

Use a separate copy of the [frozen release](https://github.com/ArtificialZeng/PenRehearsal/tree/6616530a650d6fbe1a734e5c7d988b2031fe4b55). Run its [fetch.py](https://github.com/ArtificialZeng/PenRehearsal/blob/6616530a650d6fbe1a734e5c7d988b2031fe4b55/fetch.py) to obtain the three challenge inputs with the prescribed digests. Use CPython 3.12 with NumPy 2.2.6 and MuJoCo 3.15.0, Node with Playwright, and a local Chrome executable. Set `CHROME` to its absolute path if needed. Serve `docs/` on localhost. For example, from this gallery run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` in a separate shell.

The following commands run the two full suites one at a time. They use files under a scratch directory so the reports stay separate. Choose the path to your checkout of PenRehearsal before starting.

```sh
release=/path/to/PenRehearsal
work=$(mktemp -d)
tools=tools/pen/rehearsal
base=http://127.0.0.1:8000/
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n12 python "$tools/native.py" "$release" "$work/native.jsonl"
nice -n12 node "$tools/browser.mjs" "$base" "$work/chrome.jsonl" "$release/upstream/365b.py"
nice -n12 python "$tools/compare.py" "$work/native.jsonl" "$work/chrome.jsonl" "$work" --release "$release"
nice -n12 node "$tools/direct.mjs" "$base" "$release/upstream/365b.py" "$work/chrome.jsonl" > "$work/direct.json"
nice -n12 node "$tools/direct.mjs" "$base" "$release/upstream/365b.py" "$work/native.jsonl" > "$work/native-eye.json"
PYTHON="$(command -v python)" nice -n12 node "$tools/drift.mjs" "$base" "$release" 845246 ours > "$work/drift.json"
nice -n12 node "$tools/worker.mjs" "$base" "$release/upstream/365b.py" > "$work/worker.json"
nice -n12 node "$tools/screen.mjs" "$base" "$release/upstream/365b.py" "$work/screens"
```

For a small test, pass `--seeds 845241 845231` to the native script and `845241,845231` as the fourth argument to the browser script, then use `--partial` with the comparison script. The drift check uses its own release. The screen checks require the integrated demo and run on 845241, 845231 and the extra-set picker. Use a clean directory when changing the code or engine. Native `--resume` and the browser script can continue from previously completed rows of the same experiment. The optional [releases.py](releases.py) rebuilds the extra 38,912 bytes of initialization data from the existing generator. It never runs the policy. Keep it with the rest of this gallery and run it only if you intend to regenerate the file in place.

原生脚本逐项核对上游哈希，用 CPython 的函数返回事件记录决策和计分。浏览器脚本在本地 Chrome 中逐次推进网页使用的程序，验证传感器读取次数、试算期间的正式状态、动作写入顺序和物理步数。使用相同模型和开局，分别计算动作和运动轨迹。测试用的结果表不会进入控制器。实际页面从原作者仓库按需校验 365 字节程序，离线复核可提供哈希相同的本地文件。

To compare both fused multiply-add implementations, run the commands below after the full check on a system where the first browser run selected the accelerated path.

```sh
subset=845230,845231,845241,845321,845286,179299
PEN_SCALAR=1 nice -n12 node "$tools/browser.mjs" "$base" "$work/scalar.jsonl" "$release/upstream/365b.py" "$subset"
nice -n12 python "$tools/fallback.py" "$work/chrome.jsonl" "$work/scalar.jsonl" > "$work/fallback.json"
```
