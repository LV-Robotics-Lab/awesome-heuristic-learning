# When should a route planner start over?

[Run truck deliveries](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?routeTask=cvrp&routeCase=B-n45-k6&routeMode=3&routeSeed=509#kori-routes) · [Run the city tour](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?routeTask=tsp&routeCase=a280&routeMode=3&routeSeed=509#kori-routes) · [Original study](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/routes/USAGE.md) · [Verification](verified.json)

Two practical decisions shape these experiments. Can a planner improve a route by keeping the useful parts? How much of the route should it change? The programs try alternatives under a fixed budget of candidate checks. Changing the method on a map keeps the customer locations and seed fixed.

## Try the two maps

In **CVRP**, dispatch a fixed fleet of trucks from depot 0. Each customer has a quantity to deliver. Every truck must carry its whole route's demand when it leaves, visit each assigned stop once and return to the depot. The solver minimizes the sum of all round trips. Choose **B-n45-k6**, seed **509** and **Repair**. **Next best** first reaches a feasible length of 714. Further improvements bring the length down to 678. **Restart** on the same instance and seed finishes at 682. **Deliver** follows the program's output one customer at a time. The bars show the load assigned to each truck during planning and the cargo remaining during delivery.

In **TSP**, find one round trip through every city. On **a280**, seed **509**, **Restart** finishes at 2,608. **Bridge** and **Relocate** both reach 2,579. **Travel** follows the output tour. Click or hover near a city or customer to inspect the coordinates and order. The programs number points from zero, so each benchmark file's first node has ID 0 in the gallery.

A pale point awaits assignment. Orange marks newly connected segments during a local edit and the latest leg during travel. Coordinates are from the actual instances. The house, depot and vehicle symbols illustrate visits. These benchmarks use straight-line distances rounded per edge, with no road network, traffic, vehicle dynamics or clock. The map draws a return leg when the program writes the newline ending a route.

## Methods and outcomes

The **Best so far** value shows the incumbent from the current C++ run. **Optimum** comes from the benchmark library. **Published** is the author's recorded cost for that exact map, mode and seed. Neither reference cost enters the solver. The displayed gap is the percent by which the incumbent exceeds the optimum.

| Problem | Method | Mode | Exact optimum | Mean gap |
| --- | --- | ---: | ---: | ---: |
| CVRP | Restart | −1 | 60 / 141 | 0.694% |
| CVRP | Repair | 3 | 96 / 141 | 0.158% |
| TSP | Restart | −1 | 16 / 81 | 0.703% |
| TSP | Bridge | 1 | 42 / 81 | 0.116% |
| TSP | Relocate | 3 | 43 / 81 | 0.115% |

- The CVRP programs start with savings-based route construction and local search. Repair can remove a cluster of customers, reinsert them and adjust the routes. Intermediate candidates may exceed capacity. Final scoring rejects these candidates. Each of the 47 B and P instances uses 6,000 × customers² checks per run.
- The TSP programs build a tour by visiting nearby cities, then improve it by reversing segments. Restart constructs fresh tours. Bridge cuts a tour into four pieces and rearranges them. Relocate also moves individual cities and changes which tours survive. Each of the 27 Euclidean instances uses 240 × cities² checks per run.
- All methods use the three paired seeds 509, 1301 and 2707. The results above are counts of runs attaining the benchmark optimum. All 525 returned routes passed the independent feasibility checks. These experiments evaluate fixed search procedures. The site runs the published procedures and does not train or rewrite them.

## How to read the execution

The browser starts a fresh WebAssembly instance in a worker and supplies only the coordinates, dimensions, optional demands, mode, seed and budget multiplier. [build.py](build.py) inserts observation points into temporary copies of the [original programs](../../docs/lab/kori-routes/). [bridge.cpp](bridge.cpp) preserves their command-line and stream inputs and copies route states at those observation points. A single worker message carries the completed run. The progress slider indexes recorded operations within it.

**Live trace** shows selected original C++ lines. The first two attempts, first local modification of an existing plan, every new record and all final output stops are logged. Rejected candidates inside the tight inner loops consume budget and are omitted from the display. An attempt number can therefore jump. Each event stores its line, operands, current budget use and route state. Repeated visits are available under **Calls**. Selecting a visit, using **Step** or dragging the slider redraws the map at that same event. **Original** opens the unmodified code and links to the corresponding line.

[compare.mjs](compare.mjs) checked all 525 runs against unmodified C++ binaries and the published CSV files. Chrome matched the native route sequences, integer costs and counters in every run. The published CSV files contain objective values and counters but omit the actual paths. All those objective values and counters agreed. CPU timings vary and were excluded. In total the solvers evaluated 8,094,596,400 candidates. The test also checked 217,556 map states, including 76,695 incumbent, summary and output states with independently recomputed lengths. [verified.json](verified.json) records the environment, program hashes, complete route digest, trace coverage, per-run scores and budgets.

## Rebuild and verify

The reference build used Apple clang 21 with libc++, WASI SDK 35, Python 3, Node.js, Playwright and Chrome on macOS arm64. A different standard library can change the order of a seeded shuffle. Use the checked-in inputs for a direct test. To regenerate them, see the data instructions below.

Serve the gallery in one terminal from the repository root.

```sh
node tools/preview.mjs 4325
```

In another terminal, set `WASI_SDK_PATH` to the SDK directory and run the following commands in order.

```sh
work=$(mktemp -d)
export HP_BROWSER=chrome
python3 -B tools/kori-routes/native.py "$work"
python3 -B tools/kori-routes/build.py "$work"
node tools/kori-routes/compare.mjs "$work" http://127.0.0.1:4325/
node tools/kori-routes/ui.cjs http://127.0.0.1:4325/ "$work"
```

[native.py](native.py) recomputes every route and checks fleet size, capacity, visits, length and budget. The build updates the two local WebAssembly binaries. [engine.js](../../docs/lab/kori-routes/engine.js) checks the source, binary, dataset and score file hashes before execution. Review any compiler-dependent binary changes before updating these pins. [ui.cjs](ui.cjs) exercises both tasks and all modes, navigation, replay, individual calls, the source view and desktop and mobile layouts.

## Data and attribution

The C++ sources and score tables come from [Heuristic Learning Experiments](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/extensions/routes) under the accompanying [MIT license](../../docs/lab/kori-routes/LICENSE.txt). The benchmark inputs and optima come from Gerhard Reinelt's [TSPLIB95](https://comopt.ifi.uni-heidelberg.de/software/TSPLIB95/) and the Augerat B and P sets in [CVRPLIB](https://galgos.inf.puc-rio.br/cvrplib/index.php/en/instances). [extract.py](extract.py) checks the archive hashes and validates each optimum against the corresponding official table before writing [instances.json](../../docs/lab/kori-routes/instances.json). A local `bsdtar` with 7-Zip support is required.

```sh
work=$(mktemp -d)
tsplib=https://comopt.ifi.uni-heidelberg.de/software/TSPLIB95/tsp
cvrplib=https://galgos.inf.puc-rio.br/cvrplib/index.php/en
curl -fLsS "$tsplib/ALL_tsp.tar.gz" -o "$work/ALL_tsp.tar.gz"
curl -fLsS "$tsplib/TSP-BEST.html" -o "$work/TSP-BEST.html"
curl -fLsS "$cvrplib/instances" -o "$work/instances.html"
curl -fLsS "$cvrplib/download/instance-set/5" -o "$work/5.7z"
curl -fLsS "$cvrplib/download/instance-set/12" -o "$work/12.7z"
python3 -B tools/kori-routes/extract.py "$work"
```
