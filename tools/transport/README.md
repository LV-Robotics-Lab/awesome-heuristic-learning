# VMAS Transport

Four disks push one square box into a circular target. The [released team policy](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/transport/policy.py) reads all four observation vectors. Every 50 steps it chooses how many disks to put on each axis, tries the 24 assignments and keeps the cheapest. Between assignments it steers around corners and corrects for relative velocity. The [VMAS baseline](https://github.com/proroklab/VectorizedMultiAgentSimulator/blob/7fd3a7719be3d04ae2bbb3e7bd64929b1a4d8ece/vmas/scenarios/transport.py#L194-L348) independently sends each disk toward a common hit point.

[Study protocol](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/transport/USAGE.md) · [Published scores](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/transport/scores.csv) · [Checked runs](results.csv) · [Separate mass test](mass-swap.csv) · [Credits](../../docs/lab/transport/NOTICE.md)

## What the viewer measures

Choose the panel, controller and batch seed with zero-based episode. On 7201 · 000 the team delivers in 426 decisions and VMAS takes 572. Their returns are 49.196 and 49.360. A box corner can arrive earlier while its center remains farther from the goal. The simulator awards 100 times the decrease in center distance on steps before delivery. The delivery step contributes zero. The dashed target has radius 0.15. Its outer rim shows the additional 4/600 edge tolerance used by VMAS.

Use **First contact** to run from reset until a disk pushes on the box. At 2.3 s in that example, disk D exerts force before the 24th integration. Step once to advance positions and again to compute reward. White rings mark disks in the contact calculation. Arrows give world commands, crosses mark controller targets, and the orange line traces measured box positions. The desktop side panel shows each disk’s push axis and slot. Its 24 bars are scaled between the smallest and largest costs at the last assignment. The green bar marks the chosen permutation. Switch between follow, close and fixed field views as needed.

**Original** follows actual Python line events, **Calls** shows the call paths in the current decision, and **Explain** describes the selected operation. Each traced operation pauses the same invocation. After the first assignment the branch is skipped for 49 decisions. The next assignment reads the new box position. The default speed is 5× and a physics step is 0.1 simulated seconds.

## Published panels

The native run matched all 1,024 rows of the published table on delivery, capped steps, final return and returns at 200, 600 and 1,300 steps. Chrome matched all 1,024 native trajectory digests and the same six quantities. The time cap is 1,900 decisions. Delivery and scoring stop at the first overlap.

| Box mass | Batch seeds | Controller | By step 1,300 | By step 1,900 | Mean capped steps | Mean return |
|---|---|---|---:|---:|---:|---:|
| 50 | 7201–7203 | Team | 371/384 | 384/384 | 638.917 | 83.81256 |
| 50 | 7201–7203 | VMAS | 313/384 | 373/384 | 861.992 | 84.50100 |
| 70 | 9300 | Team | 106/128 | 126/128 | 846.375 | 82.26650 |
| 70 | 9300 | VMAS | 76/128 | 111/128 | 1,083.508 | 80.16587 |

## Same starts with a different mass

The published panels use different starting positions. **Try mass** repeats the same reset and changes only the package mass. This is a local paired experiment. Chrome matched all 1,024 additional native trajectories. For each of the 512 matched team starts, the heavier box took more capped steps. The mean increase was 218.775 steps. The corresponding VMAS comparison had 497 longer runs, 14 ties at the cap and one shorter run.

| Box mass | Reused seeds | Controller | By step 1,300 | By step 1,900 | Mean capped steps | Mean return |
|---|---|---|---:|---:|---:|---:|
| 70 | 7201–7203 | Team | 308/384 | 376/384 | 858.831 | 83.39129 |
| 70 | 7201–7203 | VMAS | 228/384 | 328/384 | 1,119.219 | 81.27348 |
| 50 | 9300 | Team | 122/128 | 128/128 | 631.016 | 82.90918 |
| 50 | 9300 | VMAS | 108/128 | 125/128 | 835.914 | 83.34122 |

## Scope of the simulation

The browser executes the 3,407-byte Python team program in Pyodide. VMAS mode verifies the pinned 12,795-byte Transport file, compiles only its controller class and evaluates its tensor subset using NumPy. The independent baseline handles 512 observations in one batch. Native VMAS calls it four times on batches of 128. The verification compares every resulting command. A second Python instance without the pause points receives identical observations during the check and must produce identical actions.

[The planar simulator](../../docs/lab/transport/dynamics.js) is specific to four disks of radius 0.03, one nonrotating square of side 0.15 and one fixed goal. It advances force, drag, contacts, velocity, position, reward and overlap from fresh observations. Each reset stores only the 12 initial position coordinates per world. There are no future actions, labels, results or recorded states in the viewer. Even while displaying one episode, the browser computes all 128 worlds. VMAS checks a disk and box pair across the batch when at least one world is near enough. The per-world contact forces remain independent. Single-world execution can miss a corner interaction.

The contact function uses float32 arithmetic. [rounding.py](rounding.py) compares the scalar softplus calculation with CPU PyTorch across the representable small contact gaps. It encodes only the one- and two-ULP deviations from the basic arithmetic. The reference backend produced 16,188 deviations in 25,129 packed bytes. The generator reads no episodes. Different numerical backends can produce different rounding, so the full comparisons here apply to the tested platform and pinned versions.

A verification run processes all 1,900 transitions in every world, including the unscored tail after first delivery. Both panels together cover 3,891,200 transitions. A trajectory hash covers 1,901 rows of 30 little-endian float32 values with signed zero normalized. The row contains the position and velocity of A, B, C, D and the box, eight outgoing action components before the 0.6 force multiplier, and the incoming reward and overlap flag. The initial reward and overlap are zero. The final outgoing command is zero padding. The native traces stay on the testing machine. Only the browser’s digests and scalar scores return to the test driver.

## Repeat the checks

Run the following from the repository root. A quick summary of both CSV files needs only Python’s standard library.

```sh
python3 tools/transport/summary.py
```

For a fresh native comparison, use an isolated environment. The reference platform was Apple silicon with CPython 3.12.15, PyTorch 2.16.0 CPU, NumPy 2.2.6, Gym 0.26.2, gym-notices 0.0.8, pyglet 1.5.27, six 1.17.0 and cloudpickle 3.1.2. VMAS 1.5.2 is available on [PyPI](https://pypi.org/project/vmas/1.5.2/). The source archive SHA-256 is `b75f07023dc28904290a31ff927a7137ed461e34f855595fcdb86bc1f5930873`. The native runner checks hashes of the relevant simulator files and both study inputs. Allow about 450 MiB for temporary trajectories.

```sh
work=$(mktemp -d)
git clone https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$work/study"
git -C "$work/study" checkout --detach 1eee18e784b768a96a762386da5f245502f4fa72
python3.12 -m venv "$work/env"
. "$work/env/bin/activate"
python -m pip install 'torch==2.16.0' 'numpy==2.2.6' 'vmas==1.5.2' 'gym==0.26.2' 'gym-notices==0.0.8' 'pyglet==1.5.27' 'six==1.17.0' 'cloudpickle==3.1.2'
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 python tools/transport/native.py "$work/study" "$work/original" --trajectories
nice -n 12 python tools/transport/native.py "$work/study" "$work/probe" --trajectories --probe
nice -n 12 python tools/transport/rounding.py --out "$work/rounding.js"
cmp "$work/rounding.js" docs/lab/transport/rounding.js
```

If deliberately rebuilding the start coordinates and policy digests, run `python tools/transport/pack.py "$work/study" "$work/original"`. It writes the policy, MIT license and starts module in the checkout. Regenerate the arithmetic module only after a numerical review when changing backends.

The browser check used Chrome 159.0.8154.113, Node 26.15.0 and Playwright Core 1.56.1 with the site’s Pyodide runtime. Start the loopback server in another terminal with the same virtual environment active.

```sh
python tools/transport/serve.py --port 8000
```

Then run the Chrome checks in the first terminal. A local installation of Google Chrome is required.

```sh
npm install --prefix "$work/js" --ignore-scripts playwright-core@1.56.1
export PLAYWRIGHT_CORE="$work/js/node_modules/playwright-core"
nice -n 12 node tools/transport/browser.mjs http://127.0.0.1:8000/ "$work/original" "$work/probe" "$work/browser" --local
cmp "$work/browser/results.csv" tools/transport/results.csv
cmp "$work/browser/mass-swap.csv" tools/transport/mass-swap.csv
nice -n 12 node tools/transport/ui.mjs http://127.0.0.1:8000/docs/ "$work/views" --local
nice -n 12 node tools/transport/assets.mjs http://127.0.0.1:8000/docs/ --local
```

The source check alters one byte of each policy and the Python bridge in separate test responses. All three must be rejected. Without `--local`, it also blocks the primary host and verifies the fallback mirror.

The loopback option obtains the pinned baseline source from the installed VMAS package. Omit `--local` to exercise its public upstream download. Choose a fresh output directory for each comparison. The page can also be opened at [the local showcase](http://127.0.0.1:8000/docs/?transportAssets=local#kori-transport). The UI check exercises English and Chinese controls, selection, pause, stepping, first contact, timeout, delivery, source integrity, call paths and viewport widths 320, 390, 834 and 1,366 pixels.
