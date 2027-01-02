# Backer Go2

[Run the frozen policy](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?backerSeed=1000#backer-go2) · [Upstream source](https://github.com/bokubokulee-gif/backer-hl-locomotion/tree/435fe2b2fc5c284e90f62dccabe41d811b5f784a) · [Per-seed comparison](verified.json)

The robot follows a heading over uneven ground. Two velocity impulses test recovery. Seed 1000 passes, 1001 drifts sideways and 1010 falls. In the separate [leg-loss test](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?backerSeed=2000#backer-go2), the simulator disables active control of the front right leg at 2 seconds. Use the jump control to inspect each event and the next sensor reading.

## What runs

The worker executes [the original Python policy](https://github.com/bokubokulee-gif/backer-hl-locomotion/blob/435fe2b2fc5c284e90f62dccabe41d811b5f784a/policies/policy_frozen.py) and [the arena](https://github.com/bokubokulee-gif/backer-hl-locomotion/blob/435fe2b2fc5c284e90f62dccabe41d811b5f784a/sim_arena.py) with Pyodide and NumPy. The arena advances MuJoCo 4.2.0 at 500 Hz and calls the policy once every two steps. The bridge retains contact geometry and inertial parameters. It substitutes noncontact placeholders for visual meshes in the physics model. The renderer places the gallery's Go2 meshes at the simulated body poses. Trace events capture executed branches and values from the same episode.

A fall ends the episode early when torso height drops below 0.165 m or absolute roll or pitch exceeds 42°. The arena checks the remaining conditions at the end.

| Test | Minimum progress | Maximum lateral error | Maximum mean / final heading error |
| --- | ---: | ---: | ---: |
| Holdout | 3.20 m | 0.55 m | 18° / 22° |
| Leg loss | 1.80 m | 0.75 m | 24° / 28° |

## Results

| Simulation | Author passes | Native passes | Chrome passes | Upright in Chrome | Native and Chrome agree on outcome |
| --- | ---: | ---: | ---: | ---: | ---: |
| Holdout, seeds 1000–1099 | 80 | 80 | 80 | 97 | 100/100 |
| Leg loss, seeds 2000–2023 | — | 2 | 2 | 12 | 24/24 |

The holdout comparison uses the [author's archived results](https://github.com/bokubokulee-gif/backer-hl-locomotion/blob/435fe2b2fc5c284e90f62dccabe41d811b5f784a/results/policy_frozen_holdout.jsonl). The second row tests the same frozen controller in the arena's `ood_3leg` regime. These figures measure simulated performance only.

Chrome evaluated 248,202 policy calls across 496,403 physics steps on the holdout. The full summaries excluding the telemetry tail matched native on 91/100 holdout runs and 23/24 leg-loss runs. Adding trace probes preserved every browser summary. The comparison pairs each pre-step control vector with the resulting 19 position coordinates. Across 496,402 paired holdout steps, the largest trunk position difference was 14.03 cm on seed 1039. The two runtimes can diverge after contact and end on different steps. Only 39 holdout trajectories and 14 leg-loss trajectories matched to an absolute tolerance of 1e-8 throughout with identical lengths.

## Repeat the checks

Use Python 3.12, Node.js with Playwright and Chrome. Start the gallery from its repository root with `node tools/preview.mjs 4325`. In a second terminal run the following from the same directory.

```sh
work=$(mktemp -d)
git clone https://github.com/bokubokulee-gif/backer-hl-locomotion.git "$work/backer"
git -C "$work/backer" checkout 435fe2b2fc5c284e90f62dccabe41d811b5f784a
python3.12 -m venv "$work/venv"
"$work/venv/bin/pip" install mujoco==4.2.0 numpy==2.6.0
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
"$work/venv/bin/python" -B tools/backer-go2/native.py "$work/backer" "$work/pairs"
node tools/backer-go2/compare.mjs "$work/backer" "$work/pairs" http://127.0.0.1:4325/
node tools/backer-go2/ui.cjs http://127.0.0.1:4325/
```

The native runner verifies input digests before importing upstream code. The browser comparison serves those same files from the checkout, runs each case with and without trace probes and writes `verified.json`. Its `firstMismatch` field is the first paired step, counting from one, with any absolute position or control difference above 1e-8. The UI check exercises English and Chinese controls, both disturbances, leg loss, scoring, reset and narrow screens.
