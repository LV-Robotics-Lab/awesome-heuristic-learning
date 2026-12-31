# Marvin and 你好小智 · 唤醒词

[Micro 小熊猫’s post](https://x.com/xxm459259/status/2138254157052043514) and [cailurus’s C99 detector](https://github.com/cailurus/ai-passport-xiaozhi-wake/tree/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109) answer different questions. The post scores English audio for Marvin. The released device detector listens for “你好小智” in Mandarin. The English C99 model in the post’s ROC figure is a separate implementation. Its reproduction remains open.

## Explore

- Open `#wake-score`. Play an original one-second WAV or open a local 16 kHz mono PCM16 recording of up to six seconds. Step to the inverse FFT, inspect the 32 × 10 array and follow the 160 products into one score. Try `?wakeClip=marvin-10&wakeAmp=unit#wake-score`. Switch amplitude to see why ranking can change.
- Open `?wake=cn#wake-score`. The browser obtains the 4,680-byte [Mandarin model](https://github.com/cailurus/ai-passport-xiaozhi-wake/blob/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109/MODEL.md) only when requested. It can also read the original file locally. A SHA-256 check runs before use. Choose **Run to end**, then select the executed return at C line 601. The preceding step shows the five-score sum before the decision. Listen to the same voice saying “你好小明” to test a different phrase.
- WAV playback is independent of execution. The browser keeps local files on the device. **Signal** follows the current computation, **Weights** exposes the packed values and measured products, and **Compare** shows separate batch results. The reference file never supplies a score to either detector.

## Marvin

The [posted function](../../docs/lab/wake-score/f.py.txt) occupies 271 ASCII bytes without a final newline. Its literal contains 20 bytes. Thirty-two 500-sample FFTs give 251 magnitudes each. Cumulative differences between squared bin indices give 11 bands. The second FFT stores six complex columns. NumPy’s default inverse therefore reconstructs ten columns. The first and last eight rows produce 160 nonnegative features.

The desktop expression raises 20 integers to the ninth power with 64-bit wraparound, then reinterprets the products as 160 signed bytes in little-endian order. In the tested Pyodide release the default index dtype is 32 bits. The [expanded listing](../../docs/lab/wake-score/expanded.py) explicitly widens the literal to int64. The browser also runs a separate copy of the short function with its `r_` indices widened. A syntax-tree check substitutes intermediate values back into both expressions before execution. The detector receives the first 16,000 samples, padded with zeros on the right if needed.

The [official Speech Commands v0.02 companion test archive](https://storage.googleapis.com/download.tensorflow.org/data/speech_commands_test_set_v0.02.tar.gz) is designed for twelve-way classification. We treat its 11 `_unknown_/marvin_*` WAVs as positives and the remaining 4,879 as negatives, including background. Every file contains 16,000 samples. AUC counts positive–negative pairs with a higher positive score, with half credit for ties. The function supplies no operating threshold. The post reports 94.6% AUC for NumPy. Its split and amplitude convention are unspecified. The small positive count makes the independent comparison sensitive to individual recordings.

| Input | Local ROC AUC | Maximum absolute difference in score, native vs Chrome |
| --- | ---: | ---: |
| PCM16 | 96.71% | 5.29 × 10⁻¹² |
| PCM16 ÷ 32,768 | 98.09% | 6.02 × 10⁻¹² |

All 9,780 scores were compared. Both runtimes gave the same AUC and negative count above each positive, up to ties. [Scores by file](scores.tsv.gz) · [Summary and versions](results.json) · [Archive checksum](https://github.com/tensorflow/datasets/blob/master/tensorflow_datasets/datasets/speech_commands/checksums.tsv).

The page includes all eleven Marvin clips and one full-length clip per other selected input, chosen by ascending archive name. These comprise the ten commands, background and bird. [Clip paths and hashes](../../docs/lab/wake-score/samples/clips.json) and [credits](../../docs/lab/wake-score/NOTICE.txt) accompany the unchanged files. The published 4,890-clip statistics use the full companion archive.

## Chinese detector

The [original C source](https://github.com/cailurus/ai-passport-xiaozhi-wake/blob/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109/nihaoxiaozhi/ww_esp32c3_xiaozhi.c.in) reads 320 samples every 20 ms. It updates a 64-frame, 16-band window and scores every fifth hop after filling. Nine blocks of 1,024 features use 9,216 four-bit coefficients and 72 group scales. The first score is at frame 65. From frame 85, the sum of the last five scores must reach 5,900 to trigger outside the 14-score cooldown.

Like the [author’s host test](https://github.com/cailurus/ai-passport-xiaozhi-wake/blob/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109/test_wake_word_cn.cc), we reset before each clip, add 600 ms of silence to both ends and consume full 320-sample hops. The browser continues calling the C engine through cooldown. The firmware adapter normally stops detection during the conversation. No firmware, microphone, server, latency, SRAM or real-device test is claimed.

The WebAssembly build receives the same coefficient bytes as the original host C build. [build.py](build.py) adds counters at C call sites and after-statement inspection points. Binaryen Asyncify suspends the C stack for each selected operation. Counts are grouped by actual caller path since the last pause and ordered by most recent invocation. The latest row of 16 Mel values, score and trigger fields, and ring and history counters were checked as 26 little-endian int32 values per frame by hashing each batch against native C. All 538,470 frames matched, including 48,965 evaluated windows. The 4,890 English/background inputs yielded zero triggers under this reset protocol. They do not constitute a held-out false-alarm benchmark for the Mandarin model.

| Locally synthesized clip | First trigger from padded start | Maximum five-score sum |
| --- | ---: | ---: |
| 你好小智 · 0 | 2,200 ms | 47,285 |
| 你好小智 · 1 | 1,900 ms | 53,354 |
| 你好小明 · 0 | — | −41,854 |
| 你好小明 · 1 | — | −33,122 |

The four functional checks use two synthetic voices from the same [AISHELL-3 VITS export](https://huggingface.co/csukuangfj/vits-zh-aishell3/tree/ae95e353daa4b3fa413d5ec298532a1ae37300cc) named by the author. They are separate from the author’s held-out trials and may include voices used in fitting. The neural synthesizer ran offline only. [synthesis.py](synthesis.py) records the phonemes, timing, sample rate and seed. The fixed WAV hashes identify the exact inputs tested. A different synthesis runtime can produce different audio.

## Recheck

Serve the integrated site locally with a server that supports parallel requests, for example `python3 -m http.server 4307 --directory docs --bind 127.0.0.1`. The checks use Node.js, Playwright, Chrome or Chromium, a native C99 compiler and a 64-bit little-endian Python 3.12+ environment with NumPy 2. Set `PYTHON` or `CHROME` for custom paths. Use the unmodified [model](https://raw.githubusercontent.com/cailurus/ai-passport-xiaozhi-wake/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109/nihaoxiaozhi/mandarin.weights) subject to [its terms](https://github.com/cailurus/ai-passport-xiaozhi-wake/blob/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109/THIRD_PARTY.md). Keep it outside the published tree.

```sh
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
model=/path/to/mandarin.weights
test=/path/to/speech_commands_test_set_v0.02.tar.gz
node tools/wake-score/check.mjs --model "$model"
node tools/wake-score/check.mjs --model "$model" --archive "$test"
node tools/wake-score/chrome.mjs --model "$model"
```

The first command compares the 27 bundled WAVs. The second streams the complete archive through unmodified native NumPy and host C, then checks browser batches and the bundled clips’ individual stops. Add `--save` to that command to regenerate the summary, score table and display reference. The last check exercises both languages, review, real call paths, file selection and model verification in a fresh browser. It supplies the verified model locally by default. Add `--online` for a real fetch following the explicit model button.

For an optional rebuild, [samples.py](samples.py) takes the archive path. [pin.py](pin.py) refreshes reviewed file digests. [build.py](build.py) uses `WASI_CLANG` from WASI SDK 35.0 and `WASM_OPT` from Binaryen 134.0.0 with `BINARYEN_CORES=1`. The checked-in Wasm contains no model bytes. The optional synthesis script takes a directory containing the pinned `vits-aishell3.onnx` and `tokens.txt`, then an output directory. It used ONNX Runtime 1.24.2, NumPy 2.2.6 and SciPy 1.17.1 on arm64 macOS.

## 中文说明

**Marvin** 使用[原帖](https://x.com/xxm459259/status/2138254157052043514)的 271 字节 NumPy 表达式。可在波形下切换 PCM16 与除以 32,768 的输入，单步查看 32 帧频谱、11 个频带、逆变换后的十列和最终点积。20 个编码字节按 64 位整数计算九次方，再用小端顺序读出 160 个有符号权重。浏览器的 NumPy 默认索引宽度只有 32 位，展开式显式转为 64 位，并用语法树核对操作与原式一致。

公开函数只返回分数，未给出唤醒阈值。原帖报告 AUC 为 94.6%，具体划分和幅度处理未披露。我们把官方 v0.02 十二类测试包中 11 条 Marvin 当作正例，其余 4,879 条为负例，独立计算两种输入幅度下的排序 AUC，分别是 96.71% 和 98.09%。正例很少，单条录音即可明显影响结果。Chrome 与原生 NumPy 对照了全部 9,780 个分数，最大绝对差小于 6.1 × 10⁻¹²。页面保留 23 条原始录音，另支持最长 6 秒的本地 WAV。英文版只取首秒，不足补零。

**你好小智** 使用作者另行发布的[中文 C99 整数检测器](https://github.com/cailurus/ai-passport-xiaozhi-wake/blob/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109/MODEL.md)。英文 ROC 图中的 C99 实现尚未复现。中文参数共 4,680 字节。点击加载后浏览器直接向作者仓库索取，也可读取本地副本。参数先核对 SHA-256，音频始终在本机处理。运行到结束后点击执行过的第 601 行，即可回看触发一刻。再往前一步可以看到判定前的五次分数和。

每条录音独立重置，首尾各加 600 毫秒静音，按 20 毫秒分帧。64 帧窗口填满后，每五帧评分一次。五次分数和达到 5,900 时触发，之后 14 次评分进入冷却。网页继续输入以展示冷却状态。页面核验了 538,470 帧和其中 48,965 次评分，每帧最新 16 个梅尔值及十个判定和计数字段均与主机 C 版一致。四条中文样例使用作者注明的语音模型在离线环境合成，两条「你好小智」触发，两条「你好小明」未触发。它们只检查程序功能，不能据此推断真人、作者留出集或硬件表现。检测过程中不运行语音合成模型。
