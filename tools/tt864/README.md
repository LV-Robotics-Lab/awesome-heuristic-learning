# Tiny Return on a robot arm

[Launch the table](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?match=pro&shot=16#tiny-return) · [Controller and referee](https://github.com/meiotoufa/tiny-return/tree/bdf2c6ae5a9c967c038fdf976fdf765585b37f12/legacy/864) · [Match events](https://github.com/SonyResearch/ace_public/tree/57ac16a42c25c47bde24cd2a592804f4b800085b/data) · [Sources](../../docs/lab/tt864/NOTICE.md) · [Each shot](results.csv)

The robot can revise its swing **once**. It sees nine numbers when its opponent strikes, then nine more when the ball bounces. Each observation gives the ball's three-dimensional position, velocity and spin. To see why the second observation matters, follow [Pro 16](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?match=pro&shot=16#tiny-return).

1. Press **Bounce**. The amber ring marks the first estimate. The actual bounce at 610 ms is 25.0 mm away in the table plane. The arm has already started to move.
2. Press **Step line**. The planner looks for a new contact time. Its clock stays at the bounce while it tries 18 revisions. The first correction can start at 656 ms.
3. Press **Swing** and switch the view to **Racket**. At 936 ms, the ball strikes within 0.2 mm of the face centre at the displayed precision. The calculation interpolates the instant of contact within the millisecond.
4. Press **Finish**. The referee checks the legal landing and the rest of the arm motion. On [Pro 138](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?match=pro&shot=138#tiny-return), press **Collision** to inspect the frame that rules out an otherwise good return. Compare [Pro 197](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?match=pro&shot=197#tiny-return), which hits the net, with [Elite 258](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?match=elite&shot=258#tiny-return), which misses the ball.

## What runs

The [browser planner](../../docs/lab/tt864/plan.js) implements the 864-byte variant in JavaScript. The author reports **864 bytes** for the Brotli payload and **1,547 bytes** for the decoded minified C++. Those sizes exclude the common model, initial pose, libraries, solver harness and judge. The browser displays the readable upstream version under **Original**, with highlighted blocks while the controller is active. **Live trace** includes both the planner and the surrounding simulator. The selected line, optimizer step, trial racket and trajectory come from the same suspended calculation. The table clock advances only when the simulated world does.

- The first solve uses the state at the opponent's stroke. Three velocity pulses drive eight axes. A correction adds two pulses after the measured bounce. Each solve forms a finite-difference Jacobian and factors a damped system 18 times. The planner approximates the rebound from the racket. The referee uses a separate impact calculation.
- The inputs are measured match events. For the displayed incoming path, the flight model integrates from the first reading, then spreads the endpoint discrepancy smoothly over the flight to meet the second reading. The collision audit uses this same path. The controller only receives the second measurement at the bounce. There is no high-speed camera record between the two observations.
- The [motion code](../../docs/lab/tt864/motion.js) computes commanded and realized states on a 1 ms grid. The [referee](../../docs/lab/tt864/rally.js) uses MuJoCo 3.3.7 in WebAssembly for the point Jacobian, inertia tensor and collision audit. The upstream test checks arm motion and speed limits, contact, net clearance, landing and unintended contact. Only potentially legal returns need the final collision scan. The court and robot meshes are drawn separately from the collision shapes.

## Reproduction

| Opponents | Legal returns | Same verdict | Same impact tick | Same contact-audit tick |
| --- | ---: | ---: | ---: | ---: |
| Pro | 143/217 | 217/217 | 217/217 | 217/217 |
| Elite | 250/393 | 393/393 | 393/393 | 393/393 |

“Same” compares the published CSV, a local native C++/Python run and Chrome. The comparison includes the no-event value for misses. Rows are zero-based within each group. The two plans per shot were checked against native actions, with maximum absolute difference below 1.62 × 10⁻⁷ per component. Across the launch position, landing coordinates, net clearance and racket offset the largest difference was below 9 × 10⁻⁹ m. [Numerical results](summary.json) include 758,611 servo samples, 520,756 collision checks and 185,113 trace visits. On Elite 258 the second solve rejects all 18 non-finite proposals and keeps the starting amplitudes. The miss remains in the test.

These are simulated returns against a fixed log. The same players occur more than once. The later [32 ms replanning study](https://github.com/meiotoufa/tiny-return/tree/bdf2c6ae5a9c967c038fdf976fdf765585b37f12/project) has a different controller, inputs and protocol.

## Run the comparisons

Use Python 3.12, a C++17 compiler and Eigen 5.0.1. Set `EIGEN3_INCLUDE_DIR` if necessary. The native checkout writes all new results to its own `build` directory. Set `ROOT` to the gallery checkout and `WORK` to an empty scratch directory. Use Node.js with Playwright and Chrome installed. Run `node tools/preview.mjs 4291` from the gallery in another terminal.

```sh
git clone https://github.com/meiotoufa/tiny-return.git "$WORK/tiny-return"
git -C "$WORK/tiny-return" checkout bdf2c6ae5a9c967c038fdf976fdf765585b37f12
export TT="$WORK/tiny-return/legacy/864"
cd "$TT"
python3.12 -m venv "$WORK/env"
. "$WORK/env/bin/activate"
python -m pip install -r requirements.txt
python fetch.py
python pack.py
python run.py --replay --elite
python check.py

cd "$ROOT"
python tools/tt864/model.py --verify "$TT/robot.xml"
python tools/tt864/flatten.py "$TT"
node tools/tt864/check.mjs "$TT" http://127.0.0.1:4291/ "$WORK/comparison"
node tools/tt864/screen.mjs http://127.0.0.1:4291/ "$TT" "$WORK/screens"
```

`check.mjs` executes the gallery's planner and runner in Chrome. Only the local test substitutes a pinned CSV from the checkout. The native arrays and expected scores stay in the Node process. `screen.mjs` checks stepping, source highlighting, both languages, camera changes, contact inspection and navigation at nine widths. Pass the public gallery URL as the base to check the remote assets instead.

To rebuild the two Wasm modules, pass Git checkouts of MuJoCo and libccd containing the [pinned revisions](build.py), plus WASI SDK 35.0. The build extracts only the specified Git objects and checks the uncompressed solver digest. The generated collision model omits four decorative shapes. Its 18 contact shapes, mass and inertia data, joint properties and body transforms are checked against the original XML by `model.py --verify`.

```sh
python tools/tt864/build.py "$MUJOCO" "$LIBCCD" "$WASI_SDK"
```
