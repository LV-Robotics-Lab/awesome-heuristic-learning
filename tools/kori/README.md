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
