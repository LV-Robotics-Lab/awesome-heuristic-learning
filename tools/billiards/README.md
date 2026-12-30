# Robot billiards

[CharlieDreemur’s release](https://github.com/CharlieDreemur/robot-billiards/tree/4f9029bc8cb26961badef278b7043b048379390b) includes a 4,494-byte, five-line [shot policy](https://github.com/CharlieDreemur/robot-billiards/blob/4f9029bc8cb26961badef278b7043b048379390b/solution.py). The count excludes OpenCV, NumPy, arm planning, the torque controller, robot assets and the simulator. The author’s [600 trial records](https://github.com/CharlieDreemur/robot-billiards/blob/80e161f1d43ba98a819a179b86bdaf2e2de72d35/five_trials.csv) provide the comparison.

Open [Full](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?group=full&seed=918240612#billiards) or [Dense](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?group=dense&seed=918240612#billiards) in the gallery. Both use seed 918240612. The layout selector also lists eight Chrome verdicts differing from the published CSV, plus one differing from local native Python. Selecting a shortcut passes only group and seed to the worker. The two shots reproduce the pair identified in the author’s README. The scripted video opening is outside the benchmark.

| Shot | First tip contact | First ball contacts in Chrome | Result |
| --- | ---: | --- | --- |
| Full | 3.8820 s | White to red at 4.2265 s | Only red sunk |
| Dense | 3.9095 s | White to yellow 2 at 4.0340 s, yellow 2 to red at 4.2150 s | Only red sunk |

Yellow 2 corresponds to simulator geometry `orb3`. In both shots the red ball rebounds off a cushion. **To strike** stops at measured contact. **Run to end** executes every remaining step, retaining key events. A selected event or visited line restores its measured frame. **Next visit** advances through retained stops. At the live position **Step** advances a policy or planner expression, then one 0.5 ms tick at a time. Hover or focus the torque bars to inspect commands, angles and speeds for all seven joints.

## What runs

1. A worker fetches five original files at the pinned revision and verifies their SHA-256 digests before execution. The release supplies no repository-wide license. The browser reads those files on demand. **Original** displays their received text, with byte spans for the expressions on line five. A local checkout can supply the same files to the isolated test server.
2. The simulator regenerates the layout with the original `layout`. The policy receives one 1000 × 500 RGB image, rendered in advance by the release’s native MuJoCo `robot.draw` with camera `top`. The initial images are stored losslessly as compressed RGB differences with individual frame digests. The archive contains no coordinates, labels, actions or trajectories. **Raw RGB** shows the input. **Auto** adds centroids and up to 20 candidate velocity arrows for the active family.
3. The original Python computes connected regions, subpixel centers, candidate scores, one preferred velocity and a feasible arm path. Image coordinates have positive y downward. The JS display uses MuJoCo world coordinates with z upward. Once the shot is chosen, the robot gets joint feedback, with no second policy call. The cue is rigidly attached to the hand.
4. Pyodide executes the release’s Python routines. A limited binding maps the required MuJoCo API to the gallery’s official MuJoCo 4.2.0 WASM build. The Panda, cue, cloth, rails, pockets and balls share one contact simulation. Each shot takes 18,800 physics steps over 9.4 s. A separate kinematics data object supplies display poses, so changing the camera cannot affect dynamics. With WebGL 2 the display uses the Panda’s meshes. Without WebGL a projected schematic follows the same poses.
5. In-memory Python AST probes suspend after the evaluated expressions and return the same objects to their callers. The display abbreviates the computations. Python monitoring records the selected call paths, including the wrapper `episode`, and the binding counts engine calls. Counts aggregate within a stop. `R[n]` indicates recursion depth. Controller blocks stop early for new contact pairs or newly detected drops. Full success requires a cue-tip strike on white, pre-impact horizontal speed below 0.0001 m/s, no forbidden contacts and only red below the table at the end.

## Independent measurements

| Layout | Released | Native Python | Chrome |
| --- | ---: | ---: | ---: |
| Center | 198/200 | 198/200 | 198/200 |
| Full | 198/200 | 199/200 | 199/200 |
| Dense | 197/200 | 195/200 | 196/200 |
| Total | 593/600 | 592/600 | 593/600 |

All three groups use seeds 918240600–918240799. Center and Dense constrain the white-ball start. Full allows starts across the cloth. Center and Full have two yellow balls, Dense five.

- [Native measurements](native.json) use the unmodified Python functions and the full original model. Nine verdicts differ from the released CSV. The largest absolute velocity component difference is 0.000228 m/s. The CSV does not provide the author’s exact image bytes. Sensor rendering, runtime and contact numerics can all vary, so the comparison cannot isolate a single cause.
- [Browser measurements](browser.json) use exactly the same RGB bytes as the native comparison. Across 11,280,000 torque steps, 599 of 600 verdicts agree with native Python. The browser agrees with 592 of 600 released verdicts. The largest absolute velocity component difference from native Python is 6.66e-16 m/s. The native and browser verdicts differ on dense-918240672.
- For 18 layouts, the native and browser comparisons include 1,880 samples each, at ticks 1, 11, …, 18,791. The set includes every miss from the release or the native run, plus seeds 918240600 and 918240612 in each group. The largest measured arm joint difference is 2.06e-14 rad. Peak ball-center separation is 96.66 mm and ball orientations can differ by 3.141 rad. 16 of 18 contact sequences agree in pair order and 7 also agree in their recorded times.
- In the featured pair both implementations agree on the initial tip and ball-to-ball contact times. Full has two later rail times differing by 0.5 and 28.5 ms. Dense has identical recorded contact times. Ball trajectories still diverge after impact. The largest sampled center separations over the whole shots are 83.1 mm for Full and 75.9 mm for Dense.

The local native environment used CPython 3.12.15, MuJoCo 4.2.0, NumPy 2.6.0, SciPy 1.18.1 and OpenCV 5.1.0. The release recommends Python 3.13. Chrome used Pyodide Python 3.14.2, MuJoCo 4.2.0, NumPy 2.4.6, SciPy 1.18.0 and OpenCV 4.11.0. Contact-sensitive outcomes can vary by build.

## Reproduction

Use an independent source checkout, the Python dependencies in the release’s `env/requirements.txt`, Node.js, `playwright-core` and Chrome. The browser comparison reads `native.json` in the test harness, outside the application worker. The public page loads no result files. Run from this repository’s root.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
SRC=/path/to/robot-billiards
T=tools/billiards
python "$T/model_check.py" "$SRC"
python "$T/native.py" "$SRC" full-918240612 dense-918240612
node "$T/verify.mjs" full-918240612 dense-918240612
BILLIARDS_RENDER=1 node "$T/browser.mjs"
```

For local tests, set `BILLIARDS_SOURCE="$SRC"` to serve the five pinned files on loopback. This still verifies every source digest. The rest of the runtime and meshes are shared with other gallery cases. The UI check includes both languages, responsive layouts, the two target shots, a failed layout, source text, real calls, manual ticks, pause, re-entry, history and both jumps. Omit `BILLIARDS_RENDER` for the schematic fallback. Set `BILLIARDS_ALL_PRESETS=1` to rerun all nine disagreement cases through the visible layout selector and compare each new verdict with the measured run.

To repeat all 600 measurements, fetch the linked CSV separately. Its SHA-256 is `cb40d91ccbbdcec825f682040dec10e3f29843ce703c487b7b3ede490929a278`. The following commands replace the two measurement files. Keep intermediate trajectory samples outside the repository.

```sh
export BILLIARDS_SNAPSHOTS="$(mktemp -d)"
python "$T/native.py" "$SRC" --published /path/to/five_trials.csv --output "$T/native.json"
python "$T/native.py" "$SRC" \
  center-918240600 center-918240604 center-918240612 center-918240722 center-918240733 \
  full-918240600 full-918240612 full-918240617 full-918240696 \
  dense-918240600 dense-918240604 dense-918240612 dense-918240658 dense-918240663 \
  dense-918240672 dense-918240733 dense-918240760 dense-918240774 \
  --snapshots "$BILLIARDS_SNAPSHOTS"
node "$T/verify.mjs" --write
python "$T/report.py"
```

To regenerate RGB inputs separately, use `python tools/billiards/sensors.py "$SRC" --dest /path/to/new-frames` with native OpenGL. Minor rasterization differences can change a digest. For a deliberate rebuild replace the two RGB files, run `python tools/billiards/pin.py "$SRC"` to regenerate the Apache dynamics subset and checksums, then regenerate both measurement files.

## Model credits

The [Google DeepMind Menagerie Panda](https://github.com/google-deepmind/mujoco_menagerie/tree/0b8773ab17a2472e819ac366cd9f73d4df352435/franka_emika_panda) is Apache-2.0. The [dynamics subset](../../docs/lab/billiards/panda/NOTICE.txt) retains the original twelve collision files and geom order. Inert placeholders stand in for display-only mesh geoms. The [display pack](../../docs/lab/throw/PANDA-NOTICE.txt) uses the gallery’s existing conversion. The native model check compares the full and compact versions on the featured pair. The 1,880 samples of generalized position per shot agree exactly between the two native models.
