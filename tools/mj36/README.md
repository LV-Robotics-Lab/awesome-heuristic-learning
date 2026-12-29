# HalfCheetah on the five published starts

[Run Gallop](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&seed=101#envpool) · [Run PD–CPG](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&policy=cpg&seed=101#envpool) · [Run Tree MPC](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&policy=staged&seed=101#envpool) · [Original experiment](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/env/halfcheetah.py) · [Author’s scores](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/halfcheetah.csv)

In this comparison the robot receives 17 numbers and sends six motor commands every 50 ms. One stride of [Gallop](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L683-L804) has six phases. Its feedback terms respond to tilt, height and speed. [PD–CPG](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/env/lbg_halfcheetah.py#L374-L408) generates joint targets from a phase oscillator and corrects them using joint angles and velocities. Neither policy runs an online planner.

| Controller | Mean return | Exact returns | Steps checked |
| --- | ---: | ---: | ---: |
| PD–CPG | 4,785.301 | 5/5 | 5,000 |
| Gallop | 14,921.292 | 5/5 | 5,000 |
| Staged tree MPC | 11,836.693 | 5/5 | 5,000 |

These results apply to Gymnasium HalfCheetah-v5 seeds 100 through 104. The 256-start EnvPool evaluation uses a different set of initial states and a separate scoring protocol.

## What the comparison checks

[record.py](record.py) observes the two original Python entry points as they call Gymnasium. It verifies both policies start in the same state and checks every return against the published CSV. Each [digest](episodes.json) covers all 1,000 steps in execution order. Each row has six actions promoted from float32, one reward and 17 post-step observations, encoded as little-endian float64. A single changed value fails the digest check.

The browser gets [five initial states and 32 policy parameters](../../docs/lab/envpool/cheetah.json). It runs the [two controllers](../../docs/lab/envpool/cheetah.js) and integrates every substep. [browser.mjs](browser.mjs) computes fresh digests inside Chrome and separately runs the user interface to the end on all ten settings. Only the test process reads the reference digests and returns. Chrome 159 on Apple silicon matched all 240,000 numerical values.

The same build advances the [Ant environment](../lbg/README.md#ant-planning). In Ant, a separate MuJoCo 3.15.0 instance also scores imagined steps for the planner. The phase functions in [trig.c](trig.c) use extended angle reduction for the unwrapped gait clock. [angle-fit.py](angle-fit.py) computes the tilt polynomial from the arctangent function alone. Run it with `mpmath` installed to verify the coefficients.

## Staged tree MPC

[Run the planner](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&policy=staged&seed=101#envpool) · [Original policy](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/halfcheetah/heuristic_halfcheetah_v5.py#L610-L682) · [Python returns](staged.json) · [Browser checks](plan-verification.json)

On the same five starts the earlier essay also evaluates `mpc-staged-tree-asym-pd-cpg`. Its gait changes at steps 300 and 900. Every 50 ms of simulated time the planner measures torso and leg motion, then uses a second MuJoCo world to ask which move would work best.

1. Test the baseline, 60 single-joint edits, 384 random perturbations and 64 combinations of saturated commands. Score each over 14 steps with the gait supplying the remaining actions. Add half the final forward speed.
2. Keep eight indices using the original [NumPy ordering](../../docs/lab/envpool/rank.js), including ties. From each resulting state test 125 second actions over a further 14 steps and add the reward from the first action.
3. Send only the first action from the best pair to the live robot. Repeat from the new observation.

The [browser program](../../docs/lab/envpool/tree.js) gets [five initial PCG64 states](../../docs/lab/envpool/planner.json) from seeds 433–437, along with the same resets and gait parameters as PD–CPG. It draws new noise every step. If clipping produces identical commands from the same state, their simulated value is computed once and returned to all their original slots. The 509 first choices and 1,000 continuations retain their full order and multiplicity. A search can take longer than 50 ms of wall time. The worker finishes each search before advancing the simulation.

[staged.py](staged.py) runs the pinned Python planner and records the 24-value transitions plus the complete internal score vectors. [proposals.py](proposals.py) independently regenerates first actions and ranks from the recorded observations, checks the initial 509 actions and verifies the final choice on each step. [plan-check.mjs](plan-check.mjs) loads the regular browser modules and passes only a seed to the running policy. The test process compares each new transition, ordered score vector and proposal list against the offline records.

The [Chrome comparison](plan-verification.json) covers 5,000 decisions. All 2,545,000 first actions, all 40,000 retained indices in order and all 5,000 winning slots matched Python. Each executed action, subsequent observation and reward matched exactly. Of 7,545,000 candidate scores, three second-stage scores differed by at most 5.69 × 10⁻¹³. No difference affected a choice. The per-seed digests distinguish the executed trajectory from the internal search.

Run the following checks in the same Python environment as the two feedback controllers. Use the [earlier essay at this revision](https://github.com/Trinkle23897/learning-beyond-gradients/tree/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15) and leave the preview server running.

```sh
mkdir -p /tmp/ahl-planner
/tmp/ahl-cheetah/bin/python tools/mj36/staged.py /path/to/learning-beyond-gradients --trace /tmp/ahl-planner
/tmp/ahl-cheetah/bin/python tools/mj36/proposals.py /path/to/learning-beyond-gradients /tmp/ahl-planner
node tools/mj36/plan-check.mjs --trace /tmp/ahl-planner --write
```

## Reproduce

Use Python 3.12, Node with Playwright and Chrome, and the pinned [source tree](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d). From the site repository root run

```sh
python3.12 -m venv /tmp/ahl-cheetah
/tmp/ahl-cheetah/bin/python -m pip install 'gymnasium[mujoco]==1.2.3' mujoco==3.6.0 numpy==2.2.6 envpool==1.4.0
/tmp/ahl-cheetah/bin/python tools/mj36/record.py /path/to/beating-neural-nets
node tools/preview.mjs 4198
```

In another terminal run `node tools/mj36/browser.mjs`. To check the public site, append `https://lv-robotics-lab.github.io/awesome-heuristic-learning/`. Use `--write` with the Python check only to regenerate the five starts and the reference ledger.

## Rebuild the solver

Use WASI SDK 35.0 and Git clones containing [MuJoCo 3.6.0](https://github.com/google-deepmind/mujoco/tree/3cada28be775682d226d5cfcb5a12e0def56e6a5) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8).

```sh
/tmp/ahl-cheetah/bin/python tools/mj36/build.py /path/to/wasi-sdk /path/to/mujoco /path/to/libccd
```

[build.py](build.py) compiles the pinned engine sources, preserving the original arm64 multiply-add rounding in WebAssembly. [trig.c](trig.c) uses two polynomials fitted against paired sine and cosine on synthetic angles. The coefficient fit uses no robot states, controls or reference returns. These functions cover angles through 0.78 radians in magnitude and delegate larger angles to WASI libc. The tests establish equivalence for the listed episodes. Other devices, initial conditions or math libraries can produce different trajectories. Recheck the printed SHA-256 values against [the loader](../../docs/lab/vendor/mj36/index.js) after rebuilding.

Gymnasium supplies the [unchanged scene](../../docs/lab/envpool/cheetah.xml.txt). The worker advances the 3.6.0 model five times per action. A separate MuJoCo 3.15.0 instance computes drawing transforms from the resulting joint coordinates. Track markings and hinge covers have no role in collisions.

[MuJoCo license](../../docs/lab/vendor/mujoco-LICENSE.txt) · [Third-party notices](../../docs/lab/vendor/mj36/LICENSES_THIRD_PARTY.md) · [libccd](../../docs/lab/vendor/mj36/libccd-LICENSE.txt) · [Gymnasium](../../docs/lab/vendor/mj36/Gymnasium-LICENSE.txt) · [EnvPool](../../docs/lab/envpool/LICENSE.txt)
