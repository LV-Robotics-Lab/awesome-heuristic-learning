# Go2 Three Hits

[Chorispora’s C++ policy and simulator](https://github.com/Chorispora/go2-three-hits/tree/d42639ec3598a6a9fe2bf3f7b8f17d4dc64c63f9) ran on macOS arm64 with MuJoCo 4.2.0 and NumPy 2.6.0. The simulator compiles the 4,195-byte source using the host C++17 compiler. It has no access to the reported scores. The comparator reads them after simulation.

Run from this directory with Python 3.12 and the pinned project checkout as `$SRC`.

```sh
python native.py "$SRC" trials.csv
python report.py "$SRC" trials.csv > result.json
```

The 500 seeds are paired across four conditions. [All 2,000 records](native.json) matched the published CSV on every field, including impact times, release times, impulses and the final offsets. The digests cover lists of string-valued records sorted by condition and seed. Floating-point and contact details can vary on different machines.

| Condition | Passes | Decisive failure |
| --- | ---: | --- |
| Course | 500/500 | — |
| Unitree | 500/500 | — |
| Stock | 499/500 | Seed 90031399 reached 55.06° of tilt at 4.084 s. |
| Stress | 499/500 | Seed 90031174 crossed 6.4 m at 8.808 s, 32.90 cm off center. The finish permits 30 cm. |

These tests measure locomotion in MuJoCo. The author has published no hardware test in this release.

## Try three runs

Pause at the [first contact](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=hits&test=course&seed=90031000#go2) with **Hit 1**. In the default run the first force sample is 942 N at 2.870 s. Its contribution to impulse is about 1.88 N·s. The next ticks bring that impact to 16.5 N·s. Compare the measured offset with what Go2 estimates while its feet slip. Only the evaluator reads the true lateral position.

Try the [stock feet](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=hits&test=stock&seed=90031399#go2) or [sensor noise and delay](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=hits&test=stress&seed=90031174#go2) to see the two failures above. All 500 seeds are available in each setting.

## What happens in the browser

The worker reconstructs the model XML and the initial pose from the upstream Python generators. Each package stores only the inputs for one group. **Stress** runs the original noise draws with NumPy in Pyodide. MuJoCo 4.2.0 advances the model every 2 ms. JavaScript implements the outer experiment loop, delayed controls, contact integration and scoring in the order used by `sim.py`. The C++ controller runs as WebAssembly. Rendering uses a separate MuJoCo data object so a request for a pose cannot change the control inputs.

**Calls** shows the recorded sequence for the current tick. Open a row to inspect the corresponding sensor read, odometry update, leg and joint iteration or contact. **Step line** visits recorded statements in order. The pose stays at the input state until `mj_step2` applies the torques. **+2 ms** completes the current tick or advances one. The display samples completed ticks during continuous playback.

## Rebuild and verify

Use [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) and the native environment above. From the project root serve `docs` with `node tools/preview.mjs 4292`. In a second terminal, from this directory with Playwright and Chrome installed, run

```sh
python pack.py "$SRC" "$WASI_SDK_PATH/bin/clang++"
node browser.cjs http://127.0.0.1:4292/ browser.csv
python compare.py trials.csv browser.csv 159.0.8154.113
node ui.cjs http://127.0.0.1:4292/
```

Use the Chrome version printed by the runner in the third command. Start with an empty output path for a new build. The runner resumes a partial file by seed and setting.

[Chrome results](browser.json) agree with all 2,000 native verdicts and stop reasons. The largest difference in final lateral position was 0.0076 mm. Within Chrome, both the original and instrumented C++ controllers received identical sensor packets for 8,419,383 ticks. Their 12 torques and 22 state values agreed on every tick. The [source notes](../../docs/lab/go2/hits/SOURCE.md) identify the two Go2 models. The [controller](../../docs/lab/go2/hits/LICENSE.txt), [Menagerie model](../../docs/lab/go2/hits/model-LICENSE.txt) and [Unitree model](../../docs/lab/go2/hits/unitree-LICENSE.txt) retain their upstream licenses.
