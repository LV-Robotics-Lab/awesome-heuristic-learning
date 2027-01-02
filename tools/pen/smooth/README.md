# Spin on a slippery palm

[365 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=smooth-base&seed=200000#pen) · [598 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=smooth&seed=200000#pen) · [Hybrid](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=smooth-hybrid&seed=200000#pen) · [Paired measurements](checks.json) · [Leo’s experiment](https://github.com/louis-ASI/heuristic-learning-lab/tree/6a2cdfea2662ca3a3fc6627dfacd93a38f3b1d04)

On drop #1, the fingers have 51.35% of their usual contact friction. In the browser engine the original hand drops the pen after 9.82 s. Slower transitions keep it in the air for a full minute. The 598-byte policy makes 20.531 effective turns and the hybrid makes 20.961. Switch programs to keep the same drop and test conditions.

## What changes

| Program | When does the policy observe the pen? | How does the hand spin? |
| --- | --- | --- |
| [365 B](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/365b.py) | Once at release | Switch between eight poses every six commands. |
| [598 B](https://github.com/louis-ASI/heuristic-learning-lab/blob/6a2cdfea2662ca3a3fc6627dfacd93a38f3b1d04/policies/hl_smooth_sub600b.py) | Once at release | Wait for the estimated catch time, then blend over 20 commands. Advance by two thirds of a tick and repeat the last 72 commands. |
| [Hybrid](https://github.com/louis-ASI/heuristic-learning-lab/blob/6a2cdfea2662ca3a3fc6627dfacd93a38f3b1d04/policies/hl_v2_hybrid.py) | At release and every 20 ms | Bias the fingers toward the expected catch. At or after tick 25, a filtered height below 11 cm starts a 20-command transition to spinning. Advance by 0.68 ticks. |

The hybrid's height test latches once. Later measurements cannot undo it or trigger a new catch. The on-screen gesture numbers run from 1 to 8. Python indexes the same table from 0 to 7. The small bar tracks the weight given to the **next** gesture in a smooth transition. Select a joint in **Explain** to compare command and measurement.

## Evaluation

The [evaluator](https://github.com/louis-ASI/heuristic-learning-lab/blob/6a2cdfea2662ca3a3fc6627dfacd93a38f3b1d04/bench/pen_spin_env.py) checks for at least one hand contact, no physics warning or floor hit and at least ten effective turns within a minute. Each turn sums signed cross products of horizontal shaft projections over 5 ms steps, then divides the absolute total by 2π. Tilting the pen reduces credit. Turning back cancels earlier rotation. The browser stops at the end of the first control tick containing a floor hit. The reference simulates the rest of the minute and discards motion from the first hit onward.

The five selectable drops are Leo’s demonstration seed 200000 and the first four consecutive holdout seeds 845230–845233. For each, we ran all three programs on six [conditions](https://github.com/louis-ASI/heuristic-learning-lab/blob/6a2cdfea2662ca3a3fc6627dfacd93a38f3b1d04/bench/suites.py).

| Setting | Perturbation |
| --- | --- |
| Slippery | Hand contact friction ×0.25–0.55 |
| Standard | Unmodified 16 mm pen |
| Friction | Hand contact friction ×0.30–1.80 |
| Pushes | Three 60 ms pushes, horizontal magnitude 0.15–0.35 N |
| Mass | Pen mass and inertia ×0.50–2.50 |
| Mixed | Hand friction ×0.35–1.60, pen mass and inertia ×0.60–2.00, joint friction ×0.80–1.25, two 60 ms pushes |

In [90 paired runs](checks.json) the native and fused WebAssembly builds agreed on all pass/fail outcomes, first contact and survival times. Effective turns agreed to three decimals in 85 cases. The largest absolute difference was 0.012 turns. Individual trajectories may differ across processors and builds.

The [author’s larger benchmark](https://github.com/louis-ASI/heuristic-learning-lab/blob/6a2cdfea2662ca3a3fc6627dfacd93a38f3b1d04/README.md) used 128 holdout seeds per condition. On slippery drops, the original passed 1, the 598 B policy passed 80 and the hybrid passed 80. On standard drops the counts were 110, 110 and 122 respectively. Those counts come from the author. Our five starts test implementation fidelity.

## How it runs

The hand and shaft evolve in MuJoCo 3.15.0. The initial free joint, first observation, sensor bias, subsequent independent noise draws, pulse schedule and sparse changes to the compiled model are generated from the upstream seed protocol. Each hybrid observation combines new jitter with a freshly measured pose in the moving simulation. The initial files contain no trajectories, decisions or results.

The hybrid and smooth Python files in the [browser module](../../../docs/lab/pen/smooth) are pinned to Leo's MIT-licensed release. The loader verifies their SHA-256 before Pyodide executes them. A small observer inserts read-only samples in the parsed code and records calls through Python profiling. The program view groups operations from each real call. The 365 B comparison uses the existing gallery's JavaScript translation of Weng’s formula and packed angles. It loads the original text for reference when available. Each control command drives four physics steps and joint friction is recomputed every step.

## Repeat the paired tests

Use Python 3.12, NumPy 2.2.6, MuJoCo 3.15.0 and Node 22 or later. Review both upstream sources before executing them. From the gallery root, prepare a checkout with Git LFS installed.

```sh
lab="$(mktemp -d)"
git clone --filter=blob:none --no-checkout https://github.com/louis-ASI/heuristic-learning-lab.git "$lab"
git -C "$lab" sparse-checkout set bench policies
git -C "$lab" checkout --detach 6a2cdfea2662ca3a3fc6627dfacd93a38f3b1d04
up="$lab/upstream/beating-neural-nets"
mkdir -p "$lab/upstream"
git clone --filter=blob:none --no-checkout https://github.com/Trinkle23897/beating-neural-nets.git "$up"
git -C "$up" sparse-checkout set unitree
git -C "$up" checkout --detach e474aa969ba603e232554e2f2ac97b1f5824fb5d
git -C "$up" lfs pull --include=unitree/scene.npz
tool=tools/pen/smooth
python "$tool/native.py" "$lab" "$lab/native.json"
node "$tool/check.mjs" "$lab/native.json" "$lab/checks.json"
```

For an optional rebuild, `python "$tool/native.py" "$lab" inputs` writes the scene patches, camera noise, Python files and license into the gallery. Check the printed uncompressed input hash against `source.js` before using a regenerated dataset. Different native math libraries may round differently.
