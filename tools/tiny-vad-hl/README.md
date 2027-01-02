# Tiny VAD

[Compare both detectors](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?vadClip=pair#tiny-vad-hl) · [Original project](https://github.com/LIHUA919/tiny-vad-hl/tree/bc5ec828f6ab7007d8f200bf07b2b5e9beeeaf9a) · [Frame decisions](verified.json)

Does this 30 ms slice contain speech? Both programs take the same 480 mono samples at 16 kHz, update their own history and return a signed score. A positive score marks speech. Select **7 disagreements** in the default clip to visit the first split at 360–390 ms. A scores −0.142 and B scores +0.178. Listen to the original, then switch to **A only** or **B only** to hear which frames each detector keeps. Muting preserves the timeline.

| Detector | Computation | State |
| --- | --- | --- |
| [A · 497 bytes](../../docs/lab/tiny-vad-hl/vad_a.py) | Groups samples in fives, measures 18 frequency responses and combines their changes with waveform differences | Up to 14 frames |
| [B · 434 bytes](../../docs/lab/tiny-vad-hl/vad_b.py) | Applies a Hann window and a real FFT, then scores changes in selected frequency bands | 13 frames, initially filled with copies of the first frame |

[LIHUA919’s search](https://github.com/LIHUA919/tiny-vad-hl/blob/bc5ec828f6ab7007d8f200bf07b2b5e9beeeaf9a/METHODS.md) enumerated structures, mutated constants and calibrated thresholds using recorded data. The two frozen Python files contain all coefficients. The displayed byte counts cover each file and exclude the Python runtime and NumPy.

## Reading a frame

Select a detector to open its trace at the same frame. **Calls** shows the instrumented Python call sites and **Step line** advances to the next recorded evaluation. A records each of its 18 bands separately, with one stop after the 96 updates in each inner loop. **Explain** shows the signed contributions to the margin in source order. **Original** shows the complete Python file. The orange and green frequency bars use the log levels over each detector’s floor and scale separately to each recording. The marker below each margin centers on zero.

The worker verifies the source hashes and runs the programs in Pyodide with NumPy. It computes frame decisions and records intermediate values before playback. The waveform, voice intervals, spectral displays and trace share a single cursor. Automatic review starts silently at quarter speed. **Listen** plays audio at its original rate. **Open WAV** accepts local 16 kHz mono PCM16 WAV files up to 16 MB, analyzes the first 12 seconds and ignores any incomplete final frame. The file stays on the device.

## Verification

| Input | Complete frames | Browser decisions matching CPython | Frames where A and B differ |
| --- | ---: | ---: | ---: |
| 24 individual recordings | 781 | 1,562 / 1,562 | 42 |
| Joined “yes” and “up” recording | 62 | 124 / 124 | 7 |

The maximum absolute score differences across these checks were 2.14 × 10⁻¹⁴ or less for A and 1.07 × 10⁻¹⁴ or less for B. The joined clip uses the same two recordings with continuous state across the join. These recordings have word labels only. The comparison establishes reproducible frame decisions. It does not measure detection accuracy or reproduce the original holdout. The author’s [audit](https://github.com/LIHUA919/tiny-vad-hl/blob/bc5ec828f6ab7007d8f200bf07b2b5e9beeeaf9a/ERRATA.md) identifies 145 speech-labeled development frames that became silent in PCM16 conversion. The effect on the original holdout remains unknown.

### Repeat the checks

Use Python 3.12 with NumPy 2.6.0 and Node.js with Playwright and Chrome. Start `node tools/preview.mjs 4325` from the repository root. In another terminal at the same location, run

```sh
work=$(mktemp -d)
python3 -B tools/tiny-vad-hl/native.py "$work/native.json"
node tools/tiny-vad-hl/compare.mjs "$work/native.json" http://127.0.0.1:4325/
node tools/tiny-vad-hl/ui.cjs http://127.0.0.1:4325/
```

The native test checks original and instrumented scores and state. Chrome independently runs both versions, checks signed contributions and compares every frame with the native output. The generated JSON codes a frame as 0 for neither, 1 for A only, 2 for B only and 3 for both. The UI test covers frame inspection, detector and recording changes, playback, local WAV handling and both interface languages.

The [original Python files](https://github.com/LIHUA919/tiny-vad-hl/tree/bc5ec828f6ab7007d8f200bf07b2b5e9beeeaf9a) are © 2026 LIHUA919 under the [MIT license](../../docs/lab/tiny-vad-hl/LICENSE.txt). The recordings come from Pete Warden’s [Speech Commands v0.01](https://huggingface.co/datasets/google/speech_commands), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The gallery preserves [recording names and digests](../../docs/lab/commands/inputs.js). The joined example concatenates `yes/022cd682_nohash_0.wav` and `up/0c40e715_nohash_0.wav` in memory.

## 中文说明

两个程序读取相同的 30 毫秒音频帧，判断其中是否有语音。点击「查看分歧」，可逐一比较两者判定不同的时刻。选择 A 或 B 可查看该帧的实测中间值和完整源码。选择「调用」后可以回看 A 对不同频带的计算过程。试听时，「仅 A」或「仅 B」保留对应程序判定为语音的片段，其余时段静音。

浏览器和原生 Python 对 24 段独立录音以及其中两段拼接而成的连续录音共做了 1,686 次判断，结果逐次一致。共享录音缺少逐帧语音真值，因此这里无法计算准确率。
