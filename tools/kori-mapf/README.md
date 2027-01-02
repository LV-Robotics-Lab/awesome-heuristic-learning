# Multi-agent paths

[Run the 210-robot warehouse](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#kori-mapf) · [Retry shortest first](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fleet=210&priority=s_repair#kori-mapf) · [Original protocol](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/mapf/USAGE.md) · [Verification](verified.json)

A parked robot keeps its destination. In warehouse scenario 9, the shortest-first rule runs into a blocked route and has to start over. **Risk first** checks which robots would lose access if every other destination were occupied. Planning for those robots first finishes in one attempt. Both schedules deliver the last robot at tick 390.

The browser runs prioritized planning (PP). One robot at a time calls the same Safe Interval Path Planning (SIPP) routine. Each accepted path reserves cells with timestamps. A move must avoid both the cell occupied by a previous robot and a simultaneous head-on swap. Each failed attempt moves the failed robot to the front. The limit is four attempts and 240,000 expansions across them.

Select **To traffic** during planning or let the schedule start automatically. Orange tracks the selected robot. **Next wait** jumps to a tick where its next distinct cell is occupied by the yellow robot. Other waits can occur earlier in a path, so the button visits only the waits with a visible obstacle. Tap a robot or choose its number to follow it. The vehicle numbers start at one. This is discrete grid planning. The drawings interpolate between validated cells and do not model steering or inertia.

## Scope and results

The [published comparison](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/supplement/README.md#multi-agent-path-finding) covers 96 scenarios. This viewer keeps three unmodified scenario prefixes at their original counts. The public query keys are `fleet` and `priority`.

| Fleet | Map | Random file | Risk first | Shortest first | Volume |
| ---: | --- | ---: | ---: | ---: | ---: |
| 210 | warehouse-20-40-10-2-1 | 9 | 62,443 | 108,669 | 142,975 |
| 340 | warehouse-20-40-10-2-1 | 6 | 128,590 | 121,860 | 133,949 |
| 100 | random-32-32-10 | 6 | 4,210 | 3,836 | 5,325 |

The last three columns give node expansions for `risk`, `s_repair` and `volume`. The first row took one, two and two attempts respectively. The other six jobs finished in one attempt. All 1,950 routes matched native C++ cell for cell, including all waits and starts (281,946 positions). The original judge independently checked every complete native witness, including post-arrival occupancy. All nine displayed jobs also matched the [published rows](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/supplement/mapf.csv) on first success, final success, attempts and expansions.

[build.py](build.py) checks source hashes before adding per-robot counters and route logging. [driver.cpp](driver.cpp) selects a single original rule and reads and writes memory. The unused CPU timer returns zero. An unreachable-input exception aborts. Only the graph indexing traversal uses an [explicit stack](dfs.inc) to preserve DFS visit order on browsers with a limited call stack. The solver runs in a worker. The trace groups loop counts by robot, including candidate delays, rejected swaps and reservations. Once the plan is complete, the [browser validator](../../docs/lab/kori-mapf/traffic.js) checks it in time order and supplies the traffic trace. Live playback uses the current run. No saved solution files enter inference.

## Reproduce

Use a fresh working directory, Python 3, a native C++17 compiler, WASI SDK 35 and Node 26. Set `KORI` to the checkout at `1eee18e784b768a96a762386da5f245502f4fa72` and `HERE` to this directory. The selected dataset is reproducible from the source archives.

```sh
mkdir -p zip raw logs
cp "$KORI"/methods/mapf/{prepare.py,judge.py,pp.cpp,sipp.h,grid.h,sources.sha256} .
cp "$HERE"/select.py .
for i in map scen-random scen-even; do
  curl -fLSs "https://www.movingai.com/benchmarks/mapf/mapf-$i.zip" -o "zip/$i.zip"
done
shasum -a 256 -c sources.sha256
python3 -B select.py
c++ -std=c++17 -O3 pp.cpp -o pp
./pp 4 240000 logs/selected.paths < raw/selected.txt > logs/selected.csv
python3 -B judge.py selected
WASI_CXX="$WASI_SDK_PATH/bin/wasm32-wasip1-clang++" python3 "$HERE/build.py"
node "$HERE/verify.mjs" . "$KORI/supplement/mapf.csv"
```

Contains information from the [Moving AI MAPF benchmarks](https://www.movingai.com/benchmarks/mapf/index.html), available under the [Open Data Commons Attribution License](https://opendatacommons.org/licenses/by/1-0/). Kori’s solver is distributed under its [MIT license](../../docs/lab/kori-mapf/src/LICENSE.txt).
