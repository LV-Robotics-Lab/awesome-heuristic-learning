# Microduck Zero

[Run the sprint](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#microduck-zero) · [Source release](https://github.com/nicklelu/MicroduckZero-Lab/tree/db426c01a4281271f47d683417e23248bbdf19d2) · [Reproduce the comparison](../../../tools/microduck-zero/README.md) · [Per-trial results](../../../tools/microduck-zero/results.csv)

**What happens if you push the same robot a fraction of a second earlier?** Choose a trial below. Both lanes run a separate MuJoCo model. They start from the same standing pose with two versions of Nickle Lyu’s C controller. Press **To push** to see the direction of the force, then **Run** to watch the recovery.

| Backward force on the trunk | Sprint R251 | Earlier gait R203 |
| --- | --- | --- |
| [0.5 N for 100 ms at 3.72 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?duck=push-251-back-6&duckTick=186#microduck-zero) | Crosses at 7.02 s, stops upright | Falls at 5.36 s |
| [0.5 N for 100 ms at 3.26 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?duck=push320-251-back-3&duckTick=163#microduck-zero) | Crosses at 6.92 s, falls at 7.88 s | Crosses at 7.02 s, stops upright |

Timing changes which foot carries the load and how much support remains for the next step. The second trial also illustrates why the [scoring function](https://github.com/nicklelu/MicroduckZero-Lab/blob/db426c01a4281271f47d683417e23248bbdf19d2/lab/experiments.py#L59-L77) keeps checking after the 2 m line. A qualifying walk has to stay upright, alternate support, keep lateral drift below 10 cm and come to rest within the finish zone.

## Inspect a stride

- **Inputs.** Every 20 ms, Zero reads 14 joint angles, three angular velocities, the gravity vector in body coordinates and the simulator’s x, y and yaw. The policy uses feedback throughout. It has no camera input.
- **Control.** A clock sets the gait phase. Alternating knee bends, steering, a push from both legs, joint error feedback and pitch corrections produce 14 target angles. In **Explain**, compare all joints and the 38 gait constants. In **Setup → Gait history**, select any of the 254 released rounds.
- **Physics.** Python applies one set of targets through four 5 ms MuJoCo steps. Try [the instant before both feet lose contact](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?duck=sprint-walk&duckTick=109#microduck-zero) and press **+5 ms**. **Tick** finishes a 20 ms control period. Select **Feet** to inspect ground contact.
- **Trace.** The compact view keeps selected events in execution order. **Calls** shows the full instrumented sequence for that tick, including repeated loop iterations. Select a visit to recompute up to that operation. **Original** shows the released code and the browser bridge separately. Choose an executable line to stop on its next visit. The selected joint’s **Draft** angle can change several times before Python applies **ctrl**.
- **Comparison.** The second lane uses its own sensors and state. Select its readout to inspect its code. A lane freezes when its trial ends. **Score** reports the original trial metrics.

## What the numbers mean

Without a push, the sprint crossed at 6.94 s including a one-second start delay and finished at 8.96 s. Under pushes, R251 passed 56 of 56 tests in the main window and 133 of 168 in three other windows. Each window spans four directions and 14 start times. The author used all four windows during tuning. These measurements describe a flat-ground simulation. [The author reports different results on x86-64 Linux](https://github.com/nicklelu/MicroduckZero-Lab/blob/db426c01a4281271f47d683417e23248bbdf19d2/README.md#L131-L133).

The gallery runs the C99 locomotion experiments. The separate Alpha neural baseline, additional behaviors, voice synthesis and hardware interfaces are outside this demo. Each pose comes from the current simulation. [Numerical checks](../../../tools/microduck-zero/verification.json) cover the C outputs, archived pose format, full-precision logs and termination decisions.

## Model and licensing

Pollen Robotics provides the [Microduck model and hardware terms](https://github.com/pollen-robotics/microduck_rl/blob/1e79c29c97d8b38aee9eefde77a545860ba7658e/README.md#license). Your browser requests the 38 original STL files from GitHub or jsDelivr and verifies them against the release manifest. If those hosts are unavailable, choose the corresponding files from your own [pinned asset directory](https://github.com/pollen-robotics/microduck_rl/tree/1e79c29c97d8b38aee9eefde77a545860ba7658e/src/mjlab_microduck/robot/microduck/assets). File selection stays local. The four simulation meshes enter MuJoCo at their original precision. The viewer reduces surface detail for interactive rendering.

The gallery includes [Zero’s license](LICENSE), [attribution](NOTICE), [original third-party notes](THIRD_PARTY.md), the [model license](model/LICENSE), [WASI notices](WASI-LICENSE.txt) and [engine notices](mj340). Hardware meshes remain upstream. The linked third-party notes describe the complete upstream project and use paths relative to that project.
