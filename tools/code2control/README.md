# Code2Control on the Unitree Dex5-S

[Compare 34 mm balls](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?c2Skill=balls_34#code2control) · [Spin a pen](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?c2Skill=pen#code2control) · [Unscrew a bulb](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?c2Skill=bulb#code2control) · [Solve a cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?c2Skill=cube#code2control) · [Measurements](verification.json) · [Code2Control by Ropeway](https://github.com/pengwei07/Code2Control/tree/61eff7814de4e5d4760f817ad25715b201f464ca)

Keep the 34 mm balls on seed 0 and choose **Clock**. The hand drops a ball after 3.42 seconds. Switch to **Feedback** and watch the fingers keep exchanging the balls for all 60 seconds. Select **22 joints** to compare the requested angles, commands that reach the model and measured angles in radians. **Mismatch** adds fixed offsets to the commands and changes contact friction. **Bias + lag** also delays observations by a tick and adds noise.

## What the controller sees

Every 20 ms the simulator supplies 22 joint angles and the position and orientation of each object. The ball, pen and cube programs test candidate commands in a separate MuJoCo instance. The bulb program uses feedback with a one-time calibration. Each output is a vector of 22 position targets. MuJoCo advances the hand through four 5 ms physics steps per command.

The open-loop baselines use different information. For the balls, a clock indexes a table with an approach and a repeating 43-command cycle. For the pen, a single noisy measurement relative to the palm selects a 3,000-command plan. Both baselines ignore subsequent observations. Each controller has its own starting hand pose. The seed controls the release.

**Bulb.** The feedback controller reads the thread angle and finger angles. Before the first command it simulates thin and thick bulbs at four positions along the thread. It uses the resulting eight reference motions to estimate joint offsets and observation delay. When the glass slips, it can squeeze harder. The clock controller simply plays a fixed sequence for the selected bulb. Watch the red stripe turn, then watch the gap open below the holder.

**Cube.** The observation includes the angle of the free layer and the colors of all 54 stickers. The solver plans face turns from that layout. Only the top layer can twist, so the hand must roll the cube to expose each new face. The policy tests possible motions in its private simulation. The upstream project has no clock controller for arbitrary scrambles. **Run to end** computes all remaining steps without waiting for the display. A full solution can take several minutes.

The [worker adapter](../../docs/lab/code2control/bridge.py) runs the original Python in Pyodide. It pauses after selected executed statements in the active branch. **Calls** follows the instrumented helpers and simulator calls, and **Original** maps the selected statements to the Python source. **Step line** shows the individual physics steps. The renderer can skip intermediate updates at normal playback speed. The live pen counter shows angular sweep. At the end the evaluator reports qualifying net turns.

## What the evaluator counts

The ball evaluator combines the rotation of the line between the balls with checks that both balls exchanged places. A fall or a long stall ends the trial. The pen evaluator checks contact, floor clearance, sweep, net rotation, end exchanges and continued progress. Both tasks require at least ten qualifying turns. See the original [ball rules](https://github.com/pengwei07/Code2Control/blob/61eff7814de4e5d4760f817ad25715b201f464ca/tasks/balls/task.py) and [pen rules](https://github.com/pengwei07/Code2Control/blob/61eff7814de4e5d4760f817ad25715b201f464ca/tasks/pen/task.py).

The [bulb evaluator](https://github.com/pengwei07/Code2Control/blob/61eff7814de4e5d4760f817ad25715b201f464ca/tasks/bulb/task.py) checks that the thread comes free within 60 s and the hand keeps the bulb for another 10 s. Each full turn moves the carrier 3.6 mm. The weld releases after four turns. The final twist count credits sustained pinches by opposing fingers, so it can be below four even on success. The evaluator requires at least three credited turns, limits shaking and checks for support from the stand.

The [cube evaluator](https://github.com/pengwei07/Code2Control/blob/61eff7814de4e5d4760f817ad25715b201f464ca/tasks/cube/task.py) starts with 30 random moves. All six faces must stay solved for 50 ticks within 600 s. Dropping below 5 cm ends the attempt. The turn counter counts quarter turns of the free layer. Flips count changes of the upward face.

## Local comparison

Each row uses one nominal release with seed 0 in native MuJoCo 3.15.0 and Chrome. The 15 pairs below measure agreement on one start per program and object. Success rates across launches and performance on hardware remain untested here.

| Task | Program | Native turns | Chrome turns | Outcome in both |
| --- | --- | ---: | ---: | --- |
| 40 mm balls | Feedback | 32.94 | 31.85 | Pass |
| 34 mm balls | Feedback | 36.42 | 36.12 | Pass |
| Pen | Feedback | 25.47 | 25.39 | Pass |
| 40 mm balls | Clock | 33.81 | 31.73 | Pass |
| 34 mm balls | Clock | 0.17 | 0.17 | Drop at 3.42 s |
| Pen | One look | 14.38 | 14.38 | Pass |

All eight bulb trials passed. Each duration includes the 10 s hold. Chrome and native MuJoCo finished on the same tick in each comparison.

| Bulb | Feedback, seconds | Clock, seconds |
| --- | ---: | ---: |
| Standard | 34.58 | 52.24 |
| Thin | 28.38 | 47.26 |
| Thick | 39.36 | 57.52 |
| Stiff thread | 36.72 | 54.02 |

Both runs solved the cube in 31 quarter turns. Native MuJoCo took 132.12 simulated seconds. Chrome took 124.60 simulated seconds and performed 2,860 internal rollouts. The [policy](https://github.com/pengwei07/Code2Control/blob/61eff7814de4e5d4760f817ad25715b201f464ca/tasks/cube/closed_loop.py#L174-L178) charges elapsed solver time to its scheduler, so timing can change even when the same scramble is repeated on the same machine.

At ticks 1, 2, 4, 10 and 20, the largest absolute differences in joint angles and targets were below 0.000001 rad, and object centers agreed within 0.000001 m. Later contact trajectories diverged. The largest difference in the final count was 2.08 turns on the 40 mm clock baseline. [Full results](verification.json) include the feedback simulators’ internal rollout counts.

## Reproduce

Run from the gallery repository root with Python 3.12, Node, Chrome and Playwright Core installed. Use a clean checkout of the [upstream repository](https://github.com/pengwei07/Code2Control) at the revision below. Point C2 at its root.

```sh
export C2=/path/to/Code2Control
git -C "$C2" rev-parse HEAD
# 61eff7814de4e5d4760f817ad25715b201f464ca
python -m pip install -r "$C2/requirements.txt"
python tools/code2control/pack.py "$C2"
node tools/preview.mjs 4322
```

In a second terminal with the same C2 and Python environment, run the browser and native tests.

```sh
node tools/code2control/ui.mjs
node tools/code2control/objects.mjs
node tools/code2control/browser.mjs
python tools/code2control/verify.py "$C2" browser.json > comparison.json
```

The browser test supports individual runs such as `node tools/code2control/browser.mjs pen/closed_loop/mismatch/2`. It checks source and guide availability, command timing, call events and reset. The Python comparison checks states, commands and verdicts against the upstream `play.trial`. A later drop or stall may differ between platforms.

The [packager](pack.py) checks source hashes, compiles the eight scenes and uses Torch 2.11.0 on CPU to sample eight initial states per controller and task. The archive contains those initial states, cube scrambles, upstream motion parameters and program source. The worker loads the cube skills and solver tables only for the cube. Subsequent trajectories are computed in the browser. Our [adaptation](../../docs/lab/code2control/NOTICE.md) replaces the native bindings, physics loops and startup sampling, adds tracing and provides a bilingual interface. The [JavaScript bindings](../../docs/lab/code2control/objects.js) implement the thread release and port the Torch cube helpers for magnetic torque, face changes and sticker permutations. The three available test settings are nominal, mismatch and mismatch_late. The upstream realistic and unseen settings and component ablations are outside this comparison.

To rebuild the supplied WASM binaries, set `WASI` to the extracted WASI SDK 35.0 and point `MUJOCO` and `CCD` at local Git clones of [MuJoCo](https://github.com/google-deepmind/mujoco) and [libccd](https://github.com/danfis/libccd). The [shared builder](../mj315/build.py) reads the pinned commits from their Git histories. The [extension](build.py) adds access to joint forces, solver state, gravity, welds, contact positions and geometry distances.

```sh
python tools/code2control/build.py "$WASI" "$MUJOCO" "$CCD"
```

[Code2Control by Ropeway](https://github.com/pengwei07/Code2Control) © 2027 Ropeway. This adaptation is shared under the [Code2Control Research Licence 1.0](LICENSE) for non-commercial research and teaching. The Unitree assets and other third-party components retain [their own terms](THIRD_PARTY.md).
