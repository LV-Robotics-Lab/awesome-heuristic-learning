# G1 at a two-basin sink

The [dishwashing program](https://github.com/Frank-ZY-Dou/Dynamics-Modeling/tree/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing) by Zhiyang Dou supplies 19 fitted parameter sets. Try `#g1-dishes` in the G1 menu. Select a motor, orbit the camera, pause and step through one torque update. **Results** compares measurements from the current run with the author's figures and a local native run.

**The cross-platform result differs.** MuJoCo 3.3.1 advanced all 22,008 steps in each build. At the first dish the unsupported pinch starts at tick 771 and separation starts at 864 in all three records. At dish 15 the corresponding separation ticks are 14,301, 14,309 and 14,311. The final positions, subsequent contacts and surface estimates answer different questions.

| Observation | [Author](https://github.com/Frank-ZY-Dou/Dynamics-Modeling/blob/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing/results/release.csv) | [Native](native.json) | [Chrome](browser.json) |
|---|---:|---:|---:|
| Dishes with an unsupported pinch and release | 19 | 19 | 16 |
| Released dishes with any later robot or sponge contact | 0 | 2 | 6 |
| Released dishes with visible pre-rinse residue | 0 | 3 | 2 |
| Centres inside the rear bin at the last step | 19 | 18 | 14 |

The [per-dish comparison](compare.csv) leaves missing event fields blank. In this Chrome run, numbers 17–19 never reached the unsupported pinch criterion. They have **no release-time residue measurement**. Dishes 15 and 16 left the grasp, made further contact and ended outside the rear bin. In the native run only number 15 ended outside. A final bin count alone cannot establish the author's full acceptance test.

## How the demonstration works

The worker verifies the [public code and data](../../docs/lab/dishes/sources.json) and loads the G1 XML and meshes from [mjlab 1.6.0](https://pypi.org/project/mjlab/1.6.0/) in the browser. A connection to GitHub raw or jsDelivr, and to the PyPI file service, is needed. No archive of author videos, controller code, joint targets or torque streams is used as a substitute for execution. The [MIT-licensed Wuji Hand 2.2 assets](https://github.com/wuji-technology/wuji-description/tree/ffeb47f18545e135abba4386ff745c940cb8ce28/hand2/hand2_2/body) retain the [Wuji notice](../../docs/lab/dishes/Wuji-LICENSE.txt) and their 56 file hashes. The program checks those files again while building the station.

- [The planner](https://github.com/Frank-ZY-Dou/Dynamics-Modeling/blob/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing/src/full_drive.py#L88) solves the two wrist paths with SciPy, interpolates joint and finger targets and prepares velocities, accelerations and feedforward terms. Beat annotations and fixed stack spacing select timing and nominal centres. No camera input or replanning from measured dish positions is used.
- [The controller](https://github.com/Frank-ZY-Dou/Dynamics-Modeling/blob/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing/src/full_station.py#L110) reads joint positions, velocities, bias and mass-matrix products. During the scrub interval it maps the load error and wrist velocity through a Jacobian to seven right-arm torques. It clips all 69 torques, integrates at 1,800 Hz, then updates the filtered load for the next tick. The measured full runs took the load branch 5,510 times and the braking branch 4,572 times.
- The G1 base is fixed. Each hand contributes 20 drives. Twenty-six plates and a sponge have 27 unconstrained free joints. Seven plates remain in reserve. A passive pick on the left thumb is part of the original geometry. The renderer uses compiled meshes and body transforms. Colours, contact dots, lighting, camera and dish rim highlights are display choices. The dots show up to 60 load-bearing contacts above 0.006 N. Release uses the full contact set, including zero load.
- [The bridge](../../docs/lab/dishes/bridge.js) has a live MuJoCo state and a second state for IK and drawing. It sends an initial state once. Each following physical step accepts motor commands only. The worker checks simulation warnings and uncommanded forces. [The Python observer](../../docs/lab/dishes/controller.py) inserts cooperative stops after expressions and captures branch outcomes without evaluating them twice. Instead of retaining the author's large logging arrays and file writes, it hashes each state and command. The **Original** tab shows the fetched bytes as source text. Opening the planner list shows actual caller lines and call counts for the current segment.
- Play batches simulation ticks. Step stops at the next executed expression or plan boundary. Only `mj_step2` advances physical time. Moving the slider ahead executes every intervening tick. Moving back selects the nearest retained sample in the bounded display history. Run to end submits larger batches of the same loop. A full run may take several minutes. The native and author reference tables never drive the model.
- [The contact ledger](../../docs/lab/dishes/metrics.py) measures opposing thumb and finger loads above 0.10 N, a lift above 3 mm and other support below 10⁻⁶ N. Separation is the first tick of ten consecutive ticks without geometric contact with either hand, either arm or the sponge. Indices start at zero. The [rear-bin rule](https://github.com/Frank-ZY-Dou/Dynamics-Modeling/blob/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing/src/full_report.py#L88) uses the final centre in metres, `x ∈ [0.139, 0.597]`, `y ∈ [0.182, 0.451]` and `z ∈ [0.525, 0.850)`.
- The program's original `full_clean.pad_hit`, `application` and `texture` evaluate upper-face contact, slip, pressure dose and the 141 × 141 film. A cell is visible at a residual of 0.5 or more on an 8-bit scale. The contact sponge is a free rigid object with 84 compliant patches. Separate water, deformable foam, camera fitting, reference-video scores, short-gap clearance and stress-pattern audits are outside this browser check. Film is an estimate and does not affect control.

## Three interventions

Keep the same initial state and limit execution to 1,201 steps including the lead-in. See [all five measured quantities](controls.csv). The arms still have active motor control. Parking changes reference targets. The raised condition changes the initial right-arm motion and holds the sponge away.

| Link | Reference change | Native peak rise | Chrome peak rise | Chrome sliding contacts |
|---|---|---:|---:|---:|
| `?wash=left#g1-dishes` | Park left | 1.35 mm | 1.35 mm | 19,394 |
| `?wash=right#g1-dishes` | Park right | 20.19 mm | 16.56 mm | 5,353 |
| `?wash=raised#g1-dishes` | Raise sponge | 85.61 mm | 85.61 mm | 0 |

## Verification

The [author's independent check](https://github.com/Frank-ZY-Dou/Dynamics-Modeling/blob/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing/src/independent.py) re-applies motor commands and independently reruns planning and feedback within one build. The published [summary](https://github.com/Frank-ZY-Dou/Dynamics-Modeling/blob/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing/results/independent.json) reports 22,008 identical control steps in that check. This comparison uses the author's published event summaries. The original full torque tensor was unavailable for independent cross-checking.

The native check ran the unmodified record and replay programs with Python 3.11.18, NumPy 2.2.5, SciPy 1.15.3 and MuJoCo 3.3.1 on arm64. Re-applying those local torques gave zero position and velocity error. The [instrumented native run](trace.json) independently produced identical SHA-256 values over the complete little-endian float64 arrays of positions, velocities and torques. Online pinch, release, later touch, visible cell and bin measurements matched the native replay measurements. The three short interventions matched the five original metrics on the same machine.

Chrome used the same upstream Python programs, Pyodide Python 3.14.2, NumPy 2.4.6, SciPy 1.18.0 and a separate MuJoCo 3.3.1 WebAssembly build. The [matched tick measurements](checkpoints.csv) report maxima across all 69 joint angles, all 69 commands and the 19 served plate centres. The initial poses already differ slightly after the two IK solves. Later deltas include the accumulated closed-loop state difference. They do not isolate a single cause.

### Repeat locally

Use a fresh folder for downloads and measurements. Run from the repository root. Verify the hashes, review the downloaded Python with its pinned dependencies, then run the following commands. Native dependencies use Python 3.11. Node checks require Playwright and Chrome. `PLAYWRIGHT` may point to an installed Playwright package.

```sh
work=$(mktemp -d)
nice -n 12 python3 tools/dishes/obtain.py "$work/input"
python3.11 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install mujoco==3.3.1 numpy==2.2.5 scipy==1.15.3
export G1_XML="$work/input/g1/g1.xml" WUJI_DIR="$work/input/wuji"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
src="$work/input/task"
mkdir -p "$work/results"
nice -n 12 "$py" -B tools/dishes/native.py "$src" "$work/run" --controls \
    --output "$work/results/native.json" --reference "$work/native-web.json"
nice -n 12 "$py" -B tools/dishes/trace.py "$src" "$work/results/native.json" "$work/results/trace.json"
```

Serve `docs` on loopback, for example with `python3 -m http.server 4358 --bind 127.0.0.1 --directory docs` in a second terminal. Then run one test at a time.

```sh
origin=http://127.0.0.1:4358/
nice -n 12 node tools/dishes/browser.mjs "$origin" "$work/results"
nice -n 12 "$py" -B tools/dishes/compare.py "$src" "$work/run" "$work/results" "$work/results"
nice -n 12 node tools/dishes/ui.mjs "$origin" en short
nice -n 12 node tools/dishes/ui.mjs "$origin" zh full
```

`browser.mjs` runs the production worker without request interception and writes a local checkpoint file for numeric comparison. `ui.mjs` tests real page controls, including source inspection, resizing to 390 CSS pixels, review, interventions and the shared G1 menu. Its full mode checks the final torque digest against the checked-in browser result. Different browser and math builds can change the result.

### Rebuild the verified engine

Follow the [MuJoCo build instructions](../mj330/README.md) for Emscripten 4.0.23 and its dependency checkouts. Replace only the `mj` checkout with [MuJoCo 3.3.1](https://github.com/google-deepmind/mujoco/tree/a209134315dda126a714529bfa80f7478902644d). [build.py](build.py) uses the shared viewer adapter plus [extra.c](extra.c) and keeps its output in a separate directory. [Notices](../../docs/lab/dishes/mj331) accompany the binary. This software includes Qhull from C.B. Barber and The Geometry Center. MarchingCubeCpp uses its public-domain option.

```sh
nice -n 12 python3 -IB tools/dishes/build.py "$EMSDK/upstream/emscripten" /tmp/mj-sources
nice -n 12 python3 -B tools/dishes/pack.py "$src" /path/to/wuji-description
```

The default commands check existing artifacts. To regenerate the engine or MIT hand archive, use `--write` after reviewing the pinned inputs. Use a clean checkout of Wuji at `ffeb47f18545e135abba4386ff745c940cb8ce28`.
