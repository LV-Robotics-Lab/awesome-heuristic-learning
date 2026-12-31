# CyberDex · four open-loop controllers / 四项开环手内操作

[Spin a ball](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#cyberdex) · [Turn a cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dexMove=cube#cyberdex) · [Roll a rod](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dexMove=roll#cyberdex) · [Turn a knob](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dexMove=knob#cyberdex) · [原始程序](https://github.com/CyberOrigin2077/CyberStudio/blob/aa0dafb0371ec61d8a6f270029203cae5b74cab1/CyberAgent/tools/physics/inhand.py) · [Credits and licences](../../docs/lab/cyberdex/ATTRIBUTION.md)

Each control step begins with time. Every 2 ms the program sends one target angle per joint. Three unsigned bytes specify the offset, sine weight and cosine weight of each of 21 position servos. **63 B counts the parameters for one motion.** The 8 rad/s frequency, code, joint limits, model and simulator are separate. The hand can touch or lose the object without changing the target generator.

CyberOrigin's [controller files](https://github.com/CyberOrigin2077/CyberStudio/tree/aa0dafb0371ec61d8a6f270029203cae5b74cab1/CyberAgent/tools/physics/cyberdex/inhand) credit CMA-ES on simulation scores. This is a related example of parameter search. The release establishes no iterative rewriting of the program from failed trials. We ran the four released controllers and did not rerun the search.

每隔 2 毫秒，程序根据时钟给 21 个位置伺服器发送角度目标。每个关节的偏置、正弦权重、余弦权重各占 1 字节。**每项的 63 字节只计参数**，另有共享的 8 弧度/秒频率、程序、关节范围、模型和仿真器。接触信息只用于评测与显示。伺服器内部会跟踪目标，开环程序本身不根据物体或手指状态改指令。

原始 JSON 记录的是通过仿真分数进行 CMA-ES 参数搜索。没有证据表明这一版本通过观察失败轨迹迭代改写程序，因此归为相关解法。本次运行发布的参数，没有重新搜索。

## Inspect a run / 如何观察

* Pause and step through **Live trace**. The pending targets appear before the write to `d.ctrl`. The rendered joints move after `mj_step`. **Original** shows the full source and highlights its corresponding operation. The calls describe the executing JavaScript port and WebAssembly bindings.
* Open **63 B** to inspect all raw coefficients or their decoded radians. Select a joint to see the target and simulated angle. Amber marks the selected link. Aqua marks a finger or palm involved in a measured contact. During an unfinished step the program shows the latest available measurement.
* Open **Test** for matching native Python measurements alongside the current browser run. Try [friction 0.4](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dexTrial=mu-0.4#cyberdex), [a 10° slope toward the fingertips](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dexTrial=tilt-10-fingertips#cyberdex) or [a 3 mm smaller ball radius](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dexTrial=grow--3#cyberdex). An object that leaves during the one-second settling period registers a loss at 0 s without a command.

暂停后逐行执行，先算待发目标，再写入控制量，最后由物理步推进姿态。原始代码页标出对应 Python 行，调用记录来自实际执行的 JavaScript 移植和 WebAssembly。打开“63 B”可看全部字节、解码值和实际关节角。橙色标出所选关节的连杆，青绿色标出求解器最近测得接触的手指或手掌。“测试”把当前运行与已完成的本机复测并列。若物体在一秒静置期间脱手，原作会在程序开始前记为第 0 秒丢失。

## What was compared / 实测范围

The [original measurement loop](https://github.com/CyberOrigin2077/CyberStudio/blob/aa0dafb0371ec61d8a6f270029203cae5b74cab1/CyberAgent/tools/physics/inhand.py#L235-L294) integrates angular velocity. Signed turns use world Z for the sphere, cube and knob, and the rod's own length axis for the rod. The rod accepts either sign. A run must keep the object and produce at least two turns in 20 s. More than 60 mm displacement or non-finite joint positions end a run. The cube and rod also have a 20° peak tilt limit. In the nominal check, mean maximum contact depth must be below 1.5 mm. Free objects must additionally spend less than 5% of the steps without contact.

[Native Python measurements](native.json) · [Chrome per condition](checks.json) · [Published measurements](https://github.com/CyberOrigin2077/CyberStudio/blob/aa0dafb0371ec61d8a6f270029203cae5b74cab1/CyberAgent/cyberstudio/web/assets/physics/inhand.json)

| Motion / 动作 | Published turns / 作者圈数 | Native / 本机 | Chrome / 浏览器 | Entry passes, both / 双端入选通过 | Same verdict / 判定一致 |
|---|---:|---:|---:|---:|---:|
| Ball / 球 | 13.9483 | 13.948254 | 13.892152 | 13/13 | 32/33 |
| Cube / 方块 | 3.2514 | 3.251357 | 3.248187 | 13/13 | 33/33 |
| Rod / 杆 | −22.0005 | −22.000479 | −21.854853 | 13/13 | 33/33 |
| Knob / 旋钮 | 11.0617 | 11.061718 | 11.061405 | 13/13 | 25/25 |

The native `measure()` results agreed with the reported fields at their published precision. The comparison uses the signed `turns` field, independent of any rounded display counter. The [entry definition](https://github.com/CyberOrigin2077/CyberStudio/blob/aa0dafb0371ec61d8a6f270029203cae5b74cab1/CyberAgent/tools/physics/inhand.py#L367-L392) gives 13 distinct conditions per motion. These are one nominal start at friction 1.1, ten offsets from NumPy seed 1 within ±3 mm per axis, and two additional friction coefficients of 0.9 and 1.3. A repeated 1.1 test reuses the nominal result. The additional tests vary friction, object radius or cube half-edge, servo gains, and gravity direction for free objects. Each change is applied independently.

**52/52 entry outcomes passed on both builds.** The builds agreed on 71 of 72 additional verdicts. The sole disagreement was [spin with 35 mm radius](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dexTrial=grow--3#cyberdex). Native Python lost the ball after 11.400 s and 7.6374 turns. In this Chrome run it stayed for 20 s and made 13.6140 turns. Including all stress conditions, 110 runs passed on the native build and 111 in Chrome. The figure 123/124 measures agreement between builds.

The four nominal runs matched **840,000 raw joint targets** exactly, before servo clipping. The test reads each of the 21 values on every one of 10,000 steps for each controller. Contact trajectories can diverge despite identical inputs. The largest nominal instantaneous position difference of an object centre was 8.812 mm. The largest instantaneous turn-count difference was 0.147 turns on the rod. The report retains joint, tilt, centre and count discrepancies for each run. Other hardware, builds or math libraries can change those values.

原作积分角速度。球、方块和旋钮按世界 Z 轴计有向圈数，杆按自身长轴计圈，正反方向都可通过。20 秒内应保持物体并至少转两圈。位移超过 60 毫米或关节位置出现非有限值会提前结束。方块和杆的最大倾角不得超过 20°。标准运行还要求每步最大穿透的平均值低于 1.5 毫米，自由物体无接触的时间占比低于 5%。

本机按作者精度逐项复核公开报告。每项有 13 个不同的入选条件，含摩擦系数 1.1 的标准开局、NumPy 种子 1 生成的十组各轴 ±3 毫米偏移，以及摩擦系数 0.9、1.3。重复的 1.1 复用标准结果。其余条件分别改变摩擦、半径或半边长、伺服增益以及自由物体感受到的重力方向。

两端均通过 52 个入选条件。额外 72 个条件有 71 个判定一致。唯一差异为球半径减小 3 毫米的测试。本机在 11.400 秒、7.6374 圈时脱手，Chrome 保持到 20 秒并转了 13.6140 圈。合计本机通过 110 项，Chrome 通过 111 项。123/124 表示判定一致数，不能作为成功率。

四项标准运行共 84 万个限幅前目标角逐值相同。接触轨迹依然会分叉，标准运行的物体中心瞬时距离差最大为 8.812 毫米，圈数瞬时差最大约 0.147 圈，出现在滚杆。逐项报告保留实际关节角、倾角、位置和圈数差异。不同构建和平台可能产生其他差异。

## Model boundaries / 模型边界

[rig.py](https://github.com/CyberOrigin2077/CyberStudio/blob/aa0dafb0371ec61d8a6f270029203cae5b74cab1/CyberAgent/tools/physics/rig.py) uses gravity compensation on hand links, a floating base welded to a fixed target, and assumed servo gains and force limits. Links of different fingers and outer links against the palm can collide. The knob is held by a panel bearing with 0.03 N·m dry friction. Its random offsets move the wrist in the opposite direction. No hardware trial is implied.

The [worker](../../docs/lab/cyberdex/index.js) compiles the [original XML inputs](pack.py), restores all 24 STL files, settles for 500 steps, resets velocities and runs MuJoCo 4.2.0 at 500 Hz. [program.js](../../docs/lab/cyberdex/program.js) uses the collection's existing [scalar sine and cosine](../ball/wave.c) to match the native numerical convention. It uses no fused dot product. The [scorer](../../docs/lab/cyberdex/world.js) reads contact and object velocities immediately after each physics call, following the Python order. As with other gallery tasks, an independent forward pass draws the latest integrated joint positions. Camera orbit, lighting and highlights have no physics effect. The native reference table only populates the comparison panel.

作者的手部连杆有重力补偿，浮动手腕焊接到固定目标。增益和力上限是模型假设。不同手指之间、手指外段与手掌之间可碰撞。面板轴承约束旋钮，干摩擦力矩 0.03 牛·米。旋钮测试的起始偏移反向作用于手腕。仿真结果不能等同真机验证。

浏览器还原 24 个原始 STL，编译原 XML，静置 500 步并按原作清零速度，再以 500 Hz 实际仿真。三角函数复用本站标量实现，按 NumPy 运算顺序分别乘加。评测器直接读取每次物理调用返回的测量，显示器单独按积分后的关节位置求正运动学。相机、灯光、着色和本机结果表均不参与决策或动力学。

## Reproduce locally / 本地复测

Use Python with MuJoCo 4.2.0 and NumPy, Node with Playwright, and a recent Chrome. Set `CHROME` if the executable is outside the usual macOS location. [source.json](source.json) pins the checkout bytes. [pack.py](pack.py) and [reference.mjs](reference.mjs) are optional rebuilds. [native.py](native.py) records return values of the unmodified Python rollout and uses its own step callback only to collect comparison samples. These temporary samples are supplied solely to the local test harness.

使用独立上游源码目录，以 Python 运行原程序，再用 Node 和 Playwright 调用本机 Chrome。临时逐步样本仅供测试脚本读取，不作为网页运行输入。对照环境版本见两份 JSON 报告。

```sh
# From the gallery root, with a separate CyberStudio checkout
repo=/path/to/CyberStudio
git -C "$repo" checkout aa0dafb0371ec61d8a6f270029203cae5b74cab1
out=$(mktemp -d)
python3 -B tools/cyberdex/native.py "$repo" --out "$out/native.json" --samples "$out"
# Optional asset rebuild from the pinned source
python3 -B tools/cyberdex/pack.py "$repo"
node tools/cyberdex/reference.mjs

# In a second terminal from the gallery root
python3 -m http.server 4312 --directory docs --bind 127.0.0.1

# Back in the first terminal
node tools/cyberdex/check.mjs --native "$out/native.json" --samples "$out" --out "$out/checks.json"
node tools/cyberdex/ui.mjs --screens "$out"
```

Use `--quick` for the four nominal conditions or omit `--samples` to skip stepwise native comparison. The strict sample check expects the numerical convention of the tested arm64 environment. Both browser tools accept `--url` for a different local server. The UI check exercises pause, step, run to end, reset, source selection, all 63 raw parameters and radians, several divergent or early-exit trajectories, navigation and both languages.
