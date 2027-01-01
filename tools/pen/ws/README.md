# One reading, two tests for a full turn · 只看一眼，怎样才算转满一圈

[Run the 30,019 B program](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937687497#pen) or [try 365 B on the same release](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole-base&seed=11937687497#pen). Under **Pen spinning** select **16 mm · Whole turns**. Both buttons restore exactly the same drop and camera noise. Choose **Go to 55 s**, then **Run** to see whether the final five seconds add a whole turn. **Run to end** computes all remaining physics steps.

在「转笔」里选「16 mm · 整圈检查」，切换两套程序可保留同一开局和相机误差。点「跳至 55 秒」会从头计算到第 11,000 个物理步，继续运行就能看最后五秒。点「运行到结束」会算完剩余步骤。列表按原作记录分组，页面下方的成对实测来自当前页面里已完成的仿真。

[woosukji’s release](https://github.com/woosukji/hl-pen-spin-reproduction/tree/2095b8177ff00eb85df38405d7b30a46fb469317) contains a supervised coding-agent experiment on [Jiayi Weng’s Dex5-S task](https://github.com/Trinkle23897/beating-neural-nets/tree/0a8b3111993b4d71584fcee4a73641dab42c0d54/unitree). The agent searched for a numerical policy with human direction. The authors observed that upright precession could score well during search. That prompted a separate check of both endcaps. The browser runs the frozen policy on a simulated hand. No model is queried during control. This test covers the CPU protocol and the published release range. It makes no measurement of a hardware hand, the original GPU protocol or the search process.

原作记录了人工指导下的程序搜索。作者发现较早版本能靠近乎竖直的摆动积累分数，因此另行追踪两端是否真正交换位置。浏览器执行搜索完成后固定下来的 Python 程序，控制时不调用大模型。这里测的是同一 CPU 协议和同一组开局，未在真手上操作，也未复测 GPU 协议或重新搜索策略。

## Try these releases · 推荐开局

| Seed | What to inspect | 观察重点 |
| --- | --- | --- |
| [11937687497](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937687497#pen) | Inspect the final window. Native and browser passed the original test and disagreed on the extra one. | 看最后一段。两端都过原判，追加检查的结果不同。 |
| [11937686784](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937686784#pen) | The first release. Both programs pass the published test. | 第一局，原作两套程序均通过。 |
| [11937686786](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole-base&seed=11937686786#pen) | Watch 365 B drop the pen, then try the larger policy. | 观察 365 B 掉笔，再换较大程序。 |
| [11937686802](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937686802#pen) | The reverse result. The larger policy loses the pen early. | 反向例子，较大程序很早就掉笔。 |
| [11937686791](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937686791#pen) | RECENTER replaces ticks 56–71 based on an estimated offset of 18.39 mm. | 估计偏移 18.39 毫米，原计划第 56 至 71 拍被居中动作覆盖。 |
| [11937686887](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937686887#pen) | TRANSFER applies at 8.18 mm for slot 17. | 第 17 组，偏移 8.18 毫米，使用换指动作。 |
| [11937686828](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937686828#pen) | Slot 13 uses the later three timing thresholds. | 第 13 组，前三次切换时刻被延后。 |
| [11937686877](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937686877#pen) | Both dropped in native runs. The browser retained the pen with the larger program. | 原生测试中都掉笔，浏览器复测时较大程序保住了笔。 |

[11937686905](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937686905#pen) and [11937687496](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937687496#pen) both use slot 21. On the first, native 30,019 B failed even after scoring 10.98 turns as the pen hit the floor at 55.990 s. Chrome held on. On the second, native passed at 12.19 turns while Chrome lost the pen at 8.710 s. [11937687807](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole&seed=11937687807#pen) is the final release in this test.

11937686905 与 11937687496 都选中第 21 组。前者原生 30,019 B 虽有 10.98 个有效圈，却在第 55.990 秒掉笔而失败，Chrome 保住了笔。后者原生以 12.19 圈通过，Chrome 在第 8.710 秒掉笔。最后一局 11937687807 两套原生程序都在两秒内掉笔。

The menu keeps all 1,024 seeds from 11937686784 through 11937687807. These integers exceed 32 bits. Selection, URL handling and the worker use safe integer arithmetic without bitwise truncation. The [picker index](../../../docs/lab/pen/ws/picker.js) is separate from the controller and simulation.

所有开局都超过 32 位整数范围。从网址到菜单再到工作线程，种子始终按安全整数传递。开局分组仅供读者选择，策略和仿真都不会读取分组或原作成绩。

## Evaluation · 分开看两种判定

The published [larger-policy rows](https://github.com/woosukji/hl-pen-spin-reproduction/blob/2095b8177ff00eb85df38405d7b30a46fb469317/results/holdout-b1965ecdcb91fd65/trials.jsonl) and [paired reference rows](https://github.com/woosukji/hl-pen-spin-reproduction/blob/2095b8177ff00eb85df38405d7b30a46fb469317/results/paired-reference-b1965ecdcb91fd65/trials.jsonl) give 876 joint successes, 107 larger-only successes, 35 reference-only successes and 6 joint failures. The difference in formal pass rates is 72/1,024, or 7.03125 percentage points. The released [motion diagnostics](https://github.com/woosukji/hl-pen-spin-reproduction/blob/2095b8177ff00eb85df38405d7b30a46fb469317/results/genuine-motion.json) cover only the 983 official passes of the larger policy. The gallery additionally applies the same check to the 365 B passes. These seeds belong to this paired test. Other Dex5-S pages use other releases.

原作 1,024 局配对记录中，两者都通过 876 局，仅 30,019 B 通过 107 局，仅 365 B 通过 35 局，两者都未通过 6 局。原判通过率相差 7.03125 个百分点。原作只对较大程序通过原判的 983 局追加整圈检查。本页独立对 365 B 的原判通过局也做相同检查。本站其他转笔实验的开局不同，不宜直接按通过率排序。

### On the paired releases · 同一开局的复测

[Per-release scores](pairs.csv) join the published results, a fresh native run and fresh browser runs by the original integer seed. [Groups](groups.csv) collects decisions by the selected opening slot and [results.json](results.json) gives raw counts, versions, SHA-256 values and maximum differences. All native formal labels and effective scores matched the two published files exactly. All 983 published geometric checks also agreed, including whole-turn counts and final sweeps. The native 365 B passes also met the extra criterion in our separate test.

复测使用原作的 1,024 个开局。原生重跑的 2,048 个原判和有效圈数与原作逐条完全一致，较大程序的 983 局整圈检查也一致。我们单独给 365 B 的 911 个原判通过局追加检查，全部通过。

| Test on 1,024 pairs | 30,019 B | 365 B | Both | 30,019 B only | 365 B only | Neither |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Published original test · 原作原判 | 983 | 911 | 876 | 107 | 35 | 6 |
| Native original test · 原生原判 | 983 | 911 | 876 | 107 | 35 | 6 |
| Browser original test · 浏览器原判 | 988 | 910 | 878 | 110 | 32 | 4 |
| Native including the extra test · 原生含追加判定 | 982 | 911 | 875 | 107 | 36 | 6 |
| Browser including the extra test · 浏览器含追加判定 | 988 | 910 | 878 | 110 | 32 | 4 |

The [author’s environment](https://github.com/woosukji/hl-pen-spin-reproduction/blob/2095b8177ff00eb85df38405d7b30a46fb469317/README.md#reproduce-evaluation) used Python 3.12.14 on Apple Silicon. Our native arm64 runs used Python 3.12.15 with the same MuJoCo 3.15.0 and NumPy 2.2.6. Chrome 159.0.8154.113 used CPython 3.14.2 and NumPy 2.4.6 in Pyodide with the [gallery’s MuJoCo 3.15.0](../../mj315/README.md). Its fused multiply-add probe passed. 26 of 36 slots were selected in native evaluation. Of the 1,024 plans, 66 used RECENTER, 19 used TRANSFER, and three used the later catch thresholds.

原作者使用 Apple Silicon、Python 3.12.14。我们的原生测试用 Python 3.12.15，保留 MuJoCo 3.15.0 和 NumPy 2.2.6。Chrome 159 使用 WebAssembly 的同版物理引擎、Python 3.14.2 和 NumPy 2.4.6。原生测试命中 36 个组号中的 26 个，有 66 局重新居中、19 局换指、3 局延后接笔。

The native and browser evaluators restored the same 1,024 initial poses. The largest difference in a noisy reading was 1.11 × 10⁻¹⁶. Float32 observations matched exactly. The larger program's maximum angle and axial-offset differences were 0.00003052° and 0.00001219 mm. All group assignments, delays, offset decisions and starting phases agreed. For each trial the [browser check](browser.mjs) compared the SHA-256 of the full returned array to the untouched Python version and the [native check](native.py) independently recorded the same array digest. All 2,048 matched. These arrays contain 3,000 rows for the larger policy or 48 for the smaller one. The harness additionally checked all 22 live actuator targets against the correct row at each of the 6,144,000 writes and counted 24,576,000 integration steps.

原生与浏览器的 1,024 个初始位姿完全一致，带噪观测最大差值为 1.11 × 10⁻¹⁶，转成 float32 后完全相同。较大程序估计的角度和轴向偏移最大相差 0.00003052° 和 0.00001219 毫米，选组、延迟、调整决策和较小程序的起拍均一致。两套程序各自返回的 3,000 行和 48 行关节角数组，逐局与无停点版 Python 及原生结果核对，2,048 份摘要全部相同。浏览器还核对了 6,144,000 次写入中的每一个关节目标，共执行 24,576,000 个物理步。

Chrome changed 17 formal verdicts for the larger program. Eleven native failures became passes and six native passes became failures. For the smaller program, only [11937687697](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=whole-base&seed=11937687697#pen) changed. Its native score was 30.75756. Chrome had 27.07743 when the pen hit the floor at 53.300 s. Every formal change coincided with a change in floor contact. The hand-contact flags matched across all 2,048 trials. First hand-contact times also matched in the 37 step-by-step comparisons below. Among 977 larger-policy runs that passed in both systems, the median and maximum final pen-center displacement between systems reached 5.93 and 27.95 mm. The largest final shaft-angle difference was 154.61°. Among the analogous 910 smaller-policy runs, the median displacement was below a nanometer, with maxima of 28.10 mm and 13.44°. Target agreement alone cannot establish identical contact dynamics.

与原生相比，Chrome 中较大程序的 17 局原判不同，其中 11 局由失败变为通过，6 局由通过变为失败。365 B 仅有 11937687697 这一局不同，原生以 30.75756 圈通过，Chrome 已积累 27.07743 圈，却在第 53.300 秒触地。全部 18 个差异都对应是否触地的变化，2,048 局是否触手均一致。下文的 37 次逐步对照还核对了首次触手时刻，全部相同。较大程序两端都通过的 977 局里，末帧笔心相差中位数 5.93 毫米，最大 27.95 毫米，笔轴夹角最大 154.61°。较小程序相应的 910 局，笔心差值中位数小于一纳米，最大 28.10 毫米，笔轴夹角最大 13.44°。相同的目标关节角也能产生不同的接触轨迹。

### When a contact changes · 接触何时改变

On 11937687497, the published and native 30,019 B runs had 11.52465 effective turns and 11 accepted crossings. The absolute final five-second sweep was 0.60111 against a minimum of 1. The matching Chrome run had 12.03137 effective turns, 12 accepted crossings and a final sweep of 1.11664, passing both tests. On 11937686877, the native hand under the same policy lost the pen at 21.190 s. The browser finished with 12.26046 effective turns.

种子 11937687497 的较大程序，原作和原生重跑都得到 11.52465 个有效圈、11 个合格整圈，但最后五秒仅 0.60111 圈，低于 1 圈。Chrome 中同一程序得到 12.03137 个有效圈、12 个合格整圈，末五秒 1.11664 圈，两项都通过。种子 11937686877 的较大程序在原生测试中于 21.190 秒掉笔，在浏览器中得到 12.26046 个有效圈。

To isolate this effect, [trace.mjs](trace.mjs) collected 129 scalars after each step for both programs on eleven example releases, plus every remaining program and seed with a difference in either verdict. The [37 comparisons](trace.json) cover 444,000 steps per implementation. Each row holds 22 target angles, 22 friction-loss values, 22 joint angles, the seven pen pose coordinates and all 28 velocities and 28 accelerations. The earliest difference in every comparison was in friction. In 11937687497 at step 615, joint 21 had the same velocity in both implementations but its friction loss was 0.07408111375893045 in native and 0.07408111375893046 in Chrome. The first joint and pen pose differences appeared at step 4,433. The shaft angle difference reached 0.001° at step 4,543 and the center separation reached 1 µm at step 4,546.

A [second native run](trace.py) replaced only the exponential used in the friction law with the [browser implementation](../../mj315/friction.c) compiled [for the same CPU](friction.py). It computed the exponential from its own changing velocities. This isolated control reproduced all 129 numbers at every step of the 37 runs exactly, including all verdict changes. That result applies to this subset and machine. The table above retains the unmodified native evaluator. No browser trajectory was injected into a native run or vice versa.

为定位差异，我们对 11 个开局的两套程序逐步比较，再补齐任一判定不一致的程序与种子组合。37 次对照共 444,000 步，每步记录 22 个目标角、22 个摩擦值、22 个实际关节角、7 个笔位姿分量和各 28 个速度与加速度分量。每局最早出现差别的都是摩擦。种子 11937687497 的第 615 步，21 号关节的输入速度相同，但两端摩擦值相差 1.39 × 10⁻¹⁷。第 4,433 步才出现关节角和笔位姿差异，第 4,543 步笔轴夹角差达到 0.001°，第 4,546 步笔心间距达到一微米。

另做一次原生对照，只将摩擦公式里的指数函数换成浏览器所用的同一份 C 实现。各端都根据自己的速度重新计算，未从对方读取轨迹。37 局每步的 129 个量以及最终判定均完全相同。这一结果仅覆盖这批开局和测试机器。上表的原生数字保留原版评测器。

The [scorecard](scorecard.py) contains only final scalar measurements from independent native runs. The UI requests [native.json](../../../docs/lab/pen/ws/native.json) after a completed run and displays both measurements. The worker never requests the table. The bars, readouts, endpoint drawings and verdicts always come from the live run.

[对照表](../../../docs/lab/pen/ws/native.json)只含原生测试的最终数值，页面在本次运行结束后读取。工作线程不会获得表格。实时柱条、读数、端点图和判定都由当前物理运行产生。

### Independent checks · 独立核对

* For the full native batch, Python monitoring reads the original evaluator's poses on return. We reuse them to run the extra check after a pass. In the [unmodified two-run driver](portable.py), the author instead repeats the larger simulation before that check. All scores and verdicts agreed on [eleven releases](portable.json).
* The [worker test](worker.mjs) inspected [3,447 live packets](worker.json) across both programs. It recomputed geometry from each packet's 22 observed joint angles and seven pen coordinates. All 49 geometry transforms matched the Float32 draw arrays exactly. The positive shaft axis coincided with the light end to within 1.73 × 10⁻⁷ in unit-vector distance. Checks covered the one reading, source locations and calls, reset, pause, the stepping clock, the jump to 55 seconds and the final result. The largest difference between the live window strip and the completed Python check over 1,898 accepted Chrome runs was below 1.54 × 10⁻¹³ turn.
* [Integrity tests](integrity.json) check seed boundaries and corruption of each digest-checked input. [Screen tests](screen.json) cover English and Chinese, the two original source views, expanded values, calls, pause, reset, jump, finish and changing the grip. [Software fused multiply-add](fallback.json) was tested separately on 22 runs. Every measured field matched the default path.

原生全量测试通过 Python 的运行监视接口读取评测器返回时的位姿，供追加检查使用。另对 11 个开局直接运行原作者的二次模拟流程，分数和判定相同。工作线程测试独立重算 3,447 个画面里各 49 个几何体的变换，转成 Float32 后与送给渲染器的数据逐项一致。1,898 局浏览器原判通过后，实时五秒柱条与 Python 最终检查的最大差值小于 1.54 × 10⁻¹³ 圈。还分别核对了文件完整性、中英文界面、逐步与暂停操作，以及 22 局软件浮点回退。这 22 局的测量值与默认路径逐项相同。

## Information available to each side · 谁能看到哪些量

The [initialization builder](draws.py) calls the existing [release sampler](../prepare.py) once per seed. [draws.bin](../../../docs/lab/pen/ws/draws.bin) contains 19 little-endian doubles per trial. These are three coordinates, four quaternion entries, three additive camera errors and nine entries of the combined camera rotation. It contains no sensor output, decisions, actions, scores or trajectory after release. The [browser evaluator](../../../docs/lab/pen/ws/index.js) restores the 16 mm model, calls `mj_forward` and measures the pen in the fixed palm frame using the shared [observe](../../../docs/lab/pen/index.js) routine. Only the six noisy numbers reach either controller.

每局保存 19 个初始量，包括真实初始位姿、相机平移误差和旋转误差。网页在自己的场景里做前向计算，再读取带噪观测。控制器只收到六个数，看不到真实位姿、种子、开局分类、后续接触或分数。两套程序在第一拍之前就已决定所有动作。

* The [**30,019 B** policy](../../../docs/lab/pen/ws/policy.py.txt) receives one row cast to float32, as in the [original driver](https://github.com/woosukji/hl-pen-spin-reproduction/blob/2095b8177ff00eb85df38405d7b30a46fb469317/evaluate.py#L13-L36). It estimates orientation, center and height, then applies the masks in source order. Later writes can overwrite earlier ones. There are 36 slots but 35 distinct opening tables. Slots 0 and 7 both use `LENGTHWISE`. The shared `HALF_TURN` sequence expands 38 rows to 119 control ticks. A timed catch can replace the first 36 ticks. Some offsets trigger `RECENTER` or `TRANSFER` at ticks 56–71. The policy returns all 3,000 rows in one call.
* The original [**365 B** single-line Python file](https://github.com/Trinkle23897/beating-neural-nets/blob/0a8b3111993b4d71584fcee4a73641dab42c0d54/unitree/365b.py) uses the original float64 readings. It sets a starting phase in the 48-tick loop of eight poses. The gallery reads the starting phase back from all 48 rows. It never feeds a chosen phase into this comparison.
* Both programs use the same 16 mm [compiled scene](../../../docs/lab/pen/dex5s.bin) and the same [MuJoCo 3.15.0 solver](../../mj315/README.md). Control is at 50 Hz for 60 s. Each command sets the even actuator indices to 22 angles in radians. Before each of four 5 ms integration steps the evaluator updates joint friction from velocity. The span is the float32 difference between static and dynamic friction. The live camera can move freely and has no control input.

较大程序从量测中恢复方向与位置，按原文顺序用布尔条件选组。36 个组号对应 35 张不同的起手表。半转表的 38 行按时长展开成 119 拍。根据预计落笔时间，部分起手段会重排前 36 拍。第 56 至 71 拍是否调整由开局估计的轴向偏移决定。原 365 B 程序以带噪读数决定八个手势的起拍。两者以 50 Hz 驱动同一 16 毫米模型，每拍四个 5 毫秒物理步。物理引擎按速度更新关节摩擦，手的程序不会再接收反馈。

### Reading the trace · 怎么看执行过程

The [Python adapter](../../../docs/lab/pen/ws/bridge.py.txt) parses a digest-checked in-memory copy of the larger program. It suspends after assignments in `plan` and after each complete iteration of the two eager loops. It observes boolean masks at their original indexing sites. Even an empty slice evaluates the right-hand side. In **Calls**, `plan › expand › np.repeat` therefore appears on iterations that write no selected action. The smaller program runs untouched in one stop. Python call monitoring observes `range` once, `int` 48 times and `ord` 1,056 times. **Original** marks the 22 characters supplying the current row. The harness separately executes both plain Python files and checks that the complete target arrays equal the instrumented output byte for byte.

After planning, **Step line** stops on row selection, actuator writes, individual physics steps and separate measurements. **Original** highlights a running Python statement in orange. Green marks the data row supplying the already computed target during simulation. It has no execution cursor inside the policy then. The pose label and decoded row are derived for inspection. Only Python's returned targets drive the actuators. **Explain** lets you select any joint, inspect actual angles, open all keyframes and durations, check the 36 × 5 offset coefficients and examine the full checker source.

适配器在校验过的内存副本上插入停点。两处循环每完成一次迭代停一次。即使布尔掩码没有选中任何行，Python 也会先计算右侧表达式，所以「调用」中仍可看到 `expand` 和 `np.repeat`。单行 365 B 程序直接执行，在 Python 中记录 48 次 `int` 和 1,056 次 `ord` 调用，随后在原文上标出当前拍的 22 个字符。另用不插入停点的 Python 原文逐局核对完整动作。原文中的橙色表示当时正在执行的语句，绿色指向已生成动作的数值来源。执行动作时控制器已经算完。「讲解」可逐关节对照目标角与实测值、关键手势、时长和 36 组偏移系数。

### Original test and endpoint audit · 原判与端点检查

The [original evaluator](https://github.com/Trinkle23897/beating-neural-nets/blob/0a8b3111993b4d71584fcee4a73641dab42c0d54/unitree/eval.py#L56-L109) sums the z components of cross products between consecutive unit shaft directions, takes the absolute value and divides by 2π. Reversals cancel. The first floor hit stops credit, while integration continues. A stable trial needs hand contact, no floor hit and at least 10 effective turns.

The released [motion_oracle.py](../../../docs/lab/pen/ws/motion_oracle.py.txt) runs in Python after a formal pass. It consumes 12,001 poses from that same simulation. The signed horizontal sweep starts after one second. A projection below 0.70 or a consecutive-axis dot product at most 0.96 breaks a valid interval. Within each interval the checker looks for non-overlapping full turns and measures both endpoints 115 mm from the center. Opposite directions must give a dot product below −0.48 and return above 0.48. Endcap excursion must exceed 135 mm, span 86 mm and directness 0.57. The published joint criterion also needs at least ten accepted crossings, at least one net turn in the final five seconds, at least 0.55 signed turn in the overall direction in each five-second window after the first, and absolute net sweep above 63% of travel.

The small bars show absolute net sweep in each five-second window. The display adds the signed angle between adjacent valid axes. A completed motion audit supplies the final window values. The five top views in **Explain** use measured positions at the actual quadrant crossings. A formal failure skips the additional check. Geometry only approximates the intended behavior.

原判把相邻单位笔轴叉积的竖直分量带符号累加，最终取绝对值除以 2π。反向转动会抵消。通过要求接触到手、全程不触地、无异常并达到十个有效圈。触地即停止累计，物理仿真继续运行。

原判通过后，原版 Python 检查器使用这次仿真的 12,001 个实际位姿。第一秒后开始检查水平扫角。水平投影小于 0.70 或相邻笔轴点积不超过 0.96 时切断区间。每个完整绕转都要检验两端交换和复位、端点行程、跨度以及方向性。通过还需要至少十个合格整圈、末五秒净转至少一圈、除首段外每个五秒区间沿总体方向至少转 0.55 圈，且净转量绝对值超过总行程的 63%。柱条显示分段净转量的绝对值，讲解里的五幅俯视图取自实际过点。几何规则是对动作质量的近似判断。

## Repeating the checks · 复核步骤

Use a separate copy of the [frozen release](https://github.com/woosukji/hl-pen-spin-reproduction/tree/2095b8177ff00eb85df38405d7b30a46fb469317). Its `fetch_upstream.py` downloads the original challenge files and checks their digests. Use Python 3.12 with NumPy 2.2.6 and MuJoCo 3.15.0, Node 22 or newer, Playwright and Chrome or an equivalent Chromium executable. The extra solver comparison uses a local C compiler. Run from the gallery root. Keep the output directory outside `docs`. The test server binds to localhost on an ephemeral port and accepts no remote resources. The checked 365 B source comes from your separate copy during these tests.

```sh
release=/path/to/hl-pen-spin-reproduction
work=$(mktemp -d)
tools=tools/pen/ws
base="$release/upstream/365b.py"
export CHROME=/path/to/chrome
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python "$release/fetch_upstream.py"
nice -n12 python "$tools/draws.py" "$release" "$work"
cmp "$work/draws.bin" docs/lab/pen/ws/draws.bin
cmp "$work/picker.js" docs/lab/pen/ws/picker.js
nice -n12 python "$tools/native.py" "$release" "$work/native.jsonl"
python "$tools/scorecard.py" "$work/native.jsonl" "$work/native.json"
cmp "$work/native.json" docs/lab/pen/ws/native.json
nice -n12 python "$tools/portable.py" "$release" "$work/native.jsonl" > "$work/portable.json"
nice -n12 node "$tools/browser.mjs" "$base" "$work/chrome.jsonl"
nice -n12 python "$tools/compare.py" "$release" "$work/native.jsonl" "$work/chrome.jsonl" "$work"
PYTHON=python nice -n12 node "$tools/trace.mjs" "$release" "$work/results.json" > "$work/trace.json"
nice -n12 node "$tools/integrity.mjs" "$base" > "$work/integrity.json"
nice -n12 node "$tools/worker.mjs" "$base" > "$work/worker.json"
nice -n12 node "$tools/screen.mjs" "$base" "$work/screens" > "$work/screen.json"
```

Regenerating the native scorecard byte for byte requires an equivalent math library and platform. Keep a different result as a measured variation on that machine. For quick checks pass `--seeds 11937687497 11937686791` to [native.py](native.py) and [portable.py](portable.py), append `11937687497,11937686791` to [browser.mjs](browser.mjs), use `--partial` with [compare.py](compare.py), and replace the `results.json` argument to [trace.mjs](trace.mjs) with the two comma-separated seeds. Skip the full scorecard generation for a subset. The native script supports `--resume`. The browser script resumes a partial file automatically. Always start a new file after changing code or physics.

On a machine where the default solver selected hardware fused multiply-add, exercise the alternative software path on a subset.

```sh
subset=11937687497,11937686784,11937686786,11937686802,11937686877,11937686791,11937686887,11937686828,11937687807,11937686905,11937687496
PW_SCALAR=1 nice -n12 node "$tools/browser.mjs" "$base" "$work/software.jsonl" "$subset"
python "$tools/fallback.py" "$work/chrome.jsonl" "$work/software.jsonl" > "$work/fallback.json"
```

另取固定提交的原作，单独下载并校验三份上游输入。以上命令依次重建开局、运行原生程序、复查原版双次仿真、逐行驱动浏览器、汇总两端差异并验证工作线程与界面。切换程序版本或引擎后请使用新的结果文件。

## Files and terms · 文件与授权

* [policy.py.txt](../../../docs/lab/pen/ws/policy.py.txt) and [motion_oracle.py.txt](../../../docs/lab/pen/ws/motion_oracle.py.txt) are unmodified UTF-8 source files from woosukji’s [MIT release](../../../docs/lab/pen/ws/LICENSE). Full controller SHA-256 `b1965ecdcb91fd657cf999106c58034770358d9d548a93424d4c849f4e260c2d`. [THIRD_PARTY.md](../../../docs/lab/pen/ws/THIRD_PARTY.md) describes the grant's limits. The shared scene has its [existing notices](../../../docs/lab/pen/LICENSE.txt), plus the release’s matching BSD notices for [the hand](../../../docs/lab/pen/ws/notices/robot.txt) and [the project](../../../docs/lab/pen/ws/notices/pen-spin.txt).
* The 365 B controller and the original challenge evaluator retain their upstream terms. The page loads the 365 B program for that option only, from the pinned source or the local archive, and checks `03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b` before execution. It needs upstream access or a digest-matching local copy at `docs/media/sources/365b.py.txt` served on localhost. The gallery uses its existing JavaScript evaluator and shared solver for the scored run.
* The 30,019 and 365 byte counts refer to the respective program files. The model, solver, measurement and scoring code, secondary checker, gallery interface and inspection probes are outside both counts.

MIT 授权覆盖作者自己的策略和几何检查程序。Unitree 场景保留原有 BSD 声明。365 字节程序仅在选择该选项时单独获取并校验，公开包不附带此程序或翁家翌的评测器源码。两种字节数只计算各自的策略文件，均不包含模型、求解器、读数和判定逻辑、工作台或追踪工具。
