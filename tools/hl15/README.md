# Di Zhang · HL-15 · paired workcell tests

[Two pushes, refined](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=559#hl15) · [Same start, baseline](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=559&actor=ref#hl15) · [Browser comparison](browser.csv) · [Published study](https://github.com/trotsky1997/embodied-hl-15/blob/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/docs/ORIGINAL-QUALITY.md)

Choose a numbered start, run either policy, then switch to the other policy. The switch resets the same layout and camera generator. The paired menu jumps to any of the 15 starts where the published verdicts differ. Try letters #77 for a sixth-joint limit, earbuds #1244 for a constrained approach or two pushes #1758 for a timeout. Run to end computes the remaining actions and physics steps. The camera inset holds the latest observation and its capture step. Tap it to inspect the actual pixels.

## Boundaries and results

Di Zhang reports 24,985 and 25,000 successes over [25,000 paired starts](https://github.com/trotsky1997/embodied-hl-15/tree/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/data/original-quality). The five workcell tasks use a different split from the [MyJEPA tab](../myjepa/README.md). The ten Meta-World tasks in the same project have a separate benchmark and scoring convention.

We ran **40 selected starts twice** on macOS, once per policy. They comprise #1, #2, #3, #2500 and #5000 in each task plus every published reference miss. This deliberately concentrates failures and cannot estimate a new success rate. The reference passed 25 of the 40. The refined program passed all 40. The generated Python programs matched all 80 published action SHA-256 digests, terminal times and verdicts with the public simulator and NumPy 2.6.0. The author's private optimized backend remains external.

| Test | Chrome 159.0.8154.113 against those local Python runs |
|---|---|
| Verdict, complete error labels, arms used, lifted objects and terminal time | 80/80 matched |
| Double-arm commands | 133,881 compared one by one, same lengths |
| Maximum absolute component difference | 6.134 × 10⁻¹² mm for position or opening, 9.016 × 10⁻¹⁴ rad for yaw |
| Checked planner returns | 166, each within 10⁻¹⁰ rad |
| Camera names and acquisition steps | 339/339 matched |
| Raw overhead frames | 122/126 byte-identical. The four differences were marker #1 and #2 for both actors. Twelve channel values differed, maximum change 4. All seven colour predicates agreed at every pixel. |
| Raw wrist frames | 175/213 byte-identical. Ninety-four channel values differed, maximum change 65. All 14,484 sampled RGB triples and all 213 decisions agreed. |

Small rendering and floating-point differences exist. The comparison checks both numeric inputs used for the vote and categorical colour masks. The action digest column in [browser.csv](browser.csv) is the **native** digest. The browser commands are compared numerically. The recorded time includes settling and denotes rollout end. This is a tabletop simulation. No hardware results are inferred.

## What runs

The five compressed files hold only resets from the pinned test sampler, in the same format as [MyJEPA](../myjepa/starts.py). The split root is `6318031787695314453156081849254190084`. Trial numbers start at one. The exact integer seed combines that root shifted left by 36, the zero-based trial shifted left by 4, twice the task index in `jepa, cube, marker, buds, push` order, and the low test bit. The export checks all 50,000 published task, seed and actor records. No commands, observations, saved trajectories or verdicts are used to control the arms. The UI uses a short separate list of contrasting trial numbers.

The shared CPU camera and MuJoCo 4.2.0 workcell simulate 2,048 × 1,152 overhead RGB and 192 × 144 wrist views. The policy receives a task instruction and requested pixels. Both letter tests give the controller the ordinary letter instruction. Six-axis inverse kinematics, servo subdivision, contact monitoring, force injection and final scoring stay in the environment. The browser runs a JavaScript implementation of [the policy](https://github.com/HaochenZhao/myjepa/blob/e95d4ab2b841a7b1eec80c48d42be0c1657407fc/rgb/policy.py) and [Di Zhang's changes](../../docs/lab/hl15/planner.js). Step line stops after an actual operation. A margin call visits 33 points on each of three path segments, without measuring the joints. The 0.002 rad threshold chooses among equivalent gripper directions. A failed wrist vote in a letter test shortens subsequent command schedules by dividing by 1.18 and rounding up, with a minimum of eight commands. The four hold commands and servo limits remain unchanged. The cube has the same motion plan under both actors.

The Original panel shows the exact [local generator](../../docs/lab/hl15/build_local_rgb_overlay.py). It transforms a user-supplied, SHA-checked external policy on the user's machine. The pinned [vision code](https://github.com/HaochenZhao/myjepa/blob/e95d4ab2b841a7b1eec80c48d42be0c1657407fc/rgb/vision.py) and policy are linked to their source. Neither upstream Python nor the generated derivative is bundled. See [Di Zhang's MIT license](../../docs/lab/hl15/LICENSE), [dependency boundaries](../../docs/lab/hl15/THIRD_PARTY.md) and [PiPER asset terms](../../docs/lab/myjepa/LICENSE-PiPER.txt).

## Recheck

Use a privately authorized [MyJEPA checkout](https://github.com/HaochenZhao/myjepa/tree/e95d4ab2b841a7b1eec80c48d42be0c1657407fc) and an [HL-15 checkout](https://github.com/trotsky1997/embodied-hl-15/tree/bfba8728e36c6d11a11ad30d0745a6d201a82c1a) at those revisions. Python needs NumPy 2.6.0, MuJoCo 4.2.0, Pillow and a C++17 compiler. The web checks use Node, playwright-core and Chrome. Start a local static server from the repository root with `python -m http.server 4313 --directory docs --bind 127.0.0.1`. Keep the temporary folder outside served files. The local comparison writes about 260 MB of private lossless check data there.

```sh
export MYJEPA=/path/to/myjepa
export HL15=/path/to/embodied-hl-15
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
out=$(mktemp -d)
nice -n 12 python -B tools/hl15/rgb.py starts "$MYJEPA" "$HL15" "$out/resets"
diff docs/lab/hl15/starts.js "$out/resets/starts.js"
nice -n 12 python -B tools/hl15/rgb.py native "$MYJEPA" "$HL15" "$out/native"
nice -n 12 node tools/hl15/check.mjs http://127.0.0.1:4313/ "$out/native" "$out/web.jsonl"
python -B tools/hl15/table.py "$out/web.jsonl" "$out/browser.csv"
nice -n 12 node tools/hl15/ui.mjs http://127.0.0.1:4313/
```

## 中文说明

切换「改进版」和「基线」会在同一起点重跑，保留同一批次的布局和相机随机数。下拉菜单汇集了作者两版判分不同的 15 个起点。字母 #77 可观察手腕第六轴的余量，耳机 #1244 可看分臂与接近角选择，双推 #1758 可看重试后的时长变化。点击相机小窗能检查策略真正读到的图像。逐行模式会在实际执行后停下，调用关系来自运行过程。

作者每项有 5,000 个起点，五项共 25,000 对，和 MyJEPA 页面原有的测试集不同。这里逐局复测每项第 1、2、3、2500、5000 号，以及全部 15 个基线失手样例，共 40 对。此样本有意偏向失败案例，不据此估计总体成功率。原版 Python 的 80 个动作摘要、终止时间和判分均对上作者记录。Chrome 的双臂指令逐条数值对照，判分、时间和错误标签一致。339 张图中 297 张逐字节相同。四张俯视图合计 12 个通道值不同，不改变任何颜色判断。38 张腕图合计 94 个通道值不同，策略实际读取的 14,484 个像素全部相同。

浏览器用 MuJoCo 4.2.0 和 JavaScript 移植实时运行。六轴逆解、伺服、接触、推移和判分在环境内完成。规划器只读取 RGB、任务名与自己的指令。原始代码页保留作者的 MIT 生成脚本，依赖的外部程序由上游提供。检查脚本在本地内存生成两版 Python 策略。这里核对的是公开仿真环境下的逐局行为，作者完整优化后端和实机表现均不在核验范围内。
