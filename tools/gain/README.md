# JEPA-HL · Recovering a letter after a push

On [start 2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=2#jepa-hl), the evaluator pushes the green E while two simulated PiPER arms spell JEPA. Choose **Jump to push** to run the actual program up to eight decisions before the force. Expand the camera image to compare the render and the exact pixels sent to Python.

| Same start and force | Python source | Commands in Chrome | Controller images | Last 10 checks |
| --- | ---: | ---: | ---: | ---: |
| [Original](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=2&revision=seed#jepa-hl) | 4,955 B | 477 | 9 | 0/10 |
| [First revision W](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=2&revision=w#jepa-hl) | 4,913 B | 510 | 7 | 10/10 |
| [Second revision U](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=2&revision=final#jepa-hl) | 4,856 B | 510 | 7 | 10/10 |
| [Original with gain ×1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=2&revision=seed&shift=unit#jepa-hl) | 4,955 B | 510 | 7 | 10/10 |

The force moved E about 33.3 mm. In [the original](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/seed.py), a darkened color can miss an absolute brightness threshold. [W](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/round1/winner.py) normalizes each channel to a peak of 255. [U](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/heldout/policy.py) also shares relative channel thresholds across the head and wrist views and remembers the last rejected letter. A second wrist warning cannot keep vetoing that same attempt. On this particular start, W already recovers.

The size column counts the selected Python source file. The evaluator, numerical libraries, camera renderer, MuJoCo and meshes are separate dependencies. The [author’s report](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/README.md) describes how two rounds of code revision used visual failures and development trials to choose U.

## What runs

* The [test manifest](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/heldout/manifest.json) supplies integer seeds in its original order. The [arena](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/arena.py) draws the poses, gain and disturbance from each seed. It settles the scene using the selected controller’s home positions. **Gain ×1** changes just the three multipliers to one. **Test gain** uses the released function, including one nominal exposure in every five starts.
* The controller receives a task name and RGB. Both letter tasks use `jepa` as the name. Head views locate the letters. Wrist checks use every fourth row and column starting at offset two. A failed check can trigger a retreat and another head view. The pen, cube and earbud programs take a single image at the start. Only the evaluator has the live object coordinates. The cube solver computes inverse kinematics on separate static model data.
* The arm targets arrive at 20 Hz. The arena rate-limits each joint change to ±0.22 and applies five increments. Each increment advances four 2.5 ms physics steps. The push lasts one 10 ms increment. Four more decisions later, the horizontal displacement must be at least 1 mm.
* At the end the evaluator holds the final command for 10 decisions, or 25 for the pens. All ten most recent checks must pass. It also checks the velocity limit of 50, state validity and command validity. An early stop can fail before a scheduled push.
* The overhead and wrist sensors use the simulation’s camera poses, lens, mesh triangles and lights in a separate WebGL 2 context with shadows off. The letter and pen images are 640 × 480. The other two scenes use 960 × 720. The camera inset shows the last requested image and its zero-based decision index. Moving the spectator camera or showing target markers cannot change these pixels.

[The worker](../../docs/lab/gain/source.js) fetches a single selected Python policy, the arena, the manifest and the required [11M-ACT XML files](https://github.com/rippuzzle/11M-ACT/tree/8533bf30343477ed0408229fa8af19685395bbd8/sim) by immutable revision. A byte bound and SHA-256 check precede parsing, compilation and execution. These upstream files are absent from this distribution. The worker reuses the separately [MIT-licensed PiPER meshes](../../docs/lab/kori/LICENSE-PiPER.txt). See the [source notices](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/THIRD_PARTY_NOTICES.md).

[The Python adapter](../../docs/lab/gain/bridge.py) compiles the controller unchanged. It selects the original evaluator’s six simulation functions and supplies the MuJoCo bindings needed in the worker. Model loading and settling finish before the first trace cycle. AST breakpoints suspend `trial` and its control step around the existing operations. **Live trace** groups the measurements, **Calls** shows actual Python frame entries and resumptions plus selected native calls, and **Original** follows the suspended source line in the selected policy or the evaluator. A one-line loop can yield many targets without advancing the line number. Readout values and camera frames come from that same run. The verdict appears when the evaluator returns.

## Paired results

The [original](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/heldout/seed.jsonl) and [final](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/heldout/final.jsonl) logs share the first 100 starts per task, matched by task and seed. These are simulated trials. The original controller was evaluated on this paired subset. The final log also covers all 1,000 starts per task. The two letter tasks share layouts, so the 5,000 published final passes cover 4,000 distinct starting seeds.

| Task | Published original | Chrome original | Published U | Chrome U |
| --- | ---: | ---: | ---: | ---: |
| Letters with push | 31/100 | 31/100 | 100/100 | 97/100 |
| Letters | 31/100 | 31/100 | 100/100 | 95/100 |
| Pens | 92/100 | 91/100 | 100/100 | 100/100 |
| Cube | 63/100 | 63/100 | 100/100 | 100/100 |
| Earbuds | 70/100 | 70/100 | 100/100 | 100/100 |
| **Combined** | 287/500 | 286/500 | 500/500 | 492/500 |

The browser figures come from [1,000 fresh Chrome runs](paired.csv) with MuJoCo 4.2.0, SwiftShader, Pyodide and NumPy 2.4.6. The author used MuJoCo 3.3.7 with NumPy 1.26.4. In the published logs, both versions passed all 100 nominal-gain trials, while the original passed 187 of the 400 altered-gain trials and U passed all 400. W has no published paired score. The unit-gain comparison above is a separate experiment.

Chrome and the published logs agreed on 991 of 1,000 verdicts. The number of commands matched in 999 trials. The requested camera names and decision indices matched in 1,000 trials. [Counts and divergent layout numbers](checks.json) include the per-task changes in both directions. Different graphics drivers, antialiasing and contact solvers can change borderline outcomes. The site preserves the measured outcome on each device. The [pen trial on start 92](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pen&layout=92&revision=seed#jepa-hl) stopped at command 300 in Chrome when the peak absolute velocity reached 64.42, above the limit of 50. The same-image test below compares exactly the commands requested before this stop.

### Controller and physics checks

[Independent checks](independent.json) separate two questions. We deliberately selected eight examples and all nine trials where Chrome and the published logs disagreed. We first supplied native Python with the browser’s exact RGB inputs for these 17 trials. The camera request order and 7,646 command vectors matched, with maximum absolute joint-target difference 7.77e-15 across 122,336 values. We then ran the original native evaluator with its own renderer, physics and feedback. Native MuJoCo 3.3.7 reproduced 15/15 available published verdicts. The two live backends agreed on 8/17 verdicts and 17/17 camera schedules. The 17 cases overrepresent failures by design. Neither validation step supplies images or actions to the live demo.

The following [3.3.7](physics337.json) and [4.2.0](physics420.json) diagnostic runs used the same command sequences in both native physics versions. Each cell gives the number of successful final checks out of ten. The three starts use U and test gain.

| Start with push | Browser commands on 3.3.7 | Browser commands on 4.2.0 | Native 3.3.7 commands on 3.3.7 | Native 3.3.7 commands on 4.2.0 |
| --- | ---: | ---: | ---: | ---: |
| [23](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=23#jepa-hl) | 10/10 | 0/10 | 10/10 | 10/10 |
| [39](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=39#jepa-hl) | 10/10 | 0/10 | 10/10 | 0/10 |
| [94](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=94#jepa-hl) | 10/10 | 0/10 | 10/10 | 10/10 |

All eight disputed letter trials passed when native 3.3.7 took the browser’s exact commands. All eight failed under native 4.2.0 with those same commands. In four of the eight, substituting the commands produced from native 3.3.7 images restored success in 4.2.0. This shows sensitivity to both contact dynamics and the perception loop. The held-out simulations start from the same seeds, with small differences in settled positions and rendered pixels.

For the disputed pen trial we tested the first 300 commands only. The browser and native command sequences each produced peak speeds of 1.99 in 3.3.7. Both crossed the 50 limit on command 300 in 4.2.0, reaching 64.42. The uninterrupted native 3.3.7 trial finished all 520 commands successfully.

## Reproduce

Use a Python 3.12 environment with `mujoco==3.3.7` and `numpy==1.26.4`, Node, Chrome and Playwright. Set `HL` and `ACT` to external checkouts of [HHFBM/jepa-hl](https://github.com/HHFBM/jepa-hl/tree/090defc19af493f9e28f71e0b68d6b7ea2cd863d) and [rippuzzle/11M-ACT](https://github.com/rippuzzle/11M-ACT/tree/8533bf30343477ed0408229fa8af19685395bbd8). Keep Git’s original bytes and line endings. For a small checkout, `native.py` lists the files required from the first repository. The second needs `sim/*.xml` and `sim/lod`, including the license. The records check needs only the Python standard library.

From the site repository, serve `docs` with `node tools/preview.mjs 4198` in another terminal. The tests use loopback HTTP. The RGB and action captures stay in a new local temporary directory.

```sh
export HL=../jepa-hl ACT=../11M-ACT
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
trial=$(mktemp -d)
python tools/gain/native.py "$HL" "$ACT" --records
node tools/gain/assets.mjs "$HL" "$ACT"
nice -n 12 python tools/gain/native.py "$HL" "$ACT" --revision seed
nice -n 12 python tools/gain/native.py "$HL" "$ACT" --revision final
nice -n 12 node tools/gain/screen.mjs
CAPTURE="$trial/images" NETWORK=1 nice -n 12 node tools/gain/browser.mjs \
  push:final:2 push:seed:2 push:w:2 push:seed:2:unit \
  jepa:final:1 pen:final:1 cube:final:1 airpods:final:1 \
  push:final:23 push:final:39 push:final:94 \
  jepa:final:23 jepa:final:39 jepa:final:50 jepa:final:77 jepa:final:78 pen:seed:92 > "$trial/examples.jsonl"
nice -n 12 python tools/gain/independent.py "$HL" "$ACT" "$trial/images" \
  "$trial/examples.jsonl" "$trial/independent.json" --commands "$trial/commands"
nice -n 12 python tools/gain/isolate.py "$HL" "$ACT" "$trial/images" \
  "$trial/commands" "$trial/physics337.json"
```

Use an isolated second Python environment with `mujoco==4.2.0` to rerun the final diagnostic and save `physics420.json`. [isolate.py](isolate.py) holds previously measured commands fixed to distinguish physics sensitivity from controller arithmetic. No application module imports that diagnostic.

For the full paired test, use the same external checkouts for local asset delivery. With `NETWORK=1` instead, the browser tests the public downloads. This loop runs one browser worker at a time. The comparison loads the reference verdicts only after the simulations have finished.

```sh
GAIN_ROOT="$HL" ACT_ROOT="$ACT" nice -n 12 node tools/gain/browser.mjs \
  push:final:1-100 push:seed:1-100 jepa:final:1-100 jepa:seed:1-100 \
  pen:final:1-100 pen:seed:1-100 cube:final:1-100 cube:seed:1-100 \
  airpods:final:1-100 airpods:seed:1-100 > "$trial/runs.jsonl"
python tools/gain/report.py "$HL" "$ACT" "$trial" "$trial/runs.jsonl"
```
