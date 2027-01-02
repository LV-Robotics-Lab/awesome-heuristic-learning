# Mandarin speech in 993 bytes

[Try the browser demo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#tts993) · [Original release](https://github.com/Riverotime/tts-993b-zh/tree/817235e6baf164be45260621b0aa202611e2f7cb) · [Reference results](verified.json) · [Apache 2.0 license](../../docs/lab/tts993/LICENSE)

Choose an example or enter up to 12 syllables with tone digits 1–5, such as `ma1 ma2 ma3 ma4`. **Synthesize** runs the Python source in a local worker. **Listen** plays the phrase. Select a tile to hear its time slice. No audio plays automatically.

Riverotime's [993-byte program](../../docs/lab/tts993/tts999_v3.py) contains the acoustic logic and 78 packed bytes. The release also uses NumPy and a separate [front end](../../docs/lab/tts993/demo.py) that converts pinyin to the engine's phonetic notation and writes 16-bit PCM at 16 kHz. The browser uses that front end, validates short numbered input, and seeds NumPy with 12 before each run to make the noise reproducible. This demo covers the Mandarin 993-byte engine only.

## From syllables to samples

- The front end turns `shi4` into `sh-iii4`. The short engine successively replaces symbols and reads the consonant, vowel and tone parameters.
- A tile includes the initial and final. Each control frame spans 125 samples. The program adds pauses and interpolates from the first to the final control point. The complete audio therefore has 125 times the frame count minus 125 samples.
- The curves show the pitch control derived from the fundamental phase increment. The conversion to Hz is `0.4 × 0.26 × 2^p × 16000 / (2π)`. The final curves use the smoothed controls sampled at each frame start. A pitch control can be present when the voiced component is silent.
- The original last line computes the entire signal at once, including 23 harmonics and filtered noise. The trace samples the vowel loop at its final iteration and the signal after normalization. **Original** shows the complete source of both Python files. **Calls** counts function entries in these two files between stops. The [observer](../../docs/lab/tinytts/observe.py) collects values in memory for replay.

## Verification

From the repository root, run `python3 -B tools/tts993/verify.py` using CPython and NumPy. The [five reference phrases](verified.json) were generated with NumPy 2.3.5. The browser uses NumPy 2.4.6 through Pyodide. At seed 12, `ni3 hao3 shi4 jie4` produces 15,250 samples. The SHA-256 checks cover complete WAVs and the browser check compares trace positions and syllable boundaries. They do not evaluate intelligibility or repeat the author's speech recognition benchmark.

For both engines, serve the repository root with `python3 -m http.server 8000 --bind 127.0.0.1` and open [the local check](http://127.0.0.1:8000/tools/tinytts/verify.html).
