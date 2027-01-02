# Parallel parking with Project Chrono

[Open the parking simulator](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#hl-lab-parking) · [Zysilm’s task](https://github.com/zysilm/heuristic-learning-lab/tree/5933bddd1261942bdd7af36b4813228f6747e1be/projects/chrono_parallel_parking) · [Experiment archive](https://github.com/zysilm/heuristic-learning-lab/blob/5933bddd1261942bdd7af36b4813228f6747e1be/sessions/chrono_parallel_parking/20270101-030714-487edc.zip) · [Numerical comparison](checks.json)

Choose **Wide · 80000** to see what the second round added. The car starts more than ten metres from the curb, facing across the road. Round 1 expects a nearby starting position and times out after 180 simulated seconds here. Round 2 first steers to an entry position, then reuses the reverse and alignment routine. It parked in 27.2 s in Chrome. The new approach also increases the packed Python program from 3,557 to 6,641 bytes.

## How to read the experiment

The controller observes simulator state, including chassis position, yaw and speed. It reads the steering command from the previous step, whereas the two angles below the scene come from the simulated front wheels. Select **Right tire** to inspect wheel speed and vertical load. Trial controls change the initial yaw by up to ten degrees around each stored pose. Every run starts with 300 braked settling steps before the first observation.

The worker loads the original Python policy and V3 evaluator into Pyodide. The vehicle adapter calls Chrono in WebAssembly, including the Sedan engine map, automatic transmission, brake locking, suspension, TMeasy tires, flat terrain and collision hull. Each 10 Hz action drives up to 50 steps of 2 ms each. The parked car meshes illustrate the fixed body and mirror boxes used in the original evaluator. Chrono supplies the moving chassis and four spindle transforms. The 3D view receives one completed state per control interval.

**Step** visits the actual decision and evaluation stages from one control cycle. Python’s suspended generators identify the active yield expression. **Calls** shows the generator chain, selected helper calls and the counts of physical substeps and clearance checks. **Original** includes the compressed policies, readable programs, vehicle driver and evaluator. The browser executes the reviewed plaintext. [starts.py](starts.py) verifies that both packed submissions decode exactly to those programs.

## Results and scope

The browser parked successfully in all 13 starts for which the session retains individual native runs. These are selected examples, including difficult cases. The author’s full evaluation covers 2,096 trials. We did not rerun that full benchmark. The comparison uses the recorded starting conditions and terminal metrics. The browser calculates its own actions, poses and V3 score.

| Start | Native time (s) | Chrome time (s) | Native points | Chrome points |
| --- | ---: | ---: | ---: | ---: |
| 70000 | 11.9 | 12.0 | 74.45 | 75.59 |
| 70605 | 33.4 | 33.2 | 45.89 | 44.40 |
| 72000 | 15.3 | 15.4 | 70.66 | 70.48 |
| 72024 | 33.5 | 32.8 | 44.95 | 45.38 |
| 80000 | 27.2 | 27.2 | 79.71 | 79.53 |
| 80071 | 32.2 | 32.2 | 44.99 | 45.04 |
| 80172 | 23.3 | 23.7 | 42.40 | 42.88 |
| 80243 | 25.9 | 26.0 | 55.03 | 54.64 |
| 80629 | 43.0 | 42.9 | 47.02 | 46.91 |
| 80865 | 51.0 | 50.9 | 43.96 | 44.25 |
| 82000 | 43.2 | 42.9 | 32.95 | 32.67 |
| 82050 | 68.6 | 52.8 | 24.49 | 25.61 |
| 82057 | 71.6 | 69.2 | 25.76 | 25.59 |

The greatest difference in final chassis position was 5.38 cm. The largest timing difference was 15.8 s on 82050. The same controller can perform a different number of corrections as small solver differences accumulate. Scores in the viewer come from the running simulation. At the original heading, Round 2 also shows the author’s recorded score below it.

The author pins the Apple Silicon package `pychrono=10.0.0=py312h8821d3a_1197`. The browser builds [Chrono’s 10.0.0 source](https://github.com/projectchrono/chrono/tree/9faf13dd8f1128dd75ed233a9627027b0422c3f7) with the revolute-joint portion of the [upstream April 29 lock fix](https://github.com/projectchrono/chrono/commit/2425d27534507591172bff251ff96f02c6ae1e21). When locking a spinning wheel, this preserves the current joint configuration. The unmodified release tag produced a collision at step 96 on 70000. With [the fix](lock.patch) the car parked at step 120, compared with step 119 in the archive. The conda binary’s exact source revision remains unconfirmed.

## Run the checks

Serve the site locally using its [preview server](../preview.mjs). Install Playwright Core and Chrome. Set `BASE` to the root of the served site, including its trailing slash. In a temporary directory set `TOOLS` to the absolute path of this directory and `ZIP` to a local copy of the linked 12,075,980-byte session archive.

```sh
python3 "$TOOLS/starts.py" "$ZIP"
BASE=http://127.0.0.1:4325/ ZIP="$ZIP" nice -n 12 node "$TOOLS/compare.mjs"
BASE=http://127.0.0.1:4325/ nice -n 12 node "$TOOLS/ui.mjs"
```

The first command checks the archive SHA-256, regenerates the numerical starting conditions and writes native.json. The second runs the simulator in a Chrome worker and writes results.json with Round 2 on every start plus Round 1 on 70000 and 80000. Pass individual seed numbers to check a subset. The ZIP environment variable intercepts only the upstream archive request to permit repeated checks offline. Unset it to test live downloads. The last command checks stepping, calls, verification, scoring, raw source, controller selection, heading changes, the wheel camera, mobile layout and switching to another driving task.

## Rebuild the browser engine

Use a new empty working directory, Git, Python 3, CMake, Ninja, Eigen 3.4.0 and Emscripten with WebAssembly exception handling enabled. The included build used Emscripten 4.0.23-git. Activate the SDK so that emcmake and em++ are on PATH.

```sh
EIG=/absolute/path/to/eigen-3.4.0 bash "$TOOLS/build.sh"
```

The script pins the Chrono tree, applies the joint-lock fix, compiles the core, vehicle and Sedan objects, embeds the convex hull and packages the solver and indexed graphics meshes. [Component notices](../../docs/lab/hl-lab-parking/NOTICE.md) include the relevant licenses.
