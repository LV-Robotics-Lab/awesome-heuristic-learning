# SO-101 · Two cameras and contact / 双相机与接触

[Swap slots](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#so101) · [Stack both rings](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=stack#so101) · [Tight fit, seed 13](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gap=0.15&seed=13#so101)

[槽位互换](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#so101) · [双环套柱](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=stack#so101) · [紧配合失败例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&gap=0.15&seed=13#so101)

Choose **Jump to → Next photo**. Open the inset to inspect a pixel in the 1280 × 720 BGR image the policy read. Switch to **Target** in the 3D view and advance to the next insertion. In **Servos**, step from the encoder read to the motor command and then to the resulting pose. **Score** separates the controller's report from the final physical check. The small image retains its capture time while the arm moves.

选择**跳至 → 下次取图**，点开小图即可查看策略读取的 1280 × 720 BGR 原图和像素值。回到三维视图选择**目标**，跳到下次插入。切到**关节**后单步检查读数、舵机目标与随后产生的位姿。**判定**页分别显示程序自判和物理终态。机械臂移动时，小图保留上次拍摄的时间。

## Which program runs / 程序与实机边界

The browser runs XuyangZz's local [slot swap](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/blob/f6b09f1932af9f056fcb77642997f609bcb102b6/sim/swap.py#L66-L101) and [ring stack](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/blob/f6b09f1932af9f056fcb77642997f609bcb102b6/sim/stack.py#L80-L104) simulation harnesses. Both choose the task in advance. The [released Python programs](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/tree/f6b09f1932af9f056fcb77642997f609bcb102b6/gso101) use OpenCV, calibration, inverse kinematics, grip and joint feedback. The harness uses simulator state to lay out and score objects. For a swap it also checks that the first image identified the occupied slot correctly. The optional Gemini planner, physical devices and free-form commands are outside this test. No device drivers, credentials or external inference services are used.

两项任务均使用 XuyangZz 公开版的本地规则程序，任务事先指定。程序通过 OpenCV、相机标定、逆运动学和夹持反馈操作机械臂。测试框架读取物理状态来布置物体和评定结果，换位时还用起始槽位核对首次视觉识别。这里不执行自由指令、Gemini 或硬件控制，不需要相机、舵机或密钥。

The authors distinguish their [earlier hardware results from tests of the released version](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/blob/f6b09f1932af9f056fcb77642997f609bcb102b6/README.md#L15-L55). The 30 uninterrupted round trips and 31/36 ring cycles refer to earlier code. Their release notes describe four individual swaps on hardware, including one Gemini decision, and limited ring trials. No hardware trials enter the scores below.

作者把早期真机成绩与整理发布后的少量真机测试分开列出。连续 30 个往返、套环 31/36 属于早期代码。公开版真机记录中的 4 次换位含 1 次 Gemini 决策，套环也只报告少量试验。下表仅计仿真。

## Results on the same seeds / 同种子对照

Each pair uses a fresh run on each platform. [Per-seed evidence](checks.json) includes the original verdicts, observed effort, first-image digests and control differences. Counts refer to attempted swaps or complete two-ring layouts.

每对结果均由两端分别从头计算。[逐组数据](checks.json) 给出尝试次数、判定、首帧摘要与控制量差异。换位按实际尝试次数计，套环要求一组两环都正确。

| Setting / 设置 | Seeds / 种子 | Native / 原生 | Chrome | Control cycles, native / Chrome | First image MAE / 首帧平均绝对差 |
|---|---|---|---|---|---|
| Swap · 1 mm per side / 默认换位 | 0–19 | 40/40 | 40/40 | 43,789 / 43,703 | 0.022820 |
| Stack · 2 mm drift / 默认双环 | 0–23 | 24/24 | 24/24 | 60,640 / 61,170 | 0.015357 |
| Swap · 0.15 mm per side / 紧配合 | 0–19 | 26/33 | 33/37 | 74,255 / 73,385 | 0.022645 |
| Stack · 5 mm drift / 标定偏移 | 0–3 | 4/4 | 4/4 | 10,044 / 10,097 | 0.015495 |

Rows one and two reproduce the default command-line configurations. The remaining rows are separate stress checks using the authors' existing `--gap` and `--drift` controls. Other selectable settings recompute the trial without a saved comparison. A swap group attempts two fresh layouts. Holding an object or failing to seat it can end the group early, so the two platforms can have different denominators.

前两行按原命令行默认配置运行。后两行使用原作已有的间隙和标定漂移选项做额外压力测试。其余可选设置现场求解，不附既往成绩。换位每组重新布置两次，若仍持物或长条未落入任一槽，程序可提前退出，因此两端的分母可能不同。

- [Seed 13](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gap=0.15&seed=13#so101) ends with the gripper holding the bar on both platforms after about 92 seconds in the first layout. 两端在第一轮都未能把长条放回原槽，仍在夹持，均为 0/1。
- At [seed 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gap=0.15&seed=1#so101), native stops after the first failure while Chrome completes both layouts. [Seed 18](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gap=0.15&seed=18#so101) shows the reverse direction on the second layout. 该间隙下，种子 1、6、10、17 的原生首轮失败，Chrome 均完成两轮。种子 18 原生完成两轮，Chrome 第二轮失败。

[Swap scoring](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/blob/f6b09f1932af9f056fcb77642997f609bcb102b6/sim/slots.py#L133-L155) requires full seating in the opposite slot. It checks bar position, height, tilt, box lift and box tilt. [Stack scoring](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/blob/f6b09f1932af9f056fcb77642997f609bcb102b6/sim/rings.py#L101-L117) checks the base and each ring's axis offset, height and tilt, then the harness compares the accepted order to flat followed by tall. The physical parts can slide, tip or jam. The slot box has random mass and desk friction. The ring fixture draws material and pad parameters and approximates each circular part with 24 segments.

换位须完全落入原槽的对侧，按盒内位置、高度、倾斜及槽盒是否放平判定。套环先检查底座与各环的偏轴、高度和倾斜，再验扁环在下、高环在上。物体能滑动、倾倒和卡住。原仿真随机抽取槽盒质量、桌面摩擦等参数，圆环与底座各以 24 段几何体近似。

## Cameras, timing and trace / 相机、时间与调用

- The [original simulation](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/blob/f6b09f1932af9f056fcb77642997f609bcb102b6/sim/world.py#L168-L239) runs in Pyodide. A narrow [adapter](../../docs/lab/so101/mujoco.py) synchronizes arrays with MuJoCo 3.17.0 WebAssembly. No poses or actions are loaded. The viewer uses the last actual MuJoCo body transforms. During a control tick these reflect the transforms available to the cameras at the last integration step, while the joint table reads post-step `qpos`. Startup and object placement include the author's settling steps, so elapsed simulation time also includes settling.
- A [CPU rasterizer](raster.c) reads the [two named camera views](../../docs/lab/so101/camera.js) and the active MuJoCo geometry, normals, lighting and shadows. It generates 1600 × 900 RGB frames. The author's Python handles channel order, lens remapping and sensor noise. The Three.js inspection camera, part highlights and pixel readout are independent of the policy. The image comparison measures each group's first processed overhead image, per channel on the 0–255 scale. At defaults, 99.499% of swap pixels and 99.567% of stack pixels matched in all channels. Individual channels differed by as much as 163. Subsequent actions and contacts can diverge, so later images need not depict the same poses.
- [Python monitoring](../../docs/lab/so101/stops.py) records selected calls since the last stop and the original filename, line and active call path. It observes each quantized sensor read, motor write and completed 20 ms tick of ten 2 ms physics steps. It also captures actual image requests and selected decisions. `×` counts entries on a path between stops. A line never reached has source but no measurement. With WebAssembly JSPI the worker suspends the running program at these stops. On browsers without JSPI the worker computes the selected trial locally before offering review.

原 Python 通过适配层将数组同步到同版 MuJoCo。观察窗口读取物理引擎在最后一次积分时提供给相机的刚体变换，关节表读取积分后的广义坐标。程序初始化和布局也会推进物理时间。仿真相机从当前几何、材质、光照和阴影生成 1600 × 900 图像，再由原作程序做通道转换、镜头映射和噪声注入。三维观察视角和高亮色不会进入控制器。首帧误差按每组首次顶视图的全部通道计算，范围为 0 至 255。默认换位和套环分别有 99.499% 和 99.567% 的像素三个通道完全一致，个别通道相差可达 163。此后轨迹可能分开。

每个 20 毫秒控制周期分别记录量化编码器读数、舵机命令与十次 2 毫秒积分的结束点，也记录实际取图和关键决策。调用列表按实际路径统计两次停点间选定函数的进入次数。没有执行的分支只显示源码。支持 JSPI 的浏览器可直接暂停正在执行的 Python，其他浏览器先本地求解整组再逐步回看。

## Verification and sources / 复核与出处

[Compiled models](model-delta.json) compares the browser's actual MuJoCo fields to native after the authors' setup. Across four configurations, the largest absolute difference among the checked scalars was 1.43 × 10⁻¹⁴ or less. [Trace checks](trace.json) compare a standard swap and stack, the divergent seed 1 and the unsuccessful seed 13 with the browser runs above. Turning the debugger on preserved all 75 image digests and byte-for-byte digests of simulation time, controls and full `qpos` across 12,536 control cycles. A second pass on the first swap forced the compute-then-review path. This tests the effect of observation within Chrome. Native and WebAssembly execution can still diverge.

[模型对照](model-delta.json) 在作者完成初始化后，直接读取浏览器物理引擎的参数，与原生比较。四组抽查中，所查标量的最大绝对差小于 1.43 × 10⁻¹⁴。[追踪核验](trace.json) 覆盖默认换位、默认套环、种子 1 分歧及种子 13 失败例。Chrome 开关调试前后的 75 张输入图像摘要和 12,536 个控制周期的时间、控制量及全部广义坐标的序列摘要完全一致。默认换位另验了先求解再回看的兼容模式。这项检查仅说明调试观测在该浏览器上的影响。

- [Pinned release](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/tree/f6b09f1932af9f056fcb77642997f609bcb102b6) · [SHA-256 manifest](upstream.json) · [Apache-2.0](../../docs/lab/so101/LICENSE) · [XuyangZz notice](../../docs/lab/so101/NOTICE).
- [Robot description and 13 STL files](../../docs/lab/so101/sim/assets/UPSTREAM_README.md) from TheRobotStudio and Ekumen · [license](../../docs/lab/so101/sim/assets/LICENSE) · [notice](../../docs/lab/so101/sim/assets/NOTICE) · [PyYAML license](../../docs/lab/so101/PyYAML-LICENSE.txt).
- The browser unpacks and checks the original program, configuration, calibration, XML and mesh bytes. The worker reuses the gallery's [MuJoCo 3.17.0](../../docs/lab/dexcuber), [Pyodide runtime](../../docs/lab/pybot/python) and [Python packages](../../docs/lab/hlimage/wheels). The unmodified upstream sources are linked individually in **Original**. This is a simulation subset of the release.
- 浏览器校验原作代码、配置、标定、XML 与网格字节。**原始代码**页可查每个对应的源文件与上游链接。仅加载仿真所需部分。

### Local repeat / 本地复测

Use the gallery root, a clean copy of the pinned upstream release, Python 3.12 with a working native MuJoCo graphics backend, Node.js, Playwright and Chrome. The [published package](https://github.com/XuyangZz/heuristic-learning-swap-stack-so101/blob/f6b09f1932af9f056fcb77642997f609bcb102b6/pyproject.toml) targets Python 3.12. The platform check used macOS, native Python 3.12.15 and Chrome 159.0.8154.113. The Pyodide build has Python 3.14.2, NumPy 2.4.6, OpenCV 4.11.0 and SciPy 1.18.0. See [checks.json](checks.json) for both environments.

在本站仓库根目录执行。准备上述固定提交的干净源文件、可用的原生 MuJoCo 渲染环境、Python 3.12、Node.js、Playwright 与 Chrome。原生与浏览器 Python 和数值库版本有差别，两端 MuJoCo 均为 3.17.0。原始程序和核验工具都在仿真模式下使用，不应安装或启动设备服务。以下脚本会保留本轮临时记录以便复核。

```sh
export UPSTREAM=/path/to/heuristic-learning-swap-stack-so101
export CHROME=/path/to/chrome
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
D=$(mktemp -d)
V=tools/so101
python3.12 -m venv "$D/env"
P="$D/env/bin/python"
"$P" -m pip install numpy==2.5.5 scipy==1.18.1 opencv-python-headless==4.14.0.94 \
  mujoco==3.17.0 PyYAML==6.0.5 pillow==13.0.0
"$P" "$V/prepare.py" "$UPSTREAM"
nice -n12 "$P" "$V/native.py" "$UPSTREAM" "$D/records"
nice -n12 "$P" "$V/models.py" "$UPSTREAM" > "$D/fields.json"
```

In a second terminal, serve the gallery locally. 另开终端，仅在本机启动静态服务器。

```sh
python3 -m http.server 4314 --bind 127.0.0.1 --directory docs
```

Return to the first terminal for the paired tests. 在原终端继续。对照程序会在两端各自完成求解后比较结果，测试网页只可读取本机静态文件。

```sh
BASE=http://127.0.0.1:4314/
nice -n12 node "$V/models.mjs" "$BASE" "$D/fields.json"
nice -n12 node "$V/check.mjs" "$BASE" "$D/records"
"$P" "$V/report.py" "$D/records" --compare
nice -n12 node "$V/trace.mjs" "$BASE" "$D/records"
REVIEW=1 nice -n12 node "$V/trace.mjs" "$BASE" "$D/records" swap-0
mkdir -p "$D/screens"
nice -n12 node "$V/ui.mjs" "$BASE" "$D/screens"
```

For a single case, append `--case swap:13:0.15` to the native command and pass `swap-13-0.15` after the records path to the Chrome and trace checks. Use a fresh directory for each comparison. The native and Chrome scripts reuse existing matching filenames by default. The full report's `--compare` checks the per-layout verdict sequences against this run, so a contact-sensitive difference on another platform will be reported. `firstCtrlOver1eMinus6Rad` in each record is the first common tick where any motor target differs by over 10⁻⁶ rad. Once timings or decisions differ, same-index deltas can include different motion phases. `maxQpos` is a component-wise diagnostic across mixed units. Each first-image comparison is made before that image has influenced the control.

单独核验时可用上面的种子 13 参数。全组核验请使用新目录，脚本默认复用已有同名结果。`--compare` 核对每组实际执行的判定序列。跨平台接触或视觉差异可能引起判定不一致。`firstCtrlOver1eMinus6Rad` 表示第一个有舵机目标相差超过 10⁻⁶ 弧度的共同控制周期。两端策略发生分歧后，按编号配对的周期可能对应不同运动阶段。`maxQpos` 涉及多种单位，仅供定位分歧。

`prepare.py --write` rebuilds the two compressed source and geometry bundles after checking each upstream digest. `report.py --write` regenerates the validation file and the score panel's reference table. That table contains verdicts and cycle counts only. The worker never imports it. To rebuild the optional camera binary with WASI SDK 35, run `CC=/path/to/wasi-sdk/bin/clang sh tools/so101/build.sh` and compare the printed SHA-256 to [camera.js](../../docs/lab/so101/camera.js).
