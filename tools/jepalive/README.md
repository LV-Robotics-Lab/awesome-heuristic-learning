# PiPER tabletop verification

The [INTACT arm assignment comparison](arms/) has its own four policies, archived first images, and 384 paired starts. The tests below cover the original four tasks.

[Trinkle](https://github.com/CoreSheep/trinkle/tree/24434c9422efdefc18ead442fdd9e61434a1cbd8) supplies the visual recovery trigger and the [standard and shifted starts](https://github.com/CoreSheep/trinkle/blob/24434c9422efdefc18ead442fdd9e61434a1cbd8/validation/holdout.jsonl). Its tabletop tasks use the [INTACT motion planner](https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/4a611fdd5a1fe1f1a2d8d29bc0f31a300db659f5/policy.py). The browser runs both in Python, observes an independent 320 × 240 RGB camera and steps the two PiPER arms in MuJoCo 3.4.0. No task loads recorded arm motions, scores or images.

## What to inspect

- In **Restore J**, Vision waits for a displacement of at least 25 mm and five consistent images spanning 400 ms. Timed observes at 2.70, 8.90, 17.90 and 26.00 s. Both use the observed J to plan a reach. The external force in each of the four disturbances is recomputed each millisecond using live position and velocity. The only recorded input is the external target in [tracking.csv](https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/4a611fdd5a1fe1f1a2d8d29bc0f31a300db659f5/tracking.csv).
- **Letters**, **Cube** and **Markers** each take one initial photograph. The rest of the control sequence runs without further images. The scene and collisions evolve throughout.
- **Step line** advances a measured operation. Python stops at a camera request, image calculation, detector decision, inverse kinematics, motion entry or motor request. The environment then clips the command, advances 20 one-millisecond substeps and checks the resulting state. The worker sends a new pose only after physics advances. Camera updates happen only when Python requests a frame. Select the inset to enlarge the last image, with its capture time. Orbiting the viewer has no effect on that camera.
- **Calls** follows actual invocations in the latest control cycle. The compact operation names in Live trace describe the execution points. **Original** shows both complete Python files for Vision and the unmodified INTACT source for the other selections. The [Trinkle sizes](https://github.com/CoreSheep/trinkle/blob/24434c9422efdefc18ead442fdd9e61434a1cbd8/validation/policy-sizes.json) refer to one task at a time. The shared INTACT file is 4,430 bytes. The controller never receives object transforms, force targets, scores or success flags.

## Verified scope

[All 15 comparisons](verification.json) include the first standard and first shifted start of each task from Trinkle and seed 40100 from the [INTACT results](https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/0df5431e7e44b763e40d9a66d12c296a73e6da48/results/trials.csv). These are 12 published task and controller combinations. Running both tracking policies at each start adds three pairings with no published label. They have a null published value in the table.

The browser and native Python agreed on all 15 verdicts and durations. All 12 published labels matched. These are selected starts covering four tasks. They do not estimate a success rate.

| Check | Matching runs |
| --- | ---: |
| Full Python line-visit sequence | 14/15 |
| All observation timestamps | 14/15 |
| Rounded final task measurements | 10/15 |
| Every command after clipping, bit for bit | 1/15 |

The simulator uses the original model dimensions, calibration, colors, projection and meshes. A worker renders the sensor with WebGL 2 and up to four antialiasing samples. Its lighting approximates the native fixed-function renderer and omits shadows. Edge pixels and NumPy rounding can change both grasps and subsequent camera decisions. The shifted Vision trial at seed 2060916916 triggered the third and fourth recoveries at 18.16 and 26.24 s in Chrome, compared with 18.06 and 25.54 s natively. Both passed all four gates. The initial blue mask at the first standard start contained 181 pixels in Chrome and 180 in native MuJoCo. Those runs agreed on all four trigger times and rounded errors. A separate Three.js camera shows the experiment with the camera mount hidden so it does not block the visitor’s view.

The [browser test](browser.mjs) also checked 74,496 individual suspensions across 17,994 control intervals, including the highlighted operation, call paths, camera timestamp, pose, substep count, delayed verdict, mid-program reset and stepping after fast advance. The [native check](reference.py) supplied identical fresh observations to the original and suspended Python controllers. All 17,191 policy actions before clipping matched exactly, and the original and suspended versions visited the same Python lines on each native trial. The line digest stores little-endian signed 16-bit line numbers, positive for policy.py and negative for tracking.py. The timestamp digest uses little-endian unsigned 16-bit centiseconds. The command digest uses little-endian doubles in actuator order, including final holds. These digests are diagnostics only.

## Repeat the tests

Use Python 3.12, MuJoCo 3.4.0, NumPy 2.6.0 and SciPy 1.18.1 for the native check. A working OpenGL context is required. The browser check uses Chrome, Playwright and the site’s Pyodide runtime with NumPy 2.4.6. Use clean checkouts in temporary directories. The INTACT revision below includes the results CSV. Its planner, evaluator, environment, scene builder, PiPER archive and force file match the pinned planner revision.

```sh
git clone https://github.com/ZhiyaoWen999/intact-zero-5kb.git /tmp/intact
git -C /tmp/intact checkout 0df5431e7e44b763e40d9a66d12c296a73e6da48
git clone https://github.com/CoreSheep/trinkle.git /tmp/trinkle
git -C /tmp/trinkle checkout 24434c9422efdefc18ead442fdd9e61434a1cbd8
(cd /tmp/intact && python -m zipfile -e piper.zip . && python build.py jepa tracking cube marker)
python tools/jepalive/reference.py /tmp/intact /tmp/trinkle > /tmp/native.jsonl
```

Serve the repository’s docs directory over HTTP on port 4293 in a separate terminal. To use a local cache, serve the upstream policy.py and tracking.csv as media/sources/intact-policy.py and media/sources/intact-tracking.csv on localhost. Otherwise the worker requests the exact pinned files from GitHub or jsDelivr. All paths require the same byte lengths and SHA-256 digests. Keep the cache outside source control.

```sh
node tools/jepalive/browser.mjs http://127.0.0.1:4293/ /tmp/native.jsonl > /tmp/paired.jsonl
python tools/jepalive/summarize.py /tmp/paired.jsonl > /tmp/comparison.json
```

The summary checks the tested outcomes. Rendering differences across platforms may change a result. Inspect the paired records before drawing conclusions.

## Engine and scene builds

[build_engine.py](build_engine.py) uses WASI SDK 35, the pinned MuJoCo commit and its libccd dependency. Supply local source repositories containing those commits. The engine is single-threaded. The default build uses explicit fused multiply-add and the alternate build uses SIMD only after a runtime probe confirms single rounding. [pack.py](pack.py) verifies the four original XML digests and the PiPER archive, separates non-colliding display meshes into one shared file, and checks all collision frames, body inertias and actuator parameters against the original. It verifies bitwise equality of positions, velocities, visual transforms and camera transforms after 100 native substeps before saving. Regeneration on another toolchain can require updating the two manifest digests in engine.js after reviewing the output.

```sh
python tools/jepalive/build_engine.py /path/to/wasi-sdk /path/to/mujoco /path/to/libccd
python tools/jepalive/pack.py /tmp/intact
```

The [Trinkle MIT license](../../docs/lab/jepalive/LICENSE-Trinkle.txt) covers the copied tracking.py. The compiled PiPER meshes retain their [MIT notice](../../docs/lab/jepalive/LICENSE-PiPER.txt). The worker includes [MuJoCo](../../docs/lab/jepalive/LICENSE-MuJoCo.txt) and [libccd](../../docs/lab/jepalive/LICENSE-libccd.txt) notices. The INTACT planner and force data are fetched at runtime. No INTACT Python source or force table is included in this directory.
