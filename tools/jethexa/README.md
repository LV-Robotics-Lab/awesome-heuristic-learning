# JetHexa HL · Offline checks / 离线复核

[JetHexa HL by haiqingma989-cell][repo] · [original policy][policy] · [Codex revision][dev] · [protocol][protocol] · [Jiayi Weng’s challenge][challenge] · [computed summary](summary.json) · [simulation results by seed](simulation.csv)

**We ran both original Python gait programs and scored the published frames. We did not run Gazebo or operate a robot.** The ten ground trials establish complete command logs. Their walking success is unscored.

**两版原始 Python 步态均已实际执行，评分取自公开的仿真帧。本次没有重跑 Gazebo，也没有操作机器人。** 十轮地面试验可核实指令流完整，真机行走成绩仍未评分。

| Recorded set / 记录集 | Pass / 通过 | Mean advance / 平均前进 cm | Slowest 100 ms / 最低速度 mm/s | Mean speed SD / 平均速度标准差 mm/s | Tripod alone / 单组三足独立支撑 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [v0 · 101–103][a] | 3/3 | 58.93 | −8.50 | 32.98 | 79.3% |
| [v1 · 101–103][b] | 3/3 | 59.21 | +33.97 | 7.99 | 63.5% |
| [v1 · 701–710][hold] | 10/10 | 59.19 | +32.73 | 7.98 | 63.6% |

## Run locally / 本地复算

Use Python 3.10 or later and Git. Run the following from the gallery repository root. Keep the upstream checkout separate. The command uses the standard library only. It prints JSON by default. Supply an output directory to write both files.

使用 Python 3.10 以上版本和 Git，在本图库项目根目录执行。请将上游仓库单独检出。脚本只依赖标准库，默认在终端输出 JSON，指定输出目录后另存 JSON 和 CSV。

```sh
git clone --no-checkout https://github.com/haiqingma989-cell/JetHexa-HL.git ../JetHexa-HL
git -C ../JetHexa-HL -c core.autocrlf=false checkout --detach 166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a
python3 -I -B tools/jethexa/check.py ../JetHexa-HL --out ../jethexa-check
diff -u tools/jethexa/summary.json ../jethexa-check/summary.json
diff -u tools/jethexa/simulation.csv ../jethexa-check/simulation.csv
```

The default path checks the release commit, reads [v0][v0] from Git, and compares the revised policy across the [edit][v1], [simulation freeze][frozen], [board release][board] and [public record][repo]. For an extracted release archive, pass `--baseline /path/to/v0/policy.py` with the unmodified earlier file. This alternative skips Git history checks. It still verifies both policy hashes, the evidence bundles and the file digests in the manifests. Keep original line endings. Both modes produced identical tables on CPython 3.12.15.

默认核实发布提交，从 Git 历史读取[首版][v0]，并比对[修改版][v1]、[仿真冻结版][frozen]、[板端版本][board]和[公开版本][repo]的策略。如果使用解压的发布归档，可另传 `--baseline /path/to/v0/policy.py` 指向首版原文件。此时跳过 Git 历史检查，仍核实两版程序、整组证据和清单文件的散列。请保留原始换行。两种方式在 CPython 3.12.15 上生成的表格一致。

## What changed / 反馈改了什么

[The author’s account][dev] attributes one change to Codex. Velocity and contact records showed a reversal during weight transfer. The revised foot path matches the backward sweep near touchdown. Both versions passed the same three development starts. Speed varied less after the edit, at the cost of more time with several feet down together. The 1,123-byte program uses a clock and analytic inverse kinematics to command 18 joints at 50 Hz. It has no learned weights or heading feedback. The development prompt was reconstructed later. The model version was not retained.

[作者记录][dev]说明 Codex 根据触地、速度反馈改了一次步态。首版在换脚时短暂倒退，修改后摆动腿在落地前匹配支撑腿的后扫速度。两个版本在相同的三个开发开局都通过，改进体现在速度更稳，代价是两组脚同时着地的时间增加。1,123 字节的程序只用时钟和解析逆运动学，以 50 Hz 输出 18 个关节目标，没有训练权重或航向反馈。开发提示是事后整理，模型具体版本未留存。

## Checks and limits / 核验边界

- The checker executes only the two SHA-256-pinned math policies. It verifies identical initial poses and joint vectors on each development pair. It matches 187,200 joint targets in the 16 [simulation recordings][sim] after settling. Frame 0 has no stored command. Frames 1–650 include 50 final repeats.
- [Scoring][score] uses the heading after settling. A pass requires at least 40 cm forward, absolute lateral error at most 8 cm, yaw change at most 10°, tilt at most 20°, base height at least 45 mm and both alternating tripods visible in at least nine of the ten middle cycles. [Velocity statistics][review] use 100 consecutive, non-overlapping 100 ms bins per trial, sampled at 50 Hz. The table shows the smallest bin mean across the group and the mean of the per-trial population standard deviations. The two development geometry digests reproduce with CRLF and the holdout digest with LF for the same SDF text.
- The [ten board logs][records] match the [frozen release][manifest]. Each has 601 commanded frames, 50 hold entries with no new targets and a completion event. All 108,180 logged joint targets match the policy. Maximum scheduling delay was 1.16 ms and the largest final readout error was eight servo ticks. This verifies logged commands and endpoint readings. The ten trials lack continuous video and external position measurements. The IMU cannot resolve the protocol on its own. [Earlier pilot trials][pilot] and later filming are separate.
- The checker compares [published records][verify] offline. It cannot attest to authorship, physical placement, packet delivery, continuous joint tracking or independent task completion. No upstream code, media or raw hardware logs are included here.

- 核对脚本只执行两版经 SHA-256 锁定的纯数学程序，逐对检查开发组初始位姿和关节向量。稳定后第 0 帧无指令记录，第 1–650 帧包含末尾重复保持的 50 帧。[16 份仿真记录][sim]中 187,200 个关节目标全部相符。
- [判定][score]沿稳定后的初始朝向测量。净前进至少 40 厘米，绝对横偏不超过 8 厘米，偏航变化不超过 10°，倾角不超过 20°，机体高度至少 45 毫米，中间十周期至少九个可见两组三足各自独立支撑。[速度统计][review]使用每轮中间十周期的 100 个无重叠窗口，每窗 100 毫秒、5 个样本。表中分别取全组最低窗口均值和各轮总体标准差的均值。相同的 SDF 文本使用 CRLF 换行可复得两版开发记录的几何散列，使用 LF 可复得留出记录的散列。
- [十份板端日志][records]与[冻结清单][manifest]相符，每轮 601 帧运动指令、50 帧无新增目标的保持记录，并有完成事件。108,180 个关节目标全部一致，最大调度延迟 1.16 毫秒，末姿读数最大偏差 8 格。原十轮缺少连续录像和外部位姿测量，单凭 IMU 无法按规则评分。[早期试动][pilot]和后来的补拍另计。
- 本工具离线核对[公开记录][verify]。它无法独立证明作者身份、现场摆放、总线传输、持续跟踪或无人干预完成任务。此处只附核对脚本和统计结果，原始代码、影像及硬件日志由作者托管。

[repo]: https://github.com/haiqingma989-cell/JetHexa-HL/tree/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a
[policy]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/policy.py
[dev]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/DEV.md
[protocol]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/PROTOCOL.md
[challenge]: https://x.com/Trinkle23897/status/2138391328027443515
[a]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/evidence/v0/summary.json
[b]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/evidence/v1/summary.json
[hold]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/evidence/holdout/summary.json
[v0]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/cab2a0d5109412ebc0bc16a04e53ed38551d6573/policy.py
[v1]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/959c464f1932ae3ee62bb61407fbc15662e4bed4/policy.py
[frozen]: https://github.com/haiqingma989-cell/JetHexa-HL/tree/f34944a85e35cbc4ef86f1755e5cb13d553e9153
[board]: https://github.com/haiqingma989-cell/JetHexa-HL/tree/99bc40a1716040e1c928489ae2d9ea3b4eca3fe8
[sim]: https://github.com/haiqingma989-cell/JetHexa-HL/tree/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/evidence
[score]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/sim.py#L14-L33
[review]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/review.py#L6-L16
[records]: https://github.com/haiqingma989-cell/JetHexa-HL/tree/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/evidence/hardware/recordings
[manifest]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/evidence/hardware/freeze.json
[pilot]: https://github.com/haiqingma989-cell/JetHexa-HL/tree/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/evidence/pilot
[verify]: https://github.com/haiqingma989-cell/JetHexa-HL/blob/166a07ab60b2ce587ebdfb74ff2a7c3b2a24ee3a/verify_runs.py
