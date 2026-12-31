# FTLC · Two MNIST classifiers in C

[Author’s post](https://x.com/catethos/status/2138194233022706127) · [Pinned source](https://github.com/catethos/ftlc-mnist/tree/c6a3ec94f44e7300cf6e84458b38134c23f9b195) · [Original demonstration](https://catethos.github.io/ftlc-mnist/) · [Published rotation results](https://github.com/catethos/ftlc-mnist/blob/c6a3ec94f44e7300cf6e84458b38134c23f9b195/outputs/TinyMNIST/jointspin/results.csv)

Select **FTLC** in MNIST. Image #211 is a 5. The single view returns 3 and the four-view version returns 5. Both misread #149. Try #259 or #73 for a 6/9 confusion. Rotate the input independently of the four directions examined inside the second program. After it returns, select the view indicator to cycle through the recorded planes and scores.

The author’s C, embedded bytes, browser binaries and prediction files are distributed at the original repository. This implementation contains no copies of them. Opening the task requests only the selected C and Wasm pair directly from the pinned repository with credentials omitted. The browser verifies lengths and SHA-256 digests in [source.js](../../docs/lab/ftlc/source.js) before use. The compiled module stays in memory. A failed download stops execution and offers a retry. No classifier is substituted.

## What ran

| Program | C bytes | Parameter bytes inside C | Original Wasm bytes | Native C23 | Original Chrome Wasm |
|---|---:|---:|---:|---:|---:|
| [stroke](https://github.com/catethos/ftlc-mnist/blob/c6a3ec94f44e7300cf6e84458b38134c23f9b195/outputs/TinyMNIST/stroke/classifier.c) | 992 | 384 | 23,315 | 9,912 / 10,000 | 9,912 / 10,000 |
| [jointspin](https://github.com/catethos/ftlc-mnist/blob/c6a3ec94f44e7300cf6e84458b38134c23f9b195/outputs/TinyMNIST/jointspin/classifier.c) | 975 | 278 | 23,394 | 9,641 / 10,000 | 9,641 / 10,000 |

These are the 10,000 public MNIST test images, in IDX order. The author consulted this set during development. The numbers describe those released programs on that particular set. Labels and reference predictions never enter the classifier. [Native C](native.json) matched every author prediction. [Original Chrome modules](rotations.json) produced the same ordered bytes as the native and published predictions, verified by SHA-256 of each 10,000-byte result.

For **jointspin** the original Chrome module also ran six additional 10,000-image passes at full grayscale, 255. Each source image was rotated once, clockwise by 90°, 180° or 270°, around either (13.5, 13.5) or (14, 14). At these angles and pivots the sample locations are integral, and the exterior is black. All six passes retained the original 9,641 correct and changed zero labels. With center 14 the 180° and 270° passes each clipped some nonzero edge pixels in two images. Each pass included 64 sixes classified as nines and 56 nines classified as sixes. The test does not establish invariance for arbitrary angles, user drawings, intensity changes or the single-view classifier. The author’s table reports two changed outputs at a grayscale cap of 254.

## Inside the trace

The interactive path compiles an in-memory instrumented copy of the selected, digest-verified original Wasm. [probe.js](../../docs/lab/ftlc/probe.js) inserts two observation imports and shifts existing function indices. The program’s arithmetic, data section, input, loop limits and decisions are preserved. The six displayed sections split the function on **C line 3**. Original shows all three source lines, including the parameter string, and marks the current span. F is a descending macro. Calls records actual direct Wasm calls, including nested library paths. Names in brackets are original function numbers. Counts cover the interval since the prior stop, sorted by each path’s last entry.

- The dot is the measured centroid. The orange line follows the measured shear. A scan advances through indices 754 down to 29 for stroke or 991 down to 0 for each jointspin plane. Each row reads the actual 128-element feature buffer. The heat map places 16 spatial cells across the columns and eight directions down the rows. Brightness uses the square root of each bin relative to the current peak.
- The score display follows feature indices from 127 down to 0. Bytes decodes each group and shows the signed factors, measured changes and accumulated raw scores. Each group is three bytes in stroke, and two or three in jointspin. Each plane rereads the same pack. Scores are displayed by digit, reversing the C slot order. The output comes from the actual return value of f.
- With JSPI the worker holds a promise inside f until another operation is requested. One step resumes one stop. Run to end processes batches. Seeking revisits completed observations. Without JSPI the worker records the same observations during a synchronous call and labels the trace as review.
- [Probe checks](probes.json) use original images 0, 18, 149, 211 and 9999, an all-black and an all-white control, and six outer rotations each of images 0 and 211. Both classifiers ran all 19 inputs. All 38 returns agreed with unmodified Wasm. Across 15,295 live stops, all captured states agreed with the buffered mode. Checks independently verified input orientation, moments, feature progression, per-row calls, byte positions and 121,600 individual accumulator updates. The live stop counts per image are 157 and 648, plus the return event. The full-set table uses the untouched modules.
- The drawing pad follows the [author’s sizing procedure](https://github.com/catethos/ftlc-mnist/blob/c6a3ec94f44e7300cf6e84458b38134c23f9b195/outputs/TinyMNIST/web/template.html), fitting ink to 20 pixels and centering mass in a 28 × 28 raster. The local PNG/JPEG loader is an additional input adapter. It uses alpha on transparent backgrounds or luminance with border-based polarity. A native 28 × 28 grayscale image with light ink on black passes through unchanged. Other sizes are fitted and centered. User input remains on the device.

## Recheck

Use a current Node.js, Playwright and Chrome with JSPI. Set CHROME if an explicit browser executable is needed. Place the official test [images](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-images-idx3-ubyte.gz) and [labels](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-labels-idx1-ubyte.gz) in one directory. Set IDX to that directory and SRC to the pinned checkout’s outputs/TinyMNIST directory. The optional native check requires Clang with C23. Serve docs on loopback for the UI check. Run these commands individually from the repository root.

```sh
nice -n12 node tools/ftlc/native.mjs --src "$SRC" --idx "$IDX"
nice -n12 node tools/ftlc/benchmark.mjs --idx "$IDX"
nice -n12 node tools/ftlc/probes.mjs --idx "$IDX"
nice -n12 node tools/ftlc/chrome.mjs --url http://127.0.0.1:4308/
```

The first three scripts update their corresponding result JSON only with `--save`. The browser benchmark accepts `--count 12` for a short check. The UI check uses a fresh browser, exercises the two original programs, pause, rewind, steps, source spans, calls, local drawing, upload, a deliberately corrupted response and retry. The layout checks cover English and Chinese at widths 320, 390, 720, 840, 1100 and 1360.

## 中文说明

在 MNIST 任务中选择 **FTLC**。输入编号从 0 开始。#211 原标签为 5，单视角判断为 3，四视角判断为 5。#149 两版都读错。#259 与 #73 可查看 6 和 9 的混淆。输入旋转与四视角程序内部的旋转分别显示，程序结束后可切换已计算的视角。

两版程序的 C 源码为 992 和 975 字节，内含的 384 和 278 字节参数已经计入。网页按需从作者的固定版本加载 C 和 Wasm，先校验长度与 SHA-256。站点没有打包原程序、参数、作者网页或答案。源文件无法验证时会停下并允许重试。原图按 IDX 灰度原样输入，上传图片与手写笔迹均在本机处理，标签不进入分类器。

公开测试集 10,000 张，原生 C23 与原版 Chrome Wasm 逐张吻合作者预测，分别答对 9,912 和 9,641 张。作者开发时多次查看这一测试集。四视角另做六组独立旋转，在灰度上限 255 时，绕 13.5 或 14 两个中心分别旋转 90°、180°、270°，预测均未变。中心 14 的后两组各有两张图裁掉少量边缘墨迹。每组都有 64 个 6 被判为 9，56 个 9 被判为 6。该结果仅覆盖上述输入和直角旋转。

实时模式对核验后的原程序在内存中插入观测点。右侧六段均来自 C 第 3 行，可查看完整原文、当前参数字节和真实调用路径。圆点表示重心，橙线表示倾斜。特征图横向是 16 个空间位置，纵向是 8 个方向。每读完一行就读取 128 个实测特征。之后按下标从 127 到 0 累加十类原始得分，最终结果直接取自 f 的返回值。支持 JSPI 时可在 f 内部真正单步暂停，否则先记录执行状态再依次回看。

另外用 19 组输入交叉检查两版程序。总计 38 次返回值均与原模块相同，实时与缓冲两种模式在 15,295 个停点完全吻合，独立复算 121,600 次得分更新。全量结果、停点检查及重跑命令见上文。
