# What keeps the last job waiting?

[Run the shop](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ksCase=orb03&ksMode=6&ksSeed=8191#kori-shop) · [Inspect the search](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ksCase=orb03&ksMode=6&ksSeed=8191&ksCue=search#kori-shop) · [Step through C++](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ksCase=orb03&ksMode=6&ksSeed=8191&ksCue=lines#kori-shop) · [Verification](verified.json)

Each job has a fixed route through the machines. A machine can process one job at a time. An operation starts when both its job and its machine are ready. The goal is to minimize the time at which the last operation finishes, called the **makespan**.

On `orb03` with seed `8191`, the first schedule takes 1,353 time units. In candidate 15,020, reversing two operations on machine 2 moves 37 start times. It cuts the makespan from 1,007 to 1,005, matching the reference upper bound. Select **Search** and enter `15020` to inspect that swap. The numbers here use the benchmark’s own time units.

## What changed with feedback?

The [original experiments](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/EXPERIMENTS.md#L99) compare revisions of the same search. Later machines were waiting for work. On instances with a common upstream set of machines, the new rule favors jobs with little upstream work and substantial downstream work. This is the reported change and its evaluation. The original release contains the search code and outcomes of these tests. It does not establish how much of each revision a coding agent designed independently.

| Mode | Decision rule | Mean gap to upper bound | Matches out of 246 |
| --- | --- | ---: | ---: |
| 1 | Accept a strict improvement | 10.3355% | 51 |
| 2 | Allow temporary setbacks with tabu search | 5.8281% | 74 |
| 3 | Also restart near the best schedule | 5.4019% | 78 |
| 6 | Add stage priorities and 64 early builds where applicable | 4.0099% | 79 |

Each mean covers 82 instances and three seeds. Each gap is the percentage by which a run exceeds its published upper bound. A matching upper bound need not establish optimality. The [protocol](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/optimization/USAGE.md) uses new seeds on previously explored benchmark families. Only 17 of the 82 instances have the shared split that activates mode 6. On the others, mode 6 follows mode 3. The first build always uses remaining work.

## Reading the display

- **Floor** follows schedule time. The lit machine and workpiece have an active operation. Colored blocks at the left represent jobs ready for the machine, up to four blocks. The counter gives the queue size. Select a machine, a job, a route stop or a Gantt bar to inspect when the job arrived, how long it waited and which constraint set its start time.
- **Search** follows every new record in order. Enter any of the 16,384 evaluation numbers to see that candidate, even if it was rejected. A construction shows the winning dispatch score for the selected job. A swap shows the two operations, their parent schedule and how many starts moved. Each snapshot opens at a relevant operation’s start time. **Floor** plays the selected schedule.
- **By line** follows the actual recorded C++ evaluation order for that candidate. The shop clock jumps to the start of the highlighted operation. Preparatory dependency counts are followed by topological evaluation. **Calls** lists the recorded visits for the selected operation. The other operations are omitted from that list. **Original** opens the pinned source at the selected line.
- A pale stripe marks zero slack. Under the same machine order, delaying that operation delays completion. The display derives slack by traversing the schedule backwards. There can be several critical paths. The solver samples one when choosing possible swaps.

The machine artwork illustrates a discrete-event schedule. Movement of the press indicates elapsed processing time. The benchmark specifies no physical geometry or spindle dynamics.

The query keys are `ksCase` (the instance name), `ksMode` (1, 2, 3 or 6), `ksSeed` (8191, 16381 or 32771) and `ksCue` (first, best, end, search or lines). Without a cue, the best schedule plays automatically unless the browser requests reduced motion.

## Evidence and scope

The inputs are J. E. Beasley’s [OR-Library job-shop collection](https://people.brunel.ac.uk/~mastjjb/jeb/orlib/jobshopinfo.html), specifically [jobshop1.txt](https://people.brunel.ac.uk/~mastjjb/jeb/orlib/files/jobshop1.txt). The [MIT-licensed solver](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/optimization/shop.cpp) and [published reference table](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/optimization/shop.csv) are pinned to `1eee18e784b768a96a762386da5f245502f4fa72`. The worker receives only dimensions, machine and duration pairs, mode and seed. The page reads the reference table separately.

[The native and Chrome checks](verified.json) cover 984 full runs with 16,384 evaluations each. All eight deterministic summary fields match the published CSV. Native C++ and Chrome WebAssembly agree on all 209,232 final operation starts and all 56,220 improvement records. Independent checks cover 57,617 selected schedules, including the first two candidates, every record and each run’s final evaluation. They check job and machine precedence, duration, objective, queue updates and the order of 102,168,321 recorded evaluator visits. Intermediate candidate orders are sampled. CPU timings depend on the machine and the probes.

[The gallery checks](ui.json) include the entire selected `orb03` evaluator trace, both languages, navigation and layout checks. The solver runs in a Web Worker. The build adapts the command-line interface and stores observations without drawing extra random numbers. Selecting a candidate reconstructs its recorded machine order and calls the original `State::eval` again. The inspection pass restores the search counter afterward. Display steps are the selected C++ operations. The display omits unrelated debugger instructions.

## Reproduce locally

Use Python 3, a C++17 compiler, Emscripten 4.0.23, Node.js and Playwright with Chrome. Run from the repository root. Set `UPSTREAM` to a checkout of the original experiments containing the pinned commit and `EMSCRIPTEN` to the directory containing `em++`. Configure Emscripten first.

```sh
work=$(mktemp -d)
curl --fail --location https://people.brunel.ac.uk/~mastjjb/jeb/orlib/files/jobshop1.txt --output "$work/jobshop1.txt"
python3 -B tools/kori-shop/extract.py "$UPSTREAM" "$work/jobshop1.txt"
nice -n 12 python3 -B tools/kori-shop/native.py "$work"
nice -n 12 python3 -B tools/kori-shop/build.py "$work" "$EMSCRIPTEN"
python3 -m http.server 4325 --bind 127.0.0.1 --directory docs
```

With the server running, use a second shell and set `work` to the same temporary directory.

```sh
HP_BROWSER=chrome nice -n 12 node tools/kori-shop/verify.mjs "$work/native.json"
HP_BROWSER=chrome nice -n 12 node tools/kori-shop/ui.mjs
```

The verifier rejects disagreement with deterministic published outputs. Set `KS_URL` to test against another gallery base URL ending in `/`. Set `KS_SHOTS` to an existing directory for optional UI screenshots.
