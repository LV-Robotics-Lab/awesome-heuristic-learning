# Reproducing the control programs

[Open the browser experiments](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#classic) · [Original programs](https://github.com/Trinkle23897/learning-beyond-gradients/tree/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/hl_benchmark/policies) · [Original evaluation ledger](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/results/trials.jsonl)

## Classic control

For MountainCar and CartPole a run begins at the full-precision reset state from Gymnasium. The policy sees the float32 observation after every step. The JavaScript implementation computes each action, transition, reward and stopping condition locally. The viewer stores only the 50 initial states per environment. Changing the policy keeps the same seed. At the end it evaluates the other policy from the same reset for a paired comparison.

| Environment | Policy | Mean return | Actions checked | Largest absolute state difference |
| --- | --- | ---: | ---: | ---: |
| MountainCar-v0 | Momentum | −117.98 | 5,899 | 6.7 × 10⁻¹⁶ |
| MountainCar-v0 | Planner | −107.64 | 5,382 | 1.0 × 10⁻¹⁵ |
| CartPole-v1 | Balance | 500 | 25,000 | 0 |
| CartPole-v1 | Recenter | 500 | 25,000 | 0 |

For MountainCar and CartPole, all actions, rewards, episode lengths and returns match the Python runs on the 50 held-out seeds, 1000 through 1049. The original ledger supplies the return and episode length for each seed. The per-step reference comes from executing that revision of the policies. The two measurements answer different questions.

- **MountainCar** uses one negative point per step. The planner wins on 43 starts, ties on two and loses on five. [Seed 1001](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?start=1001#classic) takes 149 steps with planning and 123 with momentum. The browser independently constructs the entire 200 × 301 × 301 grid and checks the hash of its 18,120,200 choices against NumPy.
- **CartPole** has a limit of 500 steps. The extra condition for recentering never fires on these starts. Both controllers choose the same actions. To keep the sign decision stable near zero, the simulation evaluates sine and cosine at higher precision before rounding to binary64.

The 3D geometry is an original view of the state. Camera, landscape, wheel rotation and indicators have no effect on physics. The road follows the MountainCar sine profile. The flag marks x = 0.5. The two guides on the cart mark the ±12° tilt limits.

### Acrobot

[Acrobot](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro#classic) is a swing-up task. Only the elbow has a motor. Its two angles, two angular velocities, three possible torques, RK4 update, speed limits and terminal height follow Gymnasium 1.2.3. Each link is one metre long. A successful last step earns zero, so a 95-step success scores −94. A timeout scores −500.

| Policy | Mean return | Steps | Published scores and lengths matched by Chrome |
| --- | ---: | ---: | ---: |
| Initial | −141.60 | 7,128 | 50 / 50 |
| Revised | −123.58 | 6,227 | 50 / 50 |
| PPO tree | −87.74 | 4,437 | 50 / 50 |

The [revised rule](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/hl_benchmark/policies/acrobot.py) changes the gains and adds a periodic recovery kick. It improves on 31 starts, ties on three and loses on 16. On [seed 1033](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&start=1033#classic) the initial rule times out and the revision finishes in 95 steps. On [seed 1021](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&start=1021#classic) the initial rule finishes in 107 steps and the revision times out. The [223-node decision tree](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/results/acrobot_tree_policy.json) imitates a PPO teacher and serves as a separate comparator.

[The browser check](browser.txt) compares the displayed lengths and scores to the [published ledger](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/results/trials.jsonl) one episode at a time. The ledger contains no intermediate joint states. [The native comparison](native.txt) runs the original Python implementation on Apple silicon. One-step integration starting from each native state differs by at most 7.11 × 10⁻¹⁵. With the simulator running freely those differences can grow. On the initial rule, three local Python episodes diverge from both the browser and the published scores. For the revised rule and tree all 10,664 actions match local Python, but the maximum absolute joint state differences reach 0.0651 and 0.00000358. The numerical probes run separately from the live environment.

### Six lines of Python

[Run the controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&policy=treeyeert&start=1000#classic) · [Read treeyeert’s account](https://seventianyu.github.io/content/Six_Lines_of_Python_Beat_a_Neural_Network_Why_52.html) · [Published code](../../docs/lab/classic/threshold.py.txt) · [Native results](threshold.json) · [Portable arithmetic results](rounded.json)

Select **Next flip** on seed 1000. The arm has completed 58 steps. The rule initially chooses positive torque while the elbow turns in the opposite direction. The correction reverses the command to −1 N·m. The arrow turns mint. Step once to see the action index, then again to advance the two links. The first switch can happen later than step 52 or never.

The author's six-line program combines two angular velocities with the sine of the shoulder angle and the cosine of the relative elbow angle. The author compared alternative decisions in simulation and searched 1,512 combinations of three cutoffs. Only the 178-byte version is reproduced here. Its code and the author's larger controller have different scopes.

The following independent comparison uses the same 50 Gymnasium starts, seeds 1000–1049, in every cell. It counts decisions through the first success or the 500-step timeout. The column headers give the elbow torque magnitude. The menu changes only the time gate or motor strength. **Original** always contains the six published lines.

| First eligible step | 1.0 N·m | 1.1 N·m |
| --- | ---: | ---: |
| 52 | 70.24 | 93.92 |
| 21 | 82.70 | 75.10 |
| Never | 72.14 | 91.82 |

All 300 native runs reached the goal. In independent browser rollouts, **299 of 300 action sequences matched**. On [seed 1033 with the stronger motor](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&policy=treeyeert&start=1033&power=110#classic), the 52-step rule finished in 423 steps on the test machine and reached the 500-step limit in the browser. This changes that cell’s mean to 95.46. Try step 21 on the same start. In the complete sweep over 0–75 and off, the fastest mean was 69.86 at 50 on the standard motor. Several thresholds, including 21, tied at 75.10 with the stronger motor. These are in-sample comparisons on the stated 50 seeds.

Even a tiny numeric difference can change the late trajectory of an unstable arm. The first check leaves Gymnasium untouched. A separate [rounding control](rounding.py) fixes binary64 rounding for sine and cosine with MPFR and evaluates squares by multiplication. With that convention the JavaScript and Python action sequences matched on 7,700 rollouts and 634,746 decisions. The browser uses live sensor values. Neither file of results is a runtime input.

```sh
python -m pip install gymnasium==1.2.3 numpy==1.26.4 gmpy2==2.2.1
python tools/lbg/threshold.py /tmp/native.json
python tools/lbg/threshold.py /tmp/rounded.json --rounded
node tools/lbg/threshold.mjs
node tools/lbg/threshold-ui.mjs http://127.0.0.1:4216/
```

The Node check compares each ordered batch of 50 action sequences by digest and checks individual actions for all six visible settings. The UI test uses Chrome and Playwright Core with the site running at the address shown. It reads the displayed scores, lengths, flip counts and verdicts for all 300 configurations and checks both languages.

### Run the comparison

Use a clean checkout of the pinned source and Python 3.12. The benchmark imports and runs the upstream policy code.

```sh
git clone https://github.com/Trinkle23897/learning-beyond-gradients.git ../learning-beyond-gradients
git -C ../learning-beyond-gradients checkout 7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15
python3.12 -m venv /tmp/hl-env
/tmp/hl-env/bin/python -m pip install gymnasium==1.2.3 numpy==1.26.4
/tmp/hl-env/bin/python tools/lbg/benchmark.py ../learning-beyond-gradients --checks /tmp/hl-traces --only cart mountain acro
LBG_ROOT=../learning-beyond-gradients node tools/lbg/check.mjs /tmp/hl-traces
```

`node tools/lbg/check.mjs` alone checks the planner and the [per-policy digests](classic.json) of the ordered action sequences and episode returns. Passing the trace directory adds per-step comparisons. The absolute tolerance of 10⁻¹² applies to full MountainCar and CartPole runs and to individual Acrobot transitions. Use `--write` on the Python script to regenerate the resets and the separate test ledger. To exercise the actual UI, install Playwright and Chrome, start `node tools/preview.mjs 4198`, then run `node tools/lbg/browser.mjs`.

### Other environments

[Fly the lander](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&start=1009#classic) or [try two gaits on terrain 1025](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&start=1025#classic). Both use a browser build of Box2D 2.3.10. All 400 published scores and lengths agree. The [numerical check](box2d/README.md) also compares every action, resulting observation and reward with Python.

The table below records how a **stock Apple silicon Python installation** behaves. The Box2D wheel uses different floating-point calculations. A match here allows a return difference of 10⁻⁶ with equal length. To repeat this baseline, install Box2D 2.3.10 and pygame-ce 2.5.7 and omit `--only` in the Python command above.

| Task | Version | Published mean | Local mean | Episodes matched |
| --- | --- | ---: | ---: | ---: |
| Acrobot-v1 | Initial | −141.6 | −141.34 | 47/50 |
| Acrobot-v1 | Improved | −123.58 | −123.58 | 50/50 |
| Acrobot-v1 | Distilled tree | −87.74 | −87.74 | 50/50 |
| LunarLander-v3 | Tuned | 274.8770 | 274.8732 | 0/50 |
| BipedalWalker-v3 | Improved | 294.4260 | 278.8688 | 0/50 |

For the published browser runs, [rebuild the Python kernel](box2d/README.md) with the same rotation calculation as the WebAssembly module. The two local means then agree with 274.8770 and 294.4260 at the precision shown.

## Two essays

[Explore the experiments and original files](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/) · [Learning Beyond Gradients, appendix A.2](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/learning-beyond-gradient.en.md) · [Beating Neural Nets with Code, evaluation settings](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/env)

### Learning Beyond Gradients

The [template](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/site/template.html) receives the rendered article in `{body}`. The experiment descriptions and commands live in the Markdown sources. Use the checkout from the classic control instructions. The [argument lists](original.json) select the original scripts. The [runner](original.py) redirects their logs to a temporary directory and limits the ViZDoom runs to a single thread per library.

```sh
python3.12 -m venv /tmp/lbg
/tmp/lbg/bin/python -m pip install envpool==1.1.1 numpy==1.26.4 gymnasium==1.2.3 mujoco==3.15.0 opencv-python-headless==4.11.0.86
/tmp/lbg/bin/python tools/lbg/original.py ../learning-beyond-gradients all
```

For a shorter check, replace `all` with one or more trial names from [the recorded outputs](observed.json), such as `pong breakout_864`. All runs here used Python 3.12 on Apple silicon. A score check tests the published metric. It cannot establish that two trajectories are identical.

| Experiment | Start | Native result |
| --- | --- | --- |
| Pong, RAM | 0 | 21 |
| Breakout, RAM | 0 | 387 in 27,000 steps |
| Breakout, RAM | 0 | 507 in 18,317 steps |
| Breakout, RAM | 0 | 839 in 18,118 steps |
| Breakout, RAM | 0 | 864 in 53,024 steps |
| Montezuma’s Revenge | 10001 | 400 in 1,769 steps |
| ViZDoom D1 | 10 episodes | Mean 0.9441 |
| ViZDoom D3 | 10 episodes | Mean 557 |
| Ant, MPC | Five resets with seed 0 | Mean 6,005.521 |
| [HalfCheetah, staged MPC](../mj36/README.md#staged-tree-mpc) | 100–104 | Mean 11,836.693 with MuJoCo 3.6.0 |

The Montezuma program plays 86 macros from one initial state. The RAM policies get privileged observations. The ViZDoom policies read pixels. All four Breakout score and step pairs match the appendix. All ten D3 returns match the original individual scores. Ant matches the reported summary at its printed precision. The [HalfCheetah planner](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&policy=staged&seed=101#envpool) reproduced the reported 11,836.693 with MuJoCo 3.6.0 and NumPy 2.2.6. A run with MuJoCo 3.15.0 and NumPy 1.26.4 gave 11,628.005. The [Ant demo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ant) starts with MPC and offers ten earlier controllers in the same menu.

### Ant planning

[Run MPC](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ant) · [Try the three-harmonic gait](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait#ant) · [Original controller](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant.py#L345-L590) · [Verification](ant-verification.json)

Every 50 ms the [controller](../../docs/lab/ant/mpc.js) reads the body orientation, joint angles and velocities. It imagines ten actions with the remaining plan from the last step. Then it tries 95 changes, always starting from the best plan so far. Only the first command of the winning plan moves the robot. This costs 4,800 planning steps per real decision, so the browser can run slower than real time.

**Independent simulations.** Chrome and Python start at the same [five resets](../../docs/lab/ant/starts.js) from a single EnvPool 1.1.1 environment seeded with 0. Each reset contains 15 positions and 14 velocities. The browser computes its own observations, actions, contacts and rewards. The [worker](../../docs/lab/ant/experiment.js) advances a [MuJoCo 3.6.0 world](../mj36/) and tests plans in a separate MuJoCo 3.15.0 world. This mirrors the physics embedded in the EnvPool wheel and the planning library used by Python.

The MPC tests compare all 27 controller inputs, the winning proposal, all eight applied commands, torso x and y and cumulative reward on every step. All matched across the 5,000 decisions. The mean, minimum and maximum agree with [the article](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/learning-beyond-gradient.en.md#ant-default-mpc-policy) at its reported precision.

| Reset | Original Python | Chrome | Matched steps |
| ---: | ---: | ---: | ---: |
| 1 | 6,146.208 | 6,146.208 | 1,000 |
| 2 | 5,982.507 | 5,982.507 | 1,000 |
| 3 | 6,028.890 | 6,028.890 | 1,000 |
| 4 | 5,776.805 | 5,776.805 | 1,000 |
| 5 | 6,093.194 | 6,093.194 | 1,000 |
| **Mean** | **6,005.521** | **6,005.521** | |

**Same-input check.** A separate test supplies Python observations to an isolated browser planner. All 40,000 motor values and 5,000 choices matched. Floating-point differences remain inside the search. The absolute error was below 10⁻⁹ over 480,000 candidate scores. The [sampler](../../docs/lab/ant/normal.js) reproduced 7,600,000 normal draws within 8.89 × 10⁻¹⁶.

#### What changed before planning?

Compare [trial 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-1#ant) with [trial 3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-3#ant) on the same reset. The joint tracking and rhythm are identical. The only new effect is steering from torso heading. The five-episode mean rises from 2,291.876 to 2,718.114. The controller later learns to respond to turn rate and adds harmonics to the leg motion. Search can also produce a worse candidate, as in trial 11.

The [trial log](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant_trials.jsonl#L1-L12) records coefficients, final scores and distances. It omits historical executables and step traces. We reconstructed the early rule in [Python](gait.py) and [JavaScript](../../docs/lab/ant/rhythm.js) using the logged coefficients and the published joint order. One normalization converts torso orientation to a heading. The phase accumulates without wrapping and the bias enters the wave sum first. These details affect rounding during contact. The later MPC program retains its own published normalization and timing.

| Log line | Rule | Parameters | Mean over five resets |
| --- | --- | ---: | ---: |
| [1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-1#ant) | Joint tracking | 7 | 2,291.876 |
| [3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-3#ant) | Heading correction | 9 | 2,718.114 |
| [4](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-4#ant) | Grid search | 9 | 2,857.850 |
| [5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-5#ant) | Local search | 9 | 2,905.011 |
| [6](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-6#ant) | Turn rate feedback | 9 | 2,950.668 |
| [7](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-7#ant) | Refined gains | 9 | 3,013.762 |
| [8](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-8#ant) | Refined timing | 9 | 3,025.078 |
| [9](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-9#ant) | Two harmonics | 13 | 3,129.324 |
| [10](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait#ant) | Three harmonics | 17 | 3,161.956 |
| [11](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait&policy=gait-11#ant) | Cross-entropy search | 17 | 3,123.637 |

Lines 2 and 12 repeat lines 1 and 10. The [browser data](../../docs/lab/ant/parameters.js) includes only trial names and parameters. Both implementations match all 50 published returns and final x coordinates exactly. They agree with each other step by step for all 50,000 decisions. The stepwise comparison uses our Python reconstruction as its reference. Only the endpoints can be checked directly against the historical records.

#### Run the checks

Use the Python environment above and Node 22 with Playwright and Chrome. Start `node tools/preview.mjs 4198` in another terminal. Keep the temporary reference trajectories outside the site.

```sh
set -e
lbg=../learning-beyond-gradients
py=/tmp/lbg/bin/python
work=$(mktemp -d)
export EPISODES=1,2,3,4,5
"$py" tools/lbg/gait.py "$lbg"
"$py" tools/lbg/ant-native.py "$lbg" "$work/mpc" --episodes 5 --noise
node tools/lbg/ant-check.mjs "$work/mpc" > "$work/mpc.log"
for trial in 1 3 4 5 6 7 8 9 10 11
do
  "$py" tools/lbg/ant-native.py "$lbg" "$work/$trial" --episodes 5 --gait "$trial"
  TRIAL=$trial STRATEGY=gait node tools/lbg/ant-check.mjs "$work/$trial" >> "$work/gaits.log"
done
"$py" tools/lbg/ant-report.py "$lbg" "$work/mpc.log" "$work/gaits.log"
```

To run just one mode, pass `MODE=closed` or `MODE=matched` to the Node command. To test another host, pass the gallery URL as a second argument. Chrome version and the exact measured errors are part of the report.

### Atari 57 search results

[Inspect a game](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/?study=Breakout#search57) from [the early batch](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/learning-beyond-gradient.en.md#atari57). A search had access to a single 160 × 210 RGB frame or to RAM. The [summary](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/atari/atari57/atari57_env_mode_summary.csv) reports three independent searches per input mode and game. It gives the mean and maximum of their best scores. For example, the RAM searches on Breakout averaged 587.67. The highest score was 864.

For each game we subtract the random score and divide by the human score minus the random score using the [inferred constants](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/atari/atari57/atari57_hns_normalization_inferred.csv). Keeping the higher mean for each game gives a median of 0.828 and 26 games at or above the human baseline. Selecting the best individual search gives 1.181 and 36 games. Both calculations select after seeing results. They measure a different quantity from a policy fixed in advance.

[The index generator](../coverage.py) verifies every normalized group mean and maximum, both per-game selection rules and the four published aggregate rows. The release contains summary tables for this batch. The individual programs and trial logs required to rerun all 342 searches are absent. The later evaluation below starts with fixed programs.

### Beating Neural Nets with Code

Use a separate installation. This later Atari evaluator takes raw RGB or four preprocessed frames and tests 31 initial delays. The program in [openings.py](openings.py) calls the author’s `score` function with each recorded seed and delay. It supports resuming, checks each key against the recorded opening and saves only numbers. For a quick check, pass `--first` or `--games Pong Breakout`.

```sh
git clone https://github.com/Trinkle23897/beating-neural-nets.git ../beating-neural-nets
git -C ../beating-neural-nets checkout e474aa969ba603e232554e2f2ac97b1f5824fb5d
python3.12 -m venv /tmp/bnn
/tmp/bnn/bin/python -m pip install envpool==1.4.0 numpy==2.2.6 gymnasium==1.2.3 ale-py==0.11.2 opencv-python-headless==4.12.0.88
/tmp/bnn/bin/python tools/lbg/openings.py ../beating-neural-nets /tmp/openings.csv
/tmp/bnn/bin/python ../beating-neural-nets/env/mujoco_eval.py all11
```

[Browse the individual scores](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/#atari) or download the [full table](openings.csv). On Apple silicon with the stock wheels, 3,366 of 3,472 scores matched exactly. A matching score alone does not establish that every frame or action was identical.

| Policy input | Games | Matching scores | Games matching at all 31 starts |
|---|---:|---:|---:|
| Four preprocessed frames | 104 | 3,118 / 3,224 | 93 |
| Raw RGB | 8 | 248 / 248 | 8 |

The eight RGB games also have four-frame runs. In the 57-game subset, 71 of 1,767 starts differed. The [controlled resize comparison](#a-one-pixel-difference) isolates one possible cause for Seaquest.

The [MuJoCo output](mujoco.txt) uses the upstream exact comparison of return, step count and outcome for each of 256 seeds per task. Four tasks matched all starts. This direct run used Apple silicon. For Ant, the authors specify `NPY_DISABLE_CPU_FEATURES=AVX512F` on Linux x86-64. The [browser implementation](../envpool/README.md) uses the published XMLs compiled on Linux with MuJoCo 3.11.0 and generates its own starts with the libstdc++ draw order. It matches all 2,816 archived returns, lengths and outcomes.

The separate five-start HalfCheetah experiment runs a policy from each essay without an online planner. [Run the two policies](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&seed=101#envpool) or [compare every step](../mj36/README.md). Its five pairs of returns matched the original CSV byte for byte, with means 4,785.301 and 14,921.292. This result tests a different configuration from staged MPC above.

```sh
/tmp/bnn/bin/python -m pip install 'gymnasium[mujoco]==1.2.3' mujoco==3.6.0
mkdir -p /tmp/bnn-comparison
source_dir=$(cd ../beating-neural-nets && pwd)
(cd /tmp/bnn-comparison && /tmp/bnn/bin/python "$source_dir/env/halfcheetah.py")
cmp /tmp/bnn-comparison/runs/halfcheetah.csv "$source_dir/results/halfcheetah.csv"
```

### A one-pixel difference

The [Seaquest example](https://github.com/sail-sg/envpool/pull/462#issuecomment-8088625760) is sensitive to rounding at the edge of a submarine. The weighted gray value in the author’s test patch is 161.5. We reran the unchanged policy with seed 743519 and no initial wait. Both local builds use the same OpenCV source on Apple silicon. The second compilation changes only `imgproc/src/resize.cpp`. Each episode ran from a reset, with no edits to the observations.

| OpenCV 4.12.0 | Patch value | Score | Synthetic pixels differing from the Linux x86-64 wheel |
| --- | ---: | ---: | ---: |
| macOS arm64 wheel | 162 | 569,800 | 66 |
| Resize with `-ffp-contract=on` | 162 | 569,800 | 66 |
| Resize with `-ffp-contract=off` | 161 | 615,070 | 0 |

The synthetic test resizes 32 deterministic grayscale arrays with area interpolation and compares 225,792 output bytes. The largest pixel discrepancy was one gray level. We ran the Linux x86-64 wheel under emulation for this numerical test. The author’s published Linux episode scored 615,070. The patch shows how a rounding difference can affect the player. It does not identify the cause of every difference across games.

Run [resize.py](resize.py) with the dependencies above to check the patch and synthetic arrays. The [local build](build-resize.sh) uses Apple Clang 21, CMake 4.5.1 and Ninja. From the repository root, use the Python 3.12 environment above, download the [source distribution](https://pypi.org/project/opencv-python-headless/4.12.0.88/#files) to a clean working directory, and run the following with its path in `WORK`.

~~~sh
TOOLS="$PWD/tools/lbg"
BNN="$(cd ../beating-neural-nets && pwd)"
export PATH="/tmp/bnn/bin:$PATH"
cd "$WORK"
src=opencv-python-headless-4.12.0.88.tar.gz
echo "cfdc017ddf2e59b6c2f53bc12d74b6b0be7ded4ec59083ea70763921af2b6c09  $src" | shasum -a 256 -c - || exit 1
tar -xzf "$src" opencv-python-headless-4.12.0.88/opencv
sh "$TOOLS/build-resize.sh"
python3 "$TOOLS/resize_variant.py"
python3 "$TOOLS/resize.py" --output stock.bin
for dir in on nofma/lib/python3
do
  PYTHONPATH="$PWD/$dir" python3 "$TOOLS/resize.py" --compare stock.bin
  PYTHONPATH="$PWD/$dir" python3 "$TOOLS/openings.py" "$BNN" "$dir/seaquest.csv" \
    --first --input NoFrameskip --games Seaquest
done
~~~

The two diagnostic outputs stay separate from [the main results](openings.csv). Each CSV should start empty when changing a library build.

### Comparing the two builds

[Inspect Seaquest](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/?game=Seaquest#atari) · [Paired scores](resize-panel.csv) · [Analysis](resize_panel.py)

The stock evaluation disagreed with the author on 106 starts across 11 games. For each of those games we reran **all 31 starts** with both local OpenCV builds. The policy, initial delay and seed were the same for each pair. The table counts exact score matches out of 31. These games were selected because they showed discrepancies, so the change in agreement only describes this subset.

| Game | Stock | Fusion allowed | Fusion off |
|---|---:|---:|---:|
| Assault | 20 | 20 | 31 |
| Asterix | 10 | 10 | 10 |
| Asteroids | 24 | 24 | 31 |
| Centipede | 26 | 26 | 31 |
| Darkchambers | 29 | 29 | 31 |
| ElevatorAction | 29 | 29 | 30 |
| FishingDerby | 30 | 30 | 30 |
| Gravitar | 29 | 29 | 31 |
| KingKong | 0 | 0 | 0 |
| Seaquest | 8 | 8 | 31 |
| Solaris | 30 | 30 | 31 |
| **All 341 starts** | **235** | **235** | **287** |

Fusing a multiplication and an addition rounds once. Separate operations can round twice. The two local builds differ only in whether Clang can fuse these operations in `resize.cpp`. Both the stock package and the build allowing fusion gave the same score at every start. Turning fusion off brought 52 more scores into agreement while preserving every previous match. All 31 Seaquest scores then matched. Across the subset, 54 scores still differed. The evidence does not explain those differences. The main table continues to report the stock run.

To repeat the paired test, start from the same working directory and virtual environment as the single-start test. Use a fresh file for each build. The final command compares the keys, seeds and reported scores with the stock table and prints the counts above.

~~~sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
for dir in on nofma/lib/python3
do
  PYTHONPATH="$PWD/$dir" python3 "$TOOLS/openings.py" "$BNN" "$dir/paired.csv" \
    --input NoFrameskip --games Asterix KingKong Seaquest Assault Asteroids \
    Centipede Gravitar Darkchambers ElevatorAction FishingDerby Solaris
done
python3 "$TOOLS/resize_panel.py" --on on/paired.csv --off nofma/lib/python3/paired.csv
~~~

To inspect the published comparison without running any episodes, use `python3 tools/lbg/resize_panel.py` from the repository root.

### Source coverage

The [index generator](../coverage.py) reads both Git trees at pinned commits, enumerates the links from the CIFAR-100 section and maps each task to its EnvPool implementation. The later article snapshot changes the two article files and rendered HTML only. The evaluator and program files match the tested revision. To check the site data, fetch both revisions into the same Beating Neural Nets checkout and fetch EnvPool 1.4.0.

```sh
git clone --branch v1.4.0 --depth 1 https://github.com/sail-sg/envpool.git ../envpool
python3 tools/coverage.py ../beating-neural-nets ../learning-beyond-gradients ../envpool --check
```
