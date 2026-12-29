# Five tabletop tasks

[Open the earbud comparison](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods&layout=376298603#fivedemos) · [Watch a gripper recover from two pushes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=42#fivedemos) · [Original repository](https://github.com/YasinOlin/five-demos-mujoco/tree/443f7e3352bf3539ed4e2a0c7ee99a70fee92655)

The controller measures an object, chooses where to grip, then measures again. Each reading advances the simulation by 4 ms. A short burst averages position and circular heading. A move sends seven servo targets to one wrist. The simulator handles contact, friction and gravity. The score uses the settled state after another 480 ms.

**Compare** starts a separate world for each version in your browser. Select a row to watch its approach. **Step line** finishes one sensor burst or one wrist command. A high-level instruction such as `lift` can stay highlighted for several commands. **Original** shows the policy section verbatim. The viewer offers the two published policies.

## Earbud clearance

[The author's regression layout](https://github.com/YasinOlin/five-demos-mujoco/blob/443f7e3352bf3539ed4e2a0c7ee99a70fee92655/README.md) places the right earbud near the case. Before lifting it, the revised program checks for a center distance below 91 mm. If the check fires, it pushes the earbud 24 mm away and measures its new position.

| Policy on layout 376298603 | Samples per reading | Check clearance and slide | Right tip error in Python | Result |
| --- | ---: | --- | ---: | --- |
| [First](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?revision=first#fivedemos) | 6 | No | 29.99 mm | Fail |
| Offline control · more samples | 12 | No | 80.82 mm | Fail |
| Offline control · check and slide | 6 | Yes | 0.19 mm | Pass |
| [Revised](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?revision=revised#fivedemos) | 12 | Yes | 0.09 mm | Pass |

The middle rows are local ablations available only in the offline comparison. They illustrate the change on one layout. The guard adds a reading even when it does not trigger a slide. The number of measurements affects both the noise sequence and the time available for objects to move. Layouts 4 and 42 pass with all four versions. These examples do not estimate success on unseen layouts.

For the cube the revision changes how poses are combined, the number of samples and the release sequence. The other three tasks share the same policy logic across revisions. The disturbance case applies two external forces to the letter bodies. The second fires only after a placement. The controller receives no event notification.

## Reproducing the checks

Use Python 3.12 with `numpy==2.3.5` and `mujoco==4.2.0` plus Node 22.12 or later. Run from this repository's root.

```sh
git clone https://github.com/YasinOlin/five-demos-mujoco.git ../five-demos-mujoco
git -C ../five-demos-mujoco checkout 443f7e3352bf3539ed4e2a0c7ee99a70fee92655
OPENBLAS_NUM_THREADS=1 python tools/fivedemos/prepare.py ../five-demos-mujoco
node tools/fivedemos/check.mjs
```

The exporter checks both source digests before loading the simulation. A scene file holds the original MJCF, seed, disturbance parameters and a stream of independent normal draws. The sensor adds that noise to the current pose. No measured trajectories, commands, expected scores or prerecorded grasp events are needed to run the page. This reproduces the default noisy pose sensor. The optional optical marker camera and hardware are outside this experiment.

All 22 published-policy cases agreed on success, failed checks, command count and duration. Their maximum absolute difference among the reported metrics was 0.0035 in the original units.

Across [28 Python runs](reference.json), including six local ablations, the WebAssembly port agrees on the verdict, failed checks, action count and simulation time. Every reported scalar is within 0.01 mm or degrees in 27 cases. For the 12-read control at 376298603, the loose right earbud slides to a slightly different spot after missing the socket. Chrome measured 78.94 mm against 80.82 mm in Python. The check bounds this one failed contact separately at 2 mm. The page always reports the current calculation.

The [upstream policy and scene definitions](../../docs/lab/fivedemos/LICENSE.txt) are MIT licensed. The [MuJoCo 4.2.0 distribution](https://www.npmjs.com/package/@mujoco/mujoco/v/4.2.0) is distributed under [Apache 2.0](../../docs/lab/vendor/mujoco-LICENSE.txt). Its `mujoco.js` is stored as `init.js` and its compressed `mujoco.wasm` as `mujoco.bin`. The check verifies the original binary before initialization.
