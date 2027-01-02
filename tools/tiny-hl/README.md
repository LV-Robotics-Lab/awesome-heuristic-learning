# TinyHL

[Try the 8 ms delay](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=fault&layout=21&revision=patch#tiny-hl) · [Source](https://github.com/yuluoyikuang-v5/TinyHL/tree/1db9a95ebbf060aaa9c2d2614d2f7331b93e8ed6) · [Browser engine and published records](checks.json) · [Native results](native.json)

An earbud slips into its case in one run. In another, the gripper hits the case. Switch between **V3** and **Frozen** to test the two controllers with the same initial pose, disturbance and actuator delay.

## Where to pause

- **Fault test #21.** Commands take four extra simulation steps to reach the arms. Choose **Find correction** to stop just before the wrist moves into alignment. In the frozen run, the wrist target at 7.392 s is 0.127 rad. The patch changes the feedback gain, grip width and angular correction. The original program hits the case. The patch seats the earbud with 0.386 mm of position error.
- **Fault tests #14, #52 and #62.** Compare reduced friction, a biased Y reading and a change in mass. **#1** is a control with the same controller on both sides.
- **Push #10.** At 0.650 s, the Python function `U` detects that the target has moved. **Push #2** moves a letter after placement. The controller revisits it as it checks the row again.
- **Letters, Markers, Earbud and Cube.** Run V3 on ordinary starts. Pause at the first transfer, wrist correction or two-arm turn.

## What runs

The browser executes the [1,940-byte V3 controller](https://github.com/yuluoyikuang-v5/TinyHL/blob/1db9a95ebbf060aaa9c2d2614d2f7331b93e8ed6/V3.py) or the exact frozen Python program for the selected session. It verifies each file against the pinned SHA-256. The controller receives joint state and simulated object poses along with known goals and arm mounts. It does not read RGB, the fault setting, the push schedule or the score. The gallery runs the final controllers only. The author's earlier diagnostic trials and patch selection are described in [TinyHL](https://github.com/yuluoyikuang-v5/TinyHL/blob/1db9a95ebbf060aaa9c2d2614d2f7331b93e8ed6/README.md).

MuJoCo 4.2.0 advances the two PiPER arms every 2 ms. The fault test applies a 0.0261 N pulse along Y for 55 steps. The direction and onset come from the selected test. Other settings can scale mass and inertia, change fingertip friction, shift the measured position or delay commands. The shared [PiPER workcell](../../docs/lab/copula/) renders live state and checks contact and stability. The input files contain scene definitions, starts, test conditions and Python programs. They contain no commands, motion sequences or verdicts.

The trace groups observed Python events within each control cycle. It records calls, returns, visited lines and the command yielded by the generator. **Original** follows the source. Stepping through a Python event leaves the simulated state fixed until the MuJoCo row executes. Additional rows show the test harness applying sensor, actuator or force changes.

## Checks

The release includes 100 standard starts per task, plus 100 earbud sessions with ten held-out layouts each. Its published records show 500/500 ordinary passes. Among 800 faulty layouts, V3 passes 240 and the frozen programs pass 770. The other 200 layouts are controls, with 193 passes in both runs.

The local comparison covers **22 simulations**. Ten are ordinary trials, two per task. Six test layouts each run twice. The browser engine under Node and the native Python evaluator agreed on the end time and verdict of all 22, including five failures. All verdicts match the release. Both local runtimes finish the delayed test #21 later than published, by 0.008 s for the patch and 1.060 s for V3. The other 20 finish times match. Contact-dependent measurements can vary across runtimes. In the browser engine, the largest differences from the release in the reported position and yaw errors were 0.209 mm and 0.3805°. See the per-trial files above for values from each runtime.

## Repeat the comparison

Start at the gallery repository root with Node and a Python environment containing MuJoCo 4.2.0 and NumPy 2.6.0. These checks used native CPython 3.13.18 and the site's Pyodide runtime with Python 3.14.2 and NumPy 2.4.6.

```sh
tiny="$(mktemp -d)"
git clone https://github.com/yuluoyikuang-v5/TinyHL.git "$tiny"
git -C "$tiny" checkout --detach 1db9a95ebbf060aaa9c2d2614d2f7331b93e8ed6
python -m zipfile -e "$tiny/simulation-data.zip" "$tiny"
python tools/tiny-hl/prepare.py "$tiny"
node tools/tiny-hl/check.mjs "$tiny" > browser-results.json
python tools/tiny-hl/native.py "$tiny" > native-results.json
```

The preparation check verifies the archived source, all starts and nine distinct programs. Add `--write` to regenerate the input packs. The runtime check verifies source events, command writes, physics updates and scores. The native script compares the upstream evaluators against the checked-in browser sample.

[License](../../docs/lab/tiny-hl/LICENSE) · [PiPER license](../../docs/lab/tiny-hl/PiPER-LICENSE.txt) · [Attribution](../../docs/lab/tiny-hl/THIRD_PARTY_NOTICES.md)
