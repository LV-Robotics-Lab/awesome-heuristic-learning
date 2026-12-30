# Heuristic-JEPA 3D · 双臂拼字

[Two pushes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=perturb&layout=70101#jepa3d) · [Seed 70094](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=clean&layout=70094#jepa3d) · [DrErwin’s program](https://github.com/DrErwin/heuristic-jepa-3d/blob/853ad169aab6ade81a75749ee9ff09e9aecff7a8/mj_demo/policy_color_3kb.py) · [Author’s 200 trials](https://github.com/DrErwin/heuristic-jepa-3d/blob/853ad169aab6ade81a75749ee9ff09e9aecff7a8/results/mj_color_3kb_results.json) · [Trial comparison](results.csv)

## What to watch

On **70101**, select **First push**. This runs the policy and simulator from the beginning until the first 32 ms of force have changed the camera images. In Chrome, the green E starts moving at cycle 87. The second intervention knocks the blue J loose at cycle 197. Each force lasts 24 control cycles. The two arms finish at cycle 499. Native Python finishes at 504.

Click the camera inset to enlarge the 320 × 240 overhead image. The left and right 64 × 64 wrist images are stacked beside it. Orbit and zoom affect only the spectator. **Original** highlights the Python expression that just ran. **Calls** exposes the real route through the controller, OpenCV and environment. Use **Step line** to pause after an operation. The physical arms wait for all 14 targets before the simulator advances.

Try **70094** to see a failure. J remains outside its acceptance limits when the 750-cycle budget expires, even though E, P and A are in place. The controller takes the empty-grasp branch on Python line 37. On [70199](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=70199#jepa3d), it abandons a plan at line 40 after a wrist check and still finishes the word.

## 观察建议

进入 **70101**，点 **第一次扰动**。程序从头运行到首次施力 32 毫秒后的画面。Chrome 在第 87 个周期开始拖动绿色的 E，第 197 个周期又把蓝色的 J 拨开。每次连续施力 24 个周期。两只手最终在第 499 个周期通过，原生 Python 在第 504 个周期通过。

点小窗可同时查看 320 × 240 的俯视图和两张 64 × 64 的腕部图。右侧上方是左腕，下方是右腕。转动和缩放旁观视角不会改变控制器看到的图像。选 **原始代码** 再点 **单步**，会标出刚执行的 Python 表达式。选 **调用** 可以看见实际经过的函数。只有 14 个目标值全部算完，仿真才会推进。

切到 **70094** 可查看未通过的情形。第 750 个周期结束时，E、P、A 已经符合要求，J 仍未达标。原程序进入过第 37 行的疑似抓空分支。另一局 [70199](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=70199#jepa3d) 在腕部检查后进入第 40 行，取消了一次计划，最后仍拼出了完整的词。

## Paired trials · 同开局比较

| Run / 运行环境 | Clean / 常规 | With force / 扰动 | Full word / 整词 | Correct slots / 入槽 |
| --- | ---: | ---: | ---: | ---: |
| Author / 作者 | 99/100 | 100/100 | 199/200 | 799/800 |
| Native MuJoCo / 原生 | 99/100 | 100/100 | 199/200 | 799/800 |
| Chrome / 浏览器 | 99/100 | 100/100 | 199/200 | 799/800 |

Native MuJoCo agreed with the author on all 200 verdicts and on **110 ending cycles**. Chrome and native agreed on **200 verdicts** and **11 ending cycles**. All three runs missed only 70094. The 750-cycle limit counts as an ending cycle. The median absolute difference was **4 cycles**. On seed 70073, native finished at cycle 602 and Chrome at 406, a gap of 196 cycles.

An independent native reset checked the sampled block poses and all joint positions after settling. Initial block poses agreed exactly. After settling, the largest absolute difference across all position coordinates was 4.441 × 10⁻¹⁶. Across **88,230 browser decisions**, the traced controller and the unmodified Python program produced exactly equal 14-value commands when given the same frames. Each call to the physics solver and each of the 264,690 camera reads was counted during execution.

原生 MuJoCo 与作者的逐局判定全部相同，**110 局**在同一周期结束。Chrome 与原生的成功判定有 **200 局**相同，结束周期有 **11 局**相同。三组运行都只在 70094 未通过。统计包含在第 750 步耗尽预算的情形。两者结束周期的绝对差中位数为 **4 个周期**。差距最大的开局 70073 在原生与浏览器中分别用了 602、406 个周期，相差 196 个周期。

另用原生程序生成初始积木位姿及静置后的全部关节位置，初始位姿逐项相同，静置后最大分量绝对误差为 4.441 × 10⁻¹⁶。浏览器中 **88,230 次决策**都把相同图像送给带跟踪的控制器和原始 Python 程序，每次的 14 个指令值完全一致。运行时还逐次统计了物理积分和 264,690 次相机读取。

The interactive run scores the current physics state. The author value below the viewer is a separate reference. The [published evaluator](https://github.com/DrErwin/heuristic-jepa-3d/blob/853ad169aab6ade81a75749ee9ff09e9aecff7a8/mj_demo/eval_color_3kb.py#L55-L68) constructs 25 clean and 25 perturbed defaults. The [published results](https://github.com/DrErwin/heuristic-jepa-3d/blob/853ad169aab6ade81a75749ee9ff09e9aecff7a8/results/mj_color_3kb_results.json) cover 100 of each. All 200 rows specify JEPA and a 750-cycle horizon. We use the evaluator’s `arialbd` font key throughout. Seeds 70000–70099 have no force. Seeds 70100–70199 alternate one and two scheduled interventions. The menu exposes every logged seed. These results measure reproducibility on published cases. The seeds and author outcomes were already public.

页面根据当前的物理状态判分。下方另列作者记录。原评测脚本默认生成 25 个常规开局和 25 个扰动开局。作者的逐局日志各覆盖 100 个开局，目标词都是 JEPA，限时均为 750 个周期。复现沿用评测脚本中的 `arialbd` 字体键。70000–70099 没有扰动。70100–70199 交替安排一次和两次扰动，菜单可选择全部 200 个开局。种子与作者结果已经公开，本表衡量的是同批测试的可复现性。

## What runs · 程序与环境

- The [**4,489-byte program**](../../docs/lab/jepa3d/policy_color_3kb.py) has no external weights. Four constants on line 5 encode 4 × 4 letter templates. The separate larger general-purpose policy is outside this comparison.
- **Reset** supplies the word JEPA. Each decision receives three RGB arrays and the word. The sensors come from the overhead and wrist cameras in the [original MJCF](../../docs/lab/jepa3d/env_color_jepa.py). The controller estimates hand positions from its own previous commands. No seed, actual joint state, object pose, contact or score enters its observation.
- **Visual feedback** starts on odd cycles or when idle. The controller fits colored rectangles and checks glyph orientation. It assigns J, A, E, P in priority order, then rechecks the chosen letter with the moving wrist. A corrected offset over 2.5 mm can trigger a second alignment. Weak wrist color during transfer can cancel an empty grasp.
- The **simulator** uses Python to generate the seeded scene. The shared MuJoCo 4.2.0 WebAssembly build compiles its XML, settles for 30 steps and executes 16 physical substeps of 2 ms per decision. The original Python environment chooses the disturbed block, samples its destination, and updates the spring and torque each substep. The amber marker belongs to the scene.
- [**The original judge**](../../docs/lab/jepa3d/env_mujoco.py#L744-L809) assigns letters to slots. A match needs horizontal error ≤ 15 mm, height error ≤ 4.5 mm, upright component ≥ 0.966, speed ≤ 60 mm/s and yaw error ≤ 0.24 rad. A tip below 55 mm with mean finger position under 27 mm prevents success. The test also rules out a stray block in the rail or an active intervention.
- The [**Python trace bridge**](../../docs/lab/jepa3d/bridge.py) inserts suspension points after expressions and statements. Python’s execution monitor records entered functions, OpenCV calls and visited lines. A separate uninstrumented instance receives each identical observation during validation. The viewer loads one policy instance for normal runs.

4,489 字节只计算精简版程序本身，外部权重为零。第 5 行的四个整数编码了 4 × 4 字形模板。较大的通用版另有任务和模型，未计入本表。每次决策只能读取三张 RGB 图和目标词。手的位置由上次发出的指令推算，真实关节、物体坐标、碰撞和得分都不进入策略输入。

奇数周期或双臂空闲时，程序从俯视图估计字母的位置和朝向。它按 J、A、E、P 的顺序分配任务，再用腕部图复核抓取点。偏差超过 2.5 毫米时可再对准一次。如果搬运时腕部图中心剩下的颜色太少，程序可以放弃这次抓取。

原始 Python 环境按种子生成场景，MuJoCo 4.2.0 编译模型并先运行 30 个物理步。每个控制周期包含 16 个 2 毫秒的物理步。环境选择扰动对象和目标位置，逐步施加弹簧力与转矩。评测检查字母匹配、位置、朝向、速度、夹爪避让、槽区余块和扰动状态。验证时另启一个未插入跟踪点的原始策略实例，逐周期读取完全相同的图像与目标词，比较全部 14 个输出。

## Camera limits · 相机差异

The native run used MuJoCo’s own OpenGL renderer. The browser uses a [software rasterizer](sensor.c) fed by MuJoCo geometry and camera transforms. It implements perspective clipping, four coverage samples, textured letter meshes, the three lamps, headlight and directional shadows. Tessellation, shading, edge coverage, mip filtering and shadow resolution differ. The spectator uses a separate Three.js camera.

A [paired sensor check](calibration.json) compared 128 sets of identical poses on development seeds 2000 and 2011. Mean absolute RGB channel errors in 0–255 units were **0.65 overhead**, **2.33 left** and **2.17 right**. Calling the same native detector on both renderings found 403 shared detections, five native-only and two browser-only detections. Among shared detections, one yaw difference exceeded 45°. This diagnostic tries each letter independently on each wrist. Live inference checks only the letter selected by the policy.

原生运行使用 MuJoCo 的 OpenGL 相机，浏览器根据同一套几何和位姿做软件光栅化。两者在曲面细分、边缘采样、纹理过滤、光照与阴影上存在差异。开发种子 2000 和 2011 共对照了 128 组相同位姿。按 0 至 255 的通道值计算，俯视、左腕、右腕的平均绝对误差分别是 **0.65、2.33、2.17**。两边共同检出 403 次，另有 5 次仅原生检出，2 次仅浏览器检出。共同检出中有一次角度相差超过 45 度。此处为检验图像差异，在每张腕部图上单独测试四个字母。实际决策只查看本轮选定的字母。

[Source inventory](sources.json) · [Runtime inventory](runtime.json) · [Summary](verification.json) · [Reproduce the comparison](REPRODUCE.md) · [MIT license, © 2026 Erwin Wu](../../docs/lab/jepa3d/LICENSE-DrErwin.txt)
