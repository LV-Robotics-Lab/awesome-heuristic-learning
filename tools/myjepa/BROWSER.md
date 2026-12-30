# MyJEPA in the browser

[Haochen Zhao’s original program](https://github.com/HaochenZhao/myjepa/tree/e95d4ab2b841a7b1eec80c48d42be0c1657407fc/rgb) · [Native 25,000-trial reproduction](README.md) · [45 browser comparisons](browser.csv)

Choose one of five tasks and enter a trial number from 1 to 5,000. The number selects an initial condition from the native macOS reproduction. Only the selected world is simulated. Run, pause, advance a single operation, inspect a call or run to the end. Selecting the camera inset enlarges the most recent observation.

## What to inspect

- [Two pushes, trial 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=1&calls=1#myjepa) shows J displaced during two approaches. The program receives the ordinary letter task and receives no explicit push signal. The first two left-wrist checks give 0/68. Each time, the arm retreats and asks for another overhead image. The third gives 68/68. The coloured ticks beside the sample strip indicate the 17 rows used by the program.
- [Letters, trial 1,256](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&layout=1256&calls=1#myjepa) stops after a collision between the arms. The final placement checks still run. [Two pushes, trial 905](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=905&calls=1#myjepa) reaches the motor-update limit.
- [Turn the cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&layout=1#myjepa), [place a marker](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker&layout=1#myjepa) and [seat the earbuds](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=buds&layout=1#myjepa) each use an initial overhead observation. The policy computes its subsequent path from that image. Only the two letter tasks request wrist feedback.

The 4,335-byte figure covers the original vision, calibration and policy modules. **Original** retrieves the three files from the pinned repository in the evaluator’s order, verifies their SHA-256 hashes and joins them without inserted text. This view depends on access to the source or a verified local archive. The browser executes an independent JavaScript implementation. The original Python text is not included in the runtime.

## What runs

A procedural PiPER workcell runs in MuJoCo 4.2.0 WebAssembly. Each task file contains one initial model and 5,000 sets of initial object poses, destination, mass and friction parameters, lid or disturbance parameters, and NumPy camera generator states. The browser reconstructs the initial joint state and takes 50 settling steps. No action, image, trajectory, success label or reference score is loaded for execution.

The separate CPU sensor projects the current model geometry into a 2,048 × 1,152 overhead view and, when requested, 192 × 144 wrist views. The viewer uses a brighter arm casing for contrast. Changing the spectator camera leaves sensor RGB unchanged. The policy sees an image and task label. It uses calibrated colour regions and image moments to plan the approach. For letters, the wrist test samples four columns on each of 17 rows before lowering the last 29 mm and closing. At least 58 of the 68 samples must match. A failed check can cause another approach.

The experiment converts the two Cartesian tool targets into joint targets, subdivides changes above 0.045 rad, and drives five 2 ms physics substeps per motor update. It checks collisions, finger contacts, lifts, required rotations or lid closure, and the disturbance response. The terminal phase holds the final reference for 40 updates, with 20 pose and stability checks. A successful placement cannot erase a collision or a missing lift.

## Comparison boundary

Chrome 159.0.8154.113 on macOS arm64 and the original Python 3.13 evaluator ran the first five starts of each task plus all 20 failing starts in the earlier native sweep. These 45 cases deliberately include difficult failures. They do not estimate the overall success rate. The native sweep’s 24,980 successes out of 25,000 match the author’s aggregate count. The author’s raw log digests differ from the local logs. The paired runs below compare against local native results.

| Check | Observed agreement |
| --- | --- |
| Task outcomes and detailed error labels | 45 / 45, including 20 failures |
| Lifted object sets and arm IDs | 45 / 45 |
| Tool command counts | 68,746 commands across 45 paired runs |
| Maximum absolute linear and angular component differences | 5.58 × 10⁻¹⁵ m and 1.20 × 10⁻¹³ rad |
| Commanded motor updates | 71,750, before terminal settling |
| Camera names and acquisition steps | 195 / 195 |
| Identical overhead RGB | 80 / 80 |
| Identical wrist RGB | 103 / 115 |
| Identical wrist samples at the decision points | 7,820 / 7,820 |

Across the 115 wrist images, 32 of 9,538,560 RGB channel values differed. No difference fell on a sampled pixel. The comparison checks outcomes and command values for these cases, without claiming equality of every physics state or running all 25,000 trials in a browser.

A separate Node test ran one case per task with single steps, then reset and advanced by simulated time. Every discrete decision checked agreed. The largest change in the continuous values checked was 1.95 × 10⁻¹² across these five pairs.

## Repeat the checks

Use the checkout and Python environment described in [the native reproduction](README.md). Set `MYJEPA` to that checkout, set `WASI_SDK` to WASI SDK 35, and serve this collection from its root over loopback HTTP. Node 26, Chrome, a C++17 compiler and the `playwright-core` package were used for the browser run. A separate package path may be given through `PLAYWRIGHT_CORE`.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python tools/myjepa/starts.py "$MYJEPA"
python tools/myjepa/build_rays.py "$WASI_SDK"
python tools/myjepa/native_browser.py "$MYJEPA" /tmp/myjepa-ref --frames
node tools/myjepa/trace.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

In a second terminal at the same collection root, with the test dependencies available, run the following commands.

```sh
node tools/myjepa/chrome.mjs http://127.0.0.1:8000/ /tmp/myjepa-ref /tmp/myjepa-chrome.jsonl
python tools/myjepa/browser_table.py /tmp/myjepa-ref/reference.jsonl /tmp/myjepa-chrome.jsonl
node tools/myjepa/ui.mjs http://127.0.0.1:8000/docs/
```

The first two build commands are optional when using the packaged runtime. The start generator checks the pinned configuration, upstream source digests and locally recorded manifest digest. A different platform can produce different floating-point values. The native comparison compiles the verified CPU sensor in a temporary directory. The browser checks obtain references from the test harness only after each browser rollout.

PiPER parameters derive from Google DeepMind’s MuJoCo Menagerie through the original project’s jointed model. See [the PiPER MIT notice](../../docs/lab/myjepa/LICENSE-PiPER.txt). The wrist kernel uses the standard C++ library’s median-selection routine to match the original shadow ordering.
