# One turn before the push

Run [the demonstration](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?domino=50006#domino), [a rescue](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?domino=36001#domino) or [a regression](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?domino=36009#domino). You can also enter any seed in 36000–36999 or 65000–65255. Drag to rotate both cameras together.

In the example the initial push topples seven tiles. The program chooses tile 7, turns it by **+56.4°**, and the push now topples all 14. Python returns index 6 and an **absolute** yaw near 0.9952 radians. The label on the lower board shows the **change** relative to the upper board. Once a board has a verdict, it stays on its final frame while the other one continues.

[示例 50006](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&domino=50006#domino) 的上排只倒了 7 张。下排只把第 7 张转动约 56.4°，14 张就全倒了。点“权重”能看到同一串 30 个字节怎样给每张牌打分。用[开局 36009](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&domino=36009#domino) 试试反例，原本能全倒，转动后反而只能倒 11 张。两排的相机可同步旋转，已经结束的一排会停在末帧。

## What was learned?

The [author’s report](https://github.com/manifrold/domino-467b/tree/7600e2a88e75a5a5bbb952c4e8a658ba9919d612) describes a discrete search over geometric terms and quantized coefficients. A [separate validation set](https://github.com/manifrold/domino-467b/blob/7600e2a88e75a5a5bbb952c4e8a658ba9919d612/evolve/frozen.json) selected the first refinement. On those 384 layouts the original arrangement passed 188 times. The selected rule rescued 127 and spoiled three, for 312 completions. The site runs the frozen decision and the physical test. It does not repeat the search.

- The [467 bytes](https://github.com/manifrold/domino-467b/blob/7600e2a88e75a5a5bbb952c4e8a658ba9919d612/evolve/final.py) include the Python policy and the weights. NumPy, the simulator, the scene generator and the viewer are separate.
- The policy sees the center and yaw of every tile once. For each gap it compares the displacement in two local coordinate systems and looks one gap back. It combines these measurements into 30 features. Each byte minus 79 supplies a signed coefficient. The highest dot product determines which interior tile to aim at its next neighbor.
- The upper and lower chains start with identical positions and identical initial velocities. Only the chosen yaw changes. MuJoCo advances at 3 ms per step. Every 33 steps each board marks tiles that have tilted beyond 30°. Every tile must have crossed that threshold at a check, and the last tile must currently tilt more than 60°. The time limit is 7 times the number of tiles plus 5 checks.
- The [viewer](../../docs/lab/domino/) draws poses every 11 physics steps. Each worker pause retains the actual arrays for that step. The call history can be expanded to see which board stepped. Tile markings and colors are visual aids. The 3D contact boxes have half sizes 0.08, 0.21 and 0.5 in tile-height units.

## Paired runs

| Layouts | Untouched | Turned | Rescued | Spoiled |
| --- | ---: | ---: | ---: | ---: |
| [14 tiles, friction 0.62](https://github.com/manifrold/domino-467b/blob/7600e2a88e75a5a5bbb952c4e8a658ba9919d612/evolve/new-paired.csv) | 466/1,000 | 781/1,000 | 327 | 12 |
| [20 tiles, friction 0.47 or 0.77](https://github.com/manifrold/domino-467b/blob/7600e2a88e75a5a5bbb952c4e8a658ba9919d612/evolve/shift2-paired.csv) | 124/256 | 198/256 | 75 | 1 |

The separate example 50006 contributes to neither row. A score of 781/1,000 here also matches the earlier 455-byte checkpoint. The label 467 B identifies the deployed source.

[Per-layout comparisons](trials.csv) include both actions, their furthest marked index, counts and check numbers. [Numerical differences](results.json) use an absolute tolerance of 10⁻¹² rad for yaw and exact comparison for all discrete fields. The browser receives no published outcomes or actions.

The native results agreed with the two pinned tables on every field under these tolerances. In Chrome 159.0.8154.113 with FMA, every choice, yaw, completion, furthest index and marked count matched native across all 1,257 starts. Three lower boards finished at a different check. The native and browser counts were 40 and 41 for [36866](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?domino=36866#domino), 40 and 39 for [36870](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?domino=36870#domino), and 65 and 63 for [65133](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?domino=65133#domino). Matching the discrete outcomes does not establish identical trajectories.

## Reproduce

Use Python 3.12 with NumPy 2.2.6 and MuJoCo 3.15.0. The native script checks the three executable source files. The browser fetches those same pinned files and verifies SHA-256 before running the selected definitions. A small adaptor instruments the original functions and connects MuJoCo calls to the two WebAssembly worlds. The three compiled scenes are supplied with the viewer. Use `--build` on the native command only to regenerate them.

```sh
git clone https://github.com/manifrold/domino-467b /tmp/domino-467b
git -C /tmp/domino-467b checkout --detach 7600e2a88e75a5a5bbb952c4e8a658ba9919d612
mkdir -p /tmp/paired-dominoes
python3 tools/domino/native.py /tmp/domino-467b --out /tmp/paired-dominoes/native.csv
node tools/preview.mjs 4294
```

In another terminal with Playwright, playwright-core and Chrome available, run the following from the project root. The browser command resumes an existing CSV by skipping seeds already present. Use a new output directory for an independent run.

```sh
node tools/domino/browser.mjs http://127.0.0.1:4294/ /tmp/paired-dominoes/chrome.csv
python3 tools/domino/compare.py /tmp/domino-467b /tmp/paired-dominoes --out /tmp/paired-dominoes
node tools/domino/ui.mjs http://127.0.0.1:4294/ en
node tools/domino/ui.mjs http://127.0.0.1:4294/ zh
```
