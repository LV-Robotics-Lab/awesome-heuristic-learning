# How well does a pen routine transfer to a different hand?

[Try hand 5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=fingers-05t&seed=845230#pen) · [Disable its fine corrections](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=fingers-05a&seed=845230#pen) · [Try a new release](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=fingers-05m&seed=845742#pen) · [Original experiment](https://github.com/penglingwei/pen-spin/tree/719dc26bd6745db11ee4ee2d72cabc9f905c57b9)

Select a hand, a pen and a release. Change the program while keeping all three fixed. On hand 5, the tuned program takes the first 16 mm pen through 30.82 net turns in a minute on release 845230. The original routine drops that pen. **Explain** shows the release measurement, the packed starting table, the selected pose and the spacing of the finger joints. Use **Step line** to follow the measurement through the timing rule to the motors.

## What changes

Jiayi Weng's [original program](https://github.com/Trinkle23897/beating-neural-nets/tree/main/unitree) chooses a starting point in a repeating sequence of eight poses. Each pose specifies 22 joint angles. The controller takes **one noisy measurement** of the pen at release. The simulator supplies six numbers, including a transformed height and components of the pen axis. It takes no camera images. After that one decision, the fingers follow the sequence even if the pen slips.

[penglingwei](https://github.com/penglingwei/pen-spin/blob/719dc26bd6745db11ee4ee2d72cabc9f905c57b9/docs/EXPERIMENTS.md#L460-L484) changed 22 link offsets on the simulated hand, leaving the meshes and masses alone. A search used the outcomes of repeated drops to change the poses, starting phase and how many ticks a pose lasts. Very fine bins can recognize familiar releases. A coarser rule pools several releases together. The longer scripts include their lookup tables in the byte count.

* The first digit identifies the pairing. `0` uses the 16 mm pen, `1` uses the 17.6 mm pen with the original grip, and `2` uses 17.6 mm with the adjusted grip.
* The second digit identifies the hand. `0` is the reference hand and `1` through `5` use the five sets of offsets. Hand 3 has no selected adaptation in the published comparison. Its three original routines remain available.
* The final letter selects a program. `s` is the starting script, `t` the hand-specific script, `g` the coarser timing policy and `m` the additional search result for that pairing. The [search objectives](https://github.com/penglingwei/pen-spin/blob/719dc26bd6745db11ee4ee2d72cabc9f905c57b9/docs/EXPERIMENTS.md#L524-L575) differ. The 04 and 14 variants were selected on development starts. The 05 variant varies the hold by starting pose.
* The extra `a` control clears only `_FINE_PHASE` in a fresh copy of the tuned script. The pose table, gains and hold stay fixed. We apply this edit in both runtimes on pairs 02, 05, 12, 15 and 25. For the other six matched pairs, the released coarse script already retains the tuned hold. This yields 44 supplied combinations plus five explicit controls.

## Evidence

Each split has 128 releases. T starts at 845230. A, B, C, D and E follow in consecutive blocks and end at 845997. The same seed always produces the same seven initial pen coordinates and six observation values. T informed tuning. A was new to those tuned scripts. A–C later informed selection of the coarser scripts. D and E were held out for that comparison. Some later experiments inspected them, so their status depends on the policy under test.

On T, [our native evaluation](practice.csv) matched the author's record on all 2,304 drops across 18 hand and pen pairings. For the eleven pairs with both a tuned and a coarse script, the tuned programs passed **1,370/1,408** on T. The [author's evaluation](https://github.com/penglingwei/pen-spin/blob/719dc26bd6745db11ee4ee2d72cabc9f905c57b9/data/generalized.json) reports **584/1,408** on A for those tuned programs. The separate baseline with fine corrections disabled and the old holds scored **575/1,408** on A. These totals exclude the reference hand, hand 3 and pairing 01, which lacks a corresponding coarse policy.

The pass rule requires a touch, no floor strike for 60 s and at least ten net turns. The evaluator accumulates signed cross products of consecutive horizontal pen-axis projections, takes the absolute value and divides by 2π. A reversal can cancel earlier progress. The program writes targets every 20 ms and MuJoCo advances four times at 5 ms, updating velocity-dependent friction before each step. A floor strike ends the run early.

[Release 845230](example.csv) checks the implementation on one start across all 49 combinations. Every hold, command sequence and first contact matched. Native Python passed 31 cases and Chrome passed 28. On 04t, 04g and 04m, the same commands gave 13.1310 net turns natively while the pen struck the floor in Chrome at 44.960 s with 9.8135 turns. These are three variants of the same hand on the same release. The counts describe that one start only.

In a [separate diagnostic](common.csv), we changed the native friction exponential to the browser implementation. Each runtime used its own velocities. The commands, contact times, floor times, results and net turns rounded to four places matched across all 49 cases. The native columns of that file refer to this diagnostic. The standard CPU results above use NumPy.

## What runs in the browser

The gallery fetches the selected Python script at the pinned revision and checks its SHA-256 before execution in Pyodide. The [input file](../../../docs/lab/pen/fingers/drops.bin) holds only the 13 doubles per start, with no trajectories or scores. The model digest is checked after patching body offsets. [The monitor](../../../docs/lab/pen/fingers/observe.py.txt) records Python events in `play(e)`. The trace then follows actual control writes, friction updates, physics steps and score checks. The controller does not reread the pen during the loop.

## Reproduce

Use Python 3.12 with `numpy==2.2.6` and `mujoco==3.15.0`, Node with Playwright and Google Chrome. The friction diagnostic also needs a C compiler. From the gallery repository root, serve the site in another terminal with `node tools/preview.mjs 4295`. The local tests substitute the checked-out policy files for network requests. They use the same content checks as the public site.

```sh
git clone https://github.com/penglingwei/pen-spin.git /tmp/pen-spin
git -C /tmp/pen-spin checkout --detach 719dc26bd6745db11ee4ee2d72cabc9f905c57b9
tool=tools/pen/fingers
site=http://127.0.0.1:4295/
python "$tool/reference.py" /tmp/pen-spin /tmp/fp-mini --mini
node "$tool/browser.mjs" "$site" /tmp/pen-spin /tmp/fp-web-mini mini
python "$tool/compare.py" /tmp/fp-mini /tmp/fp-web-mini --mini --out /tmp/fp-check
python "$tool/decay.py" /tmp/pen-spin /tmp/fp-decay
python "$tool/compare.py" /tmp/fp-decay /tmp/fp-web-mini --mini --out /tmp/fp-check-decay
node "$tool/ui.mjs" "$site" /tmp/pen-spin
```

For all 37,632 paired runs use fresh folders for the two serial evaluators. Both resume at completed blocks. A sequence digest covers the entire loop of little-endian float64 joint targets, even when the pen falls before the loop ends. The comparison checks the release order, the first traced execution of each block and the stopping condition.

```sh
python "$tool/reference.py" /tmp/pen-spin /tmp/fp-cpu
python "$tool/practice.py" /tmp/pen-spin /tmp/fp-cpu --out /tmp/fp-practice.csv
node "$tool/browser.mjs" "$site" /tmp/pen-spin /tmp/fp-chrome
python "$tool/compare.py" /tmp/fp-cpu /tmp/fp-chrome --out /tmp/fp-results
```
