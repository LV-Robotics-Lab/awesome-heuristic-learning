# Which switch should move next?

[Set cover](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?setTask=cover&setCase=scp42&setMode=5&setSeed=431#kori-sets) · [Max-Cut](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?setTask=cut&setCase=G22&setMode=4&setSeed=401#kori-sets) · [Upstream comparison](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/optimization/USAGE.md) · [Reproduction results](verified.json)

**Set cover.** Every lamp needs power. Each switch costs a fixed fee and supplies a particular set of lamps. On `scp42` with seed 431 the first switch costs 1 and lights six lamps. The first complete solution costs 534. Press **First** and then **Undo** to see the solver disconnect some switches and try a cheaper repair. Compare mode 2 with mode 5. The latter skips a switch if its fee exceeds twice the cheapest fee for the lamp under repair. At the deadline the solver returns the lowest-cost complete solution.

**Max-Cut.** Each switch goes to A or B. Cables score their signed weight only when the endpoints are on opposite sides. Select `G22` with seed 401 and press **Merge**. Mode 4 compares the current restart’s best partition with the best partition found so far. Among switches where the two disagree, each connected group can be flipped independently. A group swap changes only the crossing status of cables at its boundary. Positive changes are accepted, negative changes rejected and ties settled randomly. Compare mode 3, which omits this merge. Try `G64` for a mix of positive and negative cables.

Each lamp or endpoint uses the dataset’s one-based index. The central wires are a window into the selected switch’s actual connections. The counter gives displayed and total connections. On the right, the miniature panel shows all lamps or all switch sides. Use the upper slider to inspect a switch and the lower slider to review recorded decisions. An inspection never changes a solution. The panel illustrates the objective and adds no electrical constraints. Publication scores and reference values stay outside the solver.

## Checked outcomes

The browser runs the original [cover](../../docs/lab/kori-sets/cover.cpp.txt) and [cut](../../docs/lab/kori-sets/cut.cpp.txt) kernels from commit `1eee18e784b768a96a762386da5f245502f4fa72` under the [MIT license](../../docs/lab/kori-sets/LICENSE.txt). The authors documented the algorithms and measured changes across modes. These comparisons do not establish a full coding-agent transcript.

The first table counts exact matches to the authors’ reference cost over 22 cases and three seeds. The second measures the mean percentage shortfall from the authors’ reference cut over 15 graphs and five seeds.

| Set cover · 60 ms | Mode 0 | Mode 1 | Mode 2 | Mode 5 |
| --- | ---: | ---: | ---: | ---: |
| [Published](../../docs/lab/kori-sets/cover.csv) | 7 | 27 | 31 | 44 |
| Browser | 11 | 36 | 41 | 48 |
| Native CPU | 11 | 34 | 37 | 46 |

| Max-Cut · 70 ms | Mode 1 | Mode 2 | Mode 3 | Mode 4 |
| --- | ---: | ---: | ---: | ---: |
| [Published](../../docs/lab/kori-sets/cut.csv) | 2.391% | 1.314% | 1.319% | 1.219% |
| Browser | 2.085% | 1.204% | 1.157% | 1.001% |
| Native CPU | 2.140% | 1.227% | 1.175% | 1.039% |

The browser uses elapsed time in a worker. The original and independent native runs use CPU time. Checks occur at the original boundaries, so runs can exceed their targets. The number of iterations depends on speed and load. The interface labels the local run and published scores separately. Both independent runs improved the aggregate metric for the final variant. Individual seeds can behave differently.

## Data and execution checks

[OR-Library](https://people.brunel.ac.uk/~mastjjb/jeb/orlib/scpinfo.html) supplies the set-cover instances. The weighted graphs come from [Gset](https://web.stanford.edu/~yyye/yyye/Gset/) via the [Nicolas Boumal mirror](https://github.com/NicolasBoumal/maxcut/tree/cd9393800f7f729fbff409555f575f70e8e27ef9/Gset). The [manifest](../../docs/lab/kori-sets/problems.json) pins both source and compressed instance hashes. A lossless per-row delta encoding for cover and signed unit weights for cut preserve source order. All 264 published covers were checked for unique switches, full coverage and cost. All 300 published partitions were checked for length and signed crossing score. The same independent checks apply to each browser and native solution.

The worker measures one run and counts successful deadline checks. With a monotone clock, the remaining deadline checks all fail. A fresh WebAssembly instance repeats the search with those exact stopping decisions and records sampled changes. Every run compares the printed solution and all integer counters between the two passes. The line labels and Calls panel follow the original C++ branches. The addition to a cover is observed after its update loop on lines 17–20. The trace samples work between checkpoints, so consecutive stops can skip iterations.

A separate native build takes only the input, seed, mode and recorded deadline count. All 564 ordered solutions and integer counters matched. The trace audit recomputed every objective across 40,116 sampled states, including 132 price exclusions, 5,700 single-switch flips and 167 component swaps. The interface test selected 148 combinations of instance and method with English and Chinese checks, including narrow screens. Full per-seed results and aggregate metrics are in [verified.json](verified.json).

## Reproduce

From this directory, the first command checks the recorded browser digest using the included datasets, Python 3 and Clang with libc++. Other implementations of C++ random distributions and shuffling may choose a different sequence.

```sh
CXX=clang++ python3 -B recheck.py .work/recheck
```

To run the complete comparison, serve the repository’s `docs/` directory on port 4325. Use Chrome, Node.js with Playwright, Python 3 and a C++17 compiler. The last step writes a fresh timing-dependent report.

```sh
mkdir -p .work
node compare.mjs .work http://127.0.0.1:4325/
node ui.cjs http://127.0.0.1:4325/ .work --all
python3 -B native.py .work
python3 -B native.py .work --fixed
python3 -B verify.py .work
```

To rebuild, run `python3 -B data.py .work` for the datasets and `WASI_SDK_PATH=/path/to/wasi-sdk-35 python3 -B build.py .work` for the binaries. Check the printed hashes against [engine.js](../../docs/lab/kori-sets/engine.js) before testing. Different gzip or compiler versions can change binary hashes.
