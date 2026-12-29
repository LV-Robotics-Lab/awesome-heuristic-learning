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
| HalfCheetah, staged MPC | 100–104 | Mean 11,628.005 |

The Montezuma program plays 86 macros from one initial state. The RAM policies get privileged observations. The ViZDoom policies read pixels. All four Breakout score and step pairs match the appendix. All ten D3 returns match the original individual scores. Ant matches the reported summary at its printed precision. HalfCheetah falls short of the reported 11,836.693. The [browser Ant](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ant) demonstrates the earlier rhythmic policy. The original recording shows the MPC run.

### Ant planning

[Run the adaptive controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ant) · [Compare the earlier gait](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait#ant) · [Original Python](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant.py#L345-L590)

At each action, the [browser controller](../../docs/lab/ant/mpc.js) proposes a gait from body orientation, joint angles and velocities. It tries the remaining plan from the previous step and 95 adjustments, always perturbing the best plan so far. Each trial simulates ten actions in a separate MuJoCo state. The main simulation executes only the first action, for 50 ms. This takes 4,800 planning steps and five environment steps per decision, so the browser may run slower than real time.

The selector indexes five resets of one EnvPool 1.1.1 environment seeded with 0. Each [reset](../../docs/lab/ant/starts.js) contains 15 positions and 14 velocities. The browser generates its own actions and observations. Both worlds use the original XML and MuJoCo 3.15.0. The test below separates two questions.

[Compare all five runs](ant-verification.json). When given the same 5,000 observations as the Python controller, Chrome 159 chose the same winning plan on every turn. The maximum absolute error was below 2.23 × 10⁻¹⁶ for 40,000 motor commands and 3.57 × 10⁻¹¹ for 480,000 candidate scores. The [NumPy sampler](../../docs/lab/ant/normal.js) reproduced 7,600,000 normal draws within 8.89 × 10⁻¹⁶.

With each controller driving its own simulation, small numerical differences accumulate. All five runs completed 1,000 actions. The following steps are counted from one.

| Reset | Python return | Chrome return | First different cumulative return | First different choice |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 6,146.208 | 6,151.010 | 72 | 86 |
| 2 | 5,982.507 | 5,984.212 | 64 | 96 |
| 3 | 6,028.890 | 6,080.964 | 90 | 132 |
| 4 | 5,776.805 | 5,939.650 | 66 | 126 |
| 5 | 6,093.194 | 6,024.300 | 69 | 107 |
| Mean | 6,005.521 | 6,036.027 | | |

Use the Python environment above and Node 22 with Playwright and Chrome. Start the preview server in a separate terminal with `node tools/preview.mjs 4198`. The fixture stays outside the site. For the one-episode check omit `--episodes 5` and set `EPISODES=1`.

```sh
/tmp/lbg/bin/python tools/lbg/ant-native.py ../learning-beyond-gradients /tmp/ant-eval --episodes 5 --noise
EPISODES=1,2,3,4,5 node tools/lbg/ant-check.mjs /tmp/ant-eval
```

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

The [MuJoCo output](mujoco.txt) uses the upstream exact comparison of return, step count and outcome for each of 256 seeds per task. Four tasks matched all starts. The [browser comparison](../envpool/README.md) also tests the double pendulum with the alternative standard-library normal draw order. The remaining tasks show why a close mean is insufficient. The authors recommend setting `NPY_DISABLE_CPU_FEATURES=AVX512F` on Linux x86-64 for Ant. The results here were measured on arm64.

The separate five-start HalfCheetah experiment runs a policy from each essay without an online planner. [Run the two policies](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&seed=101#envpool) or [compare every step](../mj36/README.md). Its five pairs of returns matched the original CSV byte for byte, with means 4,785.301 and 14,921.292. This result tests a different configuration from staged MPC above.

```sh
/tmp/bnn/bin/python -m pip install 'gymnasium[mujoco]==1.2.3' mujoco==3.6.0
mkdir -p /tmp/bnn-comparison
source_dir=$(cd ../beating-neural-nets && pwd)
(cd /tmp/bnn-comparison && /tmp/bnn/bin/python "$source_dir/env/halfcheetah.py")
cmp /tmp/bnn-comparison/runs/halfcheetah.csv "$source_dir/results/halfcheetah.csv"
```

### Source coverage

The [index generator](../coverage.py) reads both Git trees at pinned commits, enumerates the links from the CIFAR-100 section and maps each task to its EnvPool implementation. The later article snapshot changes the two article files and rendered HTML only. The evaluator and program files match the tested revision. To check the site data, fetch both revisions into the same Beating Neural Nets checkout and fetch EnvPool 1.4.0.

```sh
git clone --branch v1.4.0 --depth 1 https://github.com/sail-sg/envpool.git ../envpool
python3 tools/coverage.py ../beating-neural-nets ../learning-beyond-gradients ../envpool --check
```
