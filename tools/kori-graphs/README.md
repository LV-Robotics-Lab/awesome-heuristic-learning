# Two questions about a graph

[Color the queens](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kgTask=color&kgGraph=queen12_12&kgMode=6#kori-graphs) or [inspect a clique](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kgTask=clique&kgGraph=brock200_1&kgMode=3#kori-graphs).

In coloring, a queen attacks every square along its row, column and two diagonals. Each attack is an edge. Give the squares as few colors as possible while keeping both ends of each edge different. On the 12 × 12 board, compare a greedy coloring with the hybrid's use of reflections. Select **By line** to see the four placements separately. Hover over a square or tap it to check the attacks.

For a clique, find as many vertices as possible such that every pair shares an edge. Blue candidates can join immediately. An orange candidate needs one member to leave first. Select the search phase to inspect what greedy, local and spectral search each contributed. A larger answer wins. Both tasks accept the same 78 graphs. The original suites have no graphs in common, so experiments on the other suite display **Extra trial** with a blank author score.

## What changed during development

Kori's [paired comparisons](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/EXPERIMENTS.md#L98) document two revisions. Adding a route that exploits board symmetry helped on the square queen subset, increasing target hits from 18 to 30 across 36 starts. Screening candidate cliques by the way outside vertices connect to them raised the reported target count from 84 to 101. The [experiment instructions](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/optimization/USAGE.md) give the modes and CPU budgets. The published evidence consists of programs and paired results. The gallery makes no inference about individual prompts.

## What runs

Each selection sends the graph's adjacency bits, dimensions, seed and mode to a browser worker. It runs the selected C++ search first and tries the other modes on that input in succession. The score table stays in the page and only supplies the author comparison and target. Candidate decisions come from the compiled program. The source viewer uses the six unmodified files at the linked revision.

[build.py](build.py) adapts standard input and output to WebAssembly buffers, exposes the search clock and inserts hooks at decision points. Coloring reads undirected edge pairs in lower-triangle order. Clique reads the binary triangle and applies its own seeded relabeling. The display numbers vertices and colors from 1. Original C++ indices begin at 0.

A first pass searches under a wall-clock budget. A second pass repeats the same cutoff decisions while collecting the trace. For each clock threshold it records the first call that crossed it. [probe.hpp](probe.hpp) rejects a replay if the final coloring or clique, search counts or clock-call count differ. Loading, drawing, collecting the second trace and running the other modes are outside the displayed search time.

The animation follows selected attempts in search order. It includes the starting coloring, applicable board shortcuts, selected reductions and repairs, or the strongest retained result of each clique phase. It can show a failed attempt before returning to the best legal answer. Long phases skip decisions during automatic playback. Pause to step through each retained decision or its source lines. The slider reconstructs earlier graph states from the same operations. The viewer omits unselected restarts and internal linear algebra calls.

## Verification

A hit means that the returned objective exactly equals the reference in the author's table. A valid solution may miss that reference. The table counts hits in one run per configuration for each environment, using seeds 137, 353 and 701.

| Task and mode | Runs | Author | Native CPU | Chrome Wasm |
| --- | ---: | ---: | ---: | ---: |
| Coloring 0 · DSATUR | 132 | 9 | 9 | 9 |
| Coloring 1 · TabuCol | 132 | 62 | 60 | 61 |
| Coloring 6 · Hybrid | 132 | 71 | 72 | 72 |
| Clique 0 · GRASP | 102 | 72 | 74 | 73 |
| Clique 1 · Local | 102 | 81 | 85 | 85 |
| Clique 4 · Mixed | 102 | 84 | 88 | 87 |
| Clique 3 · Spectral | 102 | 101 | 102 | 90 |

- [native.json](native.json) records the original C++17 executables built with Apple Clang 21 and Accelerate. A fresh process ran each of 804 rows. All answers passed graph checks and 698 matched the author's objective exactly.
- [verified.json](verified.json) records Chrome 159 results, clock cutoffs and input hashes. All 804 final answers passed graph checks and matched the observer replay in full. The trace checks covered 5,719,002 retained decisions, 57,955 sampled reconstruction points and a winning sequence for each answer. Seven extra runs checked switching the graph suite.
- [ui.json](ui.json) covers both languages across 64 layouts, all seven modes, source and call navigation, seeking, playback and switching showcases. Two complete selected traces covered 1,369 and 810 line stops.

Native search targets 150 ms of CPU time per coloring and 180 ms per clique. Chrome uses the same numerical targets in elapsed time. The checks occur between pieces of work. A single eigendecomposition can exceed the entire budget on a large graph and leave no time for local refinement. Chrome uses Netlib CLAPACK in place of the native system LAPACK. The results vary with machine speed, scheduling, numerical libraries and when the search first sees its deadline.

[replay.json](replay.json) isolates the effects of different stopping times. [replay.py](replay.py) builds separate native executables from upstream code, replacing only the clock and printing its call count. With the browser's cutoff call numbers, all 804 objectives matched the browser. Search counts agreed in 801 cases. All three discrepancies were spectral searches on `keller4`. This check compares objective and counters. Only the browser's internal observer comparison requires identical solution vectors.

## Sources and build

- [Kori source and result tables](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/extensions/optimization) under the [original license](../../docs/lab/kori-graphs/LICENSE.txt).
- [CMU coloring instances](https://mat.tepper.cmu.edu/COLOR/instances.html) and [DIMACS clique instances mirrored by NPBench](https://github.com/dynaroars/npbench/tree/258af6d9bb872fc4cc10d88f0ba034fcf9ed303a/instances/clique/DIMACS_cliques). [graphs.json](../../docs/lab/kori-graphs/graphs.json) lists filenames and SHA-256 digests. [prepare.py](prepare.py) removes headers and packs each graph's unique undirected edges into a lower-triangular bitset. Original benchmark attribution and terms apply.
- [Netlib CLAPACK](https://netlib.org/clapack/) for `DSYEVD`. [lapack.py](lapack.py) builds its dependencies, adjusts f2c signatures for the Wasm ABI and traps unsupported Fortran formatted output. Notices for [CLAPACK](../../docs/lab/kori-graphs/CLAPACK-LICENSE.txt), [f2c](../../docs/lab/kori-graphs/f2c-LICENSE.txt) and [Emscripten](../../docs/lab/kori-graphs/Emscripten-LICENSE.txt) accompany the compiled files.

From the repository root, use Python 3.12+, a C++17 compiler with Accelerate or LAPACK/BLAS, a configured Emscripten SDK (tested with 4.0.23-git), Node.js, Playwright and Chrome. Set `EMSCRIPTEN` to the SDK folder containing `em++`.

```sh
work=$(mktemp -d)
git clone --filter=blob:none --no-checkout https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$work/upstream"
git clone --filter=blob:none --no-checkout https://github.com/dynaroars/npbench.git "$work/np"
git -C "$work/np" checkout 258af6d9bb872fc4cc10d88f0ba034fcf9ed303a -- instances/clique/DIMACS_cliques
curl -fsSL https://mat.tepper.cmu.edu/COLOR/instances/instances.tar -o "$work/instances.tar"
curl -fsSL https://netlib.org/clapack/clapack-3.2.1-CMAKE.tgz -o "$work/clapack-3.2.1-CMAKE.tgz"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 python3 -B tools/kori-graphs/prepare.py "$work/upstream" "$work"
nice -n 12 python3 -B tools/kori-graphs/native.py "$work"
nice -n 12 python3 -B tools/kori-graphs/lapack.py "$work" "$EMSCRIPTEN"
nice -n 12 python3 -B tools/kori-graphs/build.py "$work" "$EMSCRIPTEN"
```

Start `python3 -m http.server 4325 --bind 127.0.0.1 --directory docs` in a second terminal. Set `KG_URL` to a different site root with a trailing slash if needed. The verification commands replace the local reports with a new timed run.

```sh
HP_BROWSER=chrome nice -n 12 node tools/kori-graphs/verify.mjs
nice -n 12 python3 -B tools/kori-graphs/replay.py "$work"
HP_BROWSER=chrome nice -n 12 node tools/kori-graphs/ui.mjs
```

Use `kgTask=color` or `kgTask=clique`, `kgGraph` from the manifest, `kgMode` from the table and `kgSeed=137`, `353` or `701`. Optional `kgCue=first` and `kgCue=end` pause playback at the corresponding decision. `kgCue=lines` starts in single-line mode.
