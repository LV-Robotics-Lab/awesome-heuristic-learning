# micro-emg2pose

[Open the hand](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#emg) · [中文版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#emg) · [Per-recording results](proof.json) · [Original release](https://github.com/superabe/micro-emg2pose/tree/8e36b2884203e15520ab8549aadb91e2d4afad08) · [MITNC-1.0](LICENSE.txt)

Alex Zhang’s [post](https://x.com/_d_zhang/status/2137839054968463744) credits Jiayi Weng’s “Beating Neural Nets with Code” and Miles Cranmer’s 154-byte MNIST program. The hand decoder needs both **16 wrist EMG channels** and **one known starting hand pose**. It estimates joint angles. It does not drive a robot.

作者 Alex Zhang 在[原帖](https://x.com/_d_zhang/status/2137839054968463744)中提到翁家翌的 “Beating Neural Nets with Code” 和 Miles Cranmer 的 154 字节 MNIST 程序。这个解码器需要 **16 路腕部肌电和一个已知的起始手势**，输出为手指关节角。页面不控制机器人。

## Run a recording locally

The default **Pulse test** uses deterministic square waves. **Swap 8 + 8** reverses the sign of the contrast across channel groups. **All zeros** holds the starting pose. **Edit future** adds 9,999 from input row 5,790 onward. These are diagnostics with arbitrary input units. They do not measure performance on people.

For real recordings, use **Open EMG** and select the file on this device. The app also accepts a dropped file. The code reads local slices and never uploads them. The [Meta archive](https://github.com/facebookresearch/emg2pose#data) is subject to [CC BY-NC-SA 4.0](https://github.com/facebookresearch/emg2pose/blob/5f6f62b1a0a08426adffe55900842e75a8adb38c/LICENSE). No recordings, measured poses or predicted trajectories are hosted with this demo.

The two options below use HTTP ranges on Meta’s original archive. Use either command in a terminal for permitted noncommercial use. In Windows PowerShell use `curl.exe`. The server does not accept cross-origin browser reads.

```sh
curl -fL --range 0-1795207 --max-filesize 1795208 -o wrist.emg https://fb-ctrl-oss.s3.amazonaws.com/emg2pose/emg2pose_dataset_mini.tar
curl -fL --range 72026624-90425959 --max-filesize 18399336 -o sample_left.hdf5 https://fb-ctrl-oss.s3.amazonaws.com/emg2pose/emg2pose_dataset_mini.tar
```

| Local input | Selection in archive order | Valid rows | Mean absolute angle error | Hold starting pose |
| --- | --- | ---: | ---: | ---: |
| `wrist.emg` | First right-hand window | 7,166 | 16.95624° | **16.70941°** |
| `sample_left.hdf5` | First left-hand recording, all 10 windows | 95,398 | **12.72561°** | 12.85145° |
| [Meta mini](https://fb-ctrl-oss.s3.amazonaws.com/emg2pose/emg2pose_dataset_mini.tar) | All 30 validation recordings | 2,525,074 | **12.55280°** | 13.06733° |

The first excerpt is a SHA-256 checked prefix of the tar file, ending exactly after the first 11,790 samples. The left-hand example is the next recording, a complete HDF5 file. Their respective stages are `TwoHandedFreeStyle` and `ThumbsSwipesWholeHand`. Each is already counted in the mini results. The decoder has lower error than holding still on 22 of the 30 recordings. Holding still wins on the first right-hand window and on eight recordings overall.

**导入实测信号。** 默认方波、对调通道、全零输入和改动未来均为程序自检，不代表真实肌电表现。按 Meta 的 [CC BY-NC-SA 4.0 许可](https://github.com/facebookresearch/emg2pose/blob/5f6f62b1a0a08426adffe55900842e75a8adb38c/LICENSE)使用数据，可选择上方任一命令，只下载官方 mini 包的一小部分。网页点“导入肌电”打开本机文件，选起始行后点“载入窗口”。文件仅在当前设备上读取。页面不托管实测记录，也不保存预测轨迹。

右手文件为压缩包开头的第一个窗口，含 7,166 行有效标签。左手文件为下一份完整记录，共 10 个窗口。两份样例分属不同任务，均已计入 mini 的总成绩。30 份验证记录中模型有 22 份平均误差更小，另外 8 份保持静止更准。首个右手窗口也以静止更准。

### Local formats

- The narrow HDF5 reader checks the original contiguous 152-byte row layout. Keep the `_left.hdf5` or `_right.hdf5` suffix. The uncompressed mini `.tar` also works. The reader checks the sample spacing, uses the published integer row indices and never interpolates timestamps.
- For your own signals, load UTF-8 JSON with `sample_rate` equal to 2000, `side` set to `"left"` or `"right"`, `X` as 11,790 rows of 16 numbers and `p` as 20 initial angles in radians. Optional `targets` has 10,000 rows of 20 joint angles, starting with `p`. The JSON limit is 16 MiB. Keep the [channel and joint order](https://github.com/facebookresearch/emg2pose/blob/5f6f62b1a0a08426adffe55900842e75a8adb38c/emg2pose/constants.py) and original units. Sensor placement and signal scale matter.
- Loading local samples does not send them to Meta or to this repository. **Compare** uses the same-origin Pyodide and NumPy packages on demand. The worker returns scalar differences. The live decoder never reads its results.

可直接打开原始 152 字节连续行格式的 HDF5 或未压缩的 mini tar 包。HDF5 须保留 `_left.hdf5` 或 `_right.hdf5` 后缀。自备 JSON 需要采样率 `sample_rate=2000`、手侧 `side`、11,790 × 16 的信号矩阵 `X` 和 20 个起始角 `p`（弧度）。可附带以 `p` 开头的 10,000 × 20 实测矩阵 `targets`。请保持原有通道、关节顺序与信号尺度。点“核对”会在本机运行原版 JavaScript 和 Python，结果只用于比较。

## Read the trace

1. A window starts with 895 ms of context and continues for five seconds. Each block visits channels 15 to 0. For each channel it sums 40 absolute signal differences with an eight-sample lag, applies the inverse hyperbolic sine and smooths the result. Switch from the 16 envelopes to **Raw input** to see the two sampled traces. Tap a trace to inspect a sample.
2. **Baseline** pauses immediately after `t=43` freezes the channel reference `f`. At that point the decoder has read through `X[1789]`. The first prediction is exactly `p`. The last prediction reads through `X[11749]`. The decoder never reads the first 22 or final 40 rows.
3. The three live values are accumulated absolute change `A`, total signed change `z` and the difference between the two channel groups `w`. The accumulation does not decay. Select **80 weights** to inspect all decoded characters. Each joint uses four signed integers at offsets `j`, `20+j`, `40+j` and `60+j`. They control gate speed, preferred angle, sensitivity to the total and sensitivity to the contrast.
4. **Inspect call** pauses at the selected joint’s newly calculated value. This is a pending angle. The displayed pose changes only when all 20 angles are committed by the 40 calls to `O.push`. **Step line** advances one measured operation. **Calls** shows actual visits within the current block. The instrumented implementation expands the original JavaScript map into ordered, pausable calls. The slider recomputes from the start of the window.
5. Each pose lasts 40 rows at 2 kHz, giving 250 updates at 50 Hz. **Angles** plots the selected joint. Click its chart to recompute through that time. The dashed line is the starting angle. The green dots use the first label of the emitted block when valid. An absent label hides the dots. Every valid 2 kHz row contributes to the two displayed errors. The initial angle vector is the only label given to the decoder.

**如何逐行看。** 先用 895 毫秒信号建立基线，再预测五秒。切换“原信号”可对照相隔八个采样点的两条曲线。点击“基线”会停在 `t=43`、复制完成 `f` 的位置。`A` 累积绝对变化，`z` 表示总变化，`w` 表示前后两组通道之差。每个关节有四个权重。点击“查看调用”可检查指定关节的新角度，写完 20 个角后再更新左侧姿势。每个新姿势维持 40 行，绿色圆点取该块第一行的有效标签。点“角度”查看选中关节的曲线，虚线是起始角，点击曲线可重新计算到该时刻。误差按全部有效行计。后续标签只用于显示和评分。

The [hand](../../docs/lab/emg/hand.js) is a procedural illustration using the published 20-angle order. The right wrist frame points along the palm toward the fingers (+y), toward the thumb (+x), and outward from the palm (+z). The left hand is mirrored. Thumb angles are CMC flexion, CMC abduction, MCP flexion and IP flexion. Each other finger has MCP abduction, MCP flexion, PIP flexion and DIP flexion. Orange marks the selected joint. The band lights visualize envelope strength in channel order. Their placement is schematic. Geometry uses its own segment lengths and joint axes. No UmeTrack mesh, subject-specific calibration, landmarks in millimeters or fingertip-distance score is used.

[三维手](../../docs/lab/emg/hand.js)是程序生成的示意模型，按公开顺序施加 20 个角。右手坐标中，+y 从手腕指向指尖，+x 朝向拇指，+z 指向掌心外侧。左手作镜像。橙圈标出关节，腕带亮度表示各通道包络强度，灯位只作示意。模型采用独立的指骨长度与关节轴，未使用 UmeTrack 网格或个人校准数据，也未复现毫米级关键点和指尖误差。

## What was checked

The [released evaluator](https://github.com/superabe/micro-emg2pose/blob/8e36b2884203e15520ab8549aadb91e2d4afad08/eval_emg2pose.py) reserves the final two rows and uses a stride of 11,790. On Meta mini that gives 342 candidates. It skips 59 whose starting pose is invalid. Within each remaining window, rows with maximum absolute angle at most 10⁻⁸ are masked. The mean gives equal weight to every valid row and each of its 20 joints.

| Independent check | Result |
| --- | ---: |
| Live trace vs unmodified 489 B JS in the same Chrome runtime | 56,600,000 / 56,600,000 angle values bit-identical |
| Chrome vs 449 B NumPy, inputs cast to float64, maximum absolute difference | 6.66134 × 10⁻¹⁶ rad |
| Chrome vs NumPy with the evaluator’s float32 input and output casts, maximum | 3.57747 × 10⁻⁷ rad |
| Original Python evaluation, 2,525,074 valid rows | 12.55279655° |
| Original Python evaluation, starting pose held fixed | 13.06733380° |
| [Author’s parity test](https://github.com/superabe/micro-emg2pose/blob/8e36b2884203e15520ab8549aadb91e2d4afad08/verify_parity.py), seed 7, four published probe rows | 5.55112 × 10⁻¹⁷ rad |
| Same diagnostic, all 200,000 angles | 1.11022 × 10⁻¹⁶ rad |

Changing input from row 5,790 by +9,999 preserved the first 4,040 output rows exactly in both languages. Each initial pose matched its input. Different JS engines and NumPy builds can round transcendental functions differently. The comparison uses every output row and checks the 40 repeated rows of each pose. The browser worker’s checks run in a separate pass.

The [author’s result](https://github.com/superabe/micro-emg2pose/blob/8e36b2884203e15520ab8549aadb91e2d4afad08/results/benchmark.json) covers **53,886 test windows** with 510,390,056 valid rows. The 30 mini recordings are all in the **validation** split. The measurements here test implementation agreement and that small split only. Training, the full benchmark and the author’s latency claim are outside this check.

**核验范围。** 按原评测程序的步长和末尾保留规则，342 个候选窗口中有 59 个起始姿势无效。余下 283 个窗口的 5,660 万个关节角逐位吻合同一 Chrome 中运行的 489 字节原版 JS。与 449 字节 NumPy 的双精度最大差约为 6.66 × 10⁻¹⁶ 弧度，使用原评测单精度输入和输出时约为 3.58 × 10⁻⁷ 弧度。两种语言在未来改动自检中，前 4,040 行输出都保持不变。上述实测成绩按 2,525,074 行有效标签加权。作者公布的 53,886 个测试窗口、训练过程与延迟数据均不在本次复现范围内。

## Repeat the checks

Use a local checkout of [superabe/micro-emg2pose](https://github.com/superabe/micro-emg2pose/tree/8e36b2884203e15520ab8549aadb91e2d4afad08) at `8e36b2884203e15520ab8549aadb91e2d4afad08`. The scripts verify the input source hashes before execution. Install NumPy, h5py and Playwright with Chromium. Use `HP_BROWSER=chrome` for a local Google Chrome installation. Run these commands in the gallery repository.

```sh
python3 tools/build.py
python3 -m http.server 4198 --bind 127.0.0.1 --directory docs
```

From another terminal, set `RELEASE` to the pinned checkout and use the optional files above for the recording checks.

```sh
python3 tools/emg/build.py "$RELEASE" --check
node tools/emg/geometry.mjs
node tools/emg/browser.mjs http://127.0.0.1:4198/ wrist.emg sample_left.hdf5
python3 tools/emg/verify.py "$RELEASE" --prefix wrist.emg
python3 tools/emg/verify.py "$RELEASE" --recording sample_left.hdf5
python3 tools/emg/verify.py "$RELEASE" --mini emg2pose_dataset_mini.tar --out checked.json
```

The browser test also runs without the two file arguments. For the complete mini comparison without keeping the whole archive, replace `--mini emg2pose_dataset_mini.tar` with `--stream`. This downloads about 647 MB and temporarily writes one HDF5 recording at a time. Leave both options out for diagnostics only. The [report](proof.json) includes the runtime versions, member digests, aggregate scores and sample counts.

## Sources and terms

- [micro-emg2pose](https://github.com/superabe/micro-emg2pose/tree/8e36b2884203e15520ab8549aadb91e2d4afad08), Copyright (c) 2026 Alex.Zhang. The source, parameters, adaptations and derived checks are subject to the full [MIT + NO CLAUDE License](LICENSE.txt), `LicenseRef-MITNC-1.0`, including Section 2. Keep the full notice with copies. The original byte counts include all 80 weights. The viewer, diagnostics and runtime dependencies are additional.
- [Salter et al., emg2pose](https://arxiv.org/abs/2412.02725), NeurIPS 2024 Datasets and Benchmarks. The recording source is [Meta’s official distribution](https://github.com/facebookresearch/emg2pose), under [CC BY-NC-SA 4.0](https://github.com/facebookresearch/emg2pose/blob/5f6f62b1a0a08426adffe55900842e75a8adb38c/LICENSE).
- [Three.js](../../docs/lab/vendor/three-LICENSE.txt), [Pyodide](../../docs/lab/pybot/LICENSE-Pyodide.txt) and [NumPy](../hlimage/README.md) retain their own notices.

原程序、参数、改写及相关核验结果受 [MIT + NO CLAUDE 许可](LICENSE.txt)约束，包含第 2 节的排除条款。复制时请附完整许可。原程序字节数已含全部权重，网页显示、核验程序和运行依赖另计。数据及其他依赖各自适用其原有许可。
