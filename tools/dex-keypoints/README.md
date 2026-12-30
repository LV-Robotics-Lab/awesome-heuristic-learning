# Dex5-S retargeting

[Open Retarget](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#dex-keypoints) to follow a synthetic right hand through the 358-byte program. Pause and step to see the target change, the angle vector grow one finger at a time, and the robot take the pose. The marker for a selected joint follows its MuJoCo anchor. The controls also expose the 250-byte curl rule and the 34-byte neutral pose. [Try one wave with the curl rule](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dexPolicy=curl&dexHand=test-1&dexMove=wave#dex-keypoints).

This reproduces [zirui/evocode, dex5s](https://github.com/zirui/evocode/tree/40d7a94ca043237208373d194be26032eb807c36/dex5s). Each input consists of the wrist and four landmarks per finger in wrist-relative millimetres. The Python function `predict(p, prev)` receives the current 21 × 3 array and the previous 22 clipped angles. The evaluator resets `prev` to zero at the start of each gesture. None of the three programs uses it. The full rule estimates thumb opposition from the thumb tip, finger spread from the first bone of each long finger and flexion from successive bone pitches.

## Measured results

| Program | Bytes | Dev reward | Test reward | Test mean tip error (mm) |
|---|---:|---:|---:|---:|
| solution.py | 358 | 65.6793 | 67.0925 | 7.3800 |
| curl.py | 250 | 41.6920 | 42.4776 | 17.9703 |
| static.py | 34 | 24.6805 | 24.6978 | 63.4551 |

The [generator](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/dex5s/data.py) uses seed `7300 + subject` and varies bone lengths, palm geometry, motion and measurement noise. Subjects 0–3 make up dev and 4–11 make up test. Each hand performs fist, wave, spread and mixed gestures in that order, each lasting 90 frames at 30 Hz. Dev has 1,440 frames and test has 2,880. The splits share the same motion rules. Neither split measures real camera tracking or handling of unseen gestures.

Choose `dexPolicy=solution|curl|static`, `dexHand=test|dev` and `dexMove=all|fist|wave|spread|mixed`. Individual hands use one-based indices within each split, e.g. `test-8` or `dev-1`. Filtering keeps the original random stream and scores only selected sequences. **Subset** marks any filtered result. Only the full splits are comparable to the table.

The [evaluator](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/dex5s/lab.py#L23-L50) clips each finite 22-element prediction to the XML limits, writes the angles in radians and calls `mj_forward`. Each finger contributes sites 1, 3, 4 and 5 of its five reference sites. Robot minus target gives the 20 landmark error vectors. Four terms average Euclidean lengths.

- T measures the five fingertip errors in mm.
- J measures the remaining 15 landmark errors in mm.
- O measures the error in each long fingertip's displacement from the thumb tip, in mm.
- M measures the error in change of fingertip position between consecutive frames within each gesture, in mm per frame.

The evaluator averages equally across hands and gestures, then returns `100 / (1 + (0.5 T + 0.2 J + 0.3 O + M) / 20)`. Higher is better. The frame display shows the current five-tip mean as soon as the sites are read. The overall score appears only when the evaluator returns.

## What runs in the browser

The source snapshots, XML, Python adapter and extracted geometry are checked against the [manifest](../../docs/lab/dex-keypoints/manifest.js). [bridge.py](../../docs/lab/dex-keypoints/bridge.py) runs the original Python generator, candidate and scorer under Pyodide. It adds yields to the candidate and evaluator syntax trees so each selected expression runs once and can be inspected before execution continues. The call view uses Python monitoring events for starts, resumes and selected calls. The pose stays fixed while the function computes a new vector. The MuJoCo 4.2.0 WebAssembly call then updates the actual link transforms, anchors and sites. Neither targets nor robot trajectories are precomputed.

The [original hand.xml](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/dex5s/hand.xml) contains kinematics without render meshes. The viewer uses 47 link-local mesh shapes from the [existing Dex5-S pen asset](../../docs/lab/pen/LICENSE.txt), matched by name to all 23 moving and fixed links. Two local link translations in that asset differ by about 0.795 and 1.5 mm. All articulation, limits and landmark positions use the retargeting XML. Forward kinematics alone gives no measurements of motor dynamics, force, physical contact or safe hardware behaviour.

The included license notices cover [zirui's code](../../docs/lab/dex-keypoints/LICENSE-zirui.txt), [Unitree](../../docs/lab/dex-keypoints/LICENSE.unitree.txt) and [unitree_ros](../../docs/lab/dex-keypoints/LICENSE.unitree_ros.txt).

## Repeat the checks

Use a trusted checkout of `zirui/evocode` at `40d7a94ca043237208373d194be26032eb807c36`. Set `E` to its `dex5s` directory. The reference uses Python 3.12, NumPy 2.6.0 and MuJoCo 4.2.0 as pinned upstream. Run the commands from the showcase repository with Node, Playwright and Chrome available.

```sh
export E=/path/to/evocode/dex5s
python3 tools/dex-keypoints/native.py "$E" solution test
python3 -m http.server 4198 --bind 127.0.0.1 --directory docs
```

In a second terminal with the same environment, run the numerical comparison and the page test.

```sh
PYTHON=python3 node tools/dex-keypoints/check.mjs "$E" http://127.0.0.1:4198/
node tools/dex-keypoints/browser.mjs http://127.0.0.1:4198/
```

[report.json](report.json) records the six runs in Chrome 159, Pyodide Python 3.14.2 and NumPy 2.4.6 against native Python. Both solvers used MuJoCo 4.2.0. The native wrapper records the real arguments, return values and solver outputs. The browser runs independently. Each of 12,960 frames contributes 455 binary64 values in order, with SHA-256 hashes of the native records in the report.

| Values per frame | Maximum absolute difference |
|---|---:|
| 63 input coordinates | 5.69 × 10⁻¹⁴ mm |
| 22 predictions | 2.23 × 10⁻¹⁵ rad |
| 22 applied angles | 2.23 × 10⁻¹⁵ rad |
| 60 scored site coordinates | 8.53 × 10⁻¹⁴ mm |
| 72 body coordinates including world | 8.33 × 10⁻¹⁷ m |
| 216 rotation matrix entries | 1.50 × 10⁻¹⁵ |

The table rounds the observed maxima upward. Every field in the returned scores matched exactly after the upstream rounding, excluding elapsed time. The script rejects absolute differences of 10⁻⁹ or more, stale frame data, early pose changes and early verdicts. The page test exercises the production worker, source and call views, controls, subsets, navigation, English and Chinese layouts down to 320 px.

To verify the distributed sources and the link mapping, use a separate Python interpreter with MuJoCo 3.15.0 and NumPy. Only this offline reader of the existing pen MJB needs the earlier engine. The default check compares file bytes. Pass `--write` only to regenerate the snapshots and manifest.

```sh
"$MJB_PYTHON" tools/dex-keypoints/prepare.py "$E"
```
