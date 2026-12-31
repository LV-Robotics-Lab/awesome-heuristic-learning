# AlgoDig · Chinese isolated-word recognition

[Try #56](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?digClip=56#algodig) and [#450](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?digClip=450#algodig). Both are labeled 发展. Splitting the word into regions corrects the first prediction and spoils the second. Click a score to inspect its coefficients and the block contributions to that word. **Calls** lists four visits to the same return in `block`. Select one to see the waveform interval and the 984 values it just produced.

[Reverse H on #35](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?digClip=35&digReverse=1#algodig) tests the property in the author's [NumPy example](https://github.com/nickfast2025/AlgoDig/blob/10e7b09ab0c0fc0b288639a5928705198028f13a/digs/001-fisher/replication/temporal_pool.py#L31-L40). The 28 rows are reversed **after** computing time differences. The sound stays the same. Averaging all rows gives the same whole-word score up to rounding. The regional prediction changes from 可能 to 公司. This diagnostic is excluded from the benchmark.

## Scope and results

This is the [zh-CN ten-word task](https://github.com/nickfast2025/AlgoDig/blob/10e7b09ab0c0fc0b288639a5928705198028f13a/digs/001-fisher/replication/README.md) from nickfast2025/AlgoDig at `10e7b09ab0c0fc0b288639a5928705198028f13a`. Each language in the report has a separately fitted model. Only Chinese Fisher models were refitted here. We did not run the recurrent baselines, the English digit programs or the other languages.

| Chinese Fisher variant | Native Python correct | Chrome correct | Accuracy | Author's errors |
|---|---:|---:|---:|---:|
| Whole word, 984 features | 477 / 530 | 477 / 530 | 90.00% | 53 |
| Whole word and three regions, 3,936 features | 496 / 530 | 496 / 530 | 93.58% | 34 |

- The regional model corrected 23 mistakes and introduced 4. Both models were right on 473 clips and wrong on 30. The [per-clip table](predictions.csv) contains our own results. Indices follow the sorted, held-out audio digests, starting at 1. The class numbers 0–9 refer to 日本、大学、公司、可能、列表、政府、发展、一些、学院、提供 in that order.
- [Native checks](native.json) compare the [published language aggregates](https://github.com/nickfast2025/AlgoDig/blob/10e7b09ab0c0fc0b288639a5928705198028f13a/digs/001-fisher/replication/stats/languages.csv), counts of errors for all ten words and the multiset of 272 anonymous triples of recording count and both hit counts. The author uses table-local group keys, so the last check disregards order. Clip-, word- and speaker-averaged accuracies agreed for both main models and the two static-only controls. The author's single-word listing and batched code agreed on 530/530 decisions per main model on this machine.
- Both raw archives, train and test IDs and training labels matched the author's [SHA-256 manifest](https://github.com/nickfast2025/AlgoDig/blob/10e7b09ab0c0fc0b288639a5928705198028f13a/digs/001-fisher/replication/checksums/mswc.json). The two cepstral arrays generated on macOS arm64 differed in byte digest from the Windows run. The cause has not been isolated. The release gives no individual Fisher predictions and hashes a combined file that includes the recurrent models. Agreement with the author is established at the published aggregate level.
- [Chrome and CPython comparison](results.json) covers all 530 original held-out inputs, 13 additional reversed-H diagnostics and four WAV conversions of recording #56. All 1,094 ten-word rankings agreed. Across the 10,940 signed scores the maximum absolute error was 5.56 × 10⁻¹⁵ or less. The 534 forward runs also checked 27,140,016 scalar values at nine intermediate stages. The largest error was 1.46 × 10⁻¹¹ or less in 8 kHz samples, in the original 32,768 amplitude units. The 28-position cepstra, 20-channel inputs and standardized inputs matched exactly in these tests.
- [Interface checks](ui.json) exercise real step, play, pause, call selection, review, reset, scores, audio, local WAV files, both languages, narrow screens and the speech picker. The 13 selected recordings include one example classified correctly by both models for each word, #56, #450 and a shared failure (#5). Treat them as illustrations. The accuracy table uses all 530.

## What runs

[MLCommons MSWC](https://mlcommons.org/datasets/multilingual-spoken-words/) source data and the [original selection protocol](https://github.com/nickfast2025/AlgoDig/blob/10e7b09ab0c0fc0b288639a5928705198028f13a/digs/001-fisher/replication/many/plan.md) determine the split. The code regroups speakers, chooses ten words on training coverage and checks for duplicates across groups. There are 2,109 training recordings from 676 speakers and 530 held-out recordings from 272 disjoint speakers. The word labels are corpus annotations, which may contain segmentation errors.

[prepare.py](prepare.py) runs the pinned preprocessing, the exact `fisher` function from `many/train_many.py` and the author's `check_pool.verify`. It compiles just that training function and its clock helper from the mixed neural/Fisher script to avoid importing PyTorch. It writes the predictions before opening the test key for evaluation. The 24-component diagonal Gaussian mixture and ridge matrices were fitted locally. The seven float64 arrays contain **50,224 numbers or 401,792 parameter bytes**. The [NPZ archive](../../docs/lab/algodig/fisher.npz) takes 403,504 bytes. scikit-learn and training data are not loaded by the web app.

The [browser worker](../../docs/lab/algodig/engine.js) runs the [one-clip adapter](../../docs/lab/algodig/infer.py) with the original `describe`, `reduced`, `patches`, `contributions` and `pool` functions under CPython in WebAssembly. It receives only the waveform, its sample rate and the order switch. WAVs enter before polyphase resampling. A 25 ms window advances by 8 ms. The ten retained coefficients and their differences give 28 × 20 inputs. Each Gaussian contributes 41 values per position. The regional classifier includes the whole word with weight √0.6 and positions 1–12, 9–20 and 17–28 with weight √(0.4/3) each. Choose a score to inspect its signed terms. In the matrix display, G1 through G24 identify the Gaussian components. The coefficient and matrix indices are zero-based.

[bridge.py](../../docs/lab/algodig/bridge.py) reads hash-checked originals and inserts resumable stops after selected assignments and at return expressions. A list comprehension becomes an equivalent ordered loop to suspend inside each of its three calls. CPython monitoring captures function entries and named calls between stops. Operators such as matrix multiplication are shown by their source line. End and review use the same iterator and its measured snapshots. The code preserves each array before the next mutation. The tests compare with uninstrumented Python and verify all seven arrays displayed by the inspector in row-major order. The two regression matrices arrive from the native solver in column-major storage.

**Open WAV** reads a local 25 ms–6 s RIFF WAV, up to 10 MiB. Use mono or stereo PCM16/24/32 or IEEE float32 at one of the [supported rates](../../docs/lab/algodig/audio.js). Stereo is averaged. Use one of the ten spoken words in isolation. An out-of-vocabulary clip still gets a top choice. The signed scores are uncalibrated. Playback is separate from inference. Files remain in the tab and their names never appear in a link.

## Repeat the checks

Use an independent working folder outside the repository. The native check used CPython 3.11.18, libsndfile 1.2.2 and the [listed packages](requirements.txt). Chrome 159 used CPython 3.14.2, NumPy 2.4.6 and SciPy 1.18.0 via the site's existing Pyodide runtime. Other math libraries and audio decoders can change numerical results. Node 22 or newer, Playwright and a local Chromium browser are required for the web checks.

Read the [MSWC download conditions](https://mlcommons.org/datasets/multilingual-spoken-words/) first. All mirrors require that you agree not to attempt to identify any speaker. Once you agree, run from the repository root.

```sh
work="$(mktemp -d)"
python3.11 -m venv "$work/venv"
"$work/venv/bin/python" -m pip install -r tools/algodig/requirements.txt
nice -n 12 "$work/venv/bin/python" tools/algodig/prepare.py "$work" --download
nice -n 12 node tools/algodig/check.mjs "$work"
nice -n 12 node tools/algodig/ui.mjs "$work"
python3.11 tools/algodig/hashes.py | diff - docs/lab/algodig/hashes.js
```

Set `CHROME` to a browser executable to use it instead of Playwright's Chromium. The scripts use a fresh headless browser and a loopback-only server. The checks compare against the exact model distributed with this gallery, and also report agreement with a fresh fit. With cached inputs, omit `--download`. Source files go under `$work/src/digs/001-fisher/replication/` as specified in [sources.json](sources.json). The Chinese archives go in `$work/data/audio/zh-CN.tar.gz` and `$work/data/splits/zh-CN.tar.gz`. Reports go in `$work/results`. Keep the complete test corpus and intermediate arrays in the temporary folder. Only the selected 13 WAVs and the independently fitted Fisher parameters belong in the gallery.

[Attribution and changes](../../docs/lab/algodig/CREDITS.txt) · [upstream MIT license](../../docs/lab/algodig/LICENSE) · [author's license scope](https://github.com/nickfast2025/AlgoDig/blob/10e7b09ab0c0fc0b288639a5928705198028f13a/NOTICE.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original paper, tables, neural models and Windows weights are outside this distribution.

## 中文说明

[第 56 条](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&digClip=56#algodig) 和 [第 450 条](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&digClip=450#algodig) 的语料标签都是「发展」。前者从「大学」改对，后者恰好相反。点「调用」可回看四次 `block` 的实际返回，分别对应整词和三个相互重叠的区间。点击任意分数可以看对应权重、特征乘积和各分段的贡献。

[第 35 条倒序诊断](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&digClip=35&digReverse=1#algodig) 只把已经算出的 28 行 Fisher 贡献倒过来，保留原声和原差分。整词版仍判为「可能」，分段版从「可能」变为「公司」。这组诊断不计入测试准确率。

本页只复算作者十五种语言中的中文十分类任务。按原规则重新分组，训练集有 676 人的 2,109 条录音，留出集有另 272 人的 530 条。整词版答对 477 条，分段版答对 496 条，改对 23 条、改错 4 条。原始压缩包、录音编号及训练标签的摘要与作者记录一致。两份倒谱数组的字节摘要有差异，原因尚未确定。公开的逐词统计、匿名组命中数分布及各平均准确率都能核对。作者未公开独立的逐条 Fisher 预测，不能据此认定与作者逐样本完全相同。

本地 Python 和 Chrome 对 530 条录音、13 次倒序和 4 种 WAV 转换共 1,094 组十词排序逐一核对，结果全部一致。程序只读取波形、采样率和顺序开关。参数由原训练代码重新拟合，7 组数组共 50,224 个双精度数。语音、程序与许可见[署名说明](../../docs/lab/algodig/CREDITS.txt)。请勿尝试识别任何录音者。

可打开本地 25 毫秒至 6 秒的单声道或立体声 WAV，支持常见采样率下的 16、24、32 位整数或 32 位浮点格式。文件只在浏览器内处理。输入其他内容也会从十个词里选一个，分数没有经过概率校准。上面的命令可复核训练、浏览器预测及操作同步。
