# When the yellow A blends into the table · 黄 A 和桌面同色时

[Try one table color](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-2&revision=masked#jepa1827) · [Room 299](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=all-299&revision=adapt#jepa1827) · [Room 570](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=all-570&revision=adapt#jepa1827)
[单独换桌面](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=table-2&revision=masked#jepa1827) · [联合换色 299](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=all-299&revision=adapt#jepa1827) · [联合换色 570](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=all-570&revision=adapt#jepa1827)

On **Desk #2**, **Masked** sees the letters, chooses the marker routine at line 175 and stops. Keep the start and select **Stock** to restore the original desk, or keep the new color and switch to **Adapt**. Both changes worked in this test. On **Room #299** and **#570**, run normally or choose **To wrist A**. Open **Masks** to compare image 8 from the head with image 9 from the left wrist. **Stock desk** restores only the table, retaining the new arms, walls and lighting.

在「桌 #2」里，**遮角版**拍到字母，却进了第 175 行的笔入杯分支，随后中止。保持开局不变，选「全部还原」恢复桌面，或者保留新桌面并改用**换色版**。两种方法在复测中都能通过。切到「室 #299」或「室 #570」后，正常运行或点击「到黄 A 腕图」。点「掩码」可对照第 8 帧头部图像和第 9 帧左腕图像。「只还原桌面」会保留新的双臂、墙面和灯光。

## Two different misses / 两个不同的失手环节

Both runs lost the yellow A. On #299 the remaining slivers vanished in the cleanup at line 47. On #570 thousands of yellow pixels survived, all outside the valid wrist region at line 215. The left wrist provided zero usable points in each case. Press **Step line** after the automatic pause to see the original program’s ValueError at line 59.

两次都找不到黄 A 的有效像素。299 号去掉背景后，只剩细线，在第 47 行清理时消失。570 号保留了数千个黄色像素，却都落在第 215 行排除的腕部下角。自动暂停后点「单步」，可看到原程序在第 59 行把非数值转换为整数时抛出 ValueError。

| Start | Engine | Head A | Wrist yellow | Foreground | Cleaned | Wrist crop | Controls |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 299 | Native | 182 | 67,579 | 400 | 0 | 0 | 8,053 |
| 299 | Chrome | 179 | 67,480 | 442 | 0 | 0 | 8,053 |
| 570 | Native | 247 | 76,800 | 7,604 | 7,322 | 0 | 8,581 |
| 570 | Chrome | 246 | 76,800 | 7,664 | 7,366 | 0 | 8,581 |

The head count uses its own crop. The four wrist columns refer to the same noisy wrist image. The raw color test can select table or finger pixels. One control lasts 2 ms. Both failures stop on the ninth exposure. The [author’s exception handler](https://github.com/geraldpeng6/robot-homework/blob/e713c1adc845c9e34559db93e5a2fa65f9a0c313/check.py#L58-L65) records zero steps on an exception. We count the commands actually integrated.

头部计数已裁剪。后四列像素数对应同一张带噪声的腕部图。初步颜色筛选也会命中桌面或手指。每条控制推进 2 毫秒，两次失手都在第九次曝光后出现。作者的异常处理将步数记为零，这里按已经积分的控制指令数计数。

[Eight native trials](look-yellow.csv) cover the two full settings, restoration of just the tabletop, table change alone and the original scene. Each of the six partial or original settings passed in both native Python and Chrome. These pairs isolate a dependence on the combination of appearance changes. Two starts cannot establish which individual light or material setting would generalize.

[八组原生对照](look-yellow.csv)分别使用联合换色、只还原桌面、只换桌面、全部还原。后面三种设置的六局在原生和 Chrome 中全部通过。两例显示多项配色叠加会影响结果。仅凭这两个开局，无法推断哪种单独的灯光或材质设置能在其他场景下同样奏效。

## Published and reproduced results / 原始成绩与复测

Each plan contains 200 starts for each of five tasks. The two table-only runs share the same starts. The room plan uses a different set of seeds. Chrome ran every published setting in a separate worker. Matching verdicts compare the native run with the author’s ledger.

每份计划含五种任务，各 200 个开局。两次单独换桌面用的是同一份开局，联合换色使用另一份种子表。Chrome 为每个开局另启一个线程，完整复测原表。判定一致数是原生与作者记录的比较。

| Plan | Program | Published | Native | Native vs. published | Chrome |
| --- | --- | ---: | ---: | ---: | ---: |
| Table | Masked | 219/1,000 | 220/1,000 | 997/1,000 | 218/1,000 |
| Table | Adapt | 1,000/1,000 | 1,000/1,000 | 1,000/1,000 | 1,000/1,000 |
| Room | Adapt | 998/1,000 | 998/1,000 | 1,000/1,000 | 998/1,000 |

Here are all starts where any two verdicts differed. Open a start to rerun Chrome with the original program and colors. Each cell gives the verdict and the number of controls. The author recorded zero on an exception. Native and Chrome count the commands integrated before the stop.

以下是三方成败判定未完全一致的全部开局。点击编号可按对应程序与配色实跑。表中列出成败及控制步数。作者遇到异常时记零，原生和浏览器记录中止前实际积分的步数。

| Start · 开局 | Program · 程序 | Task · 任务 | Published · 作者 | Native · 原生 | Chrome |
| --- | --- | --- | ---: | ---: | ---: |
| [table-42](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-42&revision=masked#jepa1827) | Masked | earbud · 耳机入盒 | × 0 | × 3,667 | ✓ 6,096 |
| [table-252](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-252&revision=masked#jepa1827) | Masked | letters · 拼字 | × 24,236 | ✓ 19,764 | × 24,128 |
| [table-562](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-562&revision=masked#jepa1827) | Masked | earbud · 耳机入盒 | × 5,804 | × 5,804 | ✓ 5,798 |
| [table-564](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-564&revision=masked#jepa1827) | Masked | recovery · 扰动拼字 | ✓ 22,192 | ✓ 21,608 | × 22,208 |
| [table-617](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-617&revision=masked#jepa1827) | Masked | markers · 笔入杯 | ✓ 5,097 | ✓ 5,097 | × 5,087 |
| [table-620](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-620&revision=masked#jepa1827) | Masked | earbud · 耳机入盒 | ✓ 6,273 | × 616 | × 632 |
| [table-636](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-636&revision=masked#jepa1827) | Masked | earbud · 耳机入盒 | × 5,423 | × 5,423 | ✓ 5,414 |
| [table-671](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-671&revision=masked#jepa1827) | Masked | letters · 拼字 | ✓ 15,379 | ✓ 13,109 | × 15,340 |
| [table-753](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-753&revision=masked#jepa1827) | Masked | recovery · 扰动拼字 | × 22,733 | ✓ 18,104 | ✓ 13,478 |
| [table-869](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-869&revision=masked#jepa1827) | Masked | markers · 笔入杯 | ✓ 4,842 | ✓ 4,842 | × 6,632 |

[Per-trial results](look-results.csv) · [Frame comparisons](look-frames.csv) · [Summary](look-checks.json) · [Author’s plans and results](https://github.com/geraldpeng6/robot-homework/tree/e713c1adc845c9e34559db93e5a2fa65f9a0c313/results/looks)

The published JSONL rows are in completion order. The comparison joins on task and the full integer seed, then checks every appearance field. In the CSV, `archive_line` is one-based in the corresponding JSONL, `layout` uses a zero-based plan index and blank fields mean no matching test. Import the `seed` column as text to preserve all digits.

作者的 JSONL 按完成顺序保存。复核按任务和完整整数种子匹配，再逐项检查配色参数。CSV 的 `archive_line` 是对应的原始 JSONL 行号，从 1 起算。`layout` 是从 0 起算的开局编号。空白表示没有对应测试。用表格软件打开时，请将 `seed` 按文本导入。

### Browser checks / 浏览器核对

The 43 live trials use 17 distinct starts. Each runs the original Python and live physics before any native images are passed into the test worker. We compared both programs on table rows 0–9, added rooms 0, 1, 2, 7, 8, 299 and 570, and ran 16 controls with a partially or fully restored scene. The browser matched 43/43 native verdicts and 24/43 native step counts. In the 214 frames with matching request index, camera and step, the mean absolute RGB difference was 0.829 on a 0–255 scale.

A second check bypasses the browser renderer and feeds the same noisy native RGB to the original Python in WebAssembly, independently of the completed simulation. It matched all 273 camera requests and 349,105 controls at an absolute tolerance of 10⁻⁹. The largest component error was 8.88e-16. All 198 Adapt foreground-and-color mask hashes matched on those inputs. This test isolates program execution. The live camera and physics comparison above measures the actual browser behavior.

43 局浏览器实跑来自 17 个不同开局。先运行原始程序和现场物理仿真，结束后测试工具才能读取原生图像。包括桌面 0–9 号的新旧版本、联合换色 0、1、2、7、8、299、570 号和 16 组还原对照。其中 43/43 局的成败与原生一致，24/43 局的步数一致。按请求序号、相机与拍摄步数对齐的 214 帧中，RGB 通道平均绝对差为 0.829，取值范围 0–255。

另在浏览器中单独送入相同的原生带噪声 RGB，逐次核对请求。共 273 次相机请求，349,105 条控制指令在绝对误差 10⁻⁹ 内全部一致，最大分量误差为 8.88e-16。换色版 198 帧的前景和颜色掩码哈希均相同。该项只检查程序执行，真实摄像和物理效果以上面的浏览器实跑为准。

### Full closed-loop comparison / 完整闭环对照

The host page retains the compiled MuJoCo and Python modules for the code cache. Each trial creates a fresh worker, Python interpreter, MuJoCo instance and simulation state. Only the program’s requested camera replies enter the policy. The browser renders the observations and advances MuJoCo. The host passes the start, program version and appearance options. The worker receives no published answer, native images or controls in this run. The full run covers 3,000 trials on 2,000 starts. The 27 overlapping diagnostics matched across both runs, including RGB and control hashes. Each counts once. The other 16 controls remain separate.

宿主页保留编译后的 MuJoCo 与 Python 模块供代码缓存使用。每局都创建独立的浏览器工作线程、解释器、MuJoCo 实例与仿真状态。浏览器现场渲染相机并运行 MuJoCo，策略只能接收自己请求的图像。测试端传入开局、程序版本和配色选项。闭环运行时没有作者判定、原生图像或控制序列。完整对照为 2,000 个开局上的 3,000 局。诊断中重复的 27 局均逐局核对 RGB 与指令哈希，一致后只计一次，另外 16 个还原对照单列。

| Plan | Program | Chrome vs. published | Chrome vs. native | Chrome vs. native steps |
| --- | --- | ---: | ---: | ---: |
| Table | Masked | 991 | 992 | 698 |
| Table | Adapt | 1,000 | 1,000 | 595 |
| Room | Adapt | 1,000 | 1,000 | 563 |
| **Total** | | **2,991/3,000** | **2,992/3,000** | **1,856/3,000** |

[Verdict differences](look-differences.csv) include all starts where at least two of the three verdicts differed. We ran each again in native Python and a fresh browser worker, checked the native camera schedule and control count, then compared both browser runs including RGB, commands and end checks. Only after the second live run did another Python interpreter receive a copy of the native RGB and compare generated actions. A matching fixed-input run checks the policy on the native stream. The author's ledger contains no matching frames, so it cannot identify a divergence in the author's camera or decisions.

[判定差异表](look-differences.csv)列出作者、原生与浏览器三方成败未完全一致的开局。对每个开局重新实跑原生和浏览器，核对两次原生的相机请求时刻与控制步数，并比较两次浏览器的 RGB、指令及终局指标。第二次浏览器实跑结束后，另开 Python 解释器，在相同的原生 RGB 输入上核对动作。这个对照只验证原生图像序列上的程序行为。作者原表未提供逐帧输入，不能据此确定作者那一局最早在哪次观察或动作产生差异。

The native and browser programs took different task branches in 1 of the 10 disputed trials. On the same 80 native images, the browser program matched the native camera schedule, stopping condition and controls within 10⁻⁹ on 10/10 trials (98,034 controls, maximum absolute component difference 1.11e-15).

10 局有成败分歧，其中原生和浏览器实跑的任务分支有 1 局不同。另用相同的 80 张原生图像核对，10/10 局的相机请求、结束条件及误差 10⁻⁹ 内的控制指令均一致。共 98,034 条指令，最大分量绝对差 1.11e-15。

For the reverse check, native Python read all 91 frames saved from the live Chrome runs. It matched Chrome’s requests, stopping condition and actions in 10/10 cases (104,813 controls, maximum absolute component difference 1.11e-15).

再把 Chrome 实跑得到的 91 张图像交给原生程序检查。相机请求、结束条件和动作一致的有 10/10 局。共 104,813 条指令，最大分量绝对差 1.11e-15。

In the difference table, `native_branch` and `chrome_branch` are the first executed lines of the selected task routines. `live_prefix_1e_9` counts the common sequence of 14-dimensional actions within the componentwise tolerance, stopping when either program ends or the first component differs by more than 10⁻⁹. Matching camera times do not imply identical positions or images. `native_checks` and `chrome_checks` contain the returned score fields and task, stability, clearance and warning tests when a score exists. An exception or timeout can end a trial before scoring.

差异表的两个 `branch` 字段是实际进入所选任务分支的第一行。`live_prefix_1e_9` 表示两次实跑从开始连续一致的 14 维指令数量，遇到首个分量绝对差超过 10⁻⁹ 或任一程序结束即停止。相机请求时间相同不保证位姿和图像相同。两个 `checks` 字段记录任务目标、稳定性、机械臂离开物体、仿真告警和原判定函数返回的指标。若发生异常或超时，可能来不及调用终局判定。

### A one-level change in green / 绿色中位数只差一级

On [Table #869](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=table-869&revision=masked#jepa1827), the first 60 controls matched. Both programs then requested the head camera. The task was to insert two markers. At line 71 **Masked** divides each RGB channel by its full-image median. Line 39 tests whether normalized blue minus green exceeds 0.29. In this image, one pixel passing that test inside the crop is enough to select the letter routine.

[桌面 #869](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=table-869&revision=masked#jepa1827) 要求两支笔入杯。两端前 60 条指令一致，然后都请求头部图像。遮角版第 71 行按整幅图像的各通道中位数归一化。第 39 行要求归一化后的蓝色减绿色大于 0.29。在这个开局里，只要裁剪区域内有一个像素符合条件，程序就会走拼字分支。

| First frame · 首帧 | J pixels with native medians · 原生中位数 | J pixels with Chrome medians · 浏览器中位数 |
| --- | ---: | ---: |
| Native | **0** | 54 |
| Chrome | 0 | **56** |

Bold cells use each renderer’s own frame and medians. Native RGB had medians (145, 61, 57) and entered the marker routine at line 175. Chrome had (144, 62, 57) and entered the letter routine at line 189. Its two markers ended at 7.99 mm above the table. The [other two cells](look-head.csv) hold all pixels fixed and swap only the normalization vector. The J test ignores red, and the blue median stayed at 57. Moving the green median from 61 to 62 changed the branch on both images. These are offline checks of the first decision only.

加粗的是实际组合。原生 RGB 中位数为 (145, 61, 57)，程序进入第 175 行的笔入杯分支。Chrome 的中位数为 (144, 62, 57)，程序进入第 189 行的拼字分支，两支笔最后都只有 7.99 毫米高。[另两格](look-head.csv)保留每个像素，只替换归一化用的中位数。J 的判断不使用红色，蓝色中位数也都为 57。仅绿色中位数从 61 变为 62 就足以使两张图片的判断都翻转。这里只离线检查首个决策，不给替换中位数的组合打整局分。

## What actually runs / 实际执行内容

[Brian Muen’s question about arm colors](https://x.com/brianmuen/status/2138530462100308079) led to the corner mask. [Michael Hu’s critique](https://x.com/Michael_AI_Hu/status/2138638496617336880) prompted a test of table colors. The [author’s report](https://github.com/geraldpeng6/robot-homework/blob/e713c1adc845c9e34559db93e5a2fa65f9a0c313/README.md#colours-and-light) documents the revisions. **Masked** and **Adapt** name two snapshots of `five/robust.py` in this viewer.

- [Masked, 2,880 bytes](https://github.com/geraldpeng6/robot-homework/blob/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/five/robust.py) normalizes a head image by the whole-frame median of each channel. A dark channel in the background can change which task the program chooses.
- [Adapt, 2,974 bytes](https://github.com/geraldpeng6/robot-homework/blob/e713c1adc845c9e34559db93e5a2fa65f9a0c313/five/robust.py) calculates the median RGB in a fixed crop. A pixel is foreground if its largest channel difference exceeds 10% of the maximum brightness in that frame. The program divides RGB by the pixel maximum plus one for its color tests. It then intersects each color with the foreground and removes thin fragments. Its letter branch excludes the two lower wrist corners.
- **Original** shows the exact executable payload after decompression. The 2,974-byte submission expands to 6,696 bytes. [Checksums](looks.py) cover the packed bytes, plaintext, plans, results, appearance code and MIT license.
- **Calls** comes from CPython entry, resume and line events. The [return observer](../../docs/lab/gerald/look.py) copies intermediate arrays before the policy modifies them. A single generator send can compute a mask and yield a control or raise an error. The display can pause after showing that mask, before applying the control or showing the exception. The call header shows the last helper reached in that send. Open **Calls** for the ordered entries, including `ea` and `na`. The Python generator has no extra yield. The display never inserts an actuator command. The mask viewer retains the last run’s reads until reset.

Brian Muen 的机械臂配色问题促成了遮角处理。Michael Hu 质疑程序依赖固定颜色，此后作者测试了桌面换色。作者在[原始报告](https://github.com/geraldpeng6/robot-homework/blob/e713c1adc845c9e34559db93e5a2fa65f9a0c313/README.md#colours-and-light)中记录了两次修改。展示中的「遮角版」和「换色版」对应同名 `five/robust.py` 的不同提交。

- 遮角版按全图各通道的中位数归一化头部图像。桌面某个颜色通道较暗时，任务分支可能选错。
- 换色版先估计固定区域的 RGB 中位数。像素与中位数的最大通道差超过全图最大亮度的 10% 时才算前景。颜色筛选使用 RGB 各通道除以当前像素最大通道值加一的结果。颜色与前景取交集后清理细碎区域，拼字分支再遮住腕部下方两个角。
- 「原始代码」显示解压后真正执行的 Python。2,974 字节的提交展开后为 6,696 字节。「调用」跟踪 CPython 进入、恢复与执行的行。「掩码」保留程序返回、尚未原地修改的数组。同一次生成器调用可能既计算掩码，又产生动作或异常。界面先显示掩码，再展示后续动作或异常，不改变 Python 暂停点或动作序列。顶部显示当次调用最后进入的函数，展开「调用」可看完整次序，包含 `ea` 和 `na`。

The [appearance evaluator](https://github.com/geraldpeng6/robot-homework/blob/e713c1adc845c9e34559db93e5a2fa65f9a0c313/check.py#L24-L56) samples solid tables with at least one RGB channel differing by 0.15 or more from each listed object color. The distances to the nominal yellow A in the largest channel are 0.152 and 0.153 for rooms 299 and 570. Room trials also change arm and wall colors and multiply ambient and diffuse light by 0.50–1.40. The task objects retain their original colors. Textures, visual clutter, novel objects and hardware are outside these results.

The [start builder](looks.py) verifies 2,000 random initializations and checks material assignment by recompiling each task with the original repaint routine. Each task changes one table, three walls and 154 arm shapes. The browser reuses Brian’s ±180° starts with no extra offset range. It advances live MuJoCo dynamics and asks for 320 × 240 head or wrist images. The orbit view uses separate lighting and hides the side walls. All three sensor views retain the booth walls and include seeded exposure, lighting and pixel noise. WebGL and native OpenGL can disagree at silhouettes and in the handling of lighting. The program receives only the RGB it requests. The stored starts contain no image sequence, control sequence or outcome.

桌面为纯色。与每一种预设物体颜色相比，至少一个 RGB 通道的差值须达到 0.15。299 和 570 号桌面与黄 A 的最大通道差分别为 0.152 和 0.153，刚过门槛。联合换色还修改双臂和墙面颜色，把两盏灯的环境光和漫反射光调到 0.50–1.40 倍。物体本身不换色，测试范围不含纹理、杂物、新物体或真机。

构建时逐个校验 2,000 个开局，按原函数给五种任务分别重编译配色，核对每种任务的 1 张桌面、3 面墙、154 个双臂几何体。开局朝向为 ±180°，位置范围没有额外扩大。浏览器现场运行 MuJoCo，程序只接收自己请求的 320 × 240 头部或腕部 RGB。自由视角使用独立照明并隐藏侧墙。三路传感器都保留墙面，曝光和噪声按种子生成。WebGL 和原生 OpenGL 在轮廓和光照上会有差异。开局文件没有预录图像、动作或结果。

## Reproduce the checks / 复核步骤

Use a clean [Brian Muen checkout](https://github.com/brian-muen/2265/tree/b1e4271737ced929d0bee74a064f362596ab4372) and a separate [Gerald checkout](https://github.com/geraldpeng6/robot-homework/tree/e713c1adc845c9e34559db93e5a2fa65f9a0c313). Keep the earlier checkouts for [the main comparison](README.md). The simulator files are checked and patched in a temporary directory. The unpacker reads only the checksummed Latin-1 literal, bounds DEFLATE output, then verifies the decompressed Python before execution. [Gerald’s MIT notice](../../docs/lab/gerald/LICENSE-Gerald.txt) applies to the submission. The [PiPER notice](../../docs/lab/jepa2265/LICENSE-PiPER.txt) covers the shared arm geometry. No copy of Brian’s Python simulator is included.

分别使用上面两个固定提交。按 [旧版复核说明](README.md)保留旧测试所需的原目录。工具只在临时副本中校验、修改仿真起始范围，先校验压缩文件，再校验解包所得程序。共享双臂几何与原作许可沿用各自声明，Brian 的仿真器代码须由复核者自行提供。

The native test used Git, Python 3.12.15, NumPy 2.6.0, MuJoCo 4.2.0 and macOS arm64 with GLFW. The browser test used Node 26.15.0, playwright-core 1.56.1, Chrome 159.0.8154.113 and SwiftShader with the gallery’s MuJoCo 4.2.0, Python 3.14.2 and NumPy 2.4.6. Use an OpenGL backend available on your system. Pixel-level and closed-loop comparisons may change on another renderer.

在图库仓库根目录执行。先另开终端启动本地预览。原生渲染需要可用的 OpenGL 后端。切换渲染器可能改变像素、轨迹与最终判定。设置 `PLAYWRIGHT_CORE` 可指定本地包位置。

```sh
node tools/preview.mjs 4176
```

```sh
export BRIAN=/path/to/2265
export COLOR=/path/to/robot-homework
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
test "$(git -C "$BRIAN" rev-parse HEAD)" = b1e4271737ced929d0bee74a064f362596ab4372
test "$(git -C "$COLOR" rev-parse HEAD)" = e713c1adc845c9e34559db93e5a2fa65f9a0c313
work=$(mktemp -d)
url=http://127.0.0.1:4176/
g=tools/gerald

# Published results, byte checks and optional rebuild to a scratch directory
python "$g/looks.py" "$BRIAN" "$COLOR" "$work" archive
python "$g/looks.py" "$BRIAN" "$COLOR" "$work/assets" pack
for f in adapt.bin looks.bin looks.js
do
    cmp "$work/assets/$f" "docs/lab/gerald/$f"
done

# The 43 detailed trials and the two yellow-letter diagnostics
nice -n 12 python "$g/looks.py" "$BRIAN" "$COLOR" "$work/paired" native --suite paired --detail
python "$g/look-yellow.py" "$COLOR" "$work/paired" "$work/report"
nice -n 12 node "$g/looks-browser.mjs" "$url" "$work/paired"
nice -n 12 node "$g/looks-ui.mjs" "$url"

# All 3,000 native trials and the appearance comparisons
nice -n 12 python "$g/looks.py" "$BRIAN" "$COLOR" "$work/full" native --suite full
node "$g/look-options.mjs" "$work/full/plan.json"
python "$g/look-compare.py" "$work/published.csv" "$work/full" "$work/paired" "$work/report"
```

Run sequentially. The working directories hold trial outputs outside the preview server. The native and Chrome scripts skip completed trials, and a file named `pause` in a batch directory stops after the current trial. Remove that flag before resuming. Keep a separate directory for each change of runtime or code. A new `--suite yellow --detail` batch runs just the eight paired starts for the two failures. `look-yellow.py` also accepts that directory.

顺序运行。临时目录不放在预览站内。两个批处理都能从已完成的试验续跑，在批次目录放一个 `pause` 文件会在当前局结束后停下，续跑前移走该文件。更换代码或运行环境后使用新目录。若只核查黄色 A 的两组开局，可在新目录用 `--suite yellow --detail` 生成八组对照，再将目录传给 `look-yellow.py` 和 `looks-browser.mjs`。

To check the complete browser comparison, continue with the same native directory and run sequentially. `looks-browser.mjs` also accepts two extra zero-based job indices, inclusive start and exclusive end, to split a long run. Each group of three rows contains both versions on one table and Adapt in one room. Only the discrepancy pass writes browser RGB and control arrays to scratch storage for reverse checks. The website has no access to that directory.

若要复现完整 Chrome 对照，保留上面的原生目录，继续顺序执行。可在 `looks-browser.mjs` 命令末尾追加起始行号与结束行号，按零起算、左闭右开分段。每三行是同一桌面两个版本和另一组联合换色开局的换色版。仅差异复查会把浏览器的图像和控制数组存入临时目录，供原生反查。预览站点无法读取该目录。

```sh
nice -n 12 node "$g/looks-browser.mjs" "$url" "$work/full"
python "$g/look-compare.py" "$work/published.csv" "$work/full" "$work/paired" "$work/report" --require-full-browser
nice -n 12 python "$g/look-disagreements.py" "$BRIAN" "$COLOR" "$work/full" "$work/different"
nice -n 12 node "$g/looks-browser.mjs" "$url" "$work/different"
python "$g/look-disagreements.py" "$BRIAN" "$COLOR" "$work/full" "$work/different" --report "$work/report/look-differences.csv"
python "$g/look-head.py" "$work/different" "$work/report/look-head.csv"
```
