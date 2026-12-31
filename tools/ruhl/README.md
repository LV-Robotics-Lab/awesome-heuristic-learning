# RUHL · Conveyor regression tests / 传送带回归测试

[Run the phone case](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ruhl) · [高物避让](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&belt=clear&travel=left#ruhl) · [Original implementation](https://github.com/xwzhang221/RUHL/tree/ec38d04bb5511ff43bd4b3a071b4c8588ea43e71/XPolicyLab/policy/RUHL) · [MIT © 2026 Xingwu Zhang](../../docs/lab/ruhl/LICENSE.txt)

In the phone case, step through the reference image and the next group of objects. Watch which face the tracker selects, then compare the predicted intercept with the tool centre during closing. The browser runs the original Python on synthetic RGB frames drawn by the author's tests. The tests prescribe object motion and some gripper readings. A passing assertion here says nothing about grasp forces, an Isaac Sim score or physical hardware.

打开手机用例，观察首件样本和下一批物体，跟踪程序选中的目标，比较闭爪时的预测位置与工具中心。浏览器执行作者的原始 Python 程序，输入由作者的测试代码绘制。物体移动和部分夹具读数由用例指定。通过断言只说明程序在这些条件下满足测试要求，不能证明抓取受力、物理夹持或真实任务成功率。

## What runs / 实际执行范围

Each row runs in both directions. Use `?belt=phone&travel=left#ruhl` or `travel=right`. Offsets are millimetres per fixture tick. The lift case switches arms.

每一行都可切换两个方向。下表的速度单位是毫米每测试步。追加抬升用例切换左右臂。

| Query | Entry in the original test | Input and scope / 输入与边界 |
|---|---|---|
| phone, display, cup, handle | [R36 · reference batch](https://github.com/xwzhang221/RUHL/blob/ec38d04bb5511ff43bd4b3a071b4c8588ea43e71/XPolicyLab/policy/RUHL/test_r36_conveyor.py#L198-L258) | +4 or −3.2. Match and track the reference, approach, close and lift. Gripper reading fixed at 0.32. 手机、显示件、杯子、手柄。原程序从图像估速，开口反馈固定。 |
| clear | [R36 · tall leader](https://github.com/xwzhang221/RUHL/blob/ec38d04bb5511ff43bd4b3a071b4c8588ea43e71/XPolicyLab/policy/RUHL/test_r36_conveyor.py#L293-L331) | ±4.5. Pass a detected phone and known velocity to `_conveyor_follow`. Reading fixed at 0.40. 指定已识别的手机和速度，核对前方高物的避让与拦截时刻。 |
| contrast | [W5 · cup and dish](https://github.com/xwzhang221/RUHL/blob/ec38d04bb5511ff43bd4b3a071b4c8588ea43e71/XPolicyLab/policy/RUHL/test_w5_dynmem.py#L29-L50) | ±4. Wait for the cup, reject the dish. Ends at the first approach plan. 跳过相似的盘子，生成接近计划即结束，没有下发关节指令。 |
| dish | [W5 · rim](https://github.com/xwzhang221/RUHL/blob/ec38d04bb5511ff43bd4b3a071b4c8588ea43e71/XPolicyLab/policy/RUHL/test_w5_dynmem.py#L53-L73) | ±4. Detect one dish, pass speed to `_conveyor_drop`, check lateral position and height. 对单幅画面检测盘子，按给定速度跟随一侧盘沿。 |
| lift | [R36 · extra lift](https://github.com/xwzhang221/RUHL/blob/ec38d04bb5511ff43bd4b3a071b4c8588ea43e71/XPolicyLab/policy/RUHL/test_r36_conveyor.py#L351-L366) | Start with closed fingers and a specified pose. Maintain x and y as the tool rises to at least 0.34 m. 给定闭爪初始位姿，检查抬升高度和横向漂移。 |

**Timing and geometry.** Each command stop shows the values just emitted by `motion.interpolate`. The independent view computes `arm.chain` on those angles outside the recorded policy calls. The tool centre is also checked against the test's own forward kinematics wherever available. Some tests advance a local elapsed counter while the agent clock stays fixed. A step is a selected completed operation, so several stops can share a clock value. The head view shows actual 640 × 480 fixture RGB pixels. Wrist fixtures can remain blank apart from rails. The perspective drawing reconstructs the painted marks and joint frames with simplified shapes. It supplies no pixels or contact data to the policy. It never attaches a held object to the hand.

**时钟与几何。** 指令停点显示 `motion.interpolate` 当次发出的角度。三维视图另调用 `arm.chain` 计算关节位置，不计入策略调用，并在原测试计算末端位姿时逐项对照。部分用例只推进局部计数，若干程序步骤可共用同一时刻。头部视图保留用例的 640 × 480 原始 RGB 数组，腕部输入可能只有轨道。三维简图依据用例绘制位置与关节坐标系还原，不回传图像或接触数据，也不把物体绑定到夹爪。

**Source and execution.** [pins.json](../../docs/lab/ruhl/pins.json) lists the 32 policy files, locked `deploy.py` and four fixture files in [ruhl.json.gz](../../docs/lab/ruhl/ruhl.json.gz). The worker verifies SHA-256 and loads them into the shared Pyodide runtime. [observe.py](../../docs/lab/ruhl/observe.py) compiles selected fixture functions directly from their original lines, skips pytest discovery and decorators and supplies a failure-only substitute for `pytest.fail`. All tested function bodies and assertions are preserved. Python tracing records call chains between stops in execution order and groups consecutive repeats. With WebAssembly JSPI the worker suspends on those stops. Other browsers can inspect a sequence newly computed on that device. Both paths execute the same source.

**代码与执行。** 固定版本的 32 份策略文件、锁定的部署入口和 4 份用例文件均保留原文。浏览器校验摘要后，在 Pyodide 中编译选定的原测试函数，跳过 pytest 发现机制和参数装饰器，显式传入原参数。只在测试失败分支以标准库代替 `pytest.fail`。调用链依据 Python 跟踪结果按时间排序，仅合并相邻重复项。支持 JSPI 的浏览器在每个停点实际暂停，其余浏览器先在本机执行后逐步查看。

## Measurements / 对照实测

[Native OpenCV 4.11 vs Chrome](checks.json) · [Native OpenCV 5.1 vs Chrome](checks-opencv5.json)

* Both native runs and Chrome passed all 16 parameter combinations. All 3,042 stops had matching source locations and call paths. The browser recorded 34,944 Python calls. The two browser paths produced identical event data. Every recorded synthetic image matched byte for byte across environments, including 414 head snapshots and 32 initial wrist snapshots.
* Across 785 emitted joint commands, the maximum difference per joint was 4.764 × 10⁻⁷ rad and per tool-centre coordinate was 8.150 × 10⁻⁸ m. These are implementation differences. Against the moving target, the largest component error in 130 drop or closing checks was 0.939 mm under a 9 mm tolerance. The other 24 checks followed a dish wall, with a peak x error of 0.772 mm under a 5 mm limit.
* Intermediate results differ. Of 360 inverse-kinematics candidates, the two opposite wrist options exchanged order in 18 pairs with native OpenCV 5.1 and none with 4.11. That produces a raw candidate difference of about π radians. Pairing the same orientations gives a maximum 4.764 × 10⁻⁷ rad. No reordering was allowed for issued commands. The number of calls to one lambda in `motion.down` differed by one at three stops with 4.11 and five with 5.1. The reports retain those differences and the feature-cost differences.

两套本机环境与 Chrome 均通过 16 组参数用例。3,042 个停点对应的文件、行号和调用路径一致。浏览器记录了 34,944 次 Python 调用。实时暂停与本机计算后查看的事件完全相同。414 次头部输入快照和 32 次初始腕部快照逐字节一致。

785 条指令中，单个关节最大差异为 4.764 × 10⁻⁷ 弧度，工具中心单坐标最大差异为 8.150 × 10⁻⁸ 米。与移动目标的位置误差另计。130 次下探和闭合检查的最大分量误差为 0.939 毫米，原容差 9 毫米。另外 24 次跟盘检查的 x 轴最大误差为 0.772 毫米，原限值 5 毫米。

在 360 个逆解候选中，OpenCV 5.1 本机环境有 18 对相反腕向的候选顺序互换，原顺序下相差约 π 弧度。对应腕向配对后最大差异为 4.764 × 10⁻⁷ 弧度。4.11 环境没有顺序互换。实际指令均按原顺序逐条核对。两个环境分别有 3 和 5 个停点的同一匿名函数调用次数相差一次。报告同时保留这些差异与外观代价差异。

## Repeating the checks / 本地核验

Use the exact [source revision](https://github.com/xwzhang221/RUHL/tree/ec38d04bb5511ff43bd4b3a071b4c8588ea43e71) in a separate checkout. The native interpreter needs NumPy, SciPy, OpenCV and pytest. Both JSON reports include tested library versions. Use Node and Playwright with JSPI-capable Chromium. Set `CHROME` to a local browser binary as needed. No simulator or model weights are required. Run from this repository's root.

准备上述提交的独立源码目录、带 NumPy、SciPy、OpenCV、pytest 的 Python 及带 Playwright 的 Node。浏览器检查使用支持 JSPI 的 Chromium。命令从本站仓库根目录执行。

```sh
# Optional rebuild from the pinned Git revision
python3 -B tools/ruhl/bundle.py /path/to/RUHL

# Start a local server in a separate terminal
python3 -m http.server 4311 --bind 127.0.0.1 --directory docs

# Import unchanged test functions, compare their traces with the adapter,
# then compare both browser paths and exercise the integrated controls
PYTHON=/path/to/python node tools/ruhl/check.mjs --source /path/to/RUHL --out /tmp/ruhl-checks.json
node tools/ruhl/chrome.mjs
```

The checks accept `--url http://127.0.0.1:4311/` for a different local port. The visual check optionally writes images with `--screens /existing/directory`. [native.py](native.py) rejects altered source files. [check.mjs](check.mjs) specifies the tolerances and [chrome.mjs](chrome.mjs) covers source selection, camera pixels, command and pose display, stepping, reset, navigation and both languages.
