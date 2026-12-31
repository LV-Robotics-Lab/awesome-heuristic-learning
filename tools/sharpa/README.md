# Can a timed pinch lift the cube without losing contact?

[Try the frozen controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#sharpa-lift) · [Inspect the earlier lift](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?wave=201#sharpa-lift) · [Experiment report](https://github.com/HaoFangHowFun/heuristic_learning_for_simple_grasp/blob/0c7969c8bd571cc1c5305c88cf6ad5ab9a3c2b59/REPORT.md)

A Sharpa Wave 01 must lift a 5 cm, 100 g cube by 20 cm. Both policies use the same fixed initial scene. Each reads just the clock and returns 28 numbers every 10 ms. Six describe wrist motion and 22 set finger actuator targets. In [V479](../../docs/lab/sharpa/479.py.txt) four finger targets vary. The middle and ring fingers curl out of the way. The index and little fingers spread, then close on the cube as the wrist starts to rise.

**Try V201 and press Gap · 685 ms.** The cube has risen about 0.184 mm. At this instant neither finger nor table supports it. Advance **+1 ms** and the fingers supply about 1.43 N. A check that starts after 1 mm of lift misses the gap. In [V479](../../docs/lab/sharpa/479.py.txt) jump to 624 ms, then advance one step at a time. The green contact markers move with the fingers and the support stays positive.

| Policy | First hand contact | First step off the table | First supported lift ≥ 200 mm | Unsupported steps in air |
| --- | ---: | ---: | ---: | ---: |
| [V201](../../docs/lab/sharpa/201.py.txt) | 679 ms | 684 ms | 1,115 ms | 1 |
| V479 | 594 ms | 624 ms | 1,080 ms | 0 |

V479 maintains at least 0.929 N of vertical support (rounded) over all 457 airborne steps. The [original run](https://github.com/HaoFangHowFun/heuristic_learning_for_simple_grasp/blob/0c7969c8bd571cc1c5305c88cf6ad5ab9a3c2b59/experiments/final/run.json) is marked for review. These timings describe two specific runs. They give no success rate for other placements, masses or hardware.

## Where the trace comes from

The [Python bridge](../../docs/lab/sharpa/bridge.py.txt) instruments the selected source in a browser worker. The trace follows the executed assignments, calls and returns, including nested calls inside `smooth` and `pulse`. The original source is available beside it. The [wrist servo and physics](wave.c) use the current joint state and integrate up to ten 1 ms steps per command in MuJoCo 3.6.0. Each step updates the scene, the contact markers and the force reading. The policy never receives these contact readings.

[Reference runs](reference.py) use the author's environment and compare against its archived trajectories. [Chrome](browser.mjs) generates commands independently. Across 108 and 112 calls all 6,160 command values matched native Python exactly. Contact pairs and step indices agreed, with a maximum absolute difference below 1.05 × 10⁻¹⁴ in generalized positions. See [numeric comparisons](comparison.json) and [call traces](traces.json). The page does not load the reference trajectories.

## Reproduce

Use Python 3.12, Node with `playwright-core` available, and Chrome. Run these commands from the gallery repository. In a separate terminal start `node tools/preview.mjs 4292`.

```sh
work=$(mktemp -d)
git clone https://github.com/HaoFangHowFun/heuristic_learning_for_simple_grasp "$work/source"
git -C "$work/source" checkout 0c7969c8bd571cc1c5305c88cf6ad5ab9a3c2b59
python3.12 -m venv "$work/env"
py="$work/env/bin/python"
"$py" -m pip install numpy==1.26.4 mujoco==3.6.0
"$py" -B tools/sharpa/reference.py "$work/source" "$work/test"
node tools/sharpa/engine.mjs "$work/test"
node tools/sharpa/browser.mjs http://127.0.0.1:4292/ "$work/test"
"$py" -B tools/sharpa/compare.py "$work/test" "$work/comparison.json"
node tools/sharpa/screen.mjs http://127.0.0.1:4292/ "$work/shots"
```

The engine check isolates physics by feeding recorded commands to the scalar and, where supported, fused WebAssembly builds. The independent browser check above also runs the policy. The [screen test](screen.mjs) checks both languages, the two time jumps, single-step advance and switching between the cube and mug.

To rebuild the assets, use the same Python environment, [MuJoCo and libccd revisions and WASI SDK](../mj36/README.md) as the 3.6 engine. The source directory supplies the exact scene and policy files.

```sh
"$py" -B tools/sharpa/build.py "$work/source" \
  --cc /path/to/wasi-sdk/bin/clang --mujoco /path/to/mujoco --ccd /path/to/libccd
```

The model and policies come from [HaoFangHowFun's repository](https://github.com/HaoFangHowFun/heuristic_learning_for_simple_grasp/tree/0c7969c8bd571cc1c5305c88cf6ad5ab9a3c2b59). See the [Sharpa license](../../docs/lab/sharpa/LICENSE.txt), [notice](../../docs/lab/sharpa/NOTICE.txt) and [Apache 2.0 terms](../../docs/lab/sharpa/Apache-2.0.txt).
