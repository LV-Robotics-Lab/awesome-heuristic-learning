# What happens before the pen spins?

[Try the catch](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=catch995&seed=845239#pen) · [Remove the wait](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=settle&seed=845241#pen) · [Change the observation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look&seed=1845240#pen)

All three programs see the pen once. At release the evaluator passes six numbers in the hand’s frame. The first three encode the position as `0.25 tanh(4p)`. The last three give the direction of the long axis. Once the program returns its targets, the physics engine continues to move the hand and pen. A slip changes the contacts but cannot change the remaining commands.

The [merged 355-byte program](https://github.com/Trinkle23897/beating-neural-nets/blob/ddc91fccf671defefda8c1cdb3f2c64766b1ec75/unitree/355b.py) matches the 355 bytes executed here. Compare seeds 88000000–88001023 at 16 mm using [355 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=settle&seed=88000000#pen), [365 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=settle-base&seed=88000000#pen) and [1,000 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=reach&seed=88000000#pen). They read the same initial pose and six observations. The [upstream table](https://github.com/Trinkle23897/beating-neural-nets/blob/ddc91fccf671defefda8c1cdb3f2c64766b1ec75/unitree/355b.csv) gives 982, 899 and 963 successes respectively. These 1,024 public drops are separate from the independent hold comparison below.

## Three ways to start

- [Jiayi Weng, 365 B](https://github.com/Trinkle23897/beating-neural-nets/tree/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree) uses height and direction to choose the first of 48 ticks. Each of eight poses lasts six ticks. [Sensor comparisons](../factors/) isolate what each reading contributes.
- [Gerald, 355 B](https://github.com/geraldpeng6/robot-homework/tree/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/pen) changes the grip and gives each pose seven ticks. When `−0.88 < e[4] / e[3] < 0`, the program holds the first pose for an extra 31 ticks. **No wait** removes only that prefix. Try seed [845241](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=settle-skip&seed=845241#pen) in both modes. The 56 loop commands match. At other angles the prefix is already empty, so both runs should agree.
- [九霄 Josephi, 995 B](https://github.com/chimeraHHH/Heuristic-Learning/tree/2dd7bb533fbfa56f2000e1cc7db02c9a1afab2ee/pen) catches for 480 ms and repositions for another 480 ms. Direction selects a column `z`. For joint `j` the program decodes four entries at `32j + z` plus 0 (spin), 8 (catch), 16 (shared correction) and 24 (adjustment). A position-dependent multiplier changes sign between catch and adjustment. The 48-tick loop then starts with an offset from `b'TS<><EOT'[z]`. The author used search, including CMA-ES and extra trials of difficult releases. The released program runs without that search.

**Live trace** pauses at assignments and at each of the two return expressions of the submitted function. It shows the long literal as `packed`. A recorded slice selects each column. During the catch and adjustment the browser also records both actual lookups and the multiplier. **Original** highlights the two sets of characters. Under **Explain**, choose any joint to see its indices, the target in radians and the angle reached by the simulated hand. **First spin tick** advances the same world through the opening.

## How to read a result

A pass requires hand contact, no floor hit for 60 seconds and at least ten effective turns. Weng’s evaluator accumulates the signed cross products of successive horizontal pen-axis projections and takes the absolute total divided by 2π. Reversing the pen subtracts progress. The browser stops on floor contact and credits motion only up to the preceding sample. Each tick is 20 ms, with four MuJoCo steps and a fresh friction update at each step.

| Set | First seed | Releases | Pen diameter | Programs |
|---|---:|---:|---|---|
| Public | 845230 | 128 | 16 mm | Weng, Josephi, Gerald, No wait |
| Public | 845230 | 128 | 17.6 mm | Weng, Weng thick, Josephi |
| New | 2000000 | 1,024 | 16 mm | Weng, Josephi |
| New | 2000000 | 1,024 | 17.6 mm | Weng, Weng thick, Josephi |
| Wider | 2010000 | 512 | 16 mm | Weng, Josephi |
| Gallery validation | 1845230 | 1,024 | 16 mm | Gerald, No wait |

The **New** and **Wider** sets follow Josephi’s [evaluation](https://github.com/chimeraHHH/Heuristic-Learning/blob/2dd7bb533fbfa56f2000e1cc7db02c9a1afab2ee/pen/check.py). Wider scales the horizontal displacement range and pitch range by 1.5. Diameter stays fixed. The **Gallery validation** set reuses the [independent releases](../validation.csv) from the fixed-phase comparison. Gerald’s own [4,096 trials](https://github.com/geraldpeng6/robot-homework/blob/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/README.md) use a different set.

## Independent checks

The browser starts from seven pose values and six camera readings per release in [starts.bin](../../../docs/lab/pen/stages/starts.bin). These come from the pinned evaluator before the first action. No controls, trajectories, contact flags or labels enter that file. The live program runs in Pyodide. MuJoCo 3.15.0 integrates the motions in a worker. The native comparison runs the original Python file with Weng’s evaluator on the same seeds.

[Target comparison](decisions.json) covers 13,696 calls and 16,974,848 individual joint targets. It compares the instrumented browser function with unmodified CPython on identical inputs, counting a shared input once across diameters. The two 365 B versions and the 355 B program agreed exactly. The largest difference for 995 B was 4.44 × 10⁻¹⁶ rad. Contact dynamics can amplify tiny numerical differences. Scores therefore have a separate check.

### Public drops

The [paired trials](public/trials.csv) and [summary](public/summary.json) cover the same 128 releases for each column. Native Python and Chrome agreed on all 896 outcomes.

| Diameter | Weng | Weng thick | Josephi | Gerald | No wait |
|---|---:|---:|---:|---:|---:|
| 16 mm | 111 | — | 128 | 126 | 110 |
| 17.6 mm | 113 | 118 | 126 | — | — |

Only 35 releases triggered Gerald’s pause. On those starts, 34 passed with the pause and 18 without it. For the remaining 93 the two command streams were identical. Comparing Gerald to Weng also changes the joint angles and rhythm, so that comparison alone cannot isolate the effect of waiting.

With the thicker pen, Josephi gained 15 cases and lost two against the original Weng program. The [author’s run](https://github.com/chimeraHHH/Heuristic-Learning/blob/2dd7bb533fbfa56f2000e1cc7db02c9a1afab2ee/pen/results/public_17.6mm.csv) passed 125. On [845346](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=catch995-wide&seed=845346#pen), both local implementations kept the pen for the entire minute and completed 30.58 effective turns. The archived result counts 27.30 turns and a failed attempt.

### Fresh drops

The [full run](all/trials.csv) includes the public drops and the sets below. [Counts by condition](all/summary.json) keep the author's records separate from our two runs. Each comparison uses the same initial pose in both columns. A win means only the second program passed, a loss means only the first passed.

| Set | First vs second | Trials | Chrome, first | Chrome, second | Wins | Losses | Python, second |
|---|---|---:|---:|---:|---:|---:|---:|
| New, 16 mm | Weng vs Josephi | 1,024 | 900 | 1,013 | 123 | 10 | 1,011 |
| New, 17.6 mm | Weng vs Josephi | 1,024 | 863 | 1,008 | 158 | 13 | 1,010 |
| Wider, 16 mm | Weng vs Josephi | 512 | 350 | 459 | 125 | 16 | 459 |
| Validation, 16 mm | No wait vs Gerald | 1,024 | 859 | 984 | 131 | 6 | 984 |

The first program had the same verdicts in both runtimes. On the fresh 17.6 mm releases, Weng’s separate thick-pen program passed 894 in each. Josephi’s archived 995 B counts are 1,011, 1,012 and 460 in the first three rows. Even when a total matches, the passing seeds can differ. For example, the native 16 mm run differs from the archive on eight releases.

The wait triggers on 221 of the 1,024 validation drops. These account for the entire effect. With the 620 ms wait the hand passed 206 of those 221, compared with 81 when the same loop started immediately. Try [1845233](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=settle&seed=1845233#pen), where waiting helps, and [1845374](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=settle&seed=1845374#pen), where it hurts.

### What caused the six disagreements?

Chrome and native Python agreed on 9,082 of 9,088 verdicts. The remaining six all used the 995 B program. The same angle column was selected. Each pair of command sequences differed by at most 1.12 × 10⁻¹⁶ rad in an opening pose. A fingertip can meet the pen differently after many contact steps.

We [exchanged the two command sequences](all/swap.csv) **before the first physics step**, retaining each simulator’s original release and evaluator. On all six seeds, each simulator now reproduced the other’s verdict and turn count to nine decimal places. For example, on [2000001](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=catch995-wide&seed=2000001#pen), the Python targets yielded 30.584 turns in both engines and the browser targets yielded 0.611 in both. This isolates the command calculation in these runs. It cannot explain a discrepancy with an upstream archive that provides only final scores. The gallery always evaluates the live program. The exchange runs only in the test below.

## Reproduce

Use Python 3.12, a recent Chrome and Node 22 or later. From the repository root start `node tools/preview.mjs 4292`. In another shell run the following. The input collector verifies hashes and obtains the actual scene from Git LFS. Inspect the pinned upstream Python programs before executing them. The local preview can use cached sources under the ignored `docs/media/sources` directory or retrieve pinned files on demand.

~~~sh
T="$PWD/tools/pen/stages"
work=$(mktemp -d)
cd "$work"
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install numpy==2.2.6 mujoco==3.15.0
npm install --no-save playwright-core
export NODE_PATH="$PWD/node_modules"
export PYTHONDONTWRITEBYTECODE=1
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
url=http://127.0.0.1:4292/
python "$T/fetch.py" .
python "$T/native.py" unitree josephi gerald --starts --limit 0 --out scratch.csv
node "$T/decisions.mjs" "$url" jsdump.gz
python "$T/decisions.py" unitree josephi gerald jsdump.gz decisions.csv > decisions.json

python "$T/native.py" unitree josephi gerald --batches public --variants spin --out native-j.csv
python "$T/native.py" unitree josephi gerald --batches public --variants base thick hold skip --out native-g.csv
PEN_BATCHES=public node "$T/browser.mjs" "$url" chrome.csv
python "$T/compare.py" josephi . public --groups public
~~~

`--starts` regenerates the tracked input file. Its uncompressed SHA-256 must match `861053d1dcd3dc181d17e339b23c0a8ba2a58caf4606a7c54a65b9c3877a1e7b`. To use the published release values directly, omit that command. For all sets, rerun both native commands without `--batches public` and the browser command without `PEN_BATCHES=public`. Both resume from complete rows. Run `python "$T/compare.py" josephi . all`. The join requires one record for every combination and checks the hashes of the targets in both environments against their own input-matched runs. The diameter and seed are part of the join key.

For the six disputed cases, keep `jsdump.gz` and `all/trials.csv` from the full run. To repeat the exchange, run `python "$T/swap.py" unitree josephi jsdump.gz all "$url"`. In `swap.csv` the first name in each column identifies the physics engine and the second identifies the source of the commands.
