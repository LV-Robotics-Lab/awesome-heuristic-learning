# InkMatch on Omniglot · 字形匹配

[Try the fresh drawings](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=fresh&episode=1&item=1&metric=pocket#inkmatch) · [Inspect a retained error](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=fresh&episode=1&item=5&metric=pocket#inkmatch) · [ArtificialZeng’s release](https://github.com/ArtificialZeng/InkMatch/tree/48df330dd15231bd13db6aa68def0452f4336627) · [Source and weights](../../docs/lab/inkmatch/original/)

Can one drawing identify another example of the same character? For each query the program sees **one reference for each of 20 classes** in the same alphabet. It picks the lowest cost independently. Different queries can pick the same reference.

In [Fresh, episode 1, query 5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=fresh&episode=1&item=5&metric=pocket#inkmatch), run to the end. All three rules select #4. The correct reference is #12. Select those two thumbnails in turn. Orange marks belong to the query, mint circles to the reference. **Fit** jumps to the measured polynomial residual for that pair. This is channel 56 of the 68 pair measurements, used in all three methods. **Start** returns to the same pair before fitting. The arrow reverses the direction of deformation. Hover over a site to see its displacement. **Scores** compares all 20 candidates, and **Weights** shows the terms for the selected one.

在[新图集第 1 组第 5 题](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&split=fresh&episode=1&item=5&metric=pocket#inkmatch)点“运行到结束”。三种方法都选了第 4 张，答案却是第 12 张。依次选择这两个候选，点“形变”看拟合后的真实位置，再点“原形”回到形变之前。橙色点来自输入，绿色圆圈来自参考图。点箭头切换两个拟合方向。“代价”并列给出三种方法对 20 张图的打分，“系数”展开所选候选的各项乘积。

**Draw** replaces only the query. The canvas stays local and is evaluated against the same twenty references. It has no ground-truth label. The URL retains the underlying episode and query number, so sharing or reloading the link returns to the published drawing. **Error case** visits the next error in the author's table for the selected rule. The browser recomputes it from the image.

“书写”只替换待识别图，笔画由本机处理，沿用这组的 20 张参考图。手写图没有标准答案，刷新或分享网址会回到数据集中的原图。“原表错例”跳到所选方法在作者表格中的下一道错题。浏览器重新读取图像和计算结果。每题单独判断，不限制不同题选中同一张参考图。

If the original images cannot be fetched, use **Choose ZIP** with the unchanged [images_evaluation.zip](https://github.com/brendenlake/omniglot/blob/057f034baf2ecb8530bc5710e5a23584d2a519cc/python/images_evaluation.zip) for Fresh and Resampled or [all_runs.zip](https://github.com/brendenlake/omniglot/blob/057f034baf2ecb8530bc5710e5a23584d2a519cc/python/one-shot-classification/all_runs.zip) for Original. Keep the ZIP compressed. Its contents stay in your browser.

若原图下载失败，点“选择 ZIP”。留出集和重抽集使用 `images_evaluation.zip`，原始 400 题使用 `all_runs.zip`。链接见上方，下载后不用解压。浏览器只接受经过校验的原包，文件仅在本机处理。

## What the bytes count · 计入字节的内容

The [published evaluation](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/pocket_eval.py#L72-L78) reuses one geometric matcher for all three rules. It thins dark ink, centres and scales the skeleton, and samples 88 sites. When fewer than 88 are available the sampler repeats indices. The matcher compares all 88 × 88 pairs, fits displacement fields in both directions and returns 68 measurements. The plots use the measured positions and offsets. PNGs record no stroke order.

| Rule | Fitted coefficients | Cost |
| --- | ---: | --- |
| Pocket | 8 bytes | Dot product of 16 terms, with signed four-bit weights |
| Full | 544 bytes | Dot product of 136 terms, with 32-bit weights |
| Lite | None | Mean polynomial residual, channel 56 |

The byte counts exclude the program, runtime, template images, geometry and Pocket's fixed review threshold. [Pocket's packed bytes](../../docs/lab/inkmatch/original/pocket.i4) are `73 01 14 21 d0 ff fd e0` in hexadecimal. Each high nibble comes first. Values 8 through 15 represent −8 through −1. These are the 16 coefficients in order.

| Comparison | Query weight | Reference context |
| --- | ---: | ---: |
| Polynomial residual | 7 | −3 |
| Larger directed residual after smoothing | 3 | 0 |
| Normalized skeleton length | 0 | −1 |
| Log aspect ratio | 1 | −1 |
| Endpoints | 1 | −1 |
| Connected components | 4 | −3 |
| Hole count | 2 | −2 |
| Normalized hole area | 1 | 0 |

For each reference the program averages its transformed comparisons with the other 19 references, excluding itself. This context depends only on the gallery. The first two channels in Pocket pass through `log(0.001 + r)`. The other six apply `log(1 + k × d)` to absolute differences with factors `2, 2, 0.5, 1, 1, 50`. Full keeps the 68 transformed pair measurements and their 68 context terms. Lite ranks on the original residual. Lower is better. Compare ranks across rules since their cost scales differ.

Pocket requests review when the second-lowest cost exceeds the minimum by **less than 2**. It leaves the guess in place. This last check always runs for Pocket. It does not gate Full or Lite. Even large gaps can accompany errors, as in Fresh 1/5. No human correction enters any accuracy figure.

三种方法沿用作者评测代码的同一几何匹配器。系统提取骨架，居中缩放，选出 88 个点，计算双向局部形变和多项式形变。每个图对产生 68 项测量。参考图还会与其余 19 张图比较，得到自己的基线。像素图没有记录书写顺序。Pocket 用 8 字节存 16 个四位有符号系数，Full 用 544 字节存 136 个单精度系数，Lite 直接读取从零编号的通道 56。程序、图像、运行环境和复核阈值另计。

各方法都取代价最低的候选，数值尺度不同。Pocket 的次低代价与最低代价相差小于 2 时会提示复核，并保留原预测。最后这一步只检查 Pocket 的分差，Full 和 Lite 不使用这道阈值。分差不是正确率。第 1 组第 5 题说明超过阈值也可能答错。

## Evaluation sets · 评测范围

The [author's evaluation plan](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/pocket-plan.md) identifies Original and Expanded as repeat measurements. For Fresh, [the split builder](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/pocket_eval.py#L17-L65) excludes 8,640 earlier source paths. It draws 3,760 distinct images from 17 alphabets with NumPy seed 74013. The exclusion operates on drawings. Some class identities recur. Treat the three sets separately.

原始集和重抽集的成绩在设计 Pocket 之前已知。新图集从原始评测图库排除 8,640 个用过的文件路径，再用种子 74013 从 17 个字母表组成 94 组，每组 20 张参考图和 20 张待识别图。3,760 张图互不重复，字符类别可能与先前评测重合。下表分开统计三套结果。

## Measured results · 实测结果

The [author’s environment](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/README.md#L36) used Python 3.13.5 and eight workers. The independent single-worker native check used CPython 3.12.15, NumPy 2.4.2, OpenCV 4.13.0, SciPy 1.15.3 and scikit-image 0.25.0 on arm64. Chrome 159.0.8154.113 ran Pyodide with Python 3.14.2, NumPy 2.4.6, OpenCV 4.11.0 and scikit-image 0.26.0. Both paths used the same image keys. SHA-256 matched every episode’s 40 decoded images.

The Chrome column below uses the default **NumPy** option. “Archive” counts correct guesses from the [published cost arrays](https://github.com/ArtificialZeng/InkMatch/tree/48df330dd15231bd13db6aa68def0452f4336627/evidence/pocket). “Changed” counts different first choices between Chrome and native Python. “Same rank” requires identical order for all 20 candidates. Each maximum covers every candidate cost for that rule and set. A smaller difference on one rule does not imply a smaller effect on another.

| Set and rule | Queries | Archive | Native | Chrome | Changed | Same rank | Max cost difference |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Fresh · Pocket | 1,880 | 1,660 | 1,660 | 1,660 | 0 | 1,667 | 1.7928 |
| Fresh · Full | 1,880 | 1,673 | 1,673 | 1,673 | 2 | 1,633 | 0.52086 |
| Fresh · Lite | 1,880 | 1,610 | 1,610 | 1,611 | 1 | 1,647 | 0.0060312 |
| Original · Pocket | 400 | 389 | 389 | 389 | 0 | 360 | 1.0862 |
| Original · Full | 400 | 388 | 388 | 388 | 0 | 346 | 0.33308 |
| Original · Lite | 400 | 385 | 385 | 385 | 0 | 353 | 0.0020861 |
| Expanded · Pocket | 3,200 | 2,864 | 2,864 | 2,864 | 4 | 2,827 | 1.6408 |
| Expanded · Full | 3,200 | 2,878 | 2,878 | 2,878 | 1 | 2,772 | 0.4384 |
| Expanded · Lite | 3,200 | 2,808 | 2,808 | 2,809 | 2 | 2,854 | 0.0062275 |

All 16,440 native first choices and all 5,480 native Pocket review decisions matched the archive. Pocket and Lite costs matched exactly. The maximum absolute difference in Full was 1.42 × 10⁻¹⁴. Against native Python, default Chrome changed 10 of 16,440 first choices and 8 review flags. The complete ranking changed in 1,981 cases. Of the 328,800 costs, 1,862 matched exactly. The [per-query table](queries.csv) preserves the different predictions, including cases where a gain and a loss cancel in the aggregate.

本表的 Chrome 一列使用默认 NumPy 模式。每张图只用自己的 20 个参考候选。原生程序对 5,480 题给出的 16,440 个首选和全部 Pocket 复核标记均与作者存档相同。上表中的 Changed 是 Chrome 相对原生程序改选的题数，Same rank 要求 20 个候选全部同序。各方法单独统计代价的最大绝对差。默认 Chrome 相对原生改选 10 次，8 道题的复核标记变化。20 个候选的完整排序有 1,981 处不同，328,800 个代价中有 1,862 个逐值相等。

| Pocket | Kept, native | Correct among kept | Kept, Chrome | Correct among kept | Changed flags |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fresh | 1,539 | 1,473 | 1,542 | 1,475 | 3 |
| Original | 372 | 372 | 372 | 372 | 0 |
| Expanded | 2,750 | 2,614 | 2,755 | 2,618 | 5 |

- [Pocket, Fresh 13/8](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=fresh&episode=13&item=8&metric=pocket#inkmatch) picks the same candidate on both platforms. The native gap is 1.9351, while Chrome gives 2.0033. That crosses the fixed review threshold.
- [Full, Fresh 28/7](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=fresh&episode=28&item=7&metric=full#inkmatch) goes from the correct #3 to #14. [Fresh 73/3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=fresh&episode=73&item=3&metric=full#inkmatch) goes the other way. The total stays at 1,673.
- [Lite, Fresh 52/8](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=fresh&episode=52&item=8&metric=lite#inkmatch) changes from #10 to the correct #12.

新图集里，Pocket 的 1,880 个首选全部相同，3 题的分差跨过了复核阈值。第 13 组第 8 题从原生的 1.9351 变成浏览器的 2.0033。Full 有两题一得一失，Lite 有一题从第 10 张改选了正确的第 12 张。

## Numerical and trace checks · 数值与调用核对

For the full benchmark, each of the 274 episodes used 400 gallery pairs and 400 query pairs. A separately compiled C++ build without probes matched all 68 raw channels on each of these **219,200 browser comparisons**. The [numerical report](results.json) includes the stage maxima against native arrays.

The page iterator was checked independently on one query per episode, cycling over the 20 possible positions. It produced 271,260 recorded steps, 252,080 C++ observations and 175,360 forward/reverse field snapshots across 5,480 query pairs. All 16,440 final candidate costs for those 274 queries equalled the corresponding browser batch values. The complete benchmark runs all 5,480 queries. The within-call trace checks cover this smaller subset.

批量核验覆盖三套评测的 5,480 题，包括每组 400 次参考图互比和 400 次待识别图配对。另编一份不含观测回调的 C++，浏览器两个版本对全部 219,200 次配对的 68 个通道逐值相同。逐行核验另从每组轮换取一题，共 274 题，逐项比较调用、位移场形状、20 个候选代价、首选与复核提示。

[Public image request checks](live.json) · [Browser controls and layout checks](ui.json) · [Numerical checkpoints](boundary.json)

## A switch for two powers · 两次幂运算的对照

Try [Fresh 13/8 with Arm64 enabled](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=fresh&episode=13&item=8&metric=pocket&pow=arm64#inkmatch). **NumPy** uses the original code. **Arm64** restarts the same drawing and gallery with two powers evaluated from a separate 832-byte table. Step twice from the pixels to see the spans and products at [geometry.py line 25](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/geometry.py#L25). Open **832 B table** to see both columns and the cells used by the query. **Original** shows the unchanged source. In Arm64 mode the trace names the replacement calls in [bridge.py](../../docs/lab/inkmatch/bridge.py#L37).

[Resampled 36/12](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?split=expanded&episode=36&item=12&metric=pocket#inkmatch) changes the Pocket answer from #6 to the correct #1 in this check. Both gaps are below 2. To see the cause, open **Powers** at line 25. The current query spans 69 × 57 pixels, including the argument 57 where the array power differs. In Fresh 13/8 the query spans alone do not explain the change. The same encoder also processes the 20 references. The panel links to both examples.

A 105 × 105 image has at most 104 pixels of distance between the first and last occupied coordinates in each direction. For every positive span from 1 to 104 we measured `n ** 0.55` on a float32 array and `n ** 0.45` on a float32 scalar in NumPy 2.4.2 on macOS arm64. Each two-dimensional scale is the component-wise power of the spans, clamped to a minimum input of 1, times the scalar power of the larger span. The next line applies a lower bound. All 208 entries come from arithmetic alone. **The 832 bytes are a platform comparison aid, separate from the fitted coefficients.** Both modes calculate the skeleton, sampling, alignment and scores from pixels. Neither mode reads native sites or candidate costs.

[第 13 组第 8 题的 Arm64 版本](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&split=fresh&episode=13&item=8&metric=pocket&pow=arm64#inkmatch)可与默认 NumPy 来回切换。两者保留相同的输入和 20 张参考图。画面出现像素后单步两次，查看第 25 行的跨度和乘积，点“832 B 幂表”可看到本题查过的数。原始文件保留作者的式子，执行记录会显示对照模式调用的 `arm64_power`。

[重抽集第 36 组第 12 题](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&split=expanded&episode=36&item=12&metric=pocket#inkmatch)在本次对照里从第 6 张改为正确的第 1 张，两种模式都提示复核。输入骨架的宽高跨度为 69 和 57，恰好用到了有舍入差别的 57 的 0.55 次幂。留出集第 13 组第 8 题需同时考虑参考图的变化，因为 20 张参考图会运行同一段编码。幂运算面板可以直接切换这两题。

105 像素画布内的坐标跨度最大为 104。幂表涵盖 1 至 104 的全部正跨度，分别用原生 NumPy 的数组和标量计算 0.55 次幂和 0.45 次幂。208 个单精度浮点数占 832 字节，只用于复核平台运算差异，与模型的拟合系数分开计。表里没有图像、采样结果、标签或代价。网页从像素开始计算，手写输入也可以切换。

### Where the two calculations diverge · 差异从哪里产生

In the [independent sampling check](boundary.json), all 10,960 skeletons matched on the two platforms. Three of 208 power values differed by one float32 step. The maximum absolute difference in the scale after the lower bound was 7.63 × 10⁻⁶. The sampler repeatedly selects the site farthest from its nearest previously selected neighbour. A small change can switch which index wins. On **524 images** the ordered site arrays differed. Even ignoring order, **472** had different index selections.

| Positive span | Exponent | Native float32 | Browser float32 |
| ---: | ---: | ---: | ---: |
| 7 | 0.45 | 2.4004578590393066 | 2.4004580974578857 |
| 57 | 0.55 | 9.241259574890137 | 9.241260528564453 |
| 86 | 0.45 | 7.422057151794434 | 7.422056674957275 |

An isolated [diagnostic worker](boundary.mjs) supplied the native scale after line 26 and recovered all 524 ordered site arrays. Two further checks on 25 selected episodes supplied either the entire native encoding of each drawing or the native 68-channel pair measurements. The sample includes every episode with a changed winner or review flag in the default run, plus episode 1 and the largest cost discrepancies for each set and rule. Both checks reproduced every sampled native first choice and flag. Maximum cost differences were 2.23 × 10⁻⁴ and 3.34 × 10⁻⁶ respectively. Only these diagnostic checks supply intermediate arrays.

独立核对中，10,960 张图的骨架全部相同。208 个幂值有 3 个相差一个单精度浮点间隔。反复选最远点时，细微差异能改变下一个采样点。524 张图的有序坐标数组不同，忽略顺序后仍有 472 张图选取了不同的下标。在单独的诊断中，从第 26 行后改用原生尺度，524 张图的有序坐标全部恢复。另取含所有首选或复核变化在内的 25 组，分别代入原生完整编码或 68 项测量值，两个诊断的首选和复核标记都与原生一致，浮点代价仍有差异。仅这些诊断接收中间数组。

### Full Arm64 comparison · 完整 Arm64 对照

[All candidate comparisons](results-arm64.json) · [Per-query choices and gaps](queries-arm64.csv)

With the Arm64 option, all 10,960 ordered arrays of sampled points matched the native coordinates. All 16,440 first choices and all 5,480 Pocket review flags matched both the native run and the released archive. Fresh 13/8 had a gap of 1.935156 and triggered review. The 20-way ordering still differed in 26 cases. Of 328,800 candidate costs, 2,039 were numerically identical to the native values. This checks a particular machine, compiler, NumPy and Chrome build.

| Set and rule | Queries | Correct | Same rank | Equal costs | Max cost difference |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fresh · Pocket | 1,880 | 1,660 | 1,879 | 5 / 37,600 | 0.096802 |
| Fresh · Full | 1,880 | 1,673 | 1,876 | 0 / 37,600 | 0.0185661 |
| Fresh · Lite | 1,880 | 1,610 | 1,878 | 680 / 37,600 | 5.07198e-06 |
| Original · Pocket | 400 | 389 | 398 | 3 / 8,000 | 0.02077 |
| Original · Full | 400 | 388 | 400 | 0 / 8,000 | 0.00792432 |
| Original · Lite | 400 | 385 | 400 | 146 / 8,000 | 4.04846e-06 |
| Expanded · Pocket | 3,200 | 2,864 | 3,196 | 10 / 64,000 | 0.151509 |
| Expanded · Full | 3,200 | 2,878 | 3,187 | 0 / 64,000 | 0.0337128 |
| Expanded · Lite | 3,200 | 2,808 | 3,200 | 1,195 / 64,000 | 7.20471e-06 |

The comparison also repeated the browser build without C++ probes on all 219,200 pairs, then the regular page iterator on the same 274 sampled queries. It recorded 271,260 visits, confirmed two power lookups for every observed query-scale calculation and reproduced all 16,440 sampled costs from the Arm64 batch run.

用可选 Arm64 表从原图重新计算后，10,960 份有序采样坐标、16,440 个首选和 5,480 个 Pocket 复核标记均与原生一致。首选和复核标记也与作者存档相同。Fresh 第 13 组第 8 题分差为 1.935156，触发复核。仍有 26 项的 20 个候选排序不同。共 328,800 个候选代价，2,039 个与原生逐值相等。这里的结论限于表中版本和这台机器。该模式也独立核对了无观测回调的 C++ 版本，并抽 274 题重跑页面逐行路径，记录两次幂值查表，16,440 个候选代价与本模式批量结果完全相同。

## Runtime and trace · 实际执行

- **Sources.** [ArtificialZeng’s source](https://github.com/ArtificialZeng/InkMatch/tree/48df330dd15231bd13db6aa68def0452f4336627) and both fitted files are pinned in [lock.json](lock.json). [prepare.py](prepare.py) checks their SHA-256 digests and copies their bytes, adding a text extension to Python and C++ files for static hosting. [assets.js](../../docs/lab/inkmatch/assets.js) checks the loaded bytes before execution. The [MIT license](../../docs/lab/inkmatch/original/LICENSE), [upstream notice](../../docs/lab/inkmatch/original/NOTICE.md) and [usage instructions](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/AI_USAGE.md) cover source attribution and the fitted files.
- **Images.** Brenden Lake, Ruslan Salakhutdinov and Joshua Tenenbaum supply [Omniglot](https://github.com/brendenlake/omniglot/tree/057f034baf2ecb8530bc5710e5a23584d2a519cc) under the [repository’s license](https://github.com/brendenlake/omniglot/blob/057f034baf2ecb8530bc5710e5a23584d2a519cc/LICENSE). The browser requests the original [one-shot](https://github.com/brendenlake/omniglot/blob/057f034baf2ecb8530bc5710e5a23584d2a519cc/python/one-shot-classification/all_runs.zip) or [evaluation](https://github.com/brendenlake/omniglot/blob/057f034baf2ecb8530bc5710e5a23584d2a519cc/python/images_evaluation.zip) archive from GitHub, with a jsDelivr fallback. Both paths require [the hash from InkMatch](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/sources.json). If neither URL supplies the verified ZIP, a local file selector appears. The worker rejects wrong lengths and mismatched SHA-256 digests before opening the ZIP. It keeps the verified archive only in worker memory. The worker uses OpenCV to decode 105 × 105 grayscale PNGs. Reference and query order match the author's image keys. A separate index supplies answers and published mistakes only to the interface. The page contains no stored alignment sequence or candidate costs.
- **Python.** [bridge.py](../../docs/lab/inkmatch/bridge.py) imports the original [geometry](../../docs/lab/inkmatch/original/geometry.py.txt), [trials](../../docs/lab/inkmatch/original/trials.py.txt), [InkMatch](../../docs/lab/inkmatch/original/inkmatch.py.txt) and [Pocket](../../docs/lab/inkmatch/original/pocket.py.txt) modules in Pyodide. It runs the original selection statements of [fit_pocket.py](../../docs/lab/inkmatch/original/fit_pocket.py.txt), plus the score, minimum, gap and threshold statements of [pocket_eval.py](../../docs/lab/inkmatch/original/pocket_eval.py.txt) in small wrappers. The wrappers omit dataset assembly, file output, human labels and multiprocessing. The separate portable Pocket implementation remains available in Original. This page runs the shared compiled path used for the [three published columns](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/docs/POCKET.md).
- **C++.** The only replaced Python backend is the shared-library loader. [backend.py](backend.py) compiles the original single-thread path of [match.cpp](../../docs/lab/inkmatch/original/match.cpp.txt) with [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), omitting its thread pool. The toolchain uses LLVM 23.1.6 and [wasi-libc](https://github.com/WebAssembly/wasi-libc/tree/1b72a152edb329d7b8400d03d5db85ede3dd13ac). See the [runtime license](WASI-LICENSE.txt). The [memory adapter](../../docs/lab/inkmatch/backend.js) copies contiguous float32 arrays across the two WebAssembly memories. Each query recomputes all 400 gallery comparisons, then compares its own image with each reference. Full, Pocket and Lite read the same measurements.
- **Stepping.** Python monitoring observes line, call, entry and return events. C++ callbacks record entry, exit, measured costs and the current forward and reverse displacement fields. The list aggregates repeated calls on the same path between observations. It omits scalar helpers, library internals and per-point arithmetic. The Python generator yields between decoding, query and gallery encoding, calibration, each candidate, scoring and final decisions. Within a stage, Step visits observations already collected by that call. **By line** slows automatic playback. The left view and the highlighted row read the same visit. Selecting an earlier step only exposes values available by then.
- **Boundaries.** A new query uses the author’s fixed coefficients and one reference per label. There is no cross-query matching, language model, online training or neural network inference. These checks exclude coefficient fitting, Fashion-MNIST, Weng’s comparison models and background-set performance.

浏览器从 Omniglot 原库按需取图并校验摘要。如果下载失败，可以重试或在本机选择同一原包。长度与 SHA-256 全部相同后才解码。后台线程运行作者的 Python 特征提取和评测语句，几何比较使用作者 C++ 的单线程路径。网页复用站内 Python 和 WebAssembly 依赖，把共享库加载改为内存复制。每题重新比较 400 对参考图，再计算 20 个候选的实际代价。错题索引和答案只供界面使用。这里核对的是固定系数在原图上的预测，不包含重训、服装图像或其他模型对照。

“单步”查看本次调用中已记录的实际值。Python 在各阶段和每个参考图配对之间暂停。C++ 函数内部连续计算并记录调用和位移场，按步骤显示。标量辅助函数和底层库内部运算省略。每次选中记录，左图和高亮源码取同一个执行位置。切回早期步骤时，尚未计算的结果会隐藏。

## Reproduce locally

Use CPython 3.12 with [the author’s pinned requirements](https://github.com/ArtificialZeng/InkMatch/blob/48df330dd15231bd13db6aa68def0452f4336627/requirements.txt), a C++17 compiler, [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), Node.js 22 or newer, and Playwright with Chromium. Set SOURCE to the pinned InkMatch checkout, WORK to a separate temporary directory, WASI to the compiler installation and optionally CHROME to the executable. Run from this gallery’s root. The harness uses one native or one headless browser job at a time.

~~~sh
export SOURCE=/path/to/InkMatch
export WORK=/path/to/temporary-directory
export WASI=/path/to/wasi-sdk-35
export INK_DATA="$WORK/images"
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
mkdir -p "$WORK" "$INK_DATA"
python -m pip install -r "$SOURCE/requirements.txt"
python "$SOURCE/build.py"
python tools/inkmatch/backend.py "$SOURCE" "$WASI" --plain "$WORK/plain.wasm"
python tools/inkmatch/powers.py "$WORK/local-powers.f32"
python tools/inkmatch/prepare.py "$SOURCE"
python tools/inkmatch/reference.py "$SOURCE" "$INK_DATA" "$WORK"
node tools/inkmatch/live.mjs
node tools/inkmatch/browser.mjs "$WORK" > "$WORK/browser.ndjson"
node tools/inkmatch/trace.mjs "$WORK" > "$WORK/trace.ndjson"
python tools/inkmatch/report.py "$WORK" "$WORK/browser.ndjson" "$WORK/report" --trace "$WORK/trace.ndjson"
python tools/inkmatch/evidence.py "$SOURCE" "$WORK/report/queries.csv"
INK_ARM=1 node tools/inkmatch/browser.mjs "$WORK" > "$WORK/arm64.ndjson"
INK_ARM=1 node tools/inkmatch/trace.mjs "$WORK" > "$WORK/arm64-trace.ndjson"
python tools/inkmatch/report.py "$WORK" "$WORK/arm64.ndjson" "$WORK/report-arm64" --trace "$WORK/arm64-trace.ndjson"
python tools/inkmatch/evidence.py "$SOURCE" "$WORK/report-arm64/queries.csv"
INK_RECORDS="$WORK/report/queries.csv" INK_ARM_RECORDS="$WORK/report-arm64/queries.csv" node tools/inkmatch/ui.mjs
INK_RECORDS="$WORK/report/queries.csv" INK_ARM_RECORDS="$WORK/report-arm64/queries.csv" node tools/inkmatch/recover.mjs
python tools/inkmatch/anchors.py "$SOURCE" "$INK_DATA" "$WORK"
node tools/inkmatch/boundary.mjs "$WORK" "$WORK/browser.ndjson" "$WORK/report/results.json"
~~~

[evidence.py](evidence.py) checks every answer and each archived prediction against its image keys, the author’s original CSV and the released arrays. [reference.py](reference.py) uses the author’s data loader. It fetches missing archives and verifies their digests. The background archive is used only to check split separation. No test submits queries or code to a third-party inference service. [live.mjs](live.mjs) exercises the public archive requests directly. The other browser tests can satisfy the same requests from INK_DATA with byte verification. The [live check](live.json) retrieved both archives directly from GitHub. Forcing jsDelivr alone with `INK_CDN=1 node tools/inkmatch/live.mjs` worked for the evaluation archive but returned HTTP 403 for the 400-query archive on this connection. [recover.mjs](recover.mjs) blocks both public image endpoints, checks the local choice with the original files and rejects incorrect ZIPs, including the right length with one changed byte. The [offline image check](recover.json) still needs the site and its Python dependencies served locally. It made two retry attempts and rejected four bad inputs. All 12 decisions from the four test queries matched the same browser’s complete numerical run. [ui.mjs](ui.mjs) checks both languages, pause, step, rewind, call navigation, original line numbers, weights, selection, answer labels, hand drawing and responsive layouts. These checks include both scale modes, 54 layout samples across viewport widths 320–1680 and 304 displayed products. [trace.mjs](trace.mjs) drives the page iterator. [browser.mjs](browser.mjs) and [audit.py](audit.py) batch queries within each episode for the full numerical test.

The native and browser comparisons leave large temporary arrays under WORK. [report.py](report.py) writes [summary statistics](results.json) and [one line per query](queries.csv), using one-based episode, query, answer and winner indices. It counts numerically identical costs, checks complete order with stable sorting, and reports absolute differences. A changed site array includes any difference in the 88 ordered coordinate pairs, including a pure permutation. The [sampling diagnostic](boundary.json) counts different sets of indices independently. INK_DATA can be reused on subsequent runs.

[powers.py](powers.py) reads no images. It writes the local 208 float32 values and checks the full product on all 11,024 possible pairs of spans, including when one dimension is zero. A single-point skeleton is rejected by the original encoder. Compare the SHA-256 printed by the script with `51561a8b0428255a4156ca75e3f5e7a9da60311cc25d1786374e01115c3dfb88`. A different machine or NumPy build can give a different value. The published Arm64 test uses [powers.f32](../../docs/lab/inkmatch/powers.f32), which [prepare.py](prepare.py) verifies before packaging. This file remains unchanged when you regenerate local measurements.

本地对照脚本分别完整运行默认和 Arm64 两种模式。表格里的组号、题号、答案和预测从 1 开始。位点数组的差异包含次序变化，另在数值诊断中比较忽略顺序后的下标。重新生成幂表只用整数跨度，不读取图像。不同平台生成的表可能不同，复核此处的 Arm64 结果时沿用经过摘要校验的原表。

只使用备用 CDN 测试时，本次连接能读到留出集和重抽集共用的图包，原始 400 题的图包返回 HTTP 403。主地址在 Chrome 中直接取得了两份原包。另行阻断图片下载后，本地选择文件的测试拒绝了 4 个损坏输入。正确原包的 4 道测试题给出的 12 个预测均与相同浏览器的完整运行结果相同。
