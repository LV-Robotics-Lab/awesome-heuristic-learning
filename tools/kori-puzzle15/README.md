# Kori · Fifteen puzzle

[Try Korf 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?p15Set=korf&p15Case=1&p15Mode=4#kori-puzzle15) · [Solver](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/extensions/puzzle15) · [Native and browser comparison](verified.json) · [Browser controls](ui.json)

The blank is the empty square. Move it to the upper left and line up tiles 1 through 15 in reading order. Each slide costs one. IDA* stops exploring a branch when the depth plus a lower bound on remaining moves exceeds the current threshold.

[The experiment](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/EXPERIMENTS.md#L85) compares successive lower bounds with a fixed allowance of four million expansions per board. The source and score tables document the changes and outcomes. They do not establish a turn-by-turn history of the coding agent.

| Mode | Lower bound | Korf solved | Generated solved | Korf 1 expansions |
| --- | --- | ---: | ---: | ---: |
| 1 | Manhattan distance plus line conflicts | 52/100 | 60/100 | 4,000,000, unresolved |
| 2 | One partition of five-tile groups and its transpose | 87/100 | 88/100 | 912,136 |
| 4 | Maximum across three partitions and their transposes | 100/100 | 98/100 | 43,583 |

Both pattern modes solve Korf 1 in 57 moves. The stronger bound cuts more branches. Table construction runs separately in the browser worker and is excluded from expansion counts.

## Read the board

* Choose a mode or a threshold. The three counts come from live searches of the same board. A limit means the solver reached its expansion budget.
* Colors identify the three disjoint tile groups. The matching sums give the cost bound for each group. Select a partition to pin its colors and select it again to follow the maximum. A superscript T marks a transpose.
* **Moves** animates the final descent for the selected threshold. That is the solution for a solved round and the last attempt for an unresolved round. The bottom row shows alternative blank moves from the parent. Select a visited neighbor to inspect that recursive call. The terminal row links back to recent positions.
* **By line** follows the recorded branch and adjacent choices through swaps, pattern updates, calls and returns. The original program restores the parent board on return, even when it found the answer. **Original** opens the two source files. **Explain** gives the search rules.

The worker runs the original search and both heuristic kernels compiled to WebAssembly. [build.py](build.py) adapts I/O and timing and inserts [observation hooks](probe.hpp). Each threshold keeps its final descending call stack, the neighbors actually visited at each retained depth and the number of expansions spent in each earlier subtree. Displayed stops interpolate no tile positions between unrelated states. They select source lines from recorded events and reconstruct intermediate values using the same C++ score tables. Earlier subtrees are summarized by their counts. The UI inspects a completed search, with no instrumentation of the browser's native call stack.

## Evidence

The independent native executable uses untouched C++17. In Chrome, all 600 runs agreed with native on blank movement strings, expansion totals and final thresholds. The [published CSV](../../docs/lab/kori-puzzle15/scores.csv) gives exact generated solutions and Korf lengths. For Korf the native rerun supplies the path comparison. The [Korf input file](https://github.com/Lee-Li-404/15Puzzle_Search/blob/e17d87a7058198e190fbc4e67700f1630c693280/test_full.txt) is pinned in [prepare.py](prepare.py). The second set comes from the original generator with seed 286954. The solver reads board numbers only.

* 485 solved, 115 exhausted, 25,063 legal slides replayed. CPU time is excluded from equality checks.
* 4,077 threshold rounds, 54,977 retained nodes, 95,645 attempted children and 1,650,781 selected source stops checked.
* Chrome stepped through the full Korf 1 mode 4 solution and 1,889 final-round source stops. The test checks each displayed swap and restoration, source navigation, playback, threshold switching and 56 layout checks in English and Chinese.

## Reproduce

Run from the repository root with Python 3, Git, a C++17 compiler, Emscripten, Node, Playwright and Chrome. Point `EMSCRIPTEN` at the folder containing `em++`. These commands regenerate the inputs, Wasm and verification records.

```sh
work=$(mktemp -d)
git clone --filter=blob:none --no-checkout https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$work/upstream"
git clone --filter=blob:none --no-checkout https://github.com/Lee-Li-404/15Puzzle_Search.git "$work/korf"
nice -n 12 python3 -B tools/kori-puzzle15/prepare.py "$work/upstream" "$work"
nice -n 12 python3 -B tools/kori-puzzle15/build.py "$work" "$EMSCRIPTEN"
# Start the server in another terminal from this repository root.
# python3 -m http.server 4325 --bind 127.0.0.1 --directory docs
HP_BROWSER=chrome nice -n 12 node tools/kori-puzzle15/verify.mjs "$work/native.json"
HP_BROWSER=chrome nice -n 12 node tools/kori-puzzle15/ui.mjs
```

Set `P15_URL` to use another site root with a trailing slash. Links accept `p15Set=korf|generated`, `p15Case=1..100`, `p15Mode=1|2|4` and `p15Cue=first|end|lines`. The default plays moves automatically unless reduced motion is requested.

The [upstream license](../../docs/lab/kori-puzzle15/LICENSE.txt) and [Emscripten notices](../../docs/lab/kori-puzzle15/Emscripten-LICENSE.txt) travel with the browser files.
