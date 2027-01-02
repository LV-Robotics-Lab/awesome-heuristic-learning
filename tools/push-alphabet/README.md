# Push Alphabet

[Spell HI](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?paWord=HI&paSeed=0#push-alphabet) · [Inspect the first plan](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?paWord=HI&paSeed=0&paCue=first#push-alphabet) · [See the seven-letter layout](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?paWord=AUTOLAB&paSeed=7&paBudget=1500#push-alphabet) · [Source release](https://github.com/ehehee/push-alphabet/tree/1a807faed517dec58a3d09b6308d8002dcadc18e) · [Browser checks](verified.json)

Type one to seven letters and press **Spell**. The row must fit within 660 mm. The seed sets the initial positions and angles. Keep it fixed to compare two runs. **First plan** stops when the planner has chosen a reachable pushing point. The orange rings show the approach points it considers. Select **By line** for individual Python stops or click a statement to inspect its source. The two pushers operate across the table, so the left pusher appears on your right.

The default budget is 8,000 planning steps. The 1,500-step option limits the time spent on difficult layouts. A seven-letter word can take several minutes. A fresh run recomputes the layout, plans and contacts in the browser. No saved solution or video drives the scene.

## What the preview measures

The [author’s CPU preview](https://github.com/ehehee/push-alphabet/blob/1a807faed517dec58a3d09b6308d8002dcadc18e/push_alphabet/preview.py) represents each closed gripper as a moving box. The controller reads simulated block and tip poses, assigns the row between the two arms and tests contact candidates on separate MuJoCo states. It can revise a push after it sees the resulting motion. Candidate simulations never move the displayed blocks.

The [physical scene](https://github.com/ehehee/push-alphabet/blob/1a807faed517dec58a3d09b6308d8002dcadc18e/push_alphabet/twin_world.py) advances 17 times at 2 ms for every streamed frame. The viewer uses the resulting 3D positions and quaternions. The error readout gives distance to the target centre in millimetres. Hover over a letter for signed axis errors and speed. After 25 settling frames, both axis errors must be within ±10 mm and linear speed must be at most 20 mm/s. Each block has to pass. Orientation error and overlap are separate diagnostics.

This preview uses reach maps and omits arm dynamics, inverse kinematics and robot link collisions. The [authors report](https://github.com/ehehee/push-alphabet/blob/1a807faed517dec58a3d09b6308d8002dcadc18e/README.md#results) that the CPU check and full RoboSimStudio task disagreed on two of four multi-letter comparisons. These scores apply only to the CPU preview.

The [recorded agent experiments](https://github.com/ehehee/push-alphabet/blob/1a807faed517dec58a3d09b6308d8002dcadc18e/examples/agent_iteration/README.md) explain changes to the single-letter row direction and when an idle arm should help. Both include matching before and after tests. Neither change produced a measurable gain.

## Implementation and comparison

* [pack.py](pack.py) copies the original planner, preview, sampling code, workflow, calibrated reach maps, collision meshes and DejaVu outlines into a compressed [source archive](../../docs/lab/push-alphabet/source.bin). Its 128 files include the upstream license. [Notices](../../docs/lab/push-alphabet/NOTICE.txt) cover provenance and modifications.
* [bridge.py](../../docs/lab/push-alphabet/bridge.py) imports the selected layout functions from the original records module without registering the full robot cell. The upstream preview supplies its own tool context. A serial executor preserves call order and speculative planning on the frozen state. Both comparison runs use this executor and one rollout worker.
* [mujoco.py](../../docs/lab/push-alphabet/mujoco.py) and [engine.js](../../docs/lab/push-alphabet/engine.js) dispatch the Python MuJoCo operations to the gallery’s 3.15.0 WebAssembly build. Distinct planner states retain distinct MuJoCo data and solver histories. The browser uses Pyodide 314.0.8, NumPy 2.4.6 and Shapely 2.1.2. The [Shapely wheel](https://cdn.jsdelivr.net/pyodide/v314.0.8/full/shapely-2.1.2-cp314-cp314-pyemscripten_2026_0_wasm32.whl) is fetched on demand and checked against its SHA-256 digest.
* [probes.py](../../docs/lab/push-alphabet/probes.py) adds observation calls to selected source statements in memory. Each stop retains the Python stack and the current scene. Repeated calls on a path are counted between stops. Each MuJoCo substep counts once. The original tab reads untouched files. With JavaScript Promise Integration, the Python worker suspends after a small lookahead when the viewer pauses. Other browsers may compute ahead.
* [verify.mjs](verify.mjs) compares browser decisions with [native CPython](native.py) running the release checkout without the browser trace hooks. At each native movement endpoint it compares all positions, orientations, linear speeds and fingertip positions at the same physics step. It compares the complete result dictionaries apart from wall time. The final two trials deliberately stop after a single planning step to test failure reporting.

HI at seed 0 finished in 138 planning steps in both local runtimes. The final centre errors were 6.7 and 6.8 mm. The author’s [saved CPU run](https://github.com/ehehee/push-alphabet/blob/1a807faed517dec58a3d09b6308d8002dcadc18e/results/preview_runs.json) also placed both letters and took 255 steps. The shared serial schedule and platform differ from that capture. The browser comparison measures agreement with the native run under the same settings.

Both runtimes returned the same result fields on all eight runs, including the two deliberate timeouts. All 2,002 sampled endpoints matched within the absolute check of 1e-7. The report also logs the first difference over 1e-8 for diagnosis. AUTOLAB at seed 7 crossed that threshold at 27.268 s and reached a maximum difference of 2.011e-8. Both runs placed all seven letters in 1,074 steps.

## Reproduce

Use Python 3.12, Node.js, Playwright Core and Chrome. Serve `docs` over HTTP on localhost. Set `BASE` if using another origin or a project subpath. The comparison uses the upstream checkout for native execution and the served archive for the browser.

```sh
git clone https://github.com/ehehee/push-alphabet.git /tmp/push-alphabet
git -C /tmp/push-alphabet checkout 1a807faed517dec58a3d09b6308d8002dcadc18e
python3.12 -m venv /tmp/pa-env
export PYTHON=/tmp/pa-env/bin/python
"$PYTHON" -m pip install mujoco==3.15.0 numpy==2.2.6 shapely==2.1.2
"$PYTHON" tools/push-alphabet/pack.py /tmp/push-alphabet
python3 -m http.server 4325 --directory docs
```

In another terminal with the same `PYTHON` environment variable, run the following commands sequentially.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export BASE=http://127.0.0.1:4325/
nice -n 12 node tools/push-alphabet/verify.mjs /tmp/push-alphabet /tmp/push-verified.json
nice -n 12 node tools/push-alphabet/ui.mjs
```

The UI test checks the line for the chosen contact, its call path and explanation, the final score, a new word, an oversized row, reset, English and Chinese, and widths from 320 to 1,370 pixels.
