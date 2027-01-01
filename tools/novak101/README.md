# SO-101 · Grasping a printed part / 抓取打印件

[Initial grip](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=300&layout=block&revision=initial&cue=grip&draw=boxes#novak101) · [Same code, open slot](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=300&revision=initial&cue=grip&draw=boxes#novak101) · [Final grip](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=300&cue=grip&draw=boxes#novak101) · [A placement that fails](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=302&pose=flipped&revision=initial&cue=end#novak101)

[初版抓点](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&seed=300&layout=block&revision=initial&cue=grip&draw=boxes#novak101) · [同一程序，打开空槽](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&seed=300&revision=initial&cue=grip&draw=boxes#novak101) · [末版抓点](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&seed=300&cue=grip&draw=boxes#novak101) · [放到垫面却仍失败](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&seed=302&pose=flipped&revision=initial&cue=end#novak101)

**Start at the initial grip.** Both jaws touch the orange box. Choose **Expose gap** to run the same program with two lugs. The jaws close in the opening. Choose **Retarget lug** to run the final policy. Click the inset to switch between side and top projections. **Collision boxes** only changes the drawing. The **Collision** selector changes the physical model and runs a new episode.

**从初版抓点开始。** 两侧夹爪都碰到了橙色方块。点 **打开空槽**，同一程序在双耳模型上重新执行，夹爪在空槽里合拢。点 **改抓内耳** 切换到末版策略。小图可以切换侧视与俯视，橙点表示夹爪接触面的中心。**显示碰撞体** 只改变显示，**碰撞体** 下拉框才会改变物理模型并重新运行。

At seed 300 the two initial-policy runs read byte-identical images and issue the same commands. The solid model reaches 47.63 mm, the split model 0.00 mm. The final policy reaches 50.68 mm on the split model. **Run to… → After lift** stops at the beginning of transfer, before the highest point. **Score** checks the entire run. With seed 302 turned 180°, the initial program can put the part on the pad yet fail because the peak was just 33.08 mm. The requirement is 45 mm.

在种子 300 上，初版程序的两次运行读到完全相同的图像，发出完全相同的关节指令。单块模型的峰高为 47.63 毫米，双耳模型为 0.00 毫米。末版程序在双耳上达到 50.68 毫米。**运行至 → 提起后** 会停在移送开始的时刻，此时还未达到峰高。可用 **判定** 查看整局。种子 302 旋转 180° 后，初版在双耳模型上虽能把工件放到垫面，但只提起 33.08 毫米，低于 45 毫米门槛。

## Sources and scope / 上游与边界

AidenNovak’s two public revisions supply the original Python and SO-101 model. Sizes count `policy.py` in bytes, excluding calibration, the common [kinematics and trajectory code](https://github.com/AidenNovak/so101-hl-sim2real/blob/e78c4e461834bb0305a49c4979a15d0ef8cb75e5/control.py), the simulation and dependencies.

| Version / 版本 | Program / 策略 | Scene / 场景 | Published trial records / 作者逐局数据 |
| --- | --- | --- | --- |
| Initial · v1 | [2,081 B](https://github.com/AidenNovak/so101-hl-sim2real/blob/e0b8abfb97cac32814b76272ed99e280f450586d/policy.py) | [Single box](https://github.com/AidenNovak/so101-hl-sim2real/blob/e0b8abfb97cac32814b76272ed99e280f450586d/desk_sim.py#L347-L359) | [Seeds 200–219](https://github.com/AidenNovak/so101-hl-sim2real/blob/e78c4e461834bb0305a49c4979a15d0ef8cb75e5/holdout.jsonl) |
| Final · v2 | [4,137 B](https://github.com/AidenNovak/so101-hl-sim2real/blob/e78c4e461834bb0305a49c4979a15d0ef8cb75e5/policy.py) | [Two lugs](https://github.com/AidenNovak/so101-hl-sim2real/blob/e78c4e461834bb0305a49c4979a15d0ef8cb75e5/desk_sim.py#L347-L360) | [Seeds 300–319](https://github.com/AidenNovak/so101-hl-sim2real/blob/e78c4e461834bb0305a49c4979a15d0ef8cb75e5/holdout_iter2.jsonl) |

The [author’s report](https://github.com/AidenNovak/so101-hl-sim2real/blob/e78c4e461834bb0305a49c4979a15d0ef8cb75e5/REPORT.md) describes two failed hardware attempts. Glare and a half-turn ambiguity affected the first. The second used intermediate policy `10eba1ca…` and closed on empty space. Neither pinned release contains that intermediate program. The crossed combinations below are independent simulation tests of the available versions. A real-world test of the final policy was still pending in the report. This example opens no camera or robot connection.

字节数只计入 `policy.py`，不含标定、共用运动库、仿真或依赖。作者报告了两次失败的真机尝试。首次受桌面反光和朝向二义性影响，第二次使用中间版 `10eba1ca…`，夹爪合在空处。两版公开代码均未包含该中间程序，下表的交叉组合是用可核验版本独立补做的仿真。报告中末版仍待真机验证。网页不访问实物相机或机械臂。

## What changed / 控制变量

The visible rotation-pitch STL is common to both models. In the initial model the collision box covers local Y from −36 to +8 mm. The initial policy places the grasp at −14 mm and Z = 34 mm. At that height, the new outer and inner lugs occupy [−42.1, −30.8] and [+2.9, +14.1] mm, leaving a 33.7 mm gap at the old aim point. The 9 g box becomes two 4.5 g boxes of different height and width. The mass distribution and inertia change along with contact geometry. The final policy aims at +8.5 mm and Z = 36 mm and also changes image processing, closure and transfer.

两版显示同一份工件网格。原碰撞块在局部 Y 方向覆盖 −36 至 +8 毫米，原抓点在 −14 毫米，高度为 34 毫米。这个高度上的双耳分别覆盖 [−42.1, −30.8] 和 [+2.9, +14.1] 毫米。旧抓点落在宽 33.7 毫米的空槽里。原 9 克的方块改为两个各 4.5 克、尺寸不同的方块，接触几何、质量分布和转动惯量都变了。末版改抓 +8.5 毫米处的内耳，高度为 36 毫米，同时调整了视觉处理、夹紧与移送路径。

| Collision / 碰撞体 | Policy / 策略 | 200–219 | 300–319 | 300–304 + 180° | Total / 总计 |
| --- | --- | ---: | ---: | ---: | ---: |
| Single / 单块 | Initial / 初版 | 20/20 | 20/20 | 4/5 | 44/45 |
| Two lugs / 双耳 | Initial / 初版 | 0/20 | 0/20 | 4/5 | 4/45 |
| Single / 单块 | Final / 末版 | 20/20 | 20/20 | 5/5 | 45/45 |
| Two lugs / 双耳 | Final / 末版 | 20/20 | 20/20 | 5/5 | 45/45 |

The same table holds in native Python and Chrome. There are 40 distinct seeds. The five reversed trials reuse seeds 300–304 with 180° added to the nominal −85° **before** the same random yaw offset. This implements the rotation described in the report. Only the two 20-row files linked above were checked against public per-trial results. The other 140 runs include the crossover tests and our implementation of the half-turn.

Across physical models, 35 of 45 reset image pairs were byte-identical. The remaining ten differed after settling. With policy and seed held fixed, the entire six-axis command stream matched exactly between the two collision models in all 90 comparisons, independently in native Python and in Chrome. With the initial policy on the two-lug model, none of the 40 nominal starts had simultaneous contact on both jaws at the 20 ms sample times.

表内结果在原生 Python 和 Chrome 上一致。40 个种子中，300–304 各加一次反向测试。按作者报告，在 −85° 基准上先加 180°，再施加相同的随机偏航扰动。只有上方两组各 20 条数据有作者逐局记录可核对。其余 140 局包含交叉试验和这里实现的反向测试。

切换碰撞模型时，静置后的图像在 45 对开局中有 35 对逐字节相同，其余 10 对有像素差异。固定种子和策略，两种模型的完整六轴指令在 90 对试验中逐位相同。原生环境与浏览器内部分别验证了这一点。初版在双耳模型上的 40 个正向开局中，没有一次在 20 毫秒采样点观测到两侧夹爪同时触件。

## How to inspect a run / 怎样核查

- **RGB.** After 150 settling steps at 2 ms each, the native MuJoCo renderer provides two 960 × 540 RGB arrays per layout. These lossless observations are the only camera inputs. Click a pixel, toggle the overlay or inspect successive masks. The front image supplies a shape and contrast check. The overhead image supplies the workpiece and pad coordinates. The evaluator calls `locate` to log the estimate. The plan calls it again on the same arrays. The arm starts from its measured six joint positions, then follows its planned motor targets without new images, contact feedback to the policy or replanning.
- **Joints and calls.** The browser runs unedited [Python evaluation code](https://github.com/AidenNovak/so101-hl-sim2real/blob/e78c4e461834bb0305a49c4979a15d0ef8cb75e5/sim_env.py#L42-L109) under Pyodide. [Monitoring](../../docs/lab/novak101/stops.py) records selected function entries, caller paths and completed statements. **By line** advances one recorded operation at a time. Ordinary playback groups a control cycle. Step through L72, L73 and L74 to see the six targets, ten MuJoCo steps and the resulting height sample. **Calls** counts tracked entries since the previous stop. **Original** follows the current file. Browsers without JSPI compute the episode locally before interactive review.
- **3D.** The [adapter](../../docs/lab/novak101/mujoco.py) checks the regenerated scene XML and physical parameters against a native MuJoCo 3.15.0 model compiled after `mj_setConst`. The [WASM solver](../mj315/) starts from reset, applies newly calculated commands at 50 Hz, and computes contacts with a free workpiece. The viewer uses the original model vertices and the transforms the scorer read, with its own lighting and inspection camera. The pad is rigid and fixed. Scene inputs include the compiled model and reset image pair. Motor targets and the trajectory are computed in the browser.
- **Score.** The workpiece base frame must reach 45 mm, touch the pad at the end, fit within both projected margins with positive clearance, have relative Rzz > 0.99, and have final free-joint velocity norm < 0.05. The evaluator also rejects joint-limit violations and speeds above 220 encoder ticks/s. The native comparison buttons are independent reference summaries.

**RGB** 显示原生仿真静置 0.30 秒后的两幅 960 × 540 输入，保留原始像素。点取像素、查看掩膜、开关轮廓可追踪定位。正面图仅做尺寸和对比度检查，工件与垫面坐标来自顶视图。评测与规划先后各调用一次 `locate`，使用同一对图。程序还读取初始六轴角度，随后按规划开环执行，不再用图像或接触状态重规划。

**关节与调用** 可查看实测状态和目标。逐条模式显示实际执行过的关键操作，通常播放则将指令、积分与高度采样合成一个控制周期。单步经过 L72、L73 和 L74 即可看到差异。调用次数统计两个停点之间被跟踪的函数入口。原始代码随当前文件切换。无 JSPI 的浏览器先在本地算完，再允许回看。

**三维** 视图使用原始网格以及计分时读取的刚体变换，观察用的灯光和相机独立于控制输入。浏览器核验重新生成的 XML 和物理常量，载入原生编译的 MuJoCo 3.15.0 模型，从复位开始每秒重算 50 条指令，每条积分 10 个 2 毫秒子步。垫面固定，工件始终是自由刚体。网页不读取预存动作或轨迹。

**判定** 同时要求工件基座峰高达到 45 毫米、结束时触垫、两向投影余量严格为正、相对竖直度 Rzz > 0.99、自由关节末速度范数 < 0.05。关节越限或速度超过每秒 220 编码器刻度也会失败。可点选原生对照表中的组合重新执行。

## Numerical checks / 数值核对

[Per-run data](checks.json) compare Python 3.12.15 on arm64 with NumPy 2.2.6, OpenCV 5.1.0 and Pillow 13.0.0 against Chrome 159.0.8154.113 running Python 3.14.2, NumPy 2.4.6 and OpenCV 4.11.0. Both use MuJoCo 3.15.0. Keys have the form `seed-geometry-policy`, with a trailing `r` on a reversed seed, e.g. `302r-v2-v1`.

All 180 runs matched on the input pixel digests, rounded pose estimates, phase boundaries, number of steps, sampled contact flags for both jaw pads and the target pad, and final verdict. This covers 200,062 control intervals and 2,027,620 physics steps including resets. The two browser modes agreed on every recorded comparison and each visited 607,046 selected Python stops.

The 40 published records matched native output after excluding video paths. In Chrome, 36 matched in full. The other four differ in the low bits of the reported mass multiplier (304, 312, 313) or friction multiplier (218). The adapter checks physical constants within four units in the last place, with at most two observed, then loads the exact digest-verified native constants. Across all 180 cases, 153 complete output records agreed. Twenty differed only in a random multiplier. Seven had a rounded clearance difference, including one peak difference of 0.01 mm. The trajectory differences are quantified below.

| Maximum absolute component difference / 最大分量绝对差 | Value / 数值 | Example / 样例 |
| --- | ---: | --- |
| Motor target / 电机目标 | 1.702 × 10⁻⁶ rad | `303-v2-v1` |
| Workpiece position / 工件位置 | 0.03835 mm | `301r-v1-v1` |
| Workpiece rotation matrix / 工件旋转矩阵 | 0.00015868 | `301r-v1-v1` |
| Generalized positions / 广义位置 | 0.00007979 | `301r-v1-v1` |
| Generalized velocities / 广义速度 | 0.039607 | `307-v2-v2` |
| Simulation time / 仿真时间 | 0 s | All / 全部 |

The generalized vectors mix linear and angular coordinates. Contact comparisons sample the presence of three named contacts once per control interval. They do not compare each individual 2 ms contact impulse. Other browser or CPU versions may round differently.

逐局数据共 180 条。原生与 Chrome 的输入图摘要、舍入定位结果、阶段起点、步数、两片夹爪和垫面的接触标志及最终判定均相同。共核对 200,062 个控制周期，含重置共 2,027,620 个物理子步。两种浏览器执行模式各经过 607,046 个代码停点，记录一致。接触对照每 20 毫秒采样一次，未比较每个 2 毫秒子步的冲量。

排除视频路径后，作者逐局记录与原生结果一致 40/40，Chrome 一致 36/40。其余四局只在质量或摩擦系数随机倍率的末位上不同。网页核对物理常量时允许四个末位单位，实测最多两个，求解时使用摘要验证过的原生模型常量。全部 180 局中有 153 条完整记录相同，20 条只有随机倍率不同，另有 7 条投影余量舍入不同，其中 1 条峰高相差 0.01 毫米。广义位置和速度含不同单位，表内为逐分量绝对差。数值受平台影响。

## Reproduction / 独立复核

The [model license](../../docs/lab/novak101/LICENSE) is Apache 2.0. See the [credits](../../docs/lab/novak101/NOTICE) for TheRobotStudio, Hugging Face LeRobot and AidenNovak. The repository has no matching blanket license for the policy files. The gallery fetches the [pinned programs](../../docs/lab/novak101/pins.json), calibration and separate texture on demand from the upstream revisions and verifies SHA-256 before use. If fetching fails, select the matching files or extracted folders locally. Files stay in your browser. The scripts only need simulation files.

模型采用 Apache 2.0，署名见上方链接。策略源码未见对应的全仓授权。页面按固定版本获取程序、标定与单独的桌面纹理，并在执行前核验 SHA-256。网络受限时可在本机分次选择对应文件或解压后的目录。文件不会上传。脚本只取仿真所需的文件。

Run from the gallery repository root with Chrome, Node 22.16 or newer, Playwright and a Python 3.12 environment that supports MuJoCo offscreen rendering. The native comparison used macOS. The browser tests use headless Chrome on a temporary loopback server. Set `CHROME` if you use a system browser. The following commands use a fresh temporary directory outside the repository.

```sh
work=$(mktemp -d)
base=tools/novak101
python3 "$base/audit.py"
python3 "$base/fetch.py" "$work/source"
a="$work/source/v1"
b="$work/source/v2"
python3.12 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install -r "$b/requirements.txt"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 "$py" "$base/native.py" "$a" "$b" "$work/native"
NV_LIVE=1 nice -n 12 node "$base/compare.mjs" "$a" "$b" "$work/native" "$work/live.json"
nice -n 12 node "$base/compare.mjs" "$a" "$b" "$work/native" "$work/review.json"
python3 "$base/audit.py" "$work/live.json" "$work/review.json"
nice -n 12 node "$base/ui.mjs" "$a" "$b" "$work/ui.json"
NV_REMOTE=1 nice -n 12 node "$base/ui.mjs" "$a" "$b" "$work/public.json"
NV_BAD=1 nice -n 12 node "$base/ui.mjs" "$a" "$b" "$work/selection.json"
```

By default the local test server serves the verified originals from those input directories and blocks external requests. [`NV_REMOTE`](ui-public.json) permits only the pinned upstream URLs. [`NV_BAD`](ui-picker.json) supplies invalid policy bytes and checks recovery with the file picker. [UI results](ui.json) cover English and Chinese views, source and call selection, single-stepping, play and pause, review, grip comparison and terminal scoring. Pass `--layouts 300,302r` to `native.py` for a shorter diagnostic and pass the desired keys after the output file to `compare.mjs`. `audit.py` expects the full matrix.

To regenerate models and observations independently, add `--build "$work/rebuilt"` to the native command, then run `python3 "$base/reference.py" "$work/native/native.json" "$work/rebuilt/reference.json"`. The build strips the standalone texture bytes from the compiled model after native camera rendering. A [lossless mesh codec](../mj315/compact.py), sparse model deltas and XOR image differences reduce downloads. The browser verifies the reconstructed model and RGB digests. A different native rendering stack can change the pixel hashes, so the comparison fails on changed observations instead of silently comparing unlike inputs.
