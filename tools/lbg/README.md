# Reproducing the control programs

[Open the browser experiments](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#classic) · [Original programs](https://github.com/Trinkle23897/learning-beyond-gradients/tree/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/hl_benchmark/policies) · [Original evaluation ledger](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/results/trials.jsonl)

## Classic control

A run begins at the full-precision reset state from Gymnasium. The policy sees the float32 observation after every step. The JavaScript implementation computes each action, transition, reward and stopping condition locally. The viewer stores only the 50 initial states per environment. Changing the policy keeps the same seed. At the end it evaluates the other policy from the same reset for a paired comparison.

| Environment | Policy | Mean return | Actions checked | Largest absolute state difference |
| --- | --- | ---: | ---: | ---: |
| MountainCar-v0 | Momentum | −117.98 | 5,899 | 6.7 × 10⁻¹⁶ |
| MountainCar-v0 | Planner | −107.64 | 5,382 | 1.0 × 10⁻¹⁵ |
| CartPole-v1 | Balance | 500 | 25,000 | 0 |
| CartPole-v1 | Recenter | 500 | 25,000 | 0 |

All actions, rewards, episode lengths and returns match the Python runs on the 50 held-out seeds, 1000 through 1049. The original ledger supplies the return and episode length for each seed. The per-step reference comes from executing that revision of the policies. The two measurements answer different questions.

- **MountainCar** uses one negative point per step. The planner wins on 43 starts, ties on two and loses on five. [Seed 1001](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?start=1001#classic) takes 149 steps with planning and 123 with momentum. The browser independently constructs the entire 200 × 301 × 301 grid and checks the hash of its 18,120,200 choices against NumPy.
- **CartPole** has a limit of 500 steps. The extra condition for recentering never fires on these starts. Both controllers choose the same actions. To keep the sign decision stable near zero, the simulation evaluates sine and cosine at higher precision before rounding to binary64.

The 3D geometry is an original view of the state. Camera, landscape, wheel rotation and indicators have no effect on physics. The road follows the MountainCar sine profile. The flag marks x = 0.5. The two guides on the cart mark the ±12° tilt limits.

### Run the comparison

Use a clean checkout of the pinned source and Python 3.12. The benchmark imports and runs the upstream policy code.

```sh
git clone https://github.com/Trinkle23897/learning-beyond-gradients.git ../learning-beyond-gradients
git -C ../learning-beyond-gradients checkout 7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15
python3.12 -m venv /tmp/hl-env
/tmp/hl-env/bin/python -m pip install gymnasium==1.2.3 numpy==1.26.4
/tmp/hl-env/bin/python tools/lbg/benchmark.py ../learning-beyond-gradients --checks /tmp/hl-traces --only cart mountain
node tools/lbg/check.mjs /tmp/hl-traces
```

`node tools/lbg/check.mjs` alone checks the planner and the [per-policy digests](classic.json) of the ordered action sequences and episode returns. Passing the trace directory adds a check of every generated reward and state at absolute tolerance 10⁻¹² for continuous variables. Use `--write` on the Python script only to regenerate the reset files.

### Other environments

The [upstream benchmark](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/results/heuristic_policy_explainer.md) includes three additional environments. To run these, install Box2D 2.3.10 and pygame-ce 2.5.7 and omit `--only`. Results below are native Python runs on Apple silicon. A matching episode has the same length and a return within 10⁻⁶ of the released ledger.

| Task | Version | Published mean | Local mean | Episodes matched |
| --- | --- | ---: | ---: | ---: |
| Acrobot-v1 | Initial | −141.6 | −141.34 | 47/50 |
| Acrobot-v1 | Improved | −123.58 | −123.58 | 50/50 |
| Acrobot-v1 | Distilled tree | −87.74 | −87.74 | 50/50 |
| LunarLander-v3 | Tuned | 274.8770 | 274.8732 | 0/50 |
| BipedalWalker-v3 | Improved | 294.4260 | 278.8688 | 0/50 |

The Acrobot tree is a distillation of a PPO comparator. In a separate JavaScript port the improved rule and the tree agreed with all native actions, but numerical differences accumulated in the joint states. The maximum absolute state component difference reached 0.0651 for the improved rule. These three environments stay in the source notes.
