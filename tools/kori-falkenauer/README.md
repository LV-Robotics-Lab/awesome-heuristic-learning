# Can the same shipment fit in one fewer box?

[Repack uniform items](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?binCase=u120_07&binMethod=repair#kori-falkenauer) · [Find exact triples](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?binCase=t60_07&binMethod=repair#kori-falkenauer) · [Solver](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/methods/packing) · [Published comparison](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/supplement/README.md#falkenauer-packing) · [Checked results](verified.json)

Each item has one size. The solver sees the whole shipment before deciding where to place anything. It can reopen boxes and redistribute their contents. In online bin packing, the next item is unknown and earlier placements are fixed.

## Two decisions to inspect

**Uniform items.** Select `u120_07` and **Repair**. Best fit puts the 120 items in 50 boxes. Their total size allows a lower bound of 49. Press **Repack** to see which boxes the code will open. In attempt 5 it selects 22 boxes, using remaining space and a random offset. Step once to return their 51 items to the belt. It leaves the other 28 boxes untouched. The next steps place an anchor of size 99, reserve 26 + 25 and fill a box to 150. The checked run reaches 49 boxes on attempt 62.

**Triples.** Select `t60_07` and **Triples**. The 60 items can fill exactly 20 boxes. The search prioritizes the size with the fewest compatible triples per available copy. A first box holds 36.5 + 36.2 + 27.3. **Backtrack** shows a different box being reopened when the search cannot complete its branch. The policy eventually finds 20 exact triples.

Select a carton or a square underneath it to inspect the contents. Each square represents one box in the current packing. Dark green marks a full box. Orange marks the inspected box or the boxes being reopened or rejoined. The belt shows a sample of the remaining inventory. After reading the original input order, it shows large items first and moves the selected sizes into view. The count includes every remaining item. Parcel height represents size in one dimension. The illustrated belt and cartons add no transport or geometry constraints.

## What changed?

All three methods begin with best-fit decreasing. **Pairs** keeps starting over, using a large item to anchor each box and trying to fill its gaps with one or two items. **Repair** can keep good parts of a packing between attempts. Among equal box counts it prefers more concentrated free space. On exact triples it uses a separate search after ten starts. The authors report the before and after evaluation. They do not supply a transcript of each development iteration.

The table counts instances reaching the volume lower bound, out of 64 in each family. Meeting that bound proves the packing is optimal. Missing it alone does not prove that a smaller packing exists.

| Evaluation | Family | Best fit | Pairs | Repair |
| --- | --- | ---: | ---: | ---: |
| Published | Uniform | 5 | 21 | 54 |
| Browser | Uniform | 5 | 21 | 56 |
| Native | Uniform | 5 | 21 | 56 |
| Published | Triples | 0 | 24 | 64 |
| Browser | Triples | 0 | 29 | 64 |
| Native | Triples | 0 | 27 | 64 |

The [original results](../../docs/lab/kori-falkenauer/packing.csv) use 85 ms of single-core CPU time for each search. The independent native run uses that same clock. The browser uses 85 ms of elapsed time per search in a worker. A deadline check can occur after an attempt, and exact-cover recursion checks time every 16 calls. A run can take longer or stop early at the bound. Rerunning on another machine, or under different load, can change the answer. For example, the checked browser run reached 199 boxes on `u500_12` and 397 on `u1000_09`, one fewer each than the published report. The interface keeps published and local counts separate.

## How the trace is checked

The [original C++](../../docs/lab/kori-falkenauer/pack.cpp.txt) and [repair header](../../docs/lab/kori-falkenauer/repair.hpp.txt) come from commit `1eee18e784b768a96a762386da5f245502f4fa72` under its [MIT license](../../docs/lab/kori-falkenauer/LICENSE.txt). The build inserts observation points into a temporary copy. Source line numbers remain unchanged. The worker supplies the original input format and seed 541. Each timed search records how many deadline checks passed. With a monotone clock, that count determines every subsequent answer to the deadline test. The worker reruns the same compiled code with those cutoff decisions, records selected states and verifies the exact printed packing and attempt count against the timed run.

P identifies `pack.cpp` and R identifies `repair.hpp`. The trace samples placements, the first repair, selected backtracks, improvements and the last saved attempt. Calls link to those actual observations. Ordinal gaps reflect omitted attempts. C++ uses integers in tenths and the cartons show the original units. The program metadata in [verified.json](verified.json) stores header lines as 100 plus their original number.

The published [OR-Library instances](https://people.brunel.ac.uk/~mastjjb/jeb/orlib/binpackinfo.html) were contributed by E. Falkenauer. All eight files match the hashes in [SHA256SUMS](SHA256SUMS). The original [loader](cases.py) scales and shuffles the data deterministically. Only indices 04 through 19 in each file enter the [browser input](../../docs/lab/kori-falkenauer/instances.json). The solver receives the item sizes and capacity. The historical reference value and published scores stay outside the solver.

The upstream [checker](check.py) validated every item and capacity in 384 browser solutions, 384 independent native solutions and 384 native solutions using the browser's cutoff decisions. The last set reproduced all ordered box contents and attempt counts from the browser. The display audit also validated 16,437 sampled states including 104 reopened pools, 680 exact triple placements and 217 backtracks. The aligned check tests execution equivalence. The two independent timed runs measure outcomes under different clocks.

## Reproduce

To check the archived browser digest using just the included data and a C++17 compiler, run these commands from this directory. The checked environment used Apple clang 21 with libc++. Library implementations of `shuffle` and `nth_element` can affect the ordering.

```sh
export CXX=clang++
python3 -B recheck.py .work/recheck
```

For a fresh run, serve the repository's `docs/` directory at port 4325. Use a Python 3 environment, WASI SDK 35, Node.js and Playwright with Chrome. The last command writes a new machine-specific verification report.

```sh
mkdir -p .work/data
for i in 1 2 3 4 5 6 7 8
do
  curl --fail --location "https://people.brunel.ac.uk/~mastjjb/jeb/orlib/files/binpack$i.txt" -o ".work/data/binpack$i.txt"
done
export WASI_SDK_PATH=/path/to/wasi-sdk-35
python3 -B build.py .work
node compare.mjs .work http://127.0.0.1:4325/
node ui.cjs http://127.0.0.1:4325/ .work --all
python3 -B native.py .work
```

The build prints the SHA-256 digests of both generated files. If your build differs, inspect the toolchain and source files before adjusting the integrity pins in [engine.js](../../docs/lab/kori-falkenauer/engine.js).
