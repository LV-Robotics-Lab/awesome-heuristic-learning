# HL Playground · Differential drive / 差速小车循迹

[Yang Lin’s original project / 杨林原作][project] · [Rules / 规则][rules] · [Per-run results / 逐局核对](results.csv) · [Summary / 汇总](summary.json)

**Try the braking example.** In Driving → Line follower, choose D-007 and press **Key step**. At 5.00 s both programs request −0.850 rad/s. V5 is actually turning at −0.008 rad/s and V6 at −0.769 rad/s. Both wheels of V5 have reached the same deceleration limit. V6 leaves room for one wheel to brake harder. V5 crosses the boundary at 6.00 s. V6 finishes in 10.54 s. [The development report][d] gives eight readings at four times. [The offline check](decision.mjs) reproduces all eight.

**先试一次弯前制动。** 在「自动驾驶 → 小车循迹」选 D-007，点「关键拍」。5.00 秒时两车都要求以 −0.850 弧度/秒转向。V5 实际只有 −0.008，V6 达到 −0.769。V5 两轮同时刹到极限，轮速差难以改变。V6 抬高共同速度目标，留出差速制动的余量。V5 在 6.00 秒出界，V6 用 10.54 秒完赛。[开发报告][d]给出四个时刻、两车共八组读数，[离线脚本](decision.mjs)逐组复核。

## What runs / 实际运行范围

The [engine][engine] measures a point 1.2 m in front of the axle every 20 ms. Each fresh controller receives the signed probe offset in metres, the two wheel speeds in m/s and the interval. It can keep its own history. The map, absolute pose, axle error and comparison car are hidden from it. The model has ideal sensing, independent wheel response and planar motion. The axle fails outside ±1.8 m. There are no collisions, wheel slip or camera pixels.

[原引擎][engine]每 20 毫秒测量一次车轴前方 1.2 米处的偏差。每局新建程序实例，只传前置点的有符号偏差、左右轮速和时间间隔，允许保留本局历史。程序读不到地图、绝对位姿、车轴偏差或另一辆车。轮速分别响应指令，平面运动模型采用理想传感器。轴心超出 ±1.8 米即判失败。原实验不模拟碰撞、轮胎打滑或摄像头像素。

The browser starts with course geometry and an initial pose. Both controllers close the loop independently. The coloured paths are positions already reached. Gold marks the probe. The white and coloured marks below each magnified view show requested and measured turn rate in rad/s. Select a car to follow its current call. **Line** resumes its suspended JavaScript. **20 ms** advances both cars to the next decision. **Finish** computes the rest, including any failure. The last sample is scored without another command.

浏览器从赛道几何和初始位姿出发，两辆车独立闭环。彩色轨迹只画已经到过的位置，金点表示探头。局部视图下方的白标和彩标分别表示指令与实测角速度。点选小车可查看对应程序。「逐行」从真实暂停的 JavaScript 语句继续，「20 ms」推进两车至下一拍，「跑完」继续计算直至两车各自终止。终止一拍参与判分，不再下发指令。

The coding agent made twelve revisions using frame-level feedback, with changes and reversions documented in [D][d]. The [V12 candidate][candidate] is byte-identical to the [selected program][selected] used as HL in F. F’s [locked comparison][protocol] includes a separate score-only process and a single submission. The gallery runs these frozen controllers. It does not rerun the code-writing process or the 30-track selection checks. Each method had one development process, with different information and budgets. The comparisons cannot isolate the effect of feedback type.

D 组候选 [V12][candidate] 与最终[入选程序][selected]逐字节相同。F 组以 HL 指代这份 491 字节程序。[开发记录][d]列出编程模型根据逐帧反馈修改代码的 12 轮实验，也保留失败及回退。[F 组预注册][protocol]另设只看汇总成绩的迭代组和一次性编程组。网页运行已冻结的程序，未重做改写过程及 30 条验证赛道上的选优。各方法只有一次开发过程，所用信息和预算也有差别，不能据此归因于反馈形式。

## Evidence / 复测

| Split / 阶段 | Tracks / 赛道 | Programs / 程序 | Runs / 局 | Samples / 采样点 | Chrome matched release / Chrome 全帧一致 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [D · development / 开发][d] | 12 | 14 | 168 | 91,300 | 168 |
| [E · holdout / 盲测][e] | 100 | 3 | 300 | 152,538 | 300 |
| [F · new holdout / 新盲测][f] | 100 | 7 | 700 | 366,472 | 700 |

The author’s [F report][f] and the independent Chrome runs give these values. Mean efficiency η is the mean of length / (8 × time) on finished tracks. The judge compares finish counts first and then pairs only common finishes. V0’s averages cover 24 finishes. The table follows the published order.

[作者的 F 组报告][f]与独立 Chrome 实跑得到下列数值。效率 η 为每条完赛赛道的长度除以 8 倍用时，再等权平均。判据先比完赛数，再在共同完赛集上逐对比较。V0 的均值只覆盖 24 条完赛赛道。顺序沿用原报告。

| Program / 程序 | Bytes / 字节 | Finished / 完赛 | η | Axle RMS / 车轴 RMS (m) |
| --- | ---: | ---: | ---: | ---: |
| Score | 969 | 100/100 | 0.6741 | 0.2966 |
| HL | 491 | 100/100 | 0.6533 | 0.1831 |
| Once | 2,619 | 100/100 | 0.6090 | 0.1113 |
| Search | 273 | 100/100 | 0.5449 | 0.3529 |
| PID | 632 | 100/100 | 0.4261 | 0.1543 |
| P1 | 135 | 100/100 | 0.3558 | 0.2417 |
| V0 | 133 | 24/100 | 0.6453 | 0.3884 |

Score beat HL on time 77 times, lost 22 and tied once. HL’s mean RMS was 38.26% lower. On F-005 the times were 14.10 s for HL and 15.14 s for Score. F-054 reverses this at 8.84 s and 7.92 s. In E-020, V0 was faster than V12 at 7.48 s versus 7.78 s, but its peak error was 1.537 m versus 0.288 m. E-020 and D-007 are named `blind-020` and `dev-007` in the original files.

Score 在 77 局中更快，HL 在 22 局中更快，1 局用时相同。HL 的平均车轴 RMS 低 38.26%。F-005 上 HL 用 14.10 秒，Score 用 15.14 秒。F-054 则分别为 8.84 秒与 7.92 秒。E-020 上 V0 的 7.48 秒快于 V12 的 7.78 秒，但峰值偏差为 1.537 米与 0.288 米。E-020、D-007 在原文件中分别记为 `blind-020` 和 `dev-007`。

## Arithmetic and trace checks / 数值与轨迹核对

The tools ran on an arm64 Mac with Node.js 24.14.0 and Chrome 159.0.8154.113. Each frame digest is SHA-256 of `JSON.stringify(frames)` in sample order, including time, pose, measured signals and both targets when issued. This compares the recorded numeric values after JavaScript JSON serialization. It excludes CPU timing. Published E/F CSV metrics are also checked against each run log.

- **Default browser.** Local JS implementations of V8’s `sin`, `cos` and `atan2` match the reference arithmetic. The complete 610,310 samples and all deterministic metrics matched the published logs for 1,168/1,168 runs.
- **Original Node evaluator.** Fresh VM contexts with the unmodified [evaluate.mjs][eval] and original Math agreed on all 1,168 outcomes and times. Full frame hashes matched 546/1,168, with maximum RMS drift of 0.00000192 m.
- **Device math.** Chrome’s literal engine and controllers agreed with their instrumented versions on all 1,168 full traces using Chrome’s own Math. Against the release, all outcomes matched and 154 full traces matched. E-064 with V12 finished one tick earlier at 8.86 s versus 8.88 s. Try this pair to see how arithmetic varies by device.
- **Actual statements.** [The generator transform](instrument.mjs) yields inside the executed branch, including Once’s trail loops and `limit` calls. It groups complete engine operations such as nearest-segment projection. Calls lists the count and latest result at a repeated site. E prefixes indicate engine rows. The original code view preserves line numbers for each controller and the engine. [The two-car check](decision.mjs) also pairs full-tick and statement stepping on F-003 across 432 intervals.

复测环境为 arm64 Mac、Node.js 24.14.0 和 Chrome 159.0.8154.113。逐局对按时序排列的 `JSON.stringify(frames)` 做 SHA-256，覆盖时刻、位姿、实测信号和已下发的轮速指令。比较的是经 JavaScript JSON 序列化的数值，不含机器耗时。E/F 还核对作者的逐场 CSV 与原始记录。

- **浏览器默认设置。** 三角函数 `sin`、`cos`、`atan2` 采用 V8 参考算法的局部 JS 实现。1,168 局共 610,310 个采样点及确定性指标全部吻合。
- **Node 原生。** 沿用[原评测器][eval]的新 VM 上下文与本机 Math。1,168 局判定及用时全部相同，其中 546 局全轨迹哈希相同。RMS 最大差值约 0.00000192 米。
- **浏览器本机函数。** 用 Chrome 自带 Math 时，直接执行原引擎及策略与加入停顿的版本在全部 1,168 局逐帧一致。与原作者相比，完赛判定全部吻合，154 局全轨迹相同，唯有 V12 在 E-064 上从 8.88 秒变为 8.86 秒。结果会因设备而异。
- **逐行。** [生成器变换](instrument.mjs)只在实际执行的语句处停顿，保留 Once 的历史点循环与 `limit` 调用。最近线段投影等引擎运算按调用整体展示。「调用」给出重复位置的次数和最新值，E 前缀表示引擎行号。「原始代码」保留原文件行号。[两车对照](decision.mjs)另核实 F-003 的 432 拍中，逐行与整拍推进的车身位姿和指令一致。

## Reproduce / 复现

Run from this gallery’s root. Node 24.14.0 suffices for the offline decision check. For the full run, use an unmodified checkout with original newlines, a local Chrome installation and `playwright-core` 1.56.1. The headless tests use a fresh browser context and allow only the loopback preview. Raw upstream run logs are needed only for verification. The page loads only the selected set’s compressed course file and the programs.

在图库仓库根目录运行。离线检查只需 Node 24.14.0。完整复核需保留原始换行的上游副本、本地 Chrome 与 `playwright-core` 1.56.1。无头测试新建浏览器上下文，只允许访问本机预览。作者的原始轨迹仅用于核对。实际网页按所选阶段加载赛道压缩文件和程序。

```sh
node tools/hl-playground/decision.mjs
git clone --no-checkout https://github.com/notwoguge-dev/hl-playground.git ../hl-playground
git -C ../hl-playground -c core.autocrlf=false checkout --detach 9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574
npm install --no-save --ignore-scripts --package-lock=false playwright-core@1.56.1
node tools/preview.mjs 4306
```

In another terminal / 在另一终端运行

```sh
nice -n 12 node tools/hl-playground/verify.mjs ../hl-playground http://127.0.0.1:4306/ ../hl-check
nice -n 12 node tools/hl-playground/ui.mjs http://127.0.0.1:4306/
node tools/hl-playground/pack.mjs ../hl-playground ../hl-repacked
```

The last command optionally rebuilds the generated modules and track archives in an empty output folder. Compressed bytes can differ by zlib version. The SHA-256 check covers decompressed original bytes. The UI test covers both languages, eleven widths from 320 to 1,440 pixels, all seven examples, skipped branches, live calls, play, pause, stepping, reset, completion and navigation.

最后一条命令可在外部目录重建生成模块与赛道包。不同压缩库版本的输出可能不同，SHA-256 对解压后的原始字节核验。界面测试包含中英双语、320 到 1,440 像素的 11 种宽度、七组示例、分支跳过、真实调用、播放、暂停、单步、重置、实算至终点和切换入口。

The programs and synthetic geometry are by 杨林, © 2026–2027, under the [MIT license](../../docs/lab/playground/LICENSE-HL-Playground.txt). [The angle routines](../../docs/lab/playground/trig.js) adapt the short-range operations from [V8 in Node 24.14.0][math] with the Sun fdlibm notice and [V8 license](../../docs/lab/playground/LICENSE-V8.txt).

[project]: https://github.com/notwoguge-dev/hl-playground/tree/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574
[rules]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Evaluation-C/RULES.md
[engine]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Evaluation-C/engine.mjs
[eval]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Evaluation-C/evaluate.mjs
[candidate]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Learner-D/V12.js
[selected]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Evaluation-D/selected.js
[d]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Evaluation-D/D阶段报告.md
[e]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Evaluation-E/E阶段报告.md
[f]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Evaluation-F/F阶段报告.md
[protocol]: https://github.com/notwoguge-dev/hl-playground/blob/9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574/HL-Evaluation-F/protocol.md
[math]: https://github.com/nodejs/node/blob/v24.14.0/deps/v8/src/base/ieee754.cc
