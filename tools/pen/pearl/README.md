# PEARL · How much of a spin can a demonstration teach?

[Compare the catch](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=pearl-wide&seed=73103011#pen) · [Reverse the outcome](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=pearl-wide&seed=73103012#pen) · [Study](https://github.com/chenyiyiagnes-bit/PEARL/tree/e1103cdbca2a054931ccd6a3604e9e424e7bfb2c/02-benchmarks/phi7-dexterous-hand/) · [Trial log](auto.csv)

A successful catch can hide a brittle handoff. On the thicker pen, seed **73103011** slips past the 365-byte controller. The Φ7 reconstruction catches it and completes about 30.74 turns. Seed **73103012** reverses the outcome. Both controllers score 29 out of 32, with different failures.

## What runs

PEARL uses eight seconds of one successful motion to infer joint commands offline. It observes the simulated hand and pen, including velocities and accelerations before the constraint solve. It can probe the dynamics at the same state. This is a stronger training signal than a camera image. At deployment the player gets **one** noisy six-number reading at release. It times a catch from the height and angle. It never reads how far the pen slips after contact.

The browser runs a JavaScript port of the selected frozen player and steps the original MuJoCo 3.15.0 scene. It loads initial positions, orientations and noise draws, computes the palm-relative observation, then generates the complete action plan. At 50 Hz each row sets 22 motor targets. A position holds for four 5 ms physics steps with speed-dependent friction. A pass requires hand contact, no solver warnings, at least ten net turns and no floor contact for a minute. After a drop, physics continues for scoring and the turn counter freezes. The browser never reads a reference trajectory or verdict.

Use **Original** to inspect the Python entry point, table and evaluator. The original 365-byte player packs 176 characters into eight poses. The default reconstructed player ships 60,041 bytes of text across the entry point, interpreter and angle table. This count excludes the evaluation environment and the gallery UI. Row numbers on the hand refer to the full table before cutting off the entry prefix. In Live trace, `intro[tick]` indexes the trimmed sequence. The bars encode target angles above or below zero. Open **Explain** for the current 22 numbers.

## Same releases, different motions

The two sources use separate successful motions. The five columns refer to the source player, reconstruction, ordinary inverse fit, independent decoding of the final intervals and a fit with part of the additional feedback withheld. All use the same 16 release seeds with both pen diameters. These are paired comparisons, with only 16 independent starting poses.

| Demonstration | Original | Φ7 | Inverse | Independent | Withheld |
| --- | ---: | ---: | ---: | ---: | ---: |
| Public 365 B | 29/32 | 29/32 | 28/32 | 30/32 | 29/32 |
| Scratch search | 0/32 | 0/32 | 0/32 | 0/32 | 0/32 |

The original evaluator, our native rerun and both Chrome backends agree on all **320** verdicts. All 160 distinct plan hashes agree, covering 18,774 rows of 22 binary64 commands. The maximum input discrepancy is 5.56 × 10⁻¹⁷. Contact-sensitive trajectories still diverge. In six trials the turn count differs by more than 10⁻⁶. The largest gap occurs on the scratch inverse fit with the 16 mm pen at seed 73103011. It reaches 24.41 turns natively and 10.80 in Chrome. Both runs drop the pen. See [machine-readable results](verified.json) and the [accelerated](auto.csv) and [portable](scalar.csv) comparisons. Their CSV files are byte-for-byte identical. The experiment provides no evidence that the joint reconstruction improves the one-minute pass rate.

## Reproduce

Use CPython 3.12 with NumPy 2.2.6 and MuJoCo 3.15.0. From the gallery root, install Playwright and Chrome for the browser checks. The native check requires the original checkout at the pinned revision. Its evaluator and scene are checked before loading.

```sh
git clone https://github.com/chenyiyiagnes-bit/PEARL.git /tmp/pearl-source
git -C /tmp/pearl-source checkout e1103cdbca2a054931ccd6a3604e9e424e7bfb2c
src=/tmp/pearl-source/02-benchmarks/phi7-dexterous-hand
out=$(mktemp -d)
python tools/pen/pearl/native.py "$src" "$out"
python tools/pen/pearl/pack.py "$src" "$out" docs/lab/pen/pearl
```

Start `node tools/preview.mjs 4325` in another terminal. From the same shell where `out` is set, run the following commands. The browser script never sends native scores into the page.

```sh
node tools/pen/pearl/browser.cjs "$out" http://127.0.0.1:4325/ auto
node tools/pen/pearl/browser.cjs "$out" http://127.0.0.1:4325/ scalar
node tools/pen/pearl/ui.cjs "$out"
python tools/pen/pearl/results.py "$out" auto scalar
```

The UI check covers selection, step, call stack, live angles, source bytes, end-of-run status and reset in English and Chinese at 320, 375 and 1368 pixels.
