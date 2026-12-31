# Where will the letters land?

Run [A](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=2#motion) and [B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=2&pair=1#motion). In both starts the second and third photos look the same. Look at the orange slider in the **first** image. A different spring preload sends it to the other side of the guide. The two target rows finish 39.06 mm apart. Compare with the [constant velocity estimate](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=2&pair=1&revision=constant#motion). Then [watch the arms correct a misplaced letter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=10&pair=1#motion).

The question in [YQ’s experiment](https://github.com/jiayaoqijia/jepa-rgb/tree/985953a4f1f403c8e893fa203302fc8a11a592f0/motion) is whether motion history adds information beyond a goal photo. [Brian Muen’s PiPER simulator](https://github.com/brian-muen/2265/tree/3887a7df8eb57c78dc201614e3feb0b73075d23f) supplies two arms, the cameras and the underlying placement task.

## What the program sees

1. A goal photo specifies the order, with the row centered. Three 320 × 240 camera images show the guide at −240, −120 and 0 ms. The compact program reduces the colors to three horizontal moments and forecasts a shift in millimetres.
2. Once the forecast is fixed, a separate MuJoCo simulation advances the spring by 240 ms. Only the evaluator gets the resulting position. The arms work **after** that instant. They never have to catch a moving object.
3. The policy combines the estimated shift with the slot assignments. It requests new head and wrist images, solves inverse kinematics and sends 14 joint targets every 2 ms. Some trials move a letter twice during the run.
4. The evaluator checks the worst letter error against 5 mm and 5°, along with lift, stability, clearance, contact and recovery requirements. The forecast error alone cannot decide a trial.

The [1,951 B entry](https://github.com/jiayaoqijia/jepa-rgb/blob/985953a4f1f403c8e893fa203302fc8a11a592f0/motion/entry.py) packs **57 learned coefficients**. A shared RGB projection and eight tanh units use 43. The slot model uses 14 more. The [training program](https://github.com/jiayaoqijia/jepa-rgb/blob/985953a4f1f403c8e893fa203302fc8a11a592f0/motion/train.py) uses gradients. The published training sets have 3,072 guide clips and 768 placements. The arm routines are programmed. This is a hybrid comparison. The byte count covers the packed Python, excluding the training set, simulator and runtime. The browser executes the unpacked [compact.py](../../docs/lab/motion/compact.py). Open **Model weights** to inspect the numbers.

## Reading the [paired runs](results.csv)

Each row names a layout, its twin (0 for A, 1 for B) and a method. Compare the author’s logs, a fresh native run and a fresh browser run in the `published`, `native` and `chrome` columns. Layouts within a pair share an arm start. Multiple methods on that layout are repeated comparisons.

| Moving guide | Author | Native | Chrome |
| --- | ---: | ---: | ---: |
| Tiny JEPA | 144/144 | 144/144 | 144/144 |
| Clipped linear fit | 86/144 | 88/144 | 85/144 |
| Linear fit | 59/144 | 62/144 | 61/144 |
| Last position | 18/144 | 18/144 | 18/144 |
| Constant velocity | 4/144 | 5/144 | 4/144 |
| Static RGB matcher | 0/144 | 0/144 | 0/144 |

The moving methods use 24 preload, 24 velocity and 24 impact pairs. The static matcher sees the goal photo alone. The other baselines share the fitted projection. The compact program also passed 48/48 centered checks in each run. The [earlier goal-photo study](https://github.com/jiayaoqijia/jepa-rgb/tree/985953a4f1f403c8e893fa203302fc8a11a592f0/goal_jepa) compares four slot selectors on 192 starts and three ways to check a placement on 96 more.

### Is motion history necessary?

A centered, stationary goal has a useful control. On the same 192 starts the mean color template and the learned forward model both place every letter correctly. The template has no motion signal. A centered goal photo alone cannot tell the arm which way the moving guide will go. On those pairs the same static strategy missed every moving target.

| Stationary goal | Author | Native | Chrome |
| --- | ---: | ---: | ---: |
| Forward model, 2,605 parameters | 192/192 | 192/192 | 192/192 |
| Mean RGB template | 192/192 | 192/192 | 192/192 |
| Initial inverse rule | 118/192 | 118/192 | 118/192 |
| Fixed order | 16/192 | 16/192 | 16/192 |

The [follow-up](https://github.com/jiayaoqijia/jepa-rgb/blob/985953a4f1f403c8e893fa203302fc8a11a592f0/goal_jepa/adaptive.py) uses 96 fresh scenes. The inverse rule now compares the requested operation with **all** other choices at the same slot. The forward controller can also stop when the latest head image agrees with the goal.

| Decision rule | Success in each of the three runs | Mean native time | Mean Chrome time |
| --- | ---: | ---: | ---: |
| Forward, early stop | 96/96 | 24.6184 s | 24.6187 s |
| Forward, full schedule | 96/96 | 26.2459 s | 26.2462 s |
| Corrected inverse, full schedule | 96/96 | 26.2459 s | 26.2462 s |

These are simulation seconds. In Chrome, early stopping saved 2.79 s on 48 starts and 1.86 s on 12. It made no difference on 36.

The browser ran 25,688,348 physics steps in total. Seven of the 1,968 native and browser judgments differ. Three flips affect the clipped fit, three the linear fit and one constant velocity. All seven affect the moving comparison. Across the 864 moving runs, forecasts differ by less than 5 × 10⁻¹⁴ mm between native and Chrome.

## What is live

[prepare.py](prepare.py) checks both revisions, rebuilds the compact submission and packages arm starts, a noise seed for each prompt, guide frames and spring starts. [The arm simulator](../jepa2265/README.md) supplies the mesh library. Live arm observations come from a WebGL camera. Every placement is driven by Python in Pyodide and MuJoCo 4.2.0 in WebAssembly. The browser computes its own scores. The [trace](../../docs/lab/motion/engine.js) pauses at the forecast, the evaluator’s reveal, sensor requests, arm commands and physics updates. It groups repeated operations. **Original** links to the implementation for the selected method.

Matching an image hash or a forecast does not establish identical arm motion. Aliasing, surface lighting and contact timing can move a fingertip or change a retry. `camera_sequence_equal` compares requested camera IDs and their order. `choice_sequence_equal` compares letter and destination choices where available. Neither compares the pixels of the live wrist cameras. A blank field means the check does not apply. These results describe simulation only.

## Run independently

Use clean source trees. The published browser assets suffice for the web tests. To regenerate them or run the native checks, use Python 3.12 with the upstream lockfile, a working MuJoCo offscreen context and a separate scratch directory. From this repository run the following commands.

```sh
work=$(mktemp -d)
src="$work/jepa-rgb"
git clone https://github.com/jiayaoqijia/jepa-rgb "$src"
git -C "$src" checkout --detach 985953a4f1f403c8e893fa203302fc8a11a592f0
git clone https://github.com/brian-muen/2265 "$src/external/2265"
git -C "$src/external/2265" checkout --detach 3887a7df8eb57c78dc201614e3feb0b73075d23f
uv sync --project "$src" --frozen --python 3.12
py="$src/.venv/bin/python"
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
"$py" tools/motion/prepare.py "$src" --out "$work/packed"
"$py" tools/motion/native.py "$src" "$work/native.jsonl"
```

Start `node tools/preview.mjs 4292` from the gallery root in another terminal. With Node, Playwright and Chrome available, run the following from the first terminal. The optional final argument after the browser log limits the number of **new** trials. Both log writers resume by trial key. Use empty logs when changing a renderer, solver, model or policy.

```sh
export HP_BROWSER=chrome
base=http://127.0.0.1:4292/
node tools/motion/ui.mjs "$base" "$work"
node tools/motion/browser.mjs "$base" "$work/web.jsonl"
"$py" tools/motion/compare.py "$src" "$work/native.jsonl" "$work/web.jsonl" --out "$work/results.csv"
```

[compare.py](compare.py) checks unique keys, the prompt digests, the moving sensor packets, guide dynamics and forecasts. It keeps any disagreements in final outcomes. The comparison covers these motion, photo and confirmation splits. See [the five-task study](../jepa2265/README.md) for the original tasks and their distinct test protocol.

## Attribution

YQ’s programs and task data are distributed under the [MIT license](../../docs/lab/motion/LICENSE). The template comparison adapts the pinned Python routines to a shifted target. See [the base implementation](../jepa2265/README.md) for the original robot and scene credits.
