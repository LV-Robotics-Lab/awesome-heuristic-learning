# TwinTable · What happened before the lid closed?

[Try 120 mm](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#twintable) · [Try 185 mm](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=bud&layout=809&shift=1&revision=after#twintable) · [Recover two letters](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturbed&layout=20003&shift=1#twintable) · [中文](#耳机为什么没能入盒)

On layout **809 +**, select **To lid**. The earbud meets the raised lid at 3.33 s. Three presses of **+10 ms** bring the left contact pad to the lid. Choose **Run to end**. The [scorer](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/sim.py#L122-L129) first checks insertion when a right pad starts pushing the lid. That happens at **9.41 s**, long after the earbud fell.

Change the program to **185 mm** and keep the start. This time the red body’s centre crosses the left edge of the upright lid at 3.70 s. The right pad reaches the lid at 10.40 s. After 1,349 commands and a 0.30 s final settling period, the earbud is 0.16 mm from the well centre with the lid closed. The controller requested only **one** camera image in each run.

## Read the controller

[cxroop’s 3,274-byte program](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/policy.py) infers its next move from a calibrated overhead image and remembered commands. It receives no task label, seed, pose, contact force or success flag. There are no learned weights. The same file handles the JEPA row, a row with two pushes, a two-handed quarter turn, two pens in one cup and a single earpiece in a hinged case. The 101-byte idle baseline issues 30 home commands.

- **RGB** retains the latest 640 × 480 frame the policy requested. Tap a colour count to isolate the pixels the policy selected. Tap again for the whole frame. When stepping through the 101 angles in the rectangle search, watch the candidate box and area change. Display marks are added after sensing.
- **Step line** advances to the next instrumented expression. **+10 ms** resumes the actual generator until the next integrated command or termination. A final settling call can advance 300 ms at once. The checkpoint button restarts the chosen trial and stops at its first measured event. **To lid** stops at the first earbud or left-pad contact, or when the earbud centre reaches the lid’s left x-coordinate. That geometric crossing alone does not guarantee success.
- **Live trace** labels selected policy lines P and evaluator lines S. Calls and branches come from the running Python stack, including the placement and motion generators. **Original** points to the active source line. A traced event can cover more than one Python statement. **Run to end** keeps the same physical simulation and checks, skipping intermediate display updates.
- Drag the 3D view to orbit and scroll to zoom. The four dark pads are physical. Translucent supports, L/R labels, tabletop grid, body trails, force arrow, layer pointer and lid height marks are display aids. The highlighted edge is measured at the lid's centre plane. An orange ring marks positive normal force on the lid from a pad or the earpiece. The [model](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/scene.py) uses Cartesian servos and simplified solids. It has no full-arm links or joint-space reachability constraints.
- **Recover**, shifted layout 20003, shows feedback during a run. The first external push begins after command 374. Its first integrated sample is at 3.75 s. Two blocks move 59.76 and 65.49 mm. The program requests seven images and succeeds after 2,918 commands. In the earpiece task, feedback instead changed the program **between** evaluations.

## Which results are comparable?

The author's [development record](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/README.md#what-changed-during-development) documents two agents testing alternative controllers. The team traced a later failure to the 130 mm lid and compared two repairs. Both carry-height versions shown here are 3,274 bytes. The [earlier file](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/README.md#why-the-earpiece-failed) is reconstructed by reversing the documented one-argument change and verified against its first-round SHA-256. A separate 3,531-byte development controller is outside this comparison.

| Set | Author | Native | Chrome |
|---|---:|---:|---:|
| [Lid stress, 120 mm](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/evidence/repair.json) | 10/32 | 10/32 | 10/32 |
| Same layouts, 185 mm | 32/32 | 32/32 | 32/32 |
| [Public examples](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/evidence/examples.json) | 10/10 | 10/10 | 10/10 |
| Same examples, idle | 0/10 | 0/10 | 0/10 |
| [Additional starts](draws.json) | — | 40/40 | 40/40 |

The stress set overrepresents paths toward the lid. The extra starts were drawn separately, four per task and shift setting, before measuring the outcomes. A **+** adds individual 12–21 mm translations to movable objects and the goal assembly where present. These checks cover the author's fixed colours, camera and shape families. Both [private round one](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/evidence/first-round.json) at 1,264/1,280 and [private round two](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/evidence/results.json) at 1,280/1,280 used separate undisclosed starts. Those scores are reported by the author. This is an independent simulation inspired by [Jiayi Weng’s challenge](https://x.com/Trinkle23897/status/2137792253796175998) and its [clarification](https://x.com/Trinkle23897/status/2138333168549929306). No official evaluation or hardware test was performed here.

## What matched?

[Trial table](comparison.csv) · [Aggregate and individual differences](summary.json) · [Measured calls and branches](traces.json) · [Upstream checksums](sources.json)

1. **Physics.** Both environments used MuJoCo 4.2.0. One command drives 16 servos over four 2.5 ms substeps. A reset settles for 80 substeps before the clock starts. The original [scoring rules](https://github.com/cxroop/twintable-hl/blob/c27230c32d5e919816d3cc27ae8facdeca816f7d/SCORING.md) sample contact at command boundaries. A short collision between samples could go unobserved. All 124 runs agreed on verdict, reason, command count, read count and recorded first contact or push times. In the CSV, first-event columns count 10 ms periods. A blank event means it was absent. Time includes final settling when reached.
2. **Sensing.** An orthographic software rasterizer consumes live MuJoCo geometry. The separate Three.js view supplies no pixels to the policy. Against the native renderer at fixed transforms, all 214 images matched before seeded channel gains. With both solvers advancing independently, all 214 actual input images and all 214 sets of seven threshold masks matched byte for byte. These comparisons apply to the listed renderer, starts and environment.
3. **Actions.** We compared the running instrumented controller and, separately, an uninstrumented copy given native input frames. The fixed-input comparison ends with the native command sequence, including early rejections. Each comparison paired 164,387 two-by-seven commands. Of these, 160,231 were exactly equal. The largest component difference was 1.14 × 10⁻¹³ in the original millimetre or radian units. Columns ending in 1e10 count commands within 10⁻¹⁰. The browser also checked every component sent to the 16 servo targets.
4. **Numerical limits.** There were 164,489 paired state samples, including final settles. The maximum Euclidean displacement between paired free-body origins was 2.542 mm in the failed 120 mm run at shifted layout 3164. Final reports were numerically equal in 114 runs, including two with signed-zero changes. Ten runs differed by 0.01 mm or 0.01° in a rounded metric. Identical pass/fail results do not imply identical trajectories.

## 耳机为什么没能入盒

默认打开 **809 +**。点“到盒盖”，耳机在 3.33 秒碰到盖沿。再点三次“+10 ms”，左指垫也碰到盖板。此时程序还在运动。到 9.41 秒右爪推盖时，评分器才检查耳机是否已经插好，因而判定“入槽前推盖”。把同一开局切到 **185 毫米**，耳机中心在 3.70 秒越过盖板左沿。右爪在 10.40 秒接触盖板，1,349 条指令和 0.30 秒稳定期结束时，盒盖闭合，耳机距槽心 0.16 毫米。

两版都是 3,274 字节。120 毫米版只逆转作者记录的高度参数，哈希与首轮报告一致。另一个 3,531 字节的开发版本未参与此对照。作者先让两个智能体分别实现并测试控制器，首轮失败后追查碰撞原因，再用同一批 32 个高风险开局比较两种修复方案。这里展示的是其中较短的固定抬高方案。作者两轮私有成绩分别为 1,264/1,280 和 1,280/1,280，两轮开局不同且未公开。上表只把公开开局与本次复测逐项对齐。

程序只看自己申请的俯视彩色图像并记住发出的命令。它收不到种子、任务名称、物体位置、接触力或评分。耳机任务中只读图一次。切到“推后复位”偏移开局 20003，第 374 条指令后施加外力，3.75 秒出现首次受力采样。两个字母分别偏移 59.76 和 65.49 毫米，程序共读图七次，执行 2,918 条指令后通过。字母排队、转动方块和双笔入杯也运行同一个程序。

- **RGB** 保留最后一次实际申请的图。点颜色计数单独查看对应像素，再点一次恢复。逐行推进时可观察程序试探 101 个方向寻找最小包围矩形。
- **逐行执行** 停在实际运行的表达式，P 和 S 分别对应策略与评分器。原始代码页跟随相应的程序行。部分连续运算合并为一个步骤。**+10 ms** 推进到下一条完成积分的指令，末尾可能一次完成 300 毫秒稳定检查。**到盒盖** 从头计算，遇到耳机或左爪触盖，或耳机中心到达盖板左沿即暂停。越过左沿本身不能保证通过。
- **三维视图** 可拖动旋转，滚轮缩放。深色指垫有实体碰撞。半透明支架、轨迹、力箭头、转层指针与盖沿高度只辅助观察。橙色圆圈标出指垫或耳机与盒盖间法向力大于零的接触点。原场景仅模拟直角坐标夹爪和简化物体，没有整臂关节约束。这是作者自建场景的测试，未参加官方评分或真机验收。
- **124 局对照** 的成败、原因、指令数、读图数及所记录的首次碰盖或受推拍数全部一致。214 帧输入和每帧七组颜色掩码逐字节一致。另用原生图像核对未经插桩的策略。两种比较各核对 164,387 条双爪指令，160,231 条完全相同。其余指令单分量的最大误差为 1.14 × 10⁻¹³。途中自由物体原点最大相差 2.542 毫米。10 局末态指标相差 0.01 毫米或 0.01 度，另有 2 局只有正负零差异。接触只在每条指令末采样，可能遗漏更短的瞬时碰撞。

## Reproduce locally · 本机复核

Use the gallery root, Python 3.12, Node, Chrome and an OpenGL backend. The measurements above used macOS arm64, Python 3.12.15, NumPy 2.5.5 and GLFW. Chrome 159.0.8154.113 ran the gallery’s Pyodide Python 3.14.2 with NumPy 2.4.6. The upstream environment used Linux EGL. Start the preview server in a second terminal. On Linux select EGL or another supported backend before running Python.

在图库根目录执行，另开终端启动本地预览。下列命令使用与本次原生核对相同的 NumPy 和 MuJoCo 版本。Linux 可把 GLFW 换成 EGL。下载的程序会在本机执行，先审阅固定提交。脚本会校验来源文件。可用 smoke 做 6 局检查，public 做 84 局公开对照，all 加上 40 个独立开局。更换版本、平台或测试组请另用临时目录。

~~~
node tools/preview.mjs 4292
~~~

~~~sh
work=$(mktemp -d)
git clone --filter=blob:none --no-checkout https://github.com/cxroop/twintable-hl "$work/src"
git -C "$work/src" checkout --detach c27230c32d5e919816d3cc27ae8facdeca816f7d
python3.12 -m venv "$work/env"
py="$work/env/bin/python"
"$py" -m pip install numpy==2.5.5 mujoco==4.2.0
npm install --prefix "$work" playwright-core
export PLAYWRIGHT_CORE="$work/node_modules/playwright-core"
export OMP_NUM_THREADS=1 LP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export MUJOCO_GL=glfw
tool=tools/twintable
site=http://127.0.0.1:4292/
nice -n 12 "$py" -I -B "$tool/native.py" "$work/src" "$work/run" --suite all --camera-detail
nice -n 12 node "$tool/camera.mjs" "$work/run"
nice -n 12 node "$tool/browser.mjs" "$site" "$work/run"
nice -n 12 node "$tool/report.mjs" "$work/run" "$work/results"
nice -n 12 node "$tool/screen.mjs" "$site" "$work/screens"
~~~

The [upstream revision](https://github.com/cxroop/twintable-hl/tree/c27230c32d5e919816d3cc27ae8facdeca816f7d) has no root license. This package includes our integration, verification code and measurements. It loads the original controller, idle baseline, scene and evaluator at runtime with commit and SHA-256 checks. If verified files are unavailable it stops. The browser run reads no test results, recorded commands or video. The separate diagnostic tools use the native arrays only to compare executions.

该固定提交没有仓库根许可证。图库仅提供接入与核验程序、复测数据。控制器、静止基线、场景及评分器在运行时从上游按提交与 SHA-256 校验后使用。无法取得通过校验的原件时会停止。演示不读取预录动作、成绩或视频。原生数组只供独立的测量工具核对。
