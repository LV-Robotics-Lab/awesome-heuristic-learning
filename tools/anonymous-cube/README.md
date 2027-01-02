# The Anonymous Cube

[Run the example](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#anonymous-cube) · [Try wiring 3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?wiring=3#anonymous-cube) · [Original project](https://github.com/the0cp/anonymous-cube/tree/def58a55827b4f164a43f873cc81789b8b82a093) · [Verification data](checks.json)

A controller has twelve unlabeled buttons. Each one turns a layer by a quarter turn. Its only view of the cube is a strip of 54 sensor readings in scrambled order. It also has a snapshot of those readings in the solved position.

The simulation lets you see the mechanism from outside. Drag the cube to look around. The controller never sees this geometry or the face labels shown under the cube. Each probe changes the state. Watch the readings with white outlines. A turn moves twenty stickers, but some may replace stickers of the same color. On the first example turn only seventeen readings change.

The bars under the buttons show how many different source positions their histories distinguish. A full bar means all 54 positions have been resolved for that button. Once all twelve bars fill, the controller composes short sequences until its table has 238 entries. **To plan** advances to the plan for the cube left by those probes. At the end, the two grids of lights should agree exactly, even though the color order looks scrambled.

## What runs

The [997-byte file](https://github.com/the0cp/anonymous-cube/blob/def58a55827b4f164a43f873cc81789b8b82a093/small.py) covers the policy, including the logic that builds the table. The runtime table, simulator and gallery are separate. The [search notes](https://github.com/the0cp/anonymous-cube/blob/def58a55827b4f164a43f873cc81789b8b82a093/REPRODUCE.md#L43-L57) explain how comparing alternatives informed the probe bonus and the table construction rule.

The browser runs the pinned Python files with Pyodide in a worker. The observer adds calls and suspension points to the syntax trees. It allows the demo to pause inside the controller and resume on the next instruction. The observer records selected named function entries from actual Python frames. Repeated adjacent calls share a count. Each build round includes all of its pair tests. The right pane shows the corresponding statements in `small.py` and `demo.py`, with the original files available under **Original**.

The cube state comes from `cube.py`. The gallery draws a separate geometric view of each quarter turn and uses the resulting physical sticker colors for display. The evaluator checks the final solved state, the empty plan on the goal and all 648 inferred sticker mappings. Only the evaluator uses the true permutations.

## Verification

The default example matched the author's [published log](https://github.com/the0cp/anonymous-cube/blob/def58a55827b4f164a43f873cc81789b8b82a093/results/walk.json). It took 31 probe presses and 106 more turns, matching all 32 recorded readings. The ten additional cases keep that same scramble and use the upstream `device(trial)` function for trials 0 through 9, varying button order, sensor positions and color codes.

All eleven cases solved. Across 1,565 presses, the instrumented Python worker matched the unmodified native Python program. Each case digest includes the initial physical colors and sensor reading, then each button, physical turn, new colors and new reading. A separate check applied the viewer's layer rotations and verified every resulting sticker against the simulator. The published 1,000-case benchmark uses different scrambles.

Run from the gallery root with Python 3.10 or later and Node 22 or later.

```sh
python3 tools/anonymous-cube/native.py > /tmp/anonymous-reference.json
node tools/anonymous-cube/check.mjs /tmp/anonymous-reference.json > /tmp/anonymous-checks.json
diff tools/anonymous-cube/checks.json /tmp/anonymous-checks.json
```

The three Python files in [upstream](../../docs/lab/anonymous-cube/upstream) and the [reference log](walk.json) are from commit `def58a55827b4f164a43f873cc81789b8b82a093`, © 2027 The Anonymous Cube contributors, under the [MIT license](../../docs/lab/anonymous-cube/upstream/LICENSE.txt). Only the tests use the reference log.
