# Five tabletop tasks

[Open the earbud comparison](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods&layout=376298603#fivedemos) · [Watch a gripper recover from two pushes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=600#fivedemos) · [Original repository](https://github.com/YasinOlin/five-demos-mujoco/tree/443f7e3352bf3539ed4e2a0c7ee99a70fee92655)

The controller measures an object, chooses where to grip, then measures again. Each reading advances the simulation by 4 ms. A short burst averages position and circular heading. A move sends seven servo targets to one wrist. The simulator handles contact, friction and gravity. The score uses the settled state after another 480 ms.

**Compare** starts a separate world for each version in your browser. Select a row to watch its approach. **Step line** shows one 4 ms sample or one 4 ms wrist update. A high-level instruction such as `lift` stays highlighted across those updates. In paired run C, fetching a recorded command and judging the final state each take their own line with no extra physics step. The push label follows the applied force, then briefly names the displaced letter. **Original** shows the policy section verbatim. The earbud and cube examples offer both published policies. The test layouts use the revised policy.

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

## Can the gripper play back a successful run?

Open [layout 600](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=600#fivedemos) and choose **Compare**. The [published experiment](https://github.com/YasinOlin/five-demos-mujoco/blob/443f7e3352bf3539ed4e2a0c7ee99a70fee92655/checks.py#L15-L64) starts three copies of the same scene.

| Run | How the gripper acts | Wrist moves on layout 600 | Largest horizontal error | Layouts passed |
| --- | --- | ---: | ---: | ---: |
| [A · Feedback](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=600&revision=feedback#fivedemos) | Reads the letters again after they move | 42 | 0.70 mm | 24/24 |
| [B · No push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=600&revision=clean#fivedemos) | Uses the same policy on a quiet table | 33 | 0.61 mm | 24/24 |
| [C · Replay](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=600&revision=replay#fivedemos) | Repeats B’s commands with A’s pushes | 33 | 213.36 mm | 0/24 |

The horizontal tolerance is 4 mm per letter. C repeats the timing of B’s readings without receiving their values. The browser recomputes A’s push times and B’s commands before C starts. It simulates the contacts again throughout C. These 24 paired layouts use seeds 600 through 623.

## Published test layouts

Choose a layout in the toolbar to run any of the [2,500 ordinary tests](https://github.com/YasinOlin/five-demos-mujoco/blob/443f7e3352bf3539ed4e2a0c7ee99a70fee92655/results/pose_test.json) or [500 tests at triple noise](https://github.com/YasinOlin/five-demos-mujoco/blob/443f7e3352bf3539ed4e2a0c7ee99a70fee92655/results/stress.json). The revised policy passed 2,500/2,500 and 498/500 respectively. Both failures came from the two-handed cube turn. [Seed 2187275887](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&layout=2187275887#fivedemos) missed 90° by 4.17°. [Seed 2065993757](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&layout=2065993757#fivedemos) missed by 3.10°. The limit is 3°.

In [all 3,072 browser runs](episodes.csv), including the 72 paired trials, Chrome 159 agreed with the published verdict, failed checks, move count and simulated duration. The largest metric differences were 0.03107 mm in position and 0.07206° in angle. The reported metrics agreed exactly in 1,963 runs. The comparison uses the final checks. Contact trajectories can differ.

## Reproducing the checks

Use Python 3.12 with `numpy==2.3.5` and `mujoco==4.2.0` plus Node 22.12 or later. Run from this repository's root.

```sh
git clone https://github.com/YasinOlin/five-demos-mujoco.git ../five-demos-mujoco
git -C ../five-demos-mujoco checkout 443f7e3352bf3539ed4e2a0c7ee99a70fee92655
OPENBLAS_NUM_THREADS=1 python tools/fivedemos/prepare.py ../five-demos-mujoco
node tools/fivedemos/check.mjs
```

For the full comparison install Playwright and Chrome. Start `node tools/preview.mjs 4198` in another terminal. Use a fresh output path when switching browser versions, modules or URLs. The last command resumes a partial run and checks the resulting CSV against the one in this directory.

```sh
python tools/fivedemos/layouts.py ../five-demos-mujoco --noise /tmp/five-standard-normal.bin
node tools/fivedemos/noise.mjs /tmp/five-standard-normal.bin
HP_BROWSER=chrome node tools/fivedemos/batch.mjs ../five-demos-mujoco /tmp/five-episodes.jsonl http://127.0.0.1:4198/
```

The exporter checks the source and results digests. Use `--write` with `layouts.py` to regenerate the layout packs. Each scene contains the original MJCF, seed and disturbance parameters. The small example set includes a stream of independent normal draws. The 3,024 additional layouts use the initial PCG64 sensor state. We checked 4,608 draws per layout against NumPy, more than the largest observed count of 2,720. Of 13,934,592 draws, 14 differed by at most 8.89 × 10⁻¹⁶. The sensor adds that noise to the current pose. No measured trajectories, commands, expected scores or prerecorded grasp events are needed to run the page. This reproduces the default noisy pose sensor. The optional optical marker camera and hardware are outside this experiment.

All 22 published-policy cases agreed on success, failed checks, command count and duration. Their maximum absolute difference among the reported metrics was 0.0035 in the original units.

Across [28 Python runs](reference.json), including six local ablations, the WebAssembly port agrees on the verdict, failed checks, action count and simulation time. Every reported scalar is within 0.01 mm or degrees in 27 cases. For the 12-read control at 376298603, the loose right earbud slides to a slightly different spot after missing the socket. Chrome measured 78.94 mm against 80.82 mm in Python. The check bounds this one failed contact separately at 2 mm. The page always reports the current calculation.

The [upstream policy and scene definitions](../../docs/lab/fivedemos/LICENSE.txt) are MIT licensed. The [MuJoCo 4.2.0 distribution](https://www.npmjs.com/package/@mujoco/mujoco/v/4.2.0) is distributed under [Apache 2.0](../../docs/lab/vendor/mujoco-LICENSE.txt). Its `mujoco.js` is stored as `init.js` and its compressed `mujoco.wasm` as `mujoco.bin`. The check verifies the original binary before initialization.
