# Dex5-S pen spin · matched releases / 同一开局的转笔对照

[Eight or seven poses](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven&seed=1034312#pen) · [An extra hour](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven-hour&seed=1034200#pen) · [Noesis and Python](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis&seed=10075554#pen) · [中文](#中文) · [Run the checks](#reproduce)

## What changes in the hand?

On release **1034312**, choose **To switch**. At 10.100 s both versions have reached the same hand and pen configuration. Advance one step to see the first 5 ms of physics under the new target. With eight poses the fingers move to P8. With seven they hold P7 for another 120 ms. [Conan’s one-minute experiment](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/evidence/seven.csv) recorded a floor hit at 10.445 s with eight poses. Keeping P7 carried the pen through 60 s. Select **Try 8** and run the same release again.

The underlying program is Jiayi Weng’s [365-byte Python policy](https://github.com/Trinkle23897/beating-neural-nets/blob/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree/365b.py). It takes one noisy six-number reading at release. It returns 48 consecutive rows of 22 joint targets and repeats those rows without further observation. A row lasts 20 ms, a pose lasts six rows and one cycle takes 0.96 s. **Seven** replaces one pose with its predecessor, keeping the period and all 48 rows. The display uses P1–P8 for source indices 0–7.

| Schedule | Source operation | Published / 128 | Mac / 128 | Chrome / 128 |
| --- | --- | ---: | ---: | ---: |
| Eight poses | Keep all rows | 109 | 110 | 110 |
| Seven from release | P8 → P7 | 106 | 106 | 106 |
| Seven after catch | P8 → P7 at first P8 from 10 s | 112 | 112 | 112 |
| Control | P3 → P2 at first P3 from 10 s | 0 | 0 | 0 |

All 128 releases, seeds 1034200–1034327, count in every row. The totals include early failures. For the P3 → P2 control, [16 of 128 pens](seven.csv) had already reached the floor by the switch on all three platforms. At 1034312 the first altered P3 command would arrive at 10.460 s, 15 ms after the floor hit. The native rerun invokes [seven.run](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/seven.py) and [catch_check.score](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/catch_check.py) directly. The published eight-pose trial [1034281](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven-base&seed=1034281#pen) fell at 49.375 s on Linux. It lasted to 60 s in the arm64 Mac rerun. Chrome agreed with the Mac on all 512 pass decisions, first floor-hit samples and last-ten-second decisions. The biggest one-minute score difference was 0.05331 turns or less. The largest sampled center difference before either run hit the floor was 18.26 mm or less. Both engines continue to 60 s after an early fall, so later unscored positions can diverge much further. For the effect of changing P8 before the catch, compare [1034242](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven-early&seed=1034242#pen) with [1034218](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven-early&seed=1034218#pen).

On both local engines, the eight-pose and late-replacement variants had **identical pen-pose hashes before the intervention on all 128 releases**. Across engines, only 79 of the 128 prefix hashes matched exactly. A release with an identical controller can have slightly different contacts on two machines. The inspection panel computes each new prefix hash directly from center coordinates and quaternions, including the sample at the cutoff before writing the replacement.

The original [phase lookup](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/phase48.py#L21-L34) generates 48 rotations from a fixed calibration vector. The measured eye is read once. Its 48 × 22 output is hashed to find the matching phase `k`. A late replacement starts at tick `500 + (6*p - k - 500) % 48` with zero-based pose `p`. The unmodified [one-minute baseline](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/dynamics.py#L27-L47) splits at the first complete pose from 10 s and verifies that the rotation leaves every command unchanged. Its comparison button still stops at the same P8 boundary as the late replacement.

### Does it keep spinning?

The [catch check](prefix.csv) looks only at motion **before** the P8 switch. It requires no floor hit and at least two effective net turns in both the first and the last five seconds of that prefix. In the [published records](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/evidence/catch_check.csv) 113 pens reached that time off the floor. One, [1034228](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven&seed=1034228#pen), was too slow. Of the 112 qualifying pairs, the [published hour records](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/evidence/hour78.csv) show **82** active with eight poses and **54** with seven. Both succeeded on 41, only eight on 41, only seven on 13 and neither on 17.

The [hour test](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/hour_compare.py#L29-L97) starts both continuations at the same P8 boundary. A floor hit in the first minute limits simulation to 60 s. Otherwise MuJoCo integrates the whole additional 3,600 s even after a later fall. A holding pose alone cannot pass. The pen must avoid the floor and complete at least one absolute net turn in **each** of 360 consecutive ten-second intervals. Another column measures activity at 3,600 s from release, roughly ten seconds earlier.

The site can run any of the 128 pairs. The local [hour checks](hour.csv) cover **seven selected pairs** spanning early falls, slow motion, opposite published outcomes and a platform difference. Among those seven, eight poses passed **2 / 4 / 4** and seven passed **3 / 4 / 3** in the original, native Mac and Chrome runs respectively. Mac and Chrome produced the same control arrays in all 14 runs. Their hour verdicts differed on the seven-pose runs at **1034202, 1034241 and 1034242**. They are diagnostic cases. Use the original 128-pair evidence to estimate frequency. Both [1034200](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven-hour&seed=1034200#pen) and [1034202](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven-hour-base&seed=1034202#pen) passed the published minute in both modes. The published extra hour kept spinning only with seven in the first case and only with eight in the second.

One release shows why a pass flag alone misses a real difference. On [1034312 with seven poses](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven-hour&seed=1034312#pen), all three one-minute runs pass and all three hour tests fail. The pen first hit the floor at **350.775 s** in the original Linux record, **1,374.180 s** in the native Mac test and **2,059.845 s** in Chrome. The control timing and target rows remained fixed across the local runs. The tests do not isolate a single numerical cause for the drift.

## When two versions of a phase formula pick different commands

[Noesis](https://github.com/nightwhite/noesis/tree/691b2eed4d5553798826ca21edefc5e112f3462a) supplies two compact encodings of the 365 B policies, for [16 mm](https://github.com/nightwhite/noesis/blob/691b2eed4d5553798826ca21edefc5e112f3462a/examples/dex_pen_spin.noe) and [17.6 mm](https://github.com/nightwhite/noesis/blob/691b2eed4d5553798826ca21edefc5e112f3462a/examples/dex_pen_spin_thick.noe). This is a programming-language comparison. The source and binary sizes exclude the interpreter, Python, physics and scenery. Both versions parse as follows.

| File | Canonical text | Binary round trip | Weight bytes | Logic tokens |
| ---: | ---: | ---: | ---: | ---: |
| 324 B | 323 B | 227 B | 176 | 27 |

Each Base85 payload decodes to eight rows of 22 bytes. Subtract 127 and multiply by 0.014 to get radians. Every target equals its corresponding Python character decoded as `((ord(c) + 26) % 226 - 127) * .014`. The 17.6 mm grip changes 62 bytes. Switching diameter also switches to the matching grip. To isolate the grip with a fixed wide pen, use the [separate grip test](../README.md#changing-the-grip).

The [four upstream Rust tests](https://github.com/nightwhite/noesis/blob/691b2eed4d5553798826ca21edefc5e112f3462a/tests/pen_spin_parity.rs) include a 256-input comparison with a Rust reference. The test allows at most two mismatching ticks among 12,288 generated ticks, using a per-tick maximum angle difference below 10⁻¹² radians for a match. The [physical tests here](noesis.csv) are independent. They use the original CPU drop routine, palm transform, noise and MuJoCo model. Two disjoint sets of 128 and 1,024 releases use seeds 845230–845357 and 1845230–1846253. Both programs receive the same six values in each run. We compare all 1,056 returned angles before stepping the chosen controller.

| Diameter and matching grip | Set | Equal 48-row command arrays | Native VM passes | Chrome VM passes |
| --- | ---: | ---: | ---: | ---: |
| 16 mm | 128 | 128 | 111 | 111 |
| 16 mm | 1,024 | 1,024 | 895 | 895 |
| 17.6 mm | 128 | 128 | 118 | 118 |
| 17.6 mm | 1,024 | 1,024 | 897 | 897 |

With the regular pen, the VM passed the same **1,006 of 1,152** releases on Mac and in Chrome. With the wide pen and adjusted grip, it passed **1,015** on Mac and **1,015** in Chrome. The cross-platform verdicts changed at [1845266](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis-wide&seed=1845266#pen) and [1845536](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis-wide&seed=1845536#pen).

On each engine both pens passed on **965** releases. Only the regular pen passed on **41**, only the wide pen on **50**, and neither passed on **96**. See [845239](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis&seed=845239#pen) and [845298](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis-wide&seed=845298#pen) for opposite outcomes. The first floor-hit sample differed in 2 runs. Across the 2,304 paired runs the largest score difference between engines was about 7.52055 turns.

The 48-row program comparison covers every release and both diameters on each engine. To check physical execution separately, we ran fresh releases with **Python driving the hand** in 2,304 native cases and 776 Chrome cases, excluding the extra timing example below. Within each engine all those reruns exactly matched the VM’s recorded pen poses, floor hit, pass and score. The Chrome repeats cover the 128-release set, a systematic sample of the second set and selected numerical boundary cases, including every verdict change above. The last columns in [noesis.csv](noesis.csv) distinguish the physical repeats. The linked browser can run either controller on any listed release.

The [earlier 365 B checks](prior.json) cover all 1,152 regular releases and 128 with the adjusted wide grip. The observed start, verdict and score to two decimal places matched every corresponding VM run on each platform. The browser’s first floor-hit sample or timeout also matched those records.

**Same commands, different contacts.** At [1845266 with the wide pen](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis-wide&seed=1845266#pen), all programs picked tick 40. Mac and Chrome used byte-identical commands. The Mac run hit the floor at **47.515 s** after **24.1960** turns. Chrome held on for **30.7287** turns and passed. On [1845536](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis-wide&seed=1845536#pen) the verdicts reversed. Both started at tick 31. Mac finished with 30.7678 turns and Chrome reached 23.2473 before the floor hit at **45.340 s**.

A [step-by-step check](contact.json) covers all 12,001 pen poses on both releases. On 1845266 the first unequal center or quaternion component appeared at step **2421** (12.105 s). The center separation at 30 s was about 0.56 nanometers. It first reached 1 mm at **34.620 s**. At 1845536 the six sensor values were exactly equal across engines. The first pose difference came at **6.825 s** and the first 1 mm gap at **28.770 s**. Within each browser build, Python and Noesis returned identical hashes for the complete trajectories. The portable Wasm build gave the same trajectory hash as the browser’s fused build. The tests locate the divergence after control selection. They do not establish a unique numerical cause.

Release [1845270](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis&seed=1845270#pen) produced the largest phase gap in the native comparison, **1.71005 × 10⁻⁶ ticks**. The [synthetic test](https://github.com/nightwhite/noesis/blob/691b2eed4d5553798826ca21edefc5e112f3462a/tests/pen_spin_parity.rs#L76-L124) uses pitches within ±10° and describes a gap below 7 × 10⁻⁷ ticks in a comment. Its horizontal vector has length at least cos(10°) ≈ 0.9848. Here the original palm transform and noise give a length of **0.9401**. Both programs still pick tick 5 here.

Writing the horizontal projection as `r exp(iθ)` shows the difference. Python takes the imaginary part `r**ε × sin(εθ)` for `ε = 10⁻⁶`. Noesis uses the angle directly. The resulting phases can lie on opposite sides of an integer. In Python the offset uses `-15278875 * ((u + 1j*v)**1e-6).imag`. Noesis uses `-15.278875 * atan2(v,u)`. Both include the height term `-139.94*z + 18.299`. The row for tick `i` is `floor(((offset+i) mod 48)/6)`.

**Extra release [10075554](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=noesis&seed=10075554#pen)** comes from a [search for near-integer timings](frontier.py) on the original drop generator. No motion or score enters the search. For this [measured input](frontier.json), Python gives **32.9999999571** and Noesis gives **33.0000004007**. They disagree at ticks 3, 9, 15, 21, 27, 33, 39 and 45. The maximum target change on the 16 mm hand is 1.288 rad. Choose **To change**, inspect P6 and P7 in **Explain**, then switch to **365 B** on the same seed. The maximum change is 1.302 rad with the wide grip. All four combinations passed on both local engines. In Chrome, Python and Noesis scored 30.7770 and 30.7847 effective turns with the regular pen and 30.7408 and 30.7649 with the wide pen. This hand-picked timing boundary is excluded from all 1,152-release counts.

## How the trace relates to the hand

- **Source** shows the digest-checked original with file and line. While a command runs the colored characters or Base85 groups indicate the origin of its joint targets. A Base85 group covers four bytes, so it can span two poses. The policy is evaluated before motion. The color indicates data use during integration. Under **SHA-256**, compare the returned matrices and, where available, the pen-pose samples up to and including the common P8 boundary.
- **Trace and calls** advance after each instrumented operation. The Pyodide bridge executes the 365-byte lambda directly. It extracts Conan’s original functions or scheduling blocks and adds yields after the relevant statements. Call counts include the executed readouts, such as `np.flatnonzero` to display the chosen ticks. The [bridge](../../../docs/lab/pen/paired/bridge.py.txt) lists every readout. The hour adapter omits an assertion against a prior results file. At 60 s it uses this run’s observed floor event to decide whether to continue. The original CPU check receives the independently remeasured minute as required by its assertions.
- **Noesis** uses five pinned Rust modules. Entry and return probes record selected calls and each row lookup. A copy of `eval_traced` suspends after binding `r6` and resumes with its real registers, fuel and lookup counters. The unmodified evaluation path checks the returned matrix in every automated browser test. A separate width test replaces a matrix on a temporary copy only.
- **Explain** links target rows and actual joints, with an optional read-only slider. A second Python evaluation of the exact offset subexpression exposes the fractional phase. It cannot supply commands. Only the evaluator sees the release seed, true pose and contact.
- **Physics** refreshes joint friction and calls MuJoCo 3.15.0 four times per command. The hand pose advances every 5 ms. The next trace stop measures contact, the lowest cylinder point and rotation. The original [evaluator](https://github.com/Trinkle23897/beating-neural-nets/blob/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree/eval.py) adds the signed horizontal cross products of consecutive shaft directions up to the last sample preceding the first floor hit. Its score is the absolute sum divided by 2π. A one-minute pass needs hand contact, no floor hit, at least ten effective turns and no solver warning. The last-ten-second maintenance check is reported separately.
- **Results** are measured from the current simulation. After completion the interface can load a separate table of reference scores. Blank cells or a dash indicate missing independent checks. The worker receives only source, model and initialization data. No future pose, action sequence or result table feeds the policy.

## 中文

### 接笔时和接住之后，手势的作用会变吗？

在 [1034312](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=seven&seed=1034312#pen) 点击「到切换点」。第 10.100 秒之前，两组控制指令和同一台机器上的笔姿样本都相同。接下来，八姿按原计划进入 P8，七姿把 P7 多保持 120 毫秒。点一次单步就能看新命令下第一个 5 毫秒物理步，再点一次可看对应的接触与计分。原作中八姿在第 10.445 秒触地，七姿通过了一分钟。

原作从 0 编号，页面把下标 7 称为 P8。替换保留 48 拍、每拍 20 毫秒、总长 0.96 秒的周期。首先用固定测试向量标定同一组手势的 48 个循环移位。真正的开局只观测一次。给 365 字节程序传入这次读数，再按原作对它返回的 48 × 22 个角度做摘要匹配，找到起拍。十秒后换姿会等到该手势下一次完整起点。

上表的每行都算入 1034200–1034327 全部 128 个开局。P3 换成 P2 的负对照中，[三端都有 16 局](seven.csv)在切换时已触地。比如 1034312 到第 10.460 秒才轮到第一次替换 P3，笔在 15 毫秒前已经落地。八姿、一开始就替换 P8、接笔后替换 P8、接笔后把 P3 换成 P2，作者分别通过 109、106、112、0 局。八姿在 [1034281](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=seven-base&seed=1034281#pen) 的 Linux 原记录为 49.375 秒触地，Mac 原生复测撑过了 60 秒。Chrome 和 Mac 的 512 个原判、首次触地样点及末十秒判定逐项一致。有效净圈数最大相差不到 0.05331 圈，两端中较早触地之前的笔心抽样位置最大相差不到 18.26 毫米。两端都会在掉笔后继续模拟到 60 秒，此后的笔姿不再计分，仍可相差很大。对比 [1034242](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=seven-early&seed=1034242#pen) 与 [1034218](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=seven-early&seed=1034218#pen) 可见，提前替换既可能丢掉原本能接住的开局，也可能救回一次失败。

在同一台引擎内，八姿和后换版共用的前段笔姿摘要，Mac 与 Chrome 各自都达到 128 对完全一致。跨引擎比较，则有 79 对字节完全一致。面对相同的控制目标，两端接触过程仍可能不同。

再看独立的持续性要求。原作中，公共切换点前未触地的有 113 局。前段的首五秒和末五秒各至少转两圈后，还剩 112 局。以此为分母，切换后的一小时内每个十秒窗口都至少有一圈净转量且全程未触地，八姿通过 82 局，七姿通过 54 局。其中共同通过 41 局，仅八姿通过 41 局，仅七姿通过 13 局，共同失败 17 局。这个检查不能从一分钟的总圈数推断。

[1034200](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=seven-hour&seed=1034200#pen) 和 [1034202](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=seven-hour-base&seed=1034202#pen) 在原作的一分钟都双双通过。再加一小时，前者只有七姿通过，后者只有八姿通过。网页支持全部 128 对。若首分钟已触地，按原作到 60 秒结束。否则从公共切换点起完整模拟 3,600 秒，即使后来掉笔仍计算到规定时间。独立[长时复测](hour.csv)只选了七对来观察掉笔时机、慢转和跨平台差异。在这七对中，按原作、Mac、Chrome 的顺序，八姿各过 **2、4、4** 局，七姿各过 **3、4、3** 局。两次本地复测的 14 份完整控制数组逐项相同。七姿在 **1034202、1034241、1034242** 的追加一小时判定跨端有差异。 这些特选开局不用于估计总体成功率。

[1034312 的七姿版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=seven-hour&seed=1034312#pen) 是一个判定相同、运动过程却明显不同的例子。Linux 原作、Mac 原生和 Chrome 三次都通过了一分钟，也都未撑满额外一小时。三端首次触地依次为 **350.775 秒、1,374.180 秒、2,059.845 秒**。本机两端的控制目标和时序完全一致，现有检查未定位数值漂移的单一原因。

### 1,152 组都一致，能否推断所有起拍一致？

Noesis 分别编码普通笔和粗笔的 365 字节策略，属于程序表示的对照案例。两份 ASCII 源文件各 324 字节，规范化后各 323 字节，实测序列化二进制各 227 字节，均不计入解释器、Python、模型和物理引擎。每份程序的 Base85 数据包含 176 个权重字节。每行 22 个字节，减 127，再乘 0.014 得关节目标弧度，和对应 Python 程序的 176 个目标逐个相等。更换笔径也切换配套的抓握参数，两张表有 62 个字节不同。

原仓库 Rust 测试之一构造了 256 组输入，同 Rust 参考函数对比。这里另外运行 CPU 和浏览器 MuJoCo，用 128 组和 1,024 组互不重叠的真实模拟开局，两个笔径各跑一遍。每次观测只取一次，两个程序各算 48 × 22 个目标，只有选中程序驱动手。两个程序每局的目标都相同。普通笔 Mac 与 Chrome 都是同样的 1,006 局通过。粗笔 Mac 通过 1,015 局，Chrome 通过 1,015 局，跨端判定不同的种子为 1845266、1845536。按两种笔共同通过、仅普通笔通过、仅粗笔通过、都没通过的顺序，两端分别都是 965、41、50、96 局。其中 2 局的首次触地样点不同。有效净圈数跨端最大差约 7.52055 圈。另用 Python 单独驱动物理，Mac 复跑 2,304 局，Chrome 复跑 776 局，按同一引擎对比的姿态抽样、首次触地、判定和得分都和 Noesis 一致。以上都不含下文边界例。 切换到 [845239](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=noesis&seed=845239#pen) 或 [845298](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=noesis-wide&seed=845298#pen)，可以看普通笔与配套粗笔的不同掉落时机。想固定粗笔只对照抓握参数，请看[原握持实验](../README.md#changing-the-grip)。

此前的 [365 B 逐局记录](prior.json)包含普通笔 1,152 局和粗笔配套握法 128 局。按同平台同场景比较，起拍、判定和保留两位小数的得分都与本次 Noesis 结果相符。浏览器首次触地或到达时限的时刻也吻合。

**同一批指令，接触过程仍可能不同。** 在 [1845266 的 17.6 毫米试验](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=noesis-wide&seed=1845266#pen) 中，各程序都选中第 40 拍，控制数组逐字节相同。Mac 原生得到 24.1960 圈，在 **47.515 秒**触地。Chrome 得到 30.7287 圈，通过了一分钟。[1845536](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=noesis-wide&seed=1845536#pen) 正好相反。两端都从第 31 拍开始，Mac 以 30.7678 圈通过，Chrome 转了 23.2473 圈，在 **45.340 秒**触地。

[逐步复测](contact.json)包括释放时刻，两次开局各检查 12,001 个笔姿。1845266 的中心位置或四元数分量的首次差异出现在第 2421 步（12.105 秒）。第 30 秒笔心相距约 0.56 纳米，首次相距至少 1 毫米在 **34.620 秒**。1845536 的六个初始读数跨端逐项相同，笔姿首次出现差异在 **6.825 秒**，笔心距离首次达到 1 毫米在 **28.770 秒**。浏览器内每个引擎版本各自用 Python 和 Noesis 驱动时，完整笔姿摘要都相同。浏览器中，便携版与融合乘加版的轨迹摘要也相同。可确定差异出现在选好控制指令之后，现有试验没有定位到单一的数值原因。

[1845270](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=noesis&seed=1845270#pen) 在 Mac 原生的 1,152 组开局里相位差最大，约为 1.71005 × 10⁻⁶ 拍，超过作者合成输入测试中注释估计的差值。合成测试中的仰角在 ±10° 内，水平向量长度至少约 0.9848。这里经过掌坐标系变换和噪声后，长度为 0.9401。两个程序在这里仍都选择第 5 拍。

若把水平投影写成 `r exp(iθ)`，Python 取复数幂的虚部 `r**ε × sin(εθ)`，其中 `ε = 10⁻⁶`。Noesis 用 atan2 直接取水平角。两种相位算式很接近，却可能刚好落在同一整数两侧。我们从另一段种子中，只比较开局读数和两份输出，筛到 [10075554](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=noesis&seed=10075554#pen)。此时 Python 得 32.9999999571，Noesis 得 33.0000004007。第 3、9、15、21、27、33、39、45 拍不同，16 毫米时最大关节目标差 1.288 弧度。点「到差异拍」，在「讲解」看 P6 与 P7 的对应关节，再切回 365 B 在同一开局重算。粗笔配套握法时最大变化 1.302 弧度。两次本地复测的四种组合都过了一分钟。Chrome 中普通笔的 Python 与 Noesis 分别转了 30.7770 和 30.7847 个有效净圈，粗笔分别为 30.7408 和 30.7649 圈。 该额外边界样本不计入 1,152 组统计。

### 如何读程序、运动与判定

原代码页可跟随实际运行的行，或选择文件固定查看。七姿与八姿的 Python 适配代码从原文件取出对应的函数或命令生成片段，在相关赋值后插入停点。调用统计包括实际执行的读数操作，例如用 `np.flatnonzero` 找出哪六拍发生了替换。进入运动后，高亮的是当前指令对应的数据字符或 Base85 分组。手势序列已在运动前求出。程序不会再读取触碰、真值或种子。可在 SHA-256 一栏核对当前输出矩阵的摘要，以及两版共用的 P8 切换点之前及该时刻的笔姿摘要。滑块只查看已返回的角度。物理引擎始终使用当前实跑的控制指令。

每个控制拍分四步。每步都按实际关节速度重新计算摩擦，调用 MuJoCo，再检查手与笔的接触、笔杆最低点和转动。计分累加相邻单位笔轴水平投影的有向叉积，最后取绝对值除以 2π。反转会相消，首次触地样点及其后都不再计分。一分钟需接触手、未触地、至少十个有效净圈且无求解器警告。另列末十秒能否至少转一圈。完成后，结果卡才读取独立的对照分数。横线表示没有单独列出的复测。模拟进程不会读取这张表。


## Reproduce

Use a fresh scratch directory. The commands assume the repository root, Python 3.12 with NumPy 2.2.6 and MuJoCo 3.15.0, Rust 1.88.0 with its host and `wasm32-unknown-unknown` standard libraries, Node 26, Playwright and a local Chrome executable. Conan’s [reference environment](https://github.com/conanmathnotes/pen-spin-lab/blob/191941b9ecc132bc718a45fd7312597b56931762/evidence/summary.json) was Linux x86-64 with Python 3.12.13. The rerun used arm64 macOS with Python 3.12.15. The browser package provides its own Python and NumPy. See [the machine-readable result](results.json) for the actual versions and fused multiply-add selection. The [gallery solver](../../mj315/README.md) checks a fused arithmetic probe before selecting its Wasm module. These are contact simulations. Floating-point differences can change the release trajectory and long-run verdict even with identical control arrays.

The [source manifest](pins.json) covers the two MIT projects, the two 365 B files, the CPU evaluator and the LFS model. The four Unitree Git blobs are identical at [the schedule test revision](https://github.com/Trinkle23897/beating-neural-nets/tree/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree) and [the gallery revision](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree). The local CPU scheduler test stages the evaluator in CRLF as expected by its own digest check. The source files in the checkouts remain intact. If a host cannot provide LFS objects, put the pinned files in the three source directories below yourself. The real `scene.npz` has 4,351,182 bytes. [Programs and licenses](../../../docs/lab/pen/paired/THIRD_PARTY.md) identify the included files.

```sh
set -eu
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export MKL_NUM_THREADS=1 RAYON_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
t=tools/pen/paired
w=$(mktemp -d)
src="$w/src"
out="$w/run"
mkdir -p "$out"
py() { nice -n 12 python3.12 "$@"; }
py "$t/fetch.py" "$src" --also-check-alternate
py "$t/build_noe.py" "$src/noesis" "$w/build"
py "$t/integrity.py" "$src" "$w/check" --rebuilt-vm "$w/build"
lib="$w/build/libpen.dylib"
if [ ! -e "$lib" ]; then lib="$w/build/libpen.so"; fi
py "$t/frontier.py" "$src/noesis" "$src/unitree" "$lib" > "$w/frontier.json"
```

The VM build runs the four Rust tests serially and builds a host library from the unchanged modules. It also makes a separate stop-enabled Wasm copy. The optional `--rebuilt-vm` argument compares its bytes with the shipped build. `integrity.py` checks the 129 additional release rows, each containing the initial center, quaternion, position offset and rotation perturbation. The other releases use the [existing initialization generator](../prepare.py). `frontier.py` first filters observations close to an integer then runs both real programs. It chooses the first disagreement after the specified starting seed, without the physics outcome.

```sh
py "$t/seven_native.py" "$src/conan" "$src/unitree" "$out"
py "$t/seven_native.py" "$src/conan" "$src/unitree" "$out" --hour \
  --seeds 1034200 1034202 1034312 1034241 1034228 1034281 1034242
native() { py "$t/noesis_native.py" "$src/noesis" "$src/unitree" "$lib" "$@"; }
native "$out/rust.jsonl" --seeds 10075554
native "$out/rust.jsonl"
native "$out/python.jsonl" --python --seeds 10075554
native "$out/python.jsonl" --python
```

`noesis_native.py` substitutes only the policy callback in the VM run. The separate `--python` runs use the regular evaluator with its original program loader. A Python monitoring callback at evaluation return collects observations, a hash of the full target array, and a few poses for numerical checks. The JSONL files can resume in the same environment. Keep separate directories for different builds. A short native check can pass `--seeds 1034312` to the one-minute test and `--seeds 845230` to the Rust test.

```sh
export CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
# If Playwright is installed outside this repository, set NODE_PATH to its node_modules.
web() { script=$1; shift; nice -n 12 node "$t/$script.mjs" "$src/unitree" "$@"; }
web worker > "$w/worker.json"
web offline > "$w/offline.json"
web screen "$w/screens" > "$w/screen.json"
web hour "$w/screens" > "$w/hour.json"
web browser "$out/chrome.jsonl" minute
web browser "$out/chrome.jsonl" hour
web browser "$out/chrome.jsonl" vm
export PYTHON=python3.12
web contact 1845266 1845536 > "$w/contact.json"
picked=$(py -c 'print(",".join(map(str,[10075554,*range(845230,845358),*range(1845230,1846254,4),1846253,1845270,1845776,1846168,*[1845266, 1845536]])))')
web browser "$out/chrome.jsonl" python "$picked"
PW_SCALAR=1 web browser "$out/portable.jsonl" minute 1034312 seven,seven-base
PW_SCALAR=1 web browser "$out/portable.jsonl" vm 10075554
py "$t/portable.py" "$out/chrome.jsonl" "$out/portable.jsonl" > "$w/portable.json"
py "$t/compare.py" "$src/conan" "$out" "$w/report" --assets "$w/table"
py "$t/prior.py" "$w/report/noesis.csv" > "$w/prior.json"
```

The browser checks start a fresh headless Chrome with a loopback server. The two local, digest-matched 365 B program files stand in for the download and all external requests are blocked. The deployed demo requests the original bytes on demand. If those hosts fail, selecting the exact file locally can still supply it to the worker. [The offline test](offline.json) first mutates a byte and checks that the program cannot run. [The worker check](worker.json) inspects the call paths, current operation, write index, joint targets, marker times, resets and checkpoints, with independent forward kinematics for the displayed model. [The UI check](screen.json) exercises the two languages, raw source, execution, call view, selector, evidence and narrow screens. The [long browser test](hour.json) runs the eight-pose schedule at [1034200](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=seven-hour-base&seed=1034200#pen) through the same controls and checks the terminal clock, measurement count, four evidence cells and reset.

### Reading the records

| File | Meaning |
| --- | --- |
| [seven.csv](seven.csv) | 128 × 4 one-minute runs. `prefixTicks` is the actual scheduler split. `targetSHA256` covers the complete returned prefix plus loop as little-endian doubles. |
| [prefix.csv](prefix.csv) | Common catch test at the P8 boundary, including hashes of the seven-value pen poses up to and including the boundary. |
| [hour.csv](hour.csv) | All 256 published hour records side by side with the subset measured locally. `active` checks every block, `at3600` is a separate activity test measured from release. |
| [noesis.csv](noesis.csv) | Both diameters for 1,152 matched releases and an extra timing example. `python` columns for physical repeats are separate from the universal pre-motion command comparison. |
| [cycles.csv](cycles.csv) | SHA-256 of the 48 × 22 little-endian doubles for each encountered start and diameter. |
| [contact.json](contact.json) | Every physics step at 1845266 and 1845536 with the 17.6 mm pen. Includes pose hashes and separation thresholds in millimeters. |
| [portable.json](portable.json) | Comparison with the portable solver on both one-minute schedules at 1034312 and both VM diameters at 10075554. |
| [prior.json](prior.json) | Comparison with the [earlier 365 B tests](../README.md), including the adjusted wide-pen table on 128 releases. |
| [results.json](results.json) | Versions, outcome differences, hash agreement, measurement errors and selected pose differences. |

`floor` is the index of the first physical sample touching the floor. Divide by 200 for seconds. Fields ending in `_s` already use seconds. `last` is the signed last-ten-second result, `turns` is an absolute effective count, `min` is the weakest post-switch ten-second interval and `after` the net magnitude for the post-switch hour. The two- and nine-decimal display fields do not drive any decision. Each outcome comes from the unrounded run. Native and Chrome pose comparisons use the center and directed shaft axis at matching samples from 1, 10, 11, 30 and 60 s. Extended runs add 600 s, 3,600 s and their final sample. The all-sample comparison includes samples after a fall. The `beforeEitherFloor` values keep only samples strictly before the first floor hit on either engine. These checks do not establish equality at every physical step.
