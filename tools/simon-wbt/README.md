# G1 whole-body tracking with SIMON

[Try the loop](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?simonTick=151&simonJoint=3#simon-wbt) · [Source](https://github.com/RunpeiDong/Simon-Heuristic-WBT/blob/28bf4b7198ba553fd94bdabe6a3511553e70a251/examples/minimal_loop.py) · [Credits and licenses](../../docs/lab/simon-wbt/NOTICE.md)

The blue G1 follows a mathematical reference from [the cbwbt example](https://github.com/RunpeiDong/Simon-Heuristic-WBT/blob/28bf4b7198ba553fd94bdabe6a3511553e70a251/THIRD_PARTY_NOTICES.md). The white G1 starts at the first reference pose and moves under simulated motor forces. Select a joint to compare the reference angle, measured angle and motor target. **By line** pauses briefly at each operation. **Calls** separates the estimator and planner's internal physics steps from the four steps that move the robot.

## What runs

Each 20 ms cycle takes the current pelvis pose, the latest sensor packet, the issued commands and up to 51 reference frames. The C estimator updates its model. The C planner predicts the effect of actions and outputs 29 motor angles. The simulated G1 holds those targets for four 5 ms MuJoCo steps. The evaluator then measures ground-plane pelvis error, absolute height error and the mean of the two 3D palm distances. Palm centres use the original offsets from the wrist yaw bodies.

The example uses exact pelvis measurements without sensor noise or added command delay. **Extra push** applies a world Y force to the torso for five control cycles starting at 3 s. These two conditions are our own extensions. The numbers below describe one ten-second reference motion. They cannot establish a success rate across motions or a result on hardware.

| Condition | Native XY / height / palms (cm) | Chrome XY / height / palms (cm) |
| --- | --- | --- |
| Original | 0.432 / 0.126 / 0.390 | 0.394 / 0.133 / 0.372 |
| +80 N | 0.288 / 0.186 / 0.311 | 0.289 / 0.184 / 0.303 |
| −80 N | 0.289 / 0.196 / 0.319 | 0.296 / 0.187 / 0.307 |

[Native reference](native.json) · [Native extra tests](push.json) · [Browser results](checks.json)

The browser and native runs each use the upstream paired-experiment flag `-DNOCLOCK`, disabling the planner's emergency wall-clock cutoff. The first 29 target angles differ by at most 0.00000227 radians. Floating-point differences change contact trajectories. The largest difference among the nine means is 0.0385 cm. Each Chrome run records 500 estimator and planner calls apiece, plus 2,000 outer steps. An independent calculation from the displayed body transforms matched all three per-frame and running errors within 0.000001 m. Repeating the unforced run reproduced the same hash over all 14,500 commands in Chrome.

## Port boundaries

[pack.py](pack.py) compiles the original plant and planner models and packs the formula motion. It verifies that the controller's kneeling correction leaves all 500 previews unchanged. No executed action or tracking trajectory is packed. [walk.c](walk.c) translates the Python wrapper to C for these specific inputs. It reconstructs only the anchor fields the estimator reads, omits unused palm histories and stops on unhandled simulation faults. The estimator and planner compile from upstream C with entry counters. The trace maps operation groups to selected Python source lines. Counts represent measured calls between instrumented functions. Stepping reviews snapshots of those operations, with four outer substeps grouped together.

## Rebuild and test

Use Python 3.12 with NumPy 2.2.6 and MuJoCo 3.11.0, a native C compiler, [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), [MuJoCo source](https://github.com/google-deepmind/mujoco/tree/3.11.0) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8). The reference measurements used macOS on Apple silicon. Start with a clean build directory and a [SIMON checkout](https://github.com/RunpeiDong/Simon-Heuristic-WBT/tree/28bf4b7198ba553fd94bdabe6a3511553e70a251) at the linked revision. Run from this repository's root.

```sh
export SRC=/path/to/Simon-Heuristic-WBT
export MJ=/path/to/mujoco-3.11.0 CCD=/path/to/libccd
export WASI=/path/to/wasi-sdk-35 OBJ="$(mktemp -d)"
python3 tools/simon-wbt/pack.py
python3 tools/simon-wbt/extra.py
PACK=1 python3 tools/simon-wbt/build.py
node tools/preview.mjs 4325
```

With Chrome and Playwright Core available, use another terminal.

```sh
node tools/simon-wbt/compare.mjs
node tools/simon-wbt/ui.mjs
```

The comparison script rewrites the browser report after checking command counts, output hashes, pose-derived distances and native agreement. The UI test checks desktop and narrow layouts, timeline navigation, stepping, source, call counts, force controls and end states. Set `BASE` to a different preview URL if needed.
