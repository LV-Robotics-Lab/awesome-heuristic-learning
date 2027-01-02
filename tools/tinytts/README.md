# tinyTTS · Mandarin and English

[Try the browser demo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#tinytts) · [Original Python](https://github.com/nanguoyu/tinyTTS/blob/9d36446d894eedd3def872fd847f3a336da7c134/zh_tts.py) · [Reference results](verified.json) · [MIT license](../../docs/lab/tinytts/LICENSE)

Enter a short phrase or choose an example. **Synthesize** runs nanguoyu's 98,237-byte Python file in a local Pyodide worker. **Listen** plays the entire output. Selecting a tile plays its exact time slice. The program uses no microphone or external speech service. Speech only plays on request.

## Reading the tiles

- A Mandarin tile represents one character after pronunciation lookup and tone changes. Try 你好世界. The first two controls are T2 and T6, a rising tone and a short third tone. T5 is neutral.
- An English tile shows the phone ID that the source uses to look up its acoustic template. A single word often has several tiles. Unsupported characters can be skipped by the source.
- The curves show pitch controls in Hz. Unvoiced frames can still carry a control value. The frame spacing is 128 samples, or 8 ms. Interpolated controls update when the smoother reaches each unit. Individual slices follow those frame boundaries and can contain neighboring sound because the vocoder overlaps pulses and noise.
- During rendering, the waveform shows peaks of the output buffer at sampled steps. Once complete it shows the final PCM. The vertical scale fits the current peak. The audio uses the original 16 kHz mono samples.

The worker verifies the [source](../../docs/lab/tinytts/zh_tts.py) before instrumenting a copy in memory. [Observer hooks](../../docs/lab/tinytts/observe.py) sample selected Python statements, including the last active noise frame in each unit. **Calls** counts Python function entries within the source file between stops. The browser replays captured values once the phrase has rendered. **Original** includes the complete compressed tables.

## Verification

From the repository root, run `python3 -B tools/tinytts/verify.py` with CPython. The script runs the unmodified engine and the instrumented copy separately. It compares SHA-256 for each complete WAV and checks sample boundaries and trace positions. The [six reference cases](verified.json) include bilingual text, punctuation and a question. 你好世界 has 13,696 samples and Hello has 6,912. This checks signal reproduction. It does not measure recognition accuracy.

To check the browser worker, serve the repository root with `python3 -m http.server 8000 --bind 127.0.0.1` and open [the local check](http://127.0.0.1:8000/tools/tinytts/verify.html). This also checks the [993-byte engine](../tts993/README.md) without playing audio.
