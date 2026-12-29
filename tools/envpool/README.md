# Eleven EnvPool policies in MuJoCo

Pick a robot in the [MuJoCo demo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#envpool) and choose a seed. For Ant and HalfCheetah, select the EnvPool policy to reproduce this experiment. Each decision uses the current simulated observation. The worker initializes the scene from the seed, executes a port of the [released NumPy controller](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py), advances MuJoCo and computes rewards. The viewer draws each geometry at its simulated pose. **Original** shows the Python source. **Live trace** follows the browser calculations.

## What matched

For each task we compared seeds 60040000 through 60040255 against [Weng’s episode file](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/mujoco-episodes.csv). In Chrome on Apple silicon, [automatic selection](browser.json) and the [scalar fallback](scalar.json) each reproduced **all 2,816 unrounded returns, episode lengths and outcomes**. An episode may finish early. The table reports the actual decision count across 256 episodes per row.

| Task | Decision interval | Action limit | Mean return | Decisions |
| --- | ---: | ---: | ---: | ---: |
| [HumanoidStandup](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=stand#envpool) | 15 ms | 1,000 | 393,579.08025 | 256,000 |
| [Humanoid](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=humanoid#envpool) | 15 ms | 1,000 | 9,716.80746 | 255,510 |
| [Reacher](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=reach#envpool) | 20 ms | 50 | -3.28962 | 12,800 |
| [Swimmer](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=swim#envpool) | 40 ms | 1,000 | 378.98526 | 256,000 |
| [InvertedPendulum](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=pole#envpool) | 40 ms | 1,000 | 1,000.00000 | 256,000 |
| [InvertedDoublePendulum](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=double#envpool) | 50 ms | 1,000 | 9,359.87509 | 256,000 |
| [Hopper](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=hopper#envpool) | 8 ms | 1,000 | 3,793.76606 | 256,000 |
| [Walker2d](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker#envpool) | 8 ms | 1,000 | 7,406.49961 | 256,000 |
| [Pusher](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=pusher#envpool) | 50 ms | 100 | -24.74721 | 25,600 |
| [HalfCheetah](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&policy=envpool#envpool) | 50 ms | 1,000 | 14,720.18340 | 256,000 |
| [Ant](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?policy=envpool#ant) | 50 ms | 1,000 | 6,572.79267 | 253,517 |

The episode file contains totals. To check the controllers themselves, we ran the site’s solver in Node and sent each pre-action observation to the original EnvPool 1.4.0 Python policy using NumPy 2.2.6. Over [2,339,427 decisions](actions.json), 15,585,284 of 15,792,606 individual commands were exactly equal. The largest absolute difference was 1.81 × 10⁻¹⁴ or less. This tests both controllers on identical inputs. The archive supplies no intermediate state vectors for a bitwise trajectory comparison.

## Reading the scenes

[The original controller](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L332-L463) holds the first 15 commands for 225 ms in total. The robot curls its torso and extends its legs, adjusting targets from joint positions, tilt and speed. A gradual handover shifts control to a balancing gait. Every 15 ms the reward uses the new torso height divided by 0.003 s, adds one, and subtracts effort and impact costs. The separate final posture test requires a torso height above 1.05 m and an upright component above 0.8. All 256 trials passed.

[Humanoid](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=humanoid#envpool) uses the first 45 values of the 348-element observation. Torso height, orientation and speed adjust a walking clock. Two leg phases control the target angles and distribute corrective torque. The arms swing opposite the legs. Seventeen motors run for five 3 ms steps per decision. The track has fixed orange marks every five metres. The original XML defines the collision geometry.

Hopper and Walker2d issue three and six motor commands every 8 ms. For Pusher, watch the tip of the seven-joint arm, the object and the goal ring. The controller observes the positions of all three and the joint state. Its score accounts for object distance, effort and the tip’s distance from the object.

Reacher rewards distance and motor effort separately. Its final XY tolerance is 2 cm. The visual target ring helps locate the target when the fingertip covers it. Swimmer uses the model's fluid forces. The water markings stay fixed in world coordinates. In the balance tasks a push applies an external force for one control interval, alternating direction. Reset to return to the benchmark conditions.

Ant and HalfCheetah each have a second family of experiments with five initial states and different controllers. Their [gait and planning checks](../lbg/README.md) are separate from the 256-seed evaluations on this page.

## Reproducing the environment

The [reset routine](../../docs/lab/envpool/start.js) generates positions and velocities at run time with MT19937 and the Linux libstdc++ draw order. The solver uses [the MuJoCo version pinned by EnvPool](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/workspace0.bzl#L510-L525). The model binaries hold the scene definitions. The simulation worker never receives the evaluation CSV, controller outputs or recorded trajectories.

The [native check](../lbg/mujoco.txt) runs the original EnvPool wheel directly. On this Mac it scored 9,359.87172, with zero exact double pendulum episodes. The [environment](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/inverted_double_pendulum.h#L100-L110) draws three uniform positions and three normal velocities. libc++ and libstdc++ can return each accepted pair of normal draws in opposite orders. The different draws explain why a native run on macOS can disagree with the published Linux run. The site uses one sampler for every seed of a given task.

On [stand-up seed 60040142](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=stand&seed=60040142#envpool), rounding in the inverse sine changes a hip command at step 166. The first reward change appears at step 567. We matched the multiply-add rounding in the inverse sine routine and compared all 1,000 observations, actions and rewards with a Linux x86-64 reference trace for this seed. The return is 393606.0122718811. The same math runs on all seeds.

## Run the tests

Use Python 3.12, Node with Playwright and Chrome. Run from this collection’s root with the [evaluation checkout](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d) in a sibling directory. The browser test loads the actual site worker and compares returned results outside the page. Start `node tools/preview.mjs 4198` in a separate terminal.

```sh
node tools/envpool/browser.mjs ../beating-neural-nets http://127.0.0.1:4198/
node tools/envpool/browser.mjs ../beating-neural-nets http://127.0.0.1:4198/ --scalar
python3 -m venv /tmp/ahl-pool
/tmp/ahl-pool/bin/pip install envpool==1.4.0 numpy==2.2.6 gymnasium==1.2.3 mujoco==3.11.0
/tmp/ahl-pool/bin/python tools/envpool/actions.py ../beating-neural-nets
```

[actions.py](actions.py) verifies the source and episode digests, runs one task at a time and keeps the paired observations and controls in a temporary file. Append `--write` to the full checks to refresh their JSON summaries.

## Build from source

[scenes.py](scenes.py) checks the policy and XML hashes. It compiles the original XML on Linux x86-64 with MuJoCo 3.11.0. [engine.py](engine.py) builds MuJoCo and a separately replaceable math library with WASI SDK 35. Use the [3.11.0 source archive](https://github.com/google-deepmind/mujoco/archive/refs/tags/3.11.0.tar.gz) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) at the linked revisions. The default commands verify the shipped files. Add `--write` to generate them.

```sh
/tmp/ahl-pool/bin/python tools/envpool/scenes.py
python3 tools/envpool/engine.py /path/to/wasi-sdk /path/to/3.11.0.tar.gz /path/to/libccd
```

The [GNU C Library sources](glibc-2.39-math.zip), [adaptation header](libm.h) and [build script](engine.py) allow rebuilding the math modules separately. The [runtime](../../docs/lab/vendor/mj311/index.js) loads the modules independently and probes fused arithmetic support. [hyper.c](hyper.c) supplies the vector tanh approximation. See the [MuJoCo, libccd, GNU and SVML licenses](../../docs/lab/vendor/mj311/), [NumPy notice](../../docs/lab/envpool/NumPy-LICENSE.txt) and [EnvPool license](../../docs/lab/envpool/LICENSE.txt).
