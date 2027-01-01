# Drone navigation in the browser

[Moving columns](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airTask=dynamic_lidar#flight-lab) · [Static forest](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airTask=static_lidar&navMap=forest&navCue=route#flight-lab) · [Pursuit](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airTask=tracking&navCue=missing#flight-lab) · [Exploration](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airTask=depth&navMap=rooms&navAt=120#flight-lab) · [All 82 comparisons](results.csv)

Xijie Huang’s [flight experiments](https://github.com/xinjiu612/hl-flying-robotics/tree/778e819caa50bb8fb56bb23ba7173f47ce0d7226/python) include 14 navigation programs and [two race pilots](../flight-lab/README.md). The race pilots drive the four motors directly at 100 Hz. Each navigation program proposes a position, velocity, acceleration, yaw and yaw rate at 50 Hz. A geometric controller converts this request into thrust and an orientation. Every 2 ms the mixer calculates the four rotor commands and the simulated airframe advances. The actual rotor speeds can lag the commands.

## Three decisions to inspect

* **A close call.** Compare [depth](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airTask=dynamic_depth&airSeed=40&navMap=open&navCount=24&navSpeed=6&navPatrol=4&navAt=379#flight-lab) and [LiDAR](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airTask=dynamic_lidar&airSeed=40&navMap=open&navCount=24&navSpeed=6&navPatrol=4&navAt=379#flight-lab) on seed 40. The same 24 columns cross the open field at 4 m/s. Both depth programs hit a column at 7.570 s, five physics steps into decision 379, with 1.774 m to go. LiDAR Perf reaches the goal at 8.094 s and Compact at 9.780 s. **Compare** runs each program from the same start. The sensor and controller change together. This experiment cannot isolate the effect of the sensor.
* **A missing detection.** In [decision 17](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airTask=tracking&navCue=missing#flight-lab), the target is still in view. The packet that would have updated the estimate is missing. The pilot has a prediction based on a measurement 60 ms old. The simulated detector has a two-tick delay and can drop packets. [An occlusion](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airTask=tracking&navCue=blocked#flight-lab) is a different event. The target flies its own path first within a tick. When stepping through the follower, the scene pairs each 2 ms sample with the corresponding target pose. The inset shows the evaluator’s projection. Only the delayed estimate and a local map are provided to the tracking program along with its own state.
* **A room with unexplored space.** Choose **Rooms** and **Depth** with seed 104000. Compact reaches the 180 s time limit with 15.52% coverage. Perf reaches 95.01% at 156.6 s. The metric counts reachable free cells detected by the simulator. The navigator builds its map from sensor observations. Select a result to inspect the final decision. A 95% scan can stop the run before another motor command.

The flight runs in a Web Worker. The WebGL scene follows the [simulator](../../docs/lab/flight-nav/worker.js). Click the inset to inspect sensor returns. **Live trace** groups visits to the same source line in each decision. **Calls** restores individual visits, including losing candidates, with the source line, call path and observed value. The probes cover selected operations. They leave the surrounding machine instructions unrecorded. Paths shown during a search are possible futures. The airframe changes pose only when the simulator integrates a step. **Original** opens the selected policy. Click a trace row and choose **Original line** to see the exact call site in its file.

The first decision automatically slows down to show the calculations. Subsequent playback can advance several decisions between screen refreshes. Pause to step through one visit at a time. **+20 ms** jumps to the end of the next decision. The slider covers the ticks already computed. Going back beyond the most recent 64 ticks reruns the program from its seed.

## Evidence and limits

The [case list](verify.mjs) covers both variants of each task on the public simulator maps. It also tries 16 denser moving-obstacle scenarios. These are simulations with public settings and custom trials. The author’s sealed test scores have a different denominator.

| Task | Configurations | Outcome |
| --- | ---: | --- |
| Static avoidance | 20 | 19 reached the goal and 1 timed out |
| Dynamic avoidance | 36 | 30 reached the goal, 2 collided and 4 timed out |
| Tracking | 6 | All ran for 20 s. On the default map Compact saw the target in 93.9% of scored frames and Perf in 93.7%. |
| Exploration | 20 | 13 reached 95% coverage, 2 collided and 5 timed out |

The two LiDAR explorers produce identical output frames on all five maps. The simulator sets the range to 7 m. A wider sweep in Perf requires a range above 10 m. All eight avoidance policies reached the goal on the default pillars map. Testing new layouts and seeds is necessary to judge generalization.

We ran the same C++ simulator with and without probes on Apple Silicon and in Chrome 159.0.8154.113. The four SHA-256 columns agree in each of 82 rows. The hashed data contains the initial geometry, every 117-float output frame and sparse map changes, with their lengths. Only the wall-clock field at index 10 is zeroed. This checks the public output stream of the two builds under these compiler settings. It does not assert that all internal floating-point values agree on other devices.

The browser run recorded 276,814 navigation ticks, 2,827,749 airframe steps including both tracking vehicles, 5,234,901 scored candidates and 22,689,118 probe visits. The verifier checks actor, position and rotor commands against each physics record, the score and incumbent flag against each candidate, and moving column positions at tick boundaries. Of 200 probe sites, the target-tracking crash handler and the wide-range LiDAR sweep were never visited.

The [CSV](results.csv) stores raw termination codes. Code 1 means goal or coverage reached. Code 2 means collision. Code 3 stops tracking at 20 s or exploration at the scenario time limit. Avoidance can remain active with code 0 when the external 120 s cap stops the run. The metric is remaining distance in metres, visibility percentage or coverage percentage respectively. Clearance is sampled at navigation tick boundaries. The simulator checks collisions more often, including swept paths between samples.

## Reproduce

The [corresponding source](../../docs/lab/flight-nav/source.zip) contains the pinned simulator, policy files, headers, build scripts and notices. See the [build instructions and license](../../docs/lab/flight-nav/SOURCE.md). The C++ module is distributed under GPL-3.0. The independent browser presenter calls the module through a small command and observation interface.

Use an empty scratch directory, Python 3.10+, a C++17 compiler, Emscripten 4.0.23, Node, Playwright and Chrome. From the repository root with the SDK environment active, run

```sh
work=$(mktemp -d)
unzip -q docs/lab/flight-nav/source.zip -d "$work"
python3 -B tools/flight-nav/build.py "$work/upstream" "$work/build" \
  --sdk "$EMSDK/upstream/emscripten" --variant both --native
node tools/flight-nav/verify.mjs "$work/build" "$work/results.csv" all
diff -u tools/flight-nav/results.csv "$work/results.csv"
```

The build uses `-O3 -ffp-contract=off -DEIGEN_DONT_VECTORIZE`. It refreshes the local copies of the browser module, source index, notices and archive. For a smaller check, replace `all` with `default`, `maps` or `traffic` and compare only the corresponding rows. Once a preview serves `docs/`, run `node tools/flight-nav/ui.mjs http://127.0.0.1:4198/` to test the interface.
