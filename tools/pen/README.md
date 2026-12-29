# Unitree Dex5-S pen spinning

[Jiayi Weng's release](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree) provides a 365-byte Python function and a separate evaluation environment. The browser runs a JavaScript translation using the 16 mm version of the [Unitree scene](https://github.com/unitreerobotics/unitree_dex5s_pen_spin/tree/c94e1e8496f743f469d14475475166b14923747c) and MuJoCo 3.15.0 WebAssembly. [Scene licenses](../../docs/lab/pen/LICENSE.txt)

## Verify locally

From the repository root, use Node 22 or later.

~~~sh
node tools/pen/check.mjs
~~~

The self-contained check reconstructs the exact 176-character string from bundled Unicode code points and checks the SHA-256 digest of its 211 UTF-8 bytes. To test with the original source as well, pass the path to the pinned `365b.py` as a final argument. The loader authenticates the file by its published-revision digest before reading its 176 packed characters. It never evaluates downloaded Python.

For the 128 CPU seeds 845230 through 845357, the complete 48-tick target sequence on each drop matches the upstream Python function, including each of its 22 angles. To inspect all 48 commands even when a pen drops early, this sequence check advances only the simulation clock after the release observation. The end-to-end trials below use the full physics integrator. The reference digest is SHA-256 over those targets in seed, tick, joint order, represented by `round(angle / 0.014) + 127` as one byte per angle.

| CPU seed | Python effective turns | WASM effective turns | Outcome |
| ---: | ---: | ---: | --- |
| 845230 | 30.74 | 30.74 | Pass at 60 s |
| 845239 | 0.29 | 0.29 | Floor contact at 0.97 s in WASM |

These examples use the original CPU evaluator with NumPy 2.2.6. The paired checks below cover both policies. Contact dynamics can diverge across builds. The author’s 1,024-drop score uses a separate experiment.

## Run all 128 drops

The [per-seed results](results.csv) record an independent run in Node 26.15.0 with the site's MuJoCo 3.15.0 WASM build and the pinned `365b.py` input. **111 of 128 drops passed (86.72%).** The other 17 hit the floor. Passing trials reached 30.69 to 30.86 effective turns. Each row reports simulated seconds until termination and effective turns rounded to two decimal places.

From the repository root, run all seeds in four workers and compare the output with the recorded values.

~~~sh
node tools/pen/evaluate.mjs > /tmp/pen-results.csv
diff -u tools/pen/results.csv /tmp/pen-results.csv
~~~

This command decodes the bundled character values offline. To read the same string from the original Python file, run `node tools/pen/evaluate.mjs /path/to/unitree/365b.py` instead.

## What does the release observation change?

The [annotated program](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?view=guide#pen) takes one observation `e`. The simulator adds noise to the position and direction of the pen in the palm frame. It encodes each position component in meters as `0.25 * tanh(4 * component)`. The final three numbers describe the pen’s unit axis. Only `e[2]`, `e[3]` and `e[4]` enter the timing calculation. No image processing is required.

The original `play(e)` returns an empty introduction and 48 sets of 22 target angles. The trace decodes each set as needed. A tick lasts 20 ms, each pose covers six ticks and a full cycle takes 960 ms. The starting tick is `floor(a) % 48` using nonnegative modulo. At control tick `i`, both policies use pose `((start + i) % 48) // 6`. Starting at tick 13 enters pose 2 (zero-based) one tick in. It does not delay the release or wait 260 ms.

We fixed the wrist and the 16 mm pen model, and used the same releases, friction, integration, horizon and pass rule for both policies. The fixed policy skips the observation. We tested **all 48 integer offsets** on the default 128 CPU releases, seeds 845230–845357. These cover every distinct shift of the original discrete commands. The comparison asks how well one offset can work for every drop with the same eight poses. It leaves open whether other poses could do better.

| Evaluation | One observation | Fixed tick 13 | Gain in percentage points |
| --- | ---: | ---: | ---: |
| [Select the best fixed tick](selection.csv) | 111/128 (86.72%) | 61/128 (47.66%) | 39.06 |
| [Evaluate on fresh seeds](validation.csv) | 895/1,024 (87.40%) | 417/1,024 (40.72%) | 46.68 |

Tick 13 was the unique maximum in the [48 scores](phase-summary.csv). We chose the lowest tick in case of ties and reserved the disjoint seeds 1845230–1846253 for validation. No offset was selected on the validation data. The paired gain on fresh drops has an approximate 95% interval of 43.21–50.15 percentage points, using the sample standard error of the within-drop difference in success indicators. This interval measures variation over releases under the simulated setup.

| Pairs | Both passed | Only observed passed | Only fixed passed | Both failed |
| --- | ---: | ---: | ---: | ---: |
| Selection | 53 | 58 | 8 | 9 |
| Validation | 380 | 515 | 37 | 92 |

On every selection seed, replaying the fixed tick chosen by the original matched the complete original result at the recorded precision. In the [full grid](phase-grid.csv), each release had between 1 and 25 successful starting ticks (median 16). That includes all 17 failures of the original rule. These alternatives were found by checking outcomes after the fact. Choosing the right one in advance is a separate problem.

- On [845230](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845230#pen), one observation chose tick 36 and achieved 30.74 turns. [Tick 13](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845230&phase=13#pen) dropped the pen at 1.820 seconds.
- On [845239](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845239#pen), the same choice of tick 36 led to a drop at 0.970 seconds. [Tick 13](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845239&phase=13#pen) reached 30.54 turns.

The [interactive chart](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/#phase-sweep) plots all 48 results. In the viewer, **Read pen once** runs the original timing rule. **Fixed tick** defaults to 13 and lets you select any tick from 0 to 47. The older URL `?phase=fixed` and `--fixed` command still mean tick 36, the first demo’s timing. This [reference run](fixed-phase.csv) passed 28 of 128. Its `baseline_shift_ticks` column counts forward from 36, while all new tables use absolute ticks from 0.

## Reproduce the comparison

Use Node.js 22.18 or later. The first sweep runs the site’s MuJoCo WebAssembly in Node. Validation also requires the Python environment below to sample fresh initial conditions. These commands rebuild the published CSVs and the chart data. The optional `--source /path/to/unitree/365b.py` on either sweep uses the pinned text, as in the reported runs. The default uses the same decoded targets stored in the viewer.

~~~sh
python3 tools/pen/sweep.py --out /tmp/dex5-sweep --workers 4
python3 tools/pen/sweep.py --out /tmp/dex5-sweep --workers 4 --validate
python3 tools/pen/report.py /tmp/dex5-sweep
~~~

To check one fixed start or verify the earlier control by overriding every target with the first drop’s sequence, run the following.

~~~sh
node tools/pen/evaluate.mjs --tick=13
node tools/pen/fixed-phase.mjs > /tmp/pen-fixed-phase.csv
diff -u tools/pen/fixed-phase.csv /tmp/pen-fixed-phase.csv
~~~

## Native cross-check

Across all [6,144 fixed starts](native-grid.csv), the CPU and WebAssembly runs agreed on every success and failure. There were 6,013 matching turn counts at two decimal places. The largest difference was 0.14 turn. Each solver independently selected tick 13.

The original [CPU evaluator](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/eval.py) runs the original function and a fixed version that decodes the same characters at tick 13. The script checks the exact SHA-256 of the evaluator, scene and policy before running them. Pass flags matched for all [256 selection episodes](native.csv). Turn counts agreed to two decimals in 247 of these 256 runs. The largest difference was 0.03 turn.

The [validation run](native-validation.csv) matched all 2,048 pass flags. Both solvers recorded 895 successes with one observation and 417 with the fixed start. Rounded turn counts agreed in 976/1,024 observed and 992/1,024 fixed runs. The largest difference was 0.05 turn. All 1,216,512 first-cycle target angles agreed with the original Python function across both sets.

The browser seed menu includes all 128 selection and 1,024 validation releases. Try [1845776](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=1845776#pen) to compare the two catches. The release reading selects tick 38 and the hand completes 30.74 turns. The [fixed start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=1845776&phase=13#pen) completes 30.51. The [solver check](../mj315/README.md#pen-dynamics) separates friction evaluation from contact integration.

~~~sh
python3 tools/pen/check_native.py /path/to/unitree --targets
python3 tools/pen/check_native.py /path/to/unitree > /tmp/pen-native.csv
python3 tools/pen/check_native.py /path/to/unitree --validate > /tmp/pen-native-validation.csv
python3 tools/pen/native_grid.py /path/to/unitree --out /tmp/dex-native
python3 tools/pen/native_grid.py /path/to/unitree --out /tmp/dex-native --report
python3 tools/pen/compare.py
~~~

The first grid command can resume completed ticks. The report command writes `native-grid.csv`. [compare.py](compare.py) checks the grid, both sets of paired runs and the two grip variants against the CPU columns in this directory. To use new CPU results for the paired checks, compare the two temporary files to `native.csv` and `native-validation.csv` or substitute them in a local copy.

## Rebuild the inputs

Check out the linked upstream revision with `git lfs pull -I unitree/scene.npz`. With Python 3.12, NumPy 2.2.6 and MuJoCo 3.15.0, run `python tools/pen/prepare.py /path/to/beating-neural-nets/unitree`. The script extracts the nominal compiled model and friction constants from the pinned archive and stores the original character codes for the joint targets. It samples release configurations and camera perturbations using the CPU seeds. The [validation file](../../docs/lab/pen/releases.bin) stores 19 initial values per release. The browser verifies its digest before reading the selected row. No positions after release or precomputed actions indexed by time are stored.

The simulator takes one noisy palm-frame measurement at release. The [packed string](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?line=4#pen) holds eight targets for each of 22 joints. The highlighted character in each group is the one used by the current pose. Select a joint to inspect how its character becomes a target angle in radians. The trace decodes one pose at each 20 ms control tick. Each tick includes four 5 ms physics steps with velocity-dependent friction. The score accumulates the signed cross products of successive projected pen axes, then divides their absolute sum by 2π. A pass requires contact, at least ten effective turns in 60 seconds and no floor hit or simulation warning. A floor hit stops the browser early because the CPU evaluator stops credit at that instant.

## Changing the grip

[Try both grips](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/#grips) · [Original](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/365b.py) · [Adjusted](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/365b-thick.py) · [Paired results](grips.csv)

Both controllers use the same phase calculation. The adjusted version changes 62 of the 176 joint targets. The selector keeps the seed when switching programs. In the adjusted version, the underlined characters in `packed` are the changed angles. Orange selects the current pose.

The compiled scenes share almost all their bytes. [prepare.py](prepare.py) reads both compiled models from `scene.npz` and records the differences. The browser restores the complete `mjb_thick` model and checks its SHA-256 on secure origins before loading it. The pen geometry in the viewer comes from the same model.

| Model | Targets | Browser passes | Native passes | Pass flags matched | Turn counts matched to 0.01 |
| --- | --- | ---: | ---: | ---: | ---: |
| 17.6 mm | Original | 113 | 113 | 128/128 | 126/128 |
| 17.6 mm | Adjusted | 118 | 118 | 128/128 | 124/128 |

On the 128 CPU seeds the new grip saved ten drops, lost five and left the outcome unchanged on the other 113. Rounded turn counts differed by at most 0.03 turn. The authors' [separate 1,024-drop experiment](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree#try-a-10-thicker-pen) reports 869 and 923 passes. The original 48-start sweep above applies to the 16 mm scene only.

Run the following in the same environment as `prepare.py`. The check calls the authors’ program on the native release observation, compares all 270,336 first-cycle targets, then runs the complete physics trials in native MuJoCo and the browser's WebAssembly module. The browser stops when the pen touches the floor. The native program integrates to 60 seconds and truncates credit at the first floor contact.

~~~sh
python3 tools/pen/grips.py /path/to/unitree > /tmp/grips.csv
diff -u tools/pen/grips.csv /tmp/grips.csv
~~~
