# Can both arms take the direct route?

[Try the blocked move](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?bxAt=straight#baxter) · [Inspect the solution](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?bxAt=check#baxter) · [Move the shelf back](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rackMM=625&bxAt=straight#baxter)

Baxter has seven controlled joints in each arm. The input is two vectors of fourteen joint angles plus a set of obstacles. The program must find a sequence of joint angles that reaches the goal and passes collision checks. A short line in joint space can send a forearm straight through a shelf.

In [the authors’ rack](https://github.com/giogio444/heuristic-learning/blob/6172f08db58723af49ecdb24c9fa491bbb4c5415/evidence/shelf.json), the first sampled collision occurs 13.7% of the way through the direct motion with the planner’s padding. **Straight** shows that failed attempt. **Solution** follows the C++ decisions to a path of 16 poses. Press **Play** to move both arms along the checked route. At +625 mm the same start and goal can connect directly. Of the 29 offsets spaced 25 mm apart, this is the first with a successful direct move. The exact threshold may fall between the tested values.

## What the code changes

[Jiachen Zeng and Xiaoxiao Long](https://arxiv.org/abs/2612.48653) use task results to decide how a planning program should search. Their [11,267-byte C++ file](https://github.com/giogio444/heuristic-learning/blob/6172f08db58723af49ecdb24c9fa491bbb4c5415/compact/baxter.cpp) first tries a straight connection. When that fails, it tries moving one arm at a time. For the rack, the first order exhausts one of its searches. Reversing the order finds two routes. The planner then tries moving the arms simultaneously and tests for collisions again. A fallback can search all fourteen angles together.

The file size excludes VAMP, model geometry, the runtime and the gallery. The input contains neither recorded actions nor intermediate poses. This is geometric planning with exact poses and known obstacle geometry. The eight-second motion uses piecewise linear joint interpolation at the authors’ display speed. It does not measure torque, dynamics, execution time or physical safety.

## What to inspect

- **Angles** pauses at the displayed pose and shows both arms against their target angles in radians. S, E and W denote shoulder, elbow and wrist. Solid dots mark grippers, rings mark goals. The path colours identify the moving arm. Red shows a rejected candidate.
- **Collision model** shows the 75 spheres computed by VAMP. The red marker identifies an overlapping sphere at a separately sampled pose when the overlap is with the environment. A rejection may involve the robot itself. The independent diagnostic samples do not feed back into the search.
- **Calls** shows instrumented C++ frames on the live stack. [The observer](inject.py) reports the first sample of each search, selected branch extensions, simplification passes and actual returns. Intermediate iterations run inside the solver. In Chrome with JSPI the worker suspends at the hooks. Browsers without JSPI run the same solver locally and inspect its recorded stops. **Original** follows the solver, the [independent check](audit.cpp) and the [display interpolator](../../docs/lab/baxter/travel.js) in separate files.
- The 1,800 paired requests from [MotionBenchMaker via VAMP](https://github.com/KavrakiLab/vamp/tree/7a5052da0565ac17825af217ea82978ad46b28f6/resources/baxter) have 15 obstacles each. Each upright cylinder uses VAMP’s rounded capsule representation. The selector includes the 1,470 pairs for which both endpoints passed the model’s validity test. [All rows](results.csv) include those excluded at the start.

## Results

The generated rack (seed 193711, case 9) is separate from MotionBenchMaker. The largest angle differences from the published 16 poses after conversion to float32 were 5.96 × 10⁻⁷ rad in native C++ and 6.56 × 10⁻⁷ rad in Chrome. The 15 segments have total length 19.09853 rad. An additional 6,133 pose checks passed, counting the two ends of every segment.

| MotionBenchMaker | Valid pairs | Native C++ | Chrome |
| --- | ---: | ---: | ---: |
| Easy | 495 | 494 | 494 |
| Medium | 492 | 492 | 492 |
| Hard | 483 | 482 | 482 |
| All | 1,470 | 1,468 | 1,468 |

[Easy 286](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rack=e0286&bxAt=check#baxter) and [hard 136](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rack=h0136&bxAt=check#baxter) used the full million-unit budget without a route. The [authors’ aggregate](https://github.com/giogio444/heuristic-learning/blob/6172f08db58723af49ecdb24c9fa491bbb4c5415/planning/README.md#geometry-and-transfer) is also 1,468. It does not identify the two failures. The reported mean path length is 7.028 rad, compared with 7.01770 native and 7.01612 in Chrome here. No GPU baseline or timing comparison was rerun.

Both builds produced byte-identical paths on 341 solved benchmark queries. In 1,467 of 1,468 the path lengths differ by less than 0.0000004 rad. [Medium 594](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rack=m0594&bxAt=check#baxter) took 770 budget units on both builds. Native C++ returned nine poses over 8.26162 rad. The browser returned eight over 5.94169 rad. Both paths passed.

The independent check verifies joint limits and both endpoints, then interpolates each segment at intervals of at most 1/320 rad in Euclidean joint space. Its sampling loop is separate from the solver. Both use the same VAMP collision geometry. They can miss collisions between discrete samples.

## Repeat the checks

Use a scratch directory on a little-endian host. The reference build used Apple arm64, Clang, WASI SDK 35, Python 3.11, NumPy 2.4.6, SciPy 1.15.3, PyYAML 6.0.5, pycollada 0.10.0, fast-simplification 0.2.0, Chrome and Playwright. Set `WASI` to the unpacked compiler directory and ensure `node` can resolve `playwright`. From the repository root, serve `docs` on localhost with `node tools/preview.mjs 4292`. In another terminal at the root run the following.

```sh
set -eu
TOOLS="$PWD/tools/baxter"
WEB="$PWD/docs/lab/baxter"
WORK=$(mktemp -d)
cd "$WORK"
python3.11 -m venv .venv
export PYTHON="$WORK/.venv/bin/python"
"$PYTHON" -m pip install numpy==2.4.6 scipy==1.15.3 PyYAML==6.0.5 pycollada==0.10.0 fast-simplification==0.2.0
"$PYTHON" "$TOOLS/fetch.py"
bash "$TOOLS/build.sh"
"$PYTHON" "$TOOLS/input.py"
"$PYTHON" "$TOOLS/shape.py" vamp model
"$PYTHON" "$TOOLS/batch.py"
"$PYTHON" -B "$TOOLS/geometry.py"
node "$TOOLS/runner.cjs" plain
node "$TOOLS/runner.cjs" traced
"$PYTHON" "$TOOLS/compare.py"
"$PYTHON" -B "$TOOLS/pack.py" bundle "$WEB"
node "$TOOLS/runtime.cjs" http://127.0.0.1:4292/ --all
node "$TOOLS/ui.cjs" http://127.0.0.1:4292/
```

`results.csv` compares the two C++ builds and asserts that adding hooks preserves the WebAssembly path bytes and budget for every query. `bundle` contains the rebuilt inputs, source files, module and hashes. For a different compiler or library version, use the matching web bundle when running the comparison. `runtime.cjs` imports the gallery driver directly. Both the suspended and recorded modes ran 1,470 queries and 29 rack positions apiece. Each observed 88,940 solver stops. All 33 extended checks (the 29 offsets and four benchmark problems) also compared stop order, live owner, pose, selected scalars and the travel frames. The URDF transform check compares all 75 collision spheres against VAMP at 192 returned waypoints.

`ui.cjs` exercises the English desktop and Chinese phone layouts, the active planner stack and source, all 14 joint readings and their targets, both paths to the goal, the displaced shelf and a search that runs out of budget.

[Source pins and licenses](../../docs/lab/baxter/NOTICE.md)
