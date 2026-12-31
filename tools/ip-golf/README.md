# One push changes the result · 一次推力改变判定

[Run InvertedPendulum-v5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?policy=golf&env=inverted&start=851027616#classic) · [中文版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&policy=golf&env=inverted&start=851027616#classic) · [Program][entry] · [Board result][board] · [500 starts](results.csv) · [14 trials](trials.csv)

[tantansir’s 25-byte entry][entry] computes a single dot product. Its four coefficients came from a [grid search][metadata]. On each decision it reads cart position, pole angle, cart velocity and angular velocity. The zero coefficient on position allows the cart to drift while the pole stays upright. The [official evaluator][common] casts the scalar to a one-element float32 array and clips the command to [−3, 3]. The [motor][xml] transmits 100 times its actuator force along the rail.

这份 25 字节程序用四个整数系数做一次点积。第一项小车位置的系数为零，后面三项是摆角乘三、车速和角速度。小车可以沿轨道缓慢移动。程序只读物理状态。实际执行时，评测器把输出转成 float32 并裁剪至 [−3, 3]，轨道电机的传动比为 100。

## Try the boundary · 试一次判分边界

Open **Explain** and choose a preset. Each one runs the selected start through the requested decision, then pauses with a single replacement command ready to apply. Use **Step**, **Call** or **Finish**. **Return** restores the original state. You can also enter a completed step in **Go** and choose a one-step command yourself.

在「说明」里选一个试验。浏览器会从该种子重新计算，在施加单次手动指令前停住。点「单步」推进一次决策，点「调用」逐个查看本次运行的操作，或点「跑完」。之后的每步都由原程序控制。点「返回」恢复正式运行。也可以用「前往」指定已完成的步数，再手动改变下一条指令。

| Seed / 种子 | Command replaced / 改动的决策 | Value / 指令 | Stop / 终止步 | Return / 回报 | Verdict / 判定 |
|---:|---:|---:|---:|---:|---|
| [851028023](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?policy=golf&env=inverted&start=851028023#classic) | 1 | −3 | 21 | 20 | Below 950 · 未达标 |
| 851027616 | 850 | −3 | 950 | 949 | Below 950 · 未达标 |
| 851027616 | 851 | −3 | 951 | 950 | Passed · 达标 |

In all three trials the angle crosses 0.2 radians in absolute value. The [environment][task] gives zero reward on the terminating step and one for each preceding healthy step. The board checks a total return of at least 950. Native Python and Chrome agreed on termination, return and verdict in all [14 manual trials](trials.csv). They are separate from the 500 scored starts.

这三次试验最后都倒了。摆角绝对值超过 0.2 弧度的最后一步得零分，之前每个健康步得 1 分。榜单按累计回报至少 950 分判定，所以把推力从第 850 步推迟到第 851 步会改变判定。14 组手动干预的终止步、回报和判定在原生 Python 与 Chrome 间全部相同。这些干预单独计分。

## Reproduction · 核验

The [entry commit][added] starts with `9217b6a0`. Applying the [board’s seed rule][seeds] gives `400000000 + int("9217b6a0", 16) % 1000000000 = 851027616`. These 500 starts belong to this later entry. The [original 26 main programs](../policy-golf/) and [five classic tasks](../classic-golf/) retain their own counts. The author publishes a Linux aggregate. The per-start comparisons here are between two independent local runs.

该榜单程序使用从新增提交哈希算出的连续 500 个种子，范围是 851027616 到 851028115。不计入原研究的 26 个主程序或其中五个经典控制任务。作者只提供 Linux 汇总，逐局比较针对本次原生和浏览器两次独立运行。

| System / 环境 | Passes / 达标 | Mean steps / 平均步数 | Mean return / 平均回报 |
|---|---:|---:|---:|
| [Published · Linux][board] | 500/500 | 1,000 | — |
| CPython 3.12.15 · macOS | 500/500 | 1,000 | 1,000 |
| Chrome 159.0.8154.113 · CPython 3.12.1 | 500/500 | 1,000 | 1,000 |

**Identical inputs.** In a fresh browser worker, the original program received the 500,000 arrays of four float64 values captured from the native run. Of its scalar dot products, 213,241 differed in their low bits. The maximum absolute difference was 6.94 × 10⁻¹⁸. Every float32 motor command matched.

**Independent control.** The live worker received only the seed. All resets, rewards, termination and time-limit flags matched. As each side continued on its own measurements, 268,902 commands differed, with a maximum absolute difference of 5.59 × 10⁻⁹. The largest angle difference at a decision boundary was 1.97 × 10⁻⁹ rad. Across all four state components the largest absolute difference was 8.36 × 10⁻⁹ after the first 20 ms and 8.37 × 10⁻⁹ at the end of a decision. Components have distinct units.

**相同输入。** 另启浏览器工作线程，逐一读取原生运行的 50 万个四维观测。213,241 个双精度点积存在末位差异，绝对值最大 6.94 × 10⁻¹⁸。转换后全部 50 万条 float32 指令都与原生一致。

**各自闭环。** 浏览器只收到开局种子。初态、逐步奖励、终止和时限标志全部一致。双方按各自的仿真状态继续运行，268,902 条指令有细微差异，绝对值最大为 5.59 × 10⁻⁹。决策结束时的摆角最多相差 1.97 × 10⁻⁹ 弧度。各状态分量单位不同，逐分量绝对差的最大值在前 20 毫秒后约为 8.36 × 10⁻⁹，在整步结束时约为 8.37 × 10⁻⁹。

[Summary](checks.json) · [Executed paths](profiles.json) · [Per-seed differences](results.csv)

## Execution and display · 执行与显示

- The entry bytes have SHA-256 `660c8e0e48fbc1341baf5d7a4efa1a685dceff7253e951cfe9733b379b8f62d4`, with no trailing newline. [Policy Golf][entry] and [Gymnasium 1.4.0][task] are MIT-licensed. Both notices accompany the [module](../../docs/lab/ip-golf/). The package manifest covers the original files, including the shared [Gymnasium subset](../classic-golf/) and evaluator.
- The worker uses [Pyodide 0.26.4 / NumPy 1.26.4](../../docs/lab/py312.js) and the [MuJoCo 3.3.0 compiler and engine](../mj330/). The first remote Python load requires about 25.7 MB. Gymnasium’s original `gym.make`, reset, observation, step, health test and TimeLimit run with its own XML. The [browser binding](../../docs/lab/ip-golf/mujoco.py) transfers state to the dedicated solver. It skips offscreen rendering and the optional post-step inverse dynamics diagnostics. This task has no force sensor and reads only positions and velocities. A second native MuJoCo instance followed every 20 ms tick. Its two-tick state and warm start matched the unmodified native environment on all 500,000 decisions.
- Each decision combines two RK4 integrations. The canvas uses the original capsule dimensions in side view. The dial shows milliradians. The plot retains up to 200 ticks. Signed bars explain the terms of one dot product. Its components are display values, while the actual NumPy result drives the cart.
- [The observer](../../docs/lab/ip-golf/bridge.py) keeps the original policy bytecode and adds suspension points to the evaluator after reset, policy, cast, environment update and verdict. Python monitoring captures the real call stack, product instruction and returns. **Call** inspects nested operations in each completed segment with their own state and timestamp. The 500 runs produced 5,501,500 visible events. **Step** completes one decision. **Finish** advances the simulation in bounded batches. Only operations computed during the current session are available for review.
- A trial compiles its own MuJoCo instance, recomputes the selected prefix, checks the four starting values against the chosen state and changes one input. No action sequence, position trace, score table or video is loaded by the demo.

网页用 [原版环境][task]、[模型][xml] 和 [MuJoCo 3.3.0](../mj330/) 计算，直接执行原始 Python 策略。首次从公开 CDN 加载 Python 约需 25.7 MB。桥接层跳过离屏渲染和用于诊断的后处理逆动力学量，这个任务只读取位置和速度。原生环境另用一份独立模型逐个 20 毫秒步进，拆成两个物理步之后的状态和求解初值在全部 50 万次决策中都与原环境一致。

页面等比例绘制模型，表盘单位为毫弧度，底部曲线保留至多 200 个物理步。柱条解释一次点积的四个分量，实际输出由 NumPy 计算。评测器按阶段暂停，阶段内部保留真实调用栈、原始行号和当时的状态。500 局共 5,501,500 个事件。单步、跑完和过去步骤查看共用这次运行中的事件记录。手动试验另起物理实例，先算到所选开局和步骤，四个状态量核对一致后再替换一次指令。

## Reproduce locally · 本地复现

Use a checkout of [the pinned revision][repo] in `$GOLF` and a Python 3.12 environment with [these versions](requirements.txt). From the gallery root, serve `docs/` on loopback. The browser checks reuse the [Classic test launcher](../classic-golf/context.mjs), Playwright and a fresh Chrome profile. Set `PLAYWRIGHT` to the module path if Node cannot resolve it. The native intermediate data take about 80 MB.

固定上游提交和依赖版本，从本仓库根目录执行。第一条命令核对原始文件和发布包。浏览器测试需要在另一个终端运行本地静态服务。完整闭环只把种子传给浏览器，固定输入核对使用新的工作线程。

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
export SITE=http://127.0.0.1:4338/
nice -n 12 python -IB tools/ip-golf/package.py "$GOLF"
nice -n 12 python -IB tools/ip-golf/native.py "$GOLF" /tmp/ip-reference
nice -n 12 python -IB tools/ip-golf/trial.py "$GOLF" /tmp/ip-trials.json
# Separate terminal / 另开终端
python -m http.server 4338 --bind 127.0.0.1 --directory docs
# First terminal / 在原终端继续
nice -n 12 node tools/ip-golf/compare.mjs /tmp/ip-reference /tmp/ip-results
nice -n 12 node tools/ip-golf/trial.mjs /tmp/ip-trials.json /tmp/ip-results/trials.csv
nice -n 12 python -IB tools/ip-golf/audit.py "$GOLF" --data /tmp/ip-results
nice -n 12 node tools/ip-golf/ui.mjs
# Optional live CDN check / 可选，实测公开 CDN
nice -n 12 node tools/ip-golf/cdn.mjs
```

In [results.csv](results.csv), `half` covers the first integration, `obs` covers the full decision, and `fixed` denotes the separate identical-input comparison. A `_first` value is a one-based decision number, or zero if no mismatch occurred. Counts include even one-bit differences. In [trials.csv](trials.csv) the `decision` column is one-based. Use one less than this value in **Go** to branch before that decision.

逐局表中 `half` 指前 20 毫秒，`obs` 指完整决策，`fixed` 指相同输入核对。`_first` 从 1 开始计数，0 表示没有差异。任何浮点末位变化均计入。干预表中的 `decision` 从 1 开始，在「前往」输入该值减一即可在本次决策前改变指令。

[repo]: https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311
[entry]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/entries/inverted-pendulum/tantansir.py
[metadata]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/entries/inverted-pendulum/tantansir.json
[board]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/board.json
[added]: https://github.com/tantansir/policy-golf/commit/9217b6a07981fd38bf9b90d281c0a795edcc0342
[seeds]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/board.py#L153-L155
[common]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/common.py#L103-L114
[task]: https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/mujoco/inverted_pendulum_v5.py
[xml]: https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/mujoco/assets/inverted_pendulum.xml
