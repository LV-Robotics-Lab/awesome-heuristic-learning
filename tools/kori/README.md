# Two pushes and a pose-based policy

[Experiment index](https://lv-robotics-lab.github.io/awesome-heuristic-learning/experiments/#act) · [5,035-byte policy](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/five/controller.py) · [Simulation and checks](https://github.com/rippuzzle/11M-ACT/blob/8533bf30343477ed0408229fa8af19685395bbd8/sim/__init__.py) · [Our native results](native.json)

The controller reads object poses directly from MuJoCo. It computes joint targets for two PiPER arms using inverse kinematics. The simulation takes twenty physics steps per 50 ms command. It checks the goal on each of the last ten commands.

## What re-observing changes

On 24 paired starts we ran a clean episode, copied its 16 motor targets at every decision and replayed those commands with two pushes of the J. That tape succeeded **0/24** times. Letting the same program check the letters again succeeded **24/24** times. The undisturbed condition was **24/24**. All outcome fields, two measured displacements and rounded end poses match the published records. All 24 hashes of the unrounded tapes differ, so the numerical agreement stops short of bit equality.

The five primary conditions each passed 300/300. In a separate stress test the results were as follows. Each cell uses the same 80 starts for its row.

| Scene | Clean | Mild | Strong |
|---|---:|---:|---:|
| Letters | 80 | 73 | 60 |
| Cube | 80 | 34 | 10 |
| Markers | 80 | 52 | 24 |
| Earbud | 80 | 65 | 80 |

The [stress test](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/five/USAGE.md) can change the target of a force. In the earbud task the force can move the earbud under mild perturbations and the lid under strong perturbations. The columns therefore do not isolate force magnitude.

All 2,460 verdicts matched. A total of 1,401 of 1,500 primary records and 880 of 960 stress-test records matched in every field. The other rows differ in final pose, peak velocity or displacement. The native comparison aligns by task, condition and start.

## Repeat the comparison

Use two clean checkouts and Python 3.12. The script writes generated measurements outside both checkouts.

```sh
export WORK="$(mktemp -d)"
export ACT_ROOT="$WORK/11M-ACT"
git clone --no-checkout --filter=blob:none https://github.com/rippuzzle/11M-ACT.git "$ACT_ROOT"
git -C "$ACT_ROOT" sparse-checkout init --cone
git -C "$ACT_ROOT" sparse-checkout set sim test
git -C "$ACT_ROOT" checkout --detach 8533bf30343477ed0408229fa8af19685395bbd8
git clone --no-checkout --filter=blob:none https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$WORK/study"
git -C "$WORK/study" sparse-checkout init --cone
git -C "$WORK/study" sparse-checkout set five
git -C "$WORK/study" checkout --detach 1eee18e784b768a96a762386da5f245502f4fa72
python3.12 -m venv "$WORK/venv"
export PY="$WORK/venv/bin/python"
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
"$PY" -m pip install -r "$WORK/study/five/requirements.txt"
for suite in replay episodes external
do
  "$PY" -B "$WORK/study/five/simulate.py" "$suite" > "$WORK/$suite.jsonl"
done
"$PY" tools/kori/compare.py "$WORK/study/five" "$WORK"
```

The repository-wide `verify.py` is a separate checksum and record analysis. It requires the full study checkout. Its success alone does not establish a simulator reproduction.

## Run it in a browser

[Recover with feedback](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&revision=push&layout=1#kori-five) · [Replay the clean commands](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&revision=replay&layout=1#kori-five) · [Summary](browser.json) · [All starts](browser.csv)

Both runs start at the same poses. Use **Jump to push** to see the first displacement. The dashed outlines show the target slots. While the simulation is running, a Python generator can wait on the same line for several commands. **Original** highlights the suspended statement. **Calls** also shows the functions that ran on the way there. Each motion command drives 20 MuJoCo steps, shown in groups of four.

The viewer runs the original controller in CPython with NumPy and SciPy. It loads a pinned XML model and verified meshes, starts and force schedules. No target poses from recorded outcomes or recorded commands enter the controller. In replay mode, a second, undisturbed simulation computes the commands as you watch. The disturbed simulation applies exactly those commands.

In Chrome, all 1,500 primary outcomes agreed with native MuJoCo. On the separate stress test, **959 of 960** verdicts agreed. [Letters, strong, start 59](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&revision=strong&layout=59#kori-five) passed in Chrome and stopped at the velocity guard on command 499 in native MuJoCo. [Markers, strong, start 48](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pen&revision=strong&layout=48#kori-five) failed in both, ending after 513 commands in Chrome and 940 natively. The final position differences in those rows compare different stopping times. The columns in the CSV give the count of successful checks in the last ten commands, both verdicts and the largest final displacement of any named object between the two runs. Native positions have five decimal places in meters.

The 24 replay starts are a separate paired experiment. In Chrome, all 24 replay tapes matched the corresponding undisturbed commands byte for byte. None recovered. All 24 feedback runs succeeded. The SHA-256 column hashes 16 little-endian float64 commands per tick, with zeros through the planned horizon for a trial that stopped early.

To regenerate the files from the native checkouts above, use the same Python environment. From the gallery root, serve `docs/` at `http://127.0.0.1:4216/` and make Playwright and Chrome available. `ACT_ROOT` lets the test serve the same pinned XMLs from disk. The regular viewer also verifies the remote files against their pinned digests. The browser test takes a full sweep of independently initialized scenes.

```sh
"$PY" tools/kori/pack.py "$WORK/study" "$ACT_ROOT"
HP_BROWSER=chrome node tools/kori/browser.mjs \
  jepa:replay:1-24 jepa:push,control:1-300 cube:control:1-300 \
  pen:control:1-300 airpods:control:1-300 \
  jepa:clean,mild,strong:1-80 pen:clean,mild,strong:1-80 \
  cube:clean,mild,strong:1-80 airpods:clean,mild,strong:1-80 > "$WORK/browser.jsonl"
"$PY" tools/kori/browser_report.py "$WORK" "$WORK/comparison"
HP_BROWSER=chrome node tools/kori/ui.mjs http://127.0.0.1:4216/
```
