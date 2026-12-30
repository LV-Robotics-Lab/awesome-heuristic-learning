# JEPA in 2,985 bytes

[Push the active letter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=1#jepa2985) · [Push an earlier letter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=2#jepa2985) · [Close the case](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods#jepa2985) · [Source](https://github.com/moyi-dong/jepa-2985/tree/96ac344547080e2eaefc57a8f58d8e3678247c67)

Choose **Find replan** to stop where the Python controller decides what to do. On start #1 the arm is reaching for E when the letter moves. It reaches for E a second time. On start #2 the same letter is already in place when the hand starts toward P. E moves to the front of the remaining queue. The trigger uses the largest change along one axis. The evaluator measures horizontal displacement over a different interval, so the numbers can differ.

The earbud exercise adds a passive hinge to Copula Lab's workcell. **Lid contact** stops at the first contact between the arm and that hinge's lid with the earbud less than 4 mm from its goal. The final angle must be within 4° of closed. Replay the same start with **+5 mm** to move each free object in an independently drawn direction.

## Execution

Each call to the [unmodified Python controller](../../docs/lab/moyi/policy.py.txt) takes object positions and rotation matrices from MuJoCo, plus joint positions and velocities. The simulator supplies this information directly. A Python generator encodes the sequence of motions. New waypoints invoke the inverse kinematics function `F`. The function `M` interpolates targets between waypoints. Proportional and derivative feedback corrects the targets of the six joints in each arm. The controller sends 14 values including both gripper widths every 2 ms.

The browser verifies the source and [adapter](../../docs/lab/moyi/bridge.py) before running them in Pyodide. The interpreter records calls, generator resumptions and source lines using `sys.monitoring`. **Step line** exposes the events of one Python call in order while physics stays at the input pose. Only the subsequent `mj_step` advances the simulation. **Original** highlights the Python lines for the selected operation. The guide uses expanded notation. A call to an exhausted generator has a separate row from the final instruction of the plan.

The original model and seeded resets supply the geometry, starting poses and disturbance parameters. The [shared MuJoCo runner](../../docs/lab/copula/trial.js) implements the [published evaluator](https://github.com/moyi-dong/jepa-2985/blob/96ac344547080e2eaefc57a8f58d8e3678247c67/sim/eval.py), including the different lid check and time limit. Surface details in the renderer do not change contacts. The animated WebP under Original video comes from the author and supplies no data to the controller.

## Paired trials

The author froze the program before sampling 300 seeds for each task. The [plan](https://github.com/moyi-dong/jepa-2985/blob/96ac344547080e2eaefc57a8f58d8e3678247c67/results/plan.json) pairs each seed with a second, shifted start. [Per-start results](results.csv) show status and position errors. A value of 1 means pass. The CSV preserves the seed as a decimal integer. Import that column as text in spreadsheets with a 15-digit precision limit.

Our native rerun matched all 3,000 published verdicts and stopping times. All passed. The largest difference in reported final position error was 0.142 mm. We checked the first ten pairs per task in Chrome. All 100 verdicts and stopping times matched across 907,660 physics steps. Final position errors differed from the native rerun by at most 0.043 mm. Empty Chrome cells indicate starts outside this comparison. These are simulations with direct state access.

## Reproduce

Use Python 3.12 with the release's pinned MuJoCo 4.2.0 and NumPy 2.5.5, Node and Playwright with Chrome installed. Serve this repository's `docs` on localhost port 4216. Use an empty output directory and a new JSONL file for a clean run. The batch command can resume a partially completed file from the same revision.

```sh
git clone https://github.com/moyi-dong/jepa-2985.git /tmp/moyi-source
git -C /tmp/moyi-source checkout 96ac344547080e2eaefc57a8f58d8e3678247c67
python3 tools/moyi/prepare.py /tmp/moyi-source
(cd /tmp/moyi-source && python3 score.py --replay results/plan.json --out /tmp/moyi-native --jobs 1)
HP_BROWSER=chrome node tools/moyi/screen.mjs
HP_BROWSER=chrome node tools/moyi/batch.mjs /tmp/moyi-browser.jsonl 10
python3 tools/moyi/report.py /tmp/moyi-source /tmp/moyi-native /tmp/moyi-browser.jsonl --count 10
```

See the [workcell and program license](../../docs/lab/moyi/LICENSE.txt), [PiPER license](../../docs/lab/moyi/PiPER-LICENSE.txt) and [shared display credits](../copula/README.md).
