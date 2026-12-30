# Keyword Spotting Without Neural Nets

[swagshaw’s release](https://github.com/swagshaw/kws-without-neural-nets) recognizes ten English commands, silence and other words. The browser runs the released Python and NumPy classifier with the author’s 6,370,477-byte model. Both fitted matrices are part of the recognizer.

[Open the demo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?word=left#kws) · [逐步运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&word=left#kws) · [Numerical results](verification.json)

## What the comparison covers

Native CPython and Chrome returned **the same complete 12-class ranking on all 28 inputs**. They also agreed on the selected one-second window and the silence decision. The maximum absolute difference across all final scores was below 0.00003255. The largest coordinate difference after projection was below 0.00011581. The [results](verification.json) list the inputs, both winning scores, the rank order, per-clip maximum error and the runtime versions.

* **24 shared recordings** come from the two groups in the [562-byte demo](../compact/README.md#speech-commands). A and B mean that LotusDecoder’s program recognized or missed the word. The release here matched 23 of those 24 labels. In [group B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?word=_unknown_&set=miss#kws) it classified “bed” as “up”.
* **Four controlled inputs** exercise a zero signal, a nonzero constant, a short clip and a clip longer than one second. The 11,001-sample clip gets 2,499 leading zeros and 2,500 trailing zeros. The 31,986-sample clip starts its selected window at sample 5,073.
* **The author’s [95.96% class-balanced accuracy](https://github.com/swagshaw/kws-without-neural-nets/blob/main/results/test.json)** refers to 4,890 official Speech Commands v2 test examples. The gallery uses a small selection from v0.01. This comparison only checks inference and the browser trace. It does not retrain the matrices or rerun the v2 benchmark.

## How the trace works

The [MIT-licensed files](../../docs/lab/kws/LICENSE) are unchanged from [the release tree](https://api.github.com/repos/swagshaw/kws-without-neural-nets/git/trees/a76b168a8a3f99d0f4fe4d79caaaf6ff1167b4f8). The browser verifies [kws.py](../../docs/lab/kws/kws.py), [model.npz](../../docs/lab/kws/model.npz) and [the trace adapter](../../docs/lab/kws/bridge.py) against [SHA-256 digests](../../docs/lab/kws/manifest.js). The worker receives signed audio samples without the filename or expected answer.

The adapter adds generator suspensions to an in-memory syntax tree. Each stop copies a measured array and hands the original object back to the expression. Python monitoring records the active functions and selected library calls. The gallery wrapper calls the original length normalization and classifier, then sorts scores in the order used by the command line. It shows 28 expression results. The listing groups repeated operations on one line. **Calls** distinguishes their separate visits.

**Original** shows exact source lines and both weight matrices. Select a cell with the pointer or arrow keys and use **See weight** or Enter. An 8,036-feature cell selects a projection row. A quadratic feature selects a classifier row. A score selects a class column, starting at its bias. The displayed product is one contribution to the dot product. Weights use the author’s float16 storage and float32 inference. The plots and the recorded arrays are synchronized by the same stop index, including when reviewing an earlier step.

For local inputs choose a single-channel, 16 kHz, 16-bit PCM WAV up to 4 MB. The browser handles the file locally. Longer recordings use the highest-energy one-second window after mean subtraction. The play button plays the full recording.

## Reproduce

Use CPython 3.12 or later with NumPy, a current Node.js with ES module support, Playwright Core and a local Chrome installation. Run from the repository root. The two browser checks serve the local documentation on a temporary loopback port and require no remote model or dataset.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export PYTHON=python3
nice -n 12 "$PYTHON" -B tools/kws/native.py
nice -n 12 node tools/kws/verify.mjs
nice -n 12 node tools/kws/browser.mjs
```

If Playwright Core is installed outside the project, set `PLAYWRIGHT_CORE` to its absolute package directory. Set `KWS_CHROME` to a different installed Playwright Chromium channel if needed.

The native test verifies the source, license, model and recording digests. It checks the direct classifier and independently computed intermediate arrays against the instrumented program. The browser comparison first loads the unmodified module in an isolated worker, then runs the gallery worker. Within Chrome the final scores, original and aligned spectrograms and silence flag were identical. Across Python builds the thresholds are zero for input windows, rankings and flags, 0.00005 for class scores, 0.0002 for the projection and polynomial basis, and 0.0001 for the other measured arrays. Use `node tools/kws/verify.mjs --write` to regenerate the JSON report after all checks pass.

The UI test checks single stepping, pausing with a response in flight, finishing, returning to a repeated call, original line numbers and weight coordinates, switching programs, local WAV handling, automatic execution and English and Chinese layouts.

**Audio** · Pete Warden, [Speech Commands v0.01](https://huggingface.co/datasets/google/speech_commands), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The shared recordings were renamed with bytes preserved. [Original names and hashes](../../docs/lab/commands/inputs.js).

## 中文说明

浏览器在本地运行 swagshaw 发布的 Python 分类器。选择「语音口令」中的 swagshaw 即可切换程序。A、B 组录音沿用 LotusDecoder 的分组，表示该程序原先识别正确或错误。这里会重新计算每段录音。点击「调用」可以回看同一函数多次执行时的不同输出。选择特征格子并点击「查看权重」，可定位到原始矩阵里的对应元素。

原生 Python 与 Chrome 在 24 段共享录音、4 个受控输入上的 12 类完整排序全部一致。最终分数的最大绝对误差约为 0.000033。模型在这 24 段录音上判对 23 段，B 组的 bed 被识别成 up。作者报告的 95.96% 是 Speech Commands v2 官方测试集上 4,890 条样本的类别平衡准确率。这里的录音选自 v0.01，仅用于核对推理和逐步执行过程。
