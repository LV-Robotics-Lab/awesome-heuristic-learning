# cooleryu · HL-JEPA · 3,550 B

**The author reports 2,000/2,000 passes. Our native run and Chrome each passed all 2,000.** The robot gets one 128 × 128 color image at each decision. Only the impact routine reads new pixels after the first frame.

**作者报告 2,000 局全通过。原生复现和 Chrome 也分别通过 2,000 局。** 每次决策都会收到一幅 128 × 128 彩色图像。只有撞击恢复程序会在首帧之后继续读取像素。

[Upstream report / 作者报告](https://github.com/cooleryu/hl-jepa/tree/39f7363f161ce67c906683f6381406cecad07782) · [Compact Python / 原程序](../../docs/lab/hl3550/policy.py) · [Arena and judge / 仿真与判分](../../docs/lab/hl3550/arena.py) · [Reproduction / 复现方法](REPRODUCE.md) · [Paired trials / 逐局记录](results.csv)

## Try an impact · 观察一次撞击

Select **Impact**, **Perturbed**, **#10000**. Press **At impact**. The simulator restarts and pauses at 0.496 s. The ram fired on cycle 28 and made contact on cycle 30, substep 6 of 8. By cycle 31 the block had moved over 8 mm. The inset shows RGB 31 while the policy has read through frame 30. Step forward to watch the next read. The policy commits to a new grasp at frame 50. It passed on cycle 122 in this run.

选择 **撞击恢复、扰动、#10000**，点 **撞击瞬间**。仿真从头计算，停在 0.496 秒。推杆在第 28 周期启动，第 30 周期的第 6 个物理子步接触方块。第 31 周期方块位移超过 8 毫米。此时小窗显示第 31 帧，策略只读到第 30 帧。继续单步可以看到下一次读取。程序在第 50 帧确定新抓点，本次实测第 122 周期通过。

The inset displays the actual RGB array. Tap it to enlarge. The large view follows the hand as it approaches the table. Drag to orbit or select a fixed view. Changing the viewing angle leaves the input unchanged. **Original** shows the 73-line file. **Step** pauses after the highlighted expression runs. **Calls** shows the paths actually entered, including `act → G → C → np.where` when the program locates the magenta target.

小窗显示实际输入，点按可放大。大图在机械臂靠近桌面时拉近，支持拖动和切换固定视角，调整观察角度不会改变输入。**原始代码** 显示完整 73 行程序。**单步** 在高亮表达式执行后暂停。**调用** 展示实际执行的调用关系，例如定位品红靶心时的 `act → G → C → np.where`。

## Results · 结果

Each row covers 200 nominal and 200 perturbed starts. The [author’s report](https://github.com/cooleryu/hl-jepa/blob/39f7363f161ce67c906683f6381406cecad07782/README.md) provides aggregate results. The native and Chrome columns come from independent runs paired by task, mode and seed. The last column counts trials with equal termination cycles across the two runs.

每行含常规和扰动各 200 局。作者提供汇总结果。原生与浏览器两列来自独立执行，按任务、模式和种子配对，最后一列统计两端在同一控制周期结束的局数。

| Task / 任务 | Author / 作者 | Native / 原生 | Chrome | Same cycle / 同周期结束 |
|---|---:|---:|---:|---:|
| Letter / 字母块 | 400 | 400 | 400 | 394 |
| Turn / 顶层旋转 | 400 | 400 | 400 | 394 |
| Marker / 插笔 | 400 | 400 | 400 | 369 |
| Impact / 撞击恢复 | 400 | 400 | 400 | 371 |
| Earbud / 放耳机 | 400 | 400 | 400 | 339 |
| Total / 合计 | 2,000 | 2,000 | 2,000 | 1,867 |

[Official evaluator output / 原生评测输出](native.json) · [Browser comparison / 浏览器对照](verification.json) · [Camera comparison / 相机对照](calibration.json) · [Source hashes / 源码摘要](sources.json) · [Runtime hashes / 运行时摘要](runtime.json)

The [upstream evaluator](https://github.com/cooleryu/hl-jepa/blob/39f7363f161ce67c906683f6381406cecad07782/eval/benchmark.py) uses seeds 10000–10199 for every task and mode. The mode changes the random stream. Perturbed starts widen placement ranges and jitter mass, inertia and friction. The ram operates in **both** impact modes. The judge requires three consecutive successful cycles within 160. Eight 2 ms MuJoCo steps make one control cycle. The clock excludes reset settling.

上游评测器对每种任务和模式使用 10000–10199 号种子。模式参与生成随机序列。扰动模式加大初始位姿变化，并随机调整质量、惯量和摩擦。**两种撞击模式都会启动推杆**。每个控制周期含 8 个 2 毫秒的 MuJoCo 子步。判分要求 160 周期内连续 3 周期达标。计时从重置稳定后开始。

## What controls the arm · 机械臂如何决策

The compact program imports only `math` and `numpy`. It has no external weights. Its arguments are a read-only RGB array, a zero-based time index and its own dictionary. The first image chooses a routine by color and shape. Pixel centers and assumed heights give planar estimates. The program emits five numbers for position, yaw and gripper. The environment owns inverse kinematics, joint control and physical scoring. The task ID, seed, contact state and joint positions stay outside the policy.

程序仅导入 `math` 和 `numpy`，无外部权重。输入是只读 RGB 数组、从零开始的时间序号和程序自己的字典。程序先凭颜色与形状识别任务，再根据像素中心和假设高度估计平面坐标。五个输出值控制位置、偏航和夹爪。逆运动学、关节控制与物理判分由环境负责。程序读不到任务编号、种子、接触状态或关节位置。

All 1,600 non-impact trials used only frame 0. In the 400 impact trials Chrome recorded physical striker contact, a displacement over 8 mm and a later grasp estimate every time. The controller read 41–56 distinct frames per impact trial. Its separate visual motion threshold is about 25 mm. It can settle on a grasp after three stable observations or use the timeout from frame 50. A later recheck can trigger a retry. No retry fired in this holdout.

其余四项共 1,600 局只用了第 0 帧。Chrome 的 400 局撞击均测到推杆接触、方块位移超过 8 毫米，随后程序重新确定抓点。每局实际读取 41 至 56 帧。策略判断视觉运动的阈值另设为约 25 毫米。连续三次观测稳定后可锁定抓点，第 50 帧起另有超时条件。后续复查可以触发重试，本次测试未触发。

## Fidelity and limits · 一致性与边界

The browser loads the exact compact source and the original arena. A Python bridge exposes the MuJoCo 4.2.0 WebAssembly solver and inserts pauses at executed expressions. During validation a second, unchanged copy received identical pixels on every call. All **247,965 commands and state updates** matched exactly. The trace counted 1,983,720 solver steps and the same number of inverse kinematics calls. The large 3D view only illustrates current transforms.

浏览器加载原版紧凑程序和原版环境。Python 接口调用 MuJoCo 4.2.0 WebAssembly 求解器，在实际执行的表达式处设置暂停点。核对时另启未插桩的原程序，逐次输入完全相同的图像，**247,965 次指令与内部状态更新全部一致**。记录到 1,983,720 个物理子步和同样多次逆运动学调用。大图仅展示当前几何位姿。

The native run used CPython 3.12 and NumPy 2.6.0. Chrome used Python 3.14.2 and NumPy 2.4.6. A [software rasterizer](sensor.c) uses current MuJoCo geometry, materials, camera and lights. Sensor shadows and reflections are off as in the native environment. Across 115 paired poses from development seeds 0 and 7, task-level mean absolute RGB errors ranged from 0.063 to 0.149 on the 0–255 scale. The browser never loads stored frames or trajectories during a trial.

原生环境使用 CPython 3.12 和 NumPy 2.6.0。Chrome 使用 Python 3.14.2 和 NumPy 2.4.6。软件光栅化器读取 MuJoCo 当前几何、材质、相机和灯光，按原环境设置关闭传感器阴影和反射。用开发集 0、7 号种子的 115 个相同位姿对照，各任务 RGB 平均绝对误差在 0.063 至 0.149 之间，量程 0–255。浏览器运行时无需预存图像或轨迹。

The largest absolute difference in a settled joint-position vector component was 0.00000257, on a quaternion element. Sampled object parameters agreed within 10⁻¹⁵. Both implementations identified the right task on all 2,000 starts. The largest difference in estimated pickup or goal coordinates was 1.63 mm per axis. In perturbed impact seed 10104 the estimated square orientation straddled the ±45° boundary. The first normalized yaw commands differed by 0.499, nearly a quarter-turn. Both runs passed at cycle 122. Small physics and rendering differences also affect timing. Native used 247,989 cycles in total. The largest single-trial gap was 10 cycles. The results describe these simulated tasks and starts.

重置稳定后，关节位置向量的最大单分量差为 0.00000257，出现在四元数分量上。抽查的物体物理参数差小于 10⁻¹⁵。两端在 2,000 个开局都正确识别了任务。抓点和目标坐标估计的最大单轴差为 1.63 毫米。扰动撞击种子 10104 中，两端对正方形朝向的估计分处正负 45 度边界两侧，首条归一化偏航指令相差 0.499，接近四分之一圈。两端均在第 122 周期通过。物理与渲染差异还会影响结束时间。原生共运行 247,989 周期，单局最大差为 10 周期。结果仅描述这些仿真任务与起点。

## Reading the CSV · 逐局字段

- Success metrics are planar error in metres, except the turn task uses radians. Plan indices 0–4 mean letter, turn, marker, earbud and impact. `max_xy_mm` compares initial pickup and target coordinates. `first_action_linf` compares all five normalized outputs.
- 成功时的指标为平面误差，单位米，顶层旋转任务使用弧度。动作表 0 至 4 依次对应字母块、旋转、插笔、耳机、撞击。两个误差字段分别比较首帧抓点与目标的单轴最大差、首个五维指令的最大差。
- `native_fire` and `fire` measure ram activation. Browser `contact` and `substep` record the first active ram–block contact with nonpositive distance. `displaced` records the first cycle over 8 mm. `lock_t` uses the image index. `travel6_mm` is the maximum planar shift sampled from activation through six cycles later.
- 前两项启动时间分别来自原生和浏览器。浏览器另记推杆与方块首次有效接触的周期和子步、首次超过 8 毫米的周期、锁定抓点的图像序号，以及从启动至随后第六周期内测得的最大平面位移。

[MIT license / MIT 许可](../../docs/lab/hl3550/LICENSE-cooleryu.txt) · Copyright © 2026 cooleryu. The compact policy and arena retain their upstream bytes. The 3,550-byte count applies to the policy file alone. 原策略和环境保留上游字节，3,550 字节只计算策略文件。
