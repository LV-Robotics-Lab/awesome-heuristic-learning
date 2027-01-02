# Code2Control on the Unitree Dex5-S

[Compare 34 mm balls](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?c2Skill=balls_34#code2control) · [Spin a pen](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?c2Skill=pen#code2control) · [Measurements](verification.json) · [Code2Control by Ropeway](https://github.com/pengwei07/Code2Control/tree/61eff7814de4e5d4760f817ad25715b201f464ca)

Keep the 34 mm balls on seed 0 and choose **Clock**. The hand drops a ball after 3.42 seconds. Switch to **Feedback** and watch the fingers keep exchanging the balls for all 60 seconds. Select **22 joints** to compare the requested angles, commands that reach the model and measured angles in radians. **Mismatch** adds fixed offsets to the commands and changes contact friction. **Bias + lag** also delays observations by a tick and adds noise.

## What the controller sees

Every 20 ms the simulator supplies 22 joint angles and the position and orientation of each object. The feedback programs estimate motion and use a separate MuJoCo instance to test commands before applying them to the hand. Each output is a vector of 22 position targets. MuJoCo advances the hand through four 5 ms physics steps per command.

The open-loop baselines use different information. For the balls, a clock indexes a table with an approach and a repeating 43-command cycle. For the pen, a single noisy measurement relative to the palm selects a 3,000-command plan. Both baselines ignore subsequent observations. Each controller has its own starting hand pose. The seed controls the release.

The [worker adapter](../../docs/lab/code2control/bridge.py) runs the original Python in Pyodide. It pauses after selected executed statements in the active branch. **Calls** follows the instrumented helpers and simulator calls, and **Original** maps the selected statements to the Python source. **Step line** shows the individual physics steps. The renderer can skip intermediate updates at normal playback speed. The live pen counter shows angular sweep. At the end the evaluator reports qualifying net turns.

## What the evaluator counts

The ball evaluator combines the rotation of the line between the balls with checks that both balls exchanged places. A fall or a long stall ends the trial. The pen evaluator checks contact, floor clearance, sweep, net rotation, end exchanges and continued progress. Both tasks require at least ten qualifying turns. See the original [ball rules](https://github.com/pengwei07/Code2Control/blob/61eff7814de4e5d4760f817ad25715b201f464ca/tasks/balls/task.py) and [pen rules](https://github.com/pengwei07/Code2Control/blob/61eff7814de4e5d4760f817ad25715b201f464ca/tasks/pen/task.py).

## Local comparison

Each row uses one nominal release with seed 0 in native MuJoCo 3.15.0 and Chrome. These six paired trials measure agreement on this release only. They do not estimate success rates across starts or real hardware.

| Task | Program | Native turns | Chrome turns | Outcome in both |
| --- | --- | ---: | ---: | --- |
| 40 mm balls | Feedback | 32.94 | 31.85 | Pass |
| 34 mm balls | Feedback | 36.42 | 36.12 | Pass |
| Pen | Feedback | 25.47 | 25.39 | Pass |
| 40 mm balls | Clock | 33.81 | 31.73 | Pass |
| 34 mm balls | Clock | 0.17 | 0.17 | Drop at 3.42 s |
| Pen | One look | 14.38 | 14.38 | Pass |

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
node tools/code2control/browser.mjs
python tools/code2control/verify.py "$C2" browser.json > comparison.json
```

The browser test supports individual runs such as `node tools/code2control/browser.mjs pen/closed_loop/mismatch/2`. It checks source and guide availability, command timing, call events and reset. The Python comparison checks states, commands and verdicts against the upstream `play.trial`. A later drop or stall may differ between platforms.

The [packager](pack.py) checks source hashes, compiles the three scenes and uses Torch 2.11.0 on CPU to sample eight initial states per controller and task. The archive contains those initial states, upstream motion parameters and program source. Subsequent trajectories are computed in the browser. Our [adaptation](../../docs/lab/code2control/NOTICE.md) replaces the native bindings, physics loops and startup sampling, adds tracing and provides a bilingual interface. It covers two ball sizes, a pen and the three listed simulation settings. The upstream realistic and unseen settings are outside this test.

[Code2Control by Ropeway](https://github.com/pengwei07/Code2Control) © 2027 Ropeway. This adaptation is shared under the [Code2Control Research Licence 1.0](LICENSE) for non-commercial research and teaching. The Unitree assets and other third-party components retain [their own terms](THIRD_PARTY.md).
