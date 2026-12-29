# Unitree Dex5-S pen spinning

[Jiayi Weng's release](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree) provides a 365-byte Python function and a separate evaluation environment. The browser runs a JavaScript translation using the 16 mm version of the [Unitree scene](https://github.com/unitreerobotics/unitree_dex5s_pen_spin/tree/c94e1e8496f743f469d14475475166b14923747c) and MuJoCo 3.15.0 WebAssembly. [Scene licenses](../../docs/lab/pen/LICENSE.txt)

## Verify locally

From the repository root, use Node 22 or later.

~~~sh
node tools/pen/check.mjs
~~~

The self-contained check tests the numeric fallback. To test with the original source as well, pass the path to the pinned `365b.py` as a final argument. The loader authenticates the file by its published-revision digest before reading its 176 packed characters. It never evaluates downloaded Python.

For the 128 CPU seeds 845230 through 845357, the complete 48-tick target sequence on each drop matches the upstream Python function, including each of its 22 angles. To inspect all 48 commands even when a pen drops early, this sequence check advances only the simulation clock after the release observation. The end-to-end trials below use the full physics integrator. The reference digest is SHA-256 over those targets in seed, tick, joint order, represented by `round(angle / 0.014) + 127` as one byte per angle.

| CPU seed | Python effective turns | WASM effective turns | Outcome |
| ---: | ---: | ---: | --- |
| 845230 | 30.74 | 30.74 | Pass at 60 s |
| 845239 | 0.29 | 0.29 | Floor contact at 0.97 s in WASM |

Python checks used NumPy 2.2.6 and the original CPU evaluator. Only these two drops were compared through their terminal outcomes. Contact dynamics can diverge across builds. The author's 1,024-drop score uses a separate experiment.

## Run all 128 drops

The [per-seed results](results.csv) record an independent run in Node 26.15.0 with the site's MuJoCo 3.15.0 WASM build and the pinned `365b.py` input. **111 of 128 drops passed (86.72%).** The other 17 hit the floor. Passing trials reached 30.69 to 30.86 effective turns. Each row reports simulated seconds until termination and effective turns rounded to two decimal places.

From the repository root, run all seeds in four workers and compare the output with the recorded values.

~~~sh
node tools/pen/evaluate.mjs > /tmp/pen-results.csv
diff -u tools/pen/results.csv /tmp/pen-results.csv
~~~

This command uses the bundled numeric targets offline. To use the original packed text, run `node tools/pen/evaluate.mjs /path/to/unitree/365b.py` instead.

## What does the release observation change?

On the same 128 releases, the original policy passed **111 times (86.72%)**. Fixing the starting phase to that of the first demo seed, 845230, yielded **28 passes (21.88%)**. The [paired results](fixed-phase.csv) show 25 passes for both, 86 for the original alone, 3 for the fixed phase alone and 14 for neither. In the fixed run, 95 pens hit the floor and 5 reached 60 seconds below ten turns.

The script verifies that each original 48-tick sequence is a cyclic shift of the first. A shift of 17 means the original begins at index 17 of the reference cycle, 340 ms into its 960 ms period. After resetting each drop, the script replaces the controls before every native physics step with the same repeating reference sequence. Friction, integration and scoring stay unchanged. All five zero-shift trials match their baseline rows, including 30.74 turns on 845230.

- On seed 845231 the 17-tick shift gave 30.74 turns. The fixed sequence dropped the pen at 0.625 s.
- On 845259 the fixed sequence lasted 60 s but scored 0.15 turns, versus 30.76 with the selected phase.
- On 845241 the original dropped the pen at 0.515 s. The fixed sequence scored 30.64 turns.

The viewer implements the comparison independently by substituting the first release measurement in the phase calculation. Run `node tools/pen/evaluate.mjs --fixed` to evaluate this path. All 128 rows agree with the fixed-target test to the precision shown.

This comparison isolates release-dependent timing against one untuned phase. Both policies run open-loop after release. Finding the best fixed phase and testing hardware performance would require separate experiments.

~~~sh
node tools/pen/fixed-phase.mjs > /tmp/pen-fixed-phase.csv
diff -u tools/pen/fixed-phase.csv /tmp/pen-fixed-phase.csv
~~~

## Rebuild the inputs

Check out the linked upstream revision with `git lfs pull -I unitree/scene.npz`. With Python 3.12, NumPy 2.2.6 and MuJoCo 3.15.0, run `python tools/pen/prepare.py /path/to/beating-neural-nets/unitree`. The script extracts the nominal compiled model and friction constants from the pinned archive and decodes the upstream joint targets to signed numbers. It samples release configurations and camera perturbations using the CPU seeds. No positions after release or precomputed actions indexed by time are stored.

The simulator takes one noisy palm-frame measurement at release. The right-hand trace decodes one pose on demand at each 20 ms control tick, replicating the original loop's choice. Each tick includes four 5 ms physics steps with velocity-dependent friction. The score accumulates the signed cross products of successive projected pen axes, then divides their absolute sum by 2π. A pass requires contact, at least ten effective turns in 60 seconds and no floor hit or simulation warning. A floor hit stops the browser early because the CPU evaluator stops credit at that instant.
