# myjepa on the published RGB test split

[Watch the authors’ recording](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-myjepa) · [Original policy](https://github.com/HaochenZhao/myjepa/blob/e95d4ab2b841a7b1eec80c48d42be0c1657407fc/rgb/policy.py) · [Published scores](https://github.com/HaochenZhao/myjepa/blob/e95d4ab2b841a7b1eec80c48d42be0c1657407fc/reports/rgb/rgb-test-1798549088498491896/summary.json) · [Local results and failed trial indices](verification.json)

Two six-axis arms work from RGB images in MuJoCo. For the letters, the policy checks a wrist image before lowering the last 29 mm and closing the gripper. If the letter has moved, it withdraws and asks for another overhead image. In the push test the scene changes while the arms are moving. The policy receives the ordinary letter instruction in both cases. Vision, calibration and the decision rule occupy 4,335 bytes together. The simulator, camera implementation, inverse kinematics and low-level servo control are separate.

The original evaluator ran offline with the published test root. Each task used 5,000 trials. All success counts and counts for each error label agree. A failed trial can have several labels.

| Task | Published successes | Local successes |
| --- | ---: | ---: |
| Arrange the letters JEPA | 4,995 | 4,995 |
| Turn one cube face by 90° | 5,000 | 5,000 |
| Insert the marker | 4,999 | 4,999 |
| Put away the earbuds and close the lid | 4,999 | 4,999 |
| Arrange JEPA under two pushes | 4,987 | 4,987 |
| **Total** | **24,980 / 25,000** | **24,980 / 25,000** |

The published [configuration](https://github.com/HaochenZhao/myjepa/blob/e95d4ab2b841a7b1eec80c48d42be0c1657407fc/reports/rgb/rgb-test-1798549088498491896/config.json) includes the root, source hashes and a digest of the generated scene manifest. [The checker](verify.py) verifies all listed files, each task and seed, both local file digests and the per-task totals. Trial indices in the local report start at one within each task.

**Limits.** The manifest and raw result digests differ from the published ones. The author released the digests and summaries. Without the corresponding raw logs, individual failures and trajectories cannot be compared. The largest difference in the reported confidence bounds is below 7 × 10⁻¹⁶. The local run used Python 3.13.18 on Apple silicon, one worker, NumPy 2.6.0 and MuJoCo 4.2.0. The original used Python 3.13.11 and 112 workers.

## Reproduce the check

From the collection root, install the dependencies in a separate checkout. The upstream [tests](https://github.com/HaochenZhao/myjepa/blob/e95d4ab2b841a7b1eec80c48d42be0c1657407fc/rgb/check.py) check imports, missing frames, image-only decisions and translated images.

```sh
checks="$PWD/tools/myjepa"
git clone https://github.com/HaochenZhao/myjepa.git /tmp/myjepa
cd /tmp/myjepa
git checkout e95d4ab2b841a7b1eec80c48d42be0c1657407fc
uv venv --python 3.13 .venv
uv pip install --python .venv/bin/python -r requirements.txt
source .venv/bin/activate
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
root=164517766511145820009721750730625900042
```

On Linux use the upstream entry points with a C++17 compiler and OpenMP.

```sh
python -m rgb.check
python -m rgb.evaluate test -n 5000 -j 1 --root "$root"
```

For the macOS run, [mac.py](mac.py) routes the simulator’s Linux in-memory XML file through a private temporary file. Apple Clang compiles the original camera code in single-threaded mode. The program under evaluation and the scoring rules are unchanged.

```sh
key=$(cat rgb/sensor.cpp camera_cpu.cpp | shasum -a 256 | cut -c1-16)
clang++ -std=c++17 -O3 -ffp-contract=off -fPIC -shared rgb/sensor.cpp -o "rgb/sensor-$key.so"
python "$checks/mac.py" rgb.check
python "$checks/mac.py" rgb.evaluate test -n 5000 -j 1 --root "$root"
```

Pass the output directory printed by the evaluator to the checker.

```sh
python "$checks/verify.py" . runs/rgb-test-REPLACE_ME
```
