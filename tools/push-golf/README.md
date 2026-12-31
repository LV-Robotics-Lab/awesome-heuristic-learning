# Policy Golf · Push-T

[360 B · RGB and disc XY](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=360#pixel) · [257 B · State](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=257&pushSeed=300360#pixel) · [283 B · Hold](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=283&pushSeed=100468#pixel) · [中文说明](#中文说明)

On [seed 100468](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=283&pushSeed=100468#pixel), select **Find >95%**. The blue disc has just placed the T over 95.18% of its goal at step 151. Advance three actions. The T slips below the threshold. **To end** gives 90.41% at step 300. The same run succeeds under an “ever reached” rule and fails under the hold rule.

[tantansir’s Policy Golf](https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311) publishes three controllers for this benchmark. The gallery reuses the original compact Python files, including the NumPy import in the 360-byte count. [Source credits and licenses](../../docs/lab/push-golf/NOTICE.md) · [Release digests](../../docs/lab/push-golf/release.json) · [Per-seed comparison](results.csv) · [Versions and counts](summary.json)

## What each program sees

- **360 B** receives the 96 × 96 RGB array and the disc’s measured XY. The mask keeps pixels whose largest color channel is below 185. The centroid and image moments estimate the T’s position and stem direction. The policy scores six entries at five different locations. Q2 and Q5 share the stem. It chooses the highest `N / (D² + 2)`, discounting a long turn. A gap below 14 lets it push inward. Inspect a pixel by clicking the inset or using arrow keys. The dashed T uses the author’s [measured centroid offset](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/agents/pusht_pixels.json#L83-L87) for display only.
- **257 B** receives five numbers, disc x and y, block X and Y, and angle t in radians. It approximates the rotation with `1j**(t*.64)` and generates six score/target tuples. The minimum tuple wins. When `c < .07`, the disc moves inward.
- **283 B** receives the same five numbers. A seventh option scores −1 and aims at the current disc position. The controller doubles the score of a candidate when `c < .06`. Aiming to stay still cannot cancel all momentum or contact forces.

The board always shows simulated positions. The inset shows the actual decision input. At a physics return the board has moved while the inset still shows the input for that command. The call trace and inset update when the next `play` call runs. The seed picker covers both 500-start ranges. Switching among these three programs keeps the selected start. The [Pixel Code experiment](../pixel/README.md) uses a different reset distribution in gym-pusht 0.1.5.

## Inspect a decision

- **Step** reveals one captured operation. **Calls** follows the Python frame chain. Selecting a past visit, a score row or the **Review** slider restores that point in this session. **Original** highlights the executed expression, including repeated visits to a single line. Each generator yield gets a separate row. The RGB calculation evaluates six scores in one NumPy call. The readable files are supplementary.
- **Action** advances through one issued target and ten 10 ms contact steps. Orange shows the target after conversion to float32 and clipping to the 512-unit square. **To end** computes the remaining actions locally or revisits this run’s end. **Reset** runs from the seed again.
- **Try a push** pauses the scored run. Click on the board or move the marker with the arrow keys and press Enter. Orange shows the policy and purple shows the chosen target. Compare the two 0.1 s disc paths, resulting overlaps and next policy targets. Each branch starts in a separate simulation rebuilt from the seed. Both must match the inspected physical state, observation and policy command. The experiment cannot write actions or scores into the main run.

The [Python bridge](../../docs/lab/push-golf/bridge.py) runs `play` unchanged. For the two first-crossing programs it extracts the [published Push-T evaluator](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/common.py#L49-L64) in memory, supplies the browser environment and adds pauses after reset, action validation and physics. The policy call computes the decision as a unit. CPython monitoring captures arguments, intermediate values, yields, returns and their actual callers. Scrubbing these events never advances the solver. The [runtime](../../docs/lab/push-golf/runtime.js) checks code and solver digests before use. It runs locally with Pyodide, NumPy and a Chipmunk2D WebAssembly build.

## Results on matching starts

Each row covers 500 starts. The first two programs stop at the first overlap **strictly above 95%** or at step 300. The hold program performs 300 actions and uses only the last overlap. The last column counts runs with identical lengths and exactly equal clipped XY commands throughout.

| Program | Seeds | Published passes | Native passes | Chrome passes | Identical command sequences |
|---|---|---:|---:|---:|---:|
| 360 B | 300000–300499 | 497 | 497 | 498 | 478 |
| 257 B | 300000–300499 | 500 | 500 | 500 | 495 |
| 283 B | 100000–100499 | 496 | 497 | 496 | 484 |
| 283 B | 300000–300499 | — | 497 | 497 | 486 |
| 360 B | 100000–100499 | — | 500 | 500 | 492 |
| 257 B | 100000–100499 | — | 500 | 500 | 495 |

The [release scores](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/verified.json) and the [hold report](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/agents/pusht_min.json#L30-L70) supply the first three comparisons. The [published hold program](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/extra/pusht_hold.py) measures 283 bytes, matching the [README](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/README.md#L352). The older report lists 284 bytes. It refers to `hold_runner.py`, absent from this revision. Both tests implement the published final-step rule in [native Python](native.py) and the [browser harness](../../docs/lab/push-golf/hold.py). Byte identity with that earlier experiment is unverified. Dashes mark additional runs. Earlier agent notes for 100000–100499 name `pusht-pixels-99.py` and a 258-byte state program. Their totals remain separate in [the metadata](summary.json).

**Four verdicts differed** across 3,000 native and 3,000 browser runs. Chrome independently computed 533,373 valid targets, 5,333,730 physics ticks and 6,170,113 captured operations. It received only the chosen program and seed for each scored run.

- The [360 B program](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=360&pushSeed=300269#pixel) failed on 300269, 300455 and 300486 in the release. Native Python failed on 300269, 300326 and 300455. Chrome failed on 300455 and 300486. The differing native and browser verdicts are 300269, 300326 and 300486.
- For **283 B on 100000–100499**, the author, native Python and Chrome each reported 498 first crossings. The recorded and browser final failures were 100026, 100098, 100107 and 100468. [100098](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=283&pushSeed=100098#pixel) first crossed at step 271 in both reruns. The final overlaps were 96.88% in native Python and 93.35% in Chrome. The other three failed in both. In the additional 300000 range, 300105 first crossed at step 260 only in Chrome. Both runs failed the final test.

In [results.csv](results.csv), `nativeFirst` and `chromeFirst` count completed commands, with zero for no crossing. `invalidAt` is a rejected attempt, starting at one. Difference columns give the first zero-based index and −1 for full agreement. A shorter sequence counts as different at its end. Action and coverage indices start with the first command. State, contact and RGB indices start at reset. Commands, contact counts and frame hashes use exact comparisons. Numeric observations, poses and coverage use a first-difference threshold of 10⁻⁹. Maxima use the compared prefix. Empty RGB fields belong to state-only programs.

## Separating numerical effects

1. **Identical policy inputs.** Chrome ran the unmodified functions on all 533,603 native observations. [533,600 XY pairs matched exactly](same-input.json). All three differences occurred on [300455](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=360&pushSeed=300455#pixel), at commands 74, 234 and 279. At command 74 the complex base of `**.33` was very near the negative real axis. Recomputing it from the captured locals gives imaginary parts of −6.34 × 10⁻²¹ and +1.17 × 10⁻²⁰. The measured stem directions point to opposite sides. Y changed from 169.57 to 265.49. In independent runs the first differing image followed this decision.
2. **Identical commands.** An [isolated solver comparison](environment.json) supplied the native targets to the browser solver in Node. The disc coordinates and velocity agreed exactly across 536,603 measured states. In 91 episodes at least one block pose component differed by more than 10⁻⁶. Contact differences can grow over many steps. Of 116,256 RGB frames, 2,034 differed across 29 starts. The first differing image in each case already had a block pose difference. Of 115,256 images actually used as policy inputs, 1,940 masks differed.
3. **Identical drawing primitives.** The separate [camera check](raster.json) compared both WebAssembly builds against gym-pusht’s Pygame, Pymunk and OpenCV path on the same integer draw calls. The original gallery camera differed on 12 RGB frames and seven masks. This module handles clipped strokes and antialiased contact normals separately. All 116,256 RGB frames and masks then matched byte for byte. The two WebAssembly builds produced identical physical states and draw calls. The other Push-T demos retain their original module.
4. **Rejected command.** In the independent Chrome run on 300455, the 279th decision saw only pixel (95, 95) in the mask. A single pixel gives no usable direction. [Native Python on this browser observation](invalid.json) also returned two NaNs. The browser stopped before issuing that target and recorded 278 valid actions. The native observation at command 279 above is a different image from a trajectory that had already diverged.
5. **Pointer comparison.** [Eleven decisions](trials.json) tested 22 branches. Each returned to an unchanged scored run. Across both branches the maximum disagreement with native Python on a disc path coordinate was below 0.000023 units and overlap differed by less than 3.13 × 10⁻⁷. One current policy target differed by 0.000031 units or less. All 20 available next targets matched exactly.

## Repeat the checks

The release comparison used arm64 CPython 3.12.15, [these dependencies](requirements.txt), Node 26.15.0, Playwright and Chrome 159.0.8154.113. Pyodide supplied CPython 3.14.2 and NumPy 2.4.6. From the gallery root, `python3 -IB tools/push-golf/check.py` checks source digests and reconciles the included data without running a simulation.

For independent runs use a Python environment with those packages, a checkout at [27be6f3](https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311), and a temporary directory outside both projects. Keep the source line endings. Serve this gallery in another terminal with `python3 -m http.server 4335 --bind 127.0.0.1 --directory docs`. The Chrome tests use fresh local browser contexts. Set `PLAYWRIGHT` to the installed module path if Node cannot resolve it. Adding `--sample` to `native.py` runs 23 selected starts for a quicker comparison. The consistency check in the last command expects the full data. In a repeat of the 23-start subset, verdicts, step counts and Chrome final overlaps were unchanged. Native final overlaps differed by up to 4.45 × 10⁻¹⁶.

```sh
export SITE=http://127.0.0.1:4335/
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 LP_NUM_THREADS=1
work=$(mktemp -d)
tools=tools/push-golf
nice -n 12 python3 -IB "$tools/native.py" /path/to/policy-golf "$work/ref"
nice -n 12 node "$tools/compare.mjs" "$work/ref" "$work/out"
nice -n 12 python3 -IB "$tools/invalid.py" "$work/out"
nice -n 12 python3 -IB "$tools/fixed.py" "$work/ref"
nice -n 12 node "$tools/fixed.mjs" "$work/ref" "$work/out"
nice -n 12 python3 -IB "$tools/moments.py" "$work/ref" "$work/out"
nice -n 12 python3 -IB "$tools/anchors.py" "$work/ref"
nice -n 12 node "$tools/environment.mjs" "$work/ref" "$work/out"
nice -n 12 node "$tools/trial.mjs" "$work/ref" "$work/out"
nice -n 12 node "$tools/raster.mjs" "$work/ref"
nice -n 12 python3 -IB "$tools/raster.py" "$work/ref" "$work/out"
nice -n 12 node "$tools/ui.mjs" "$work/screens"
python3 -IB "$tools/check.py" "$work/out"
```

### Rebuild the solver

Use [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) and the [Pymunk 6.11.1 source distribution](https://pypi.org/project/pymunk/6.11.1/#files). [build.py](build.py) verifies the shared [camera](../pixel/camera.c), [world](../pixel/world.c) and [build script](../pixel/build.py) and applies the two rendering fixes in a temporary directory. The shared build script checks the source archive digest. Two local builds with clang 23.1.6-wasi-sdk produced the same 129,563 bytes and SHA-256 `621053a56eaf942b0a24e75237188b5b752d41f5aa7b3c92e1e2902a3bb26d3e`.

```sh
nice -n 12 python3 -IB tools/push-golf/build.py /path/to/wasi-sdk /path/to/pymunk-6.11.1.tar.gz --out "$work/world.wasm"
cmp "$work/world.wasm" docs/lab/push-golf/world.wasm
```

## 中文说明

[360 B 图像与蓝盘坐标](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&pushPolicy=360#pixel) · [257 B 五维状态](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&pushPolicy=257&pushSeed=300360#pixel) · [283 B 末步验收](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&pushPolicy=283&pushSeed=100468#pixel) · [逐局记录](results.csv) · [版本与汇总](summary.json)

**最直观的区别在 100468。** 在 283 B 版点「首次过线」，第 151 步覆盖率达到 95.18%。再执行三次「动作」，覆盖率又低于 95%。点「到终局」，第 300 步只剩 90.41%。前两份程序在 300 步内首次严格超过 95% 就通过，保持版只看第 300 步。

- **360 B** 只读 96 × 96 RGB 和蓝盘坐标。点选像素或切换掩码，可以核对三个通道是否都小于 185。橙色虚线是用图像矩估计的 T 块，金圈表示选中的候选位置。大图用仿真状态绘制，控制器读不到 T 块的真实位姿。
- **257 B 和 283 B** 读取蓝盘坐标、T 块坐标和角度。程序每次生成六项候选，其中竖柄点重复一次。保持版还给原位停留打 −1 分。切换这三份程序可保留相同开局。
- **单步** 依次查看本轮 Python 已经执行的操作。**调用** 显示实际调用栈，**原始代码** 跟随正在看的表达式。选中历史行或评分可回到对应时刻。一次决策的中间值来自同一次函数调用，物理推进另有暂停点。**动作** 会下发一条坐标并推进 10 个物理步，共 0.1 秒。此时小图保留本次决策输入，下一次调用才换图。
- **试推一步** 暂停原局，点击画板，或用方向键和回车选目标。橙色是策略，紫色是手选位置。两条分支从种子重新计算，核对分支点的物理状态、观测和指令，再比较移动轨迹、覆盖率和下一条指令。试推不写入验收记录。

上表每行 500 局。在 300000–300499，360 B 的作者、原生、Chrome 分别通过 497、497、498 局，257 B 三者均通过 500 局。在 100000–100499，283 B 的作者、原生、Chrome 均有 498 局曾经越线，第 300 步通过数分别为 496、497、496。作者 README 与当前文件均为 283 B，[旧记录](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/agents/pusht_min.json#L30-L70)写 284 B，原验收脚本未发布，因此保留原版策略并按公开规则重建末步验收。额外互换两组种子，以同一开局比较决策。

原生与浏览器各自完成 3,000 局，2,996 局成败一致，2,930 局全部 XY 指令逐项相同。成败不同的有图像版 300269、300326、300486 和保持版 100098。浏览器独立运行时只指定程序与种子，以下核对单独进行。

- 给两端[完全相同的输入](same-input.json)，533,603 条指令中 533,600 条完全一致。三个差异都在 [300455](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&pushPolicy=360&pushSeed=300455#pixel)。第 74 条指令的复数幂底数贴近负实轴，两端虚部的微小符号差改变了推断方向。独立仿真随后才出现画面分歧。网页第 279 次决策只剩右下角一个有效像素，用[该画面和盘坐标](invalid.json)在原生 Python 重算同样得到两个 NaN。网页在 278 条有效指令后停止。
- [固定原生命令](environment.json)检查物理时，29 局的画面有差异，首个不同画面都已出现 T 块位姿差异。另[固定绘图指令](raster.json)比较相机，116,256 帧的 RGB 和掩码与原生逐字节一致。此处的相机修正单独编译，原有两个 Push-T 展示继续用各自原来的版本。
- [11 处试推](trials.json)共 22 条分支，都没有改变原局。对比原生，圆盘各物理步的最大坐标差小于 0.000023，覆盖率最大差小于 3.13 × 10⁻⁷。20 个可以继续决策的分支，下一条 XY 指令全部相同。

上方命令给出完整复现方法。只核对随附文件和统计时，从仓库根目录执行 `python3 -IB tools/push-golf/check.py` 即可。
