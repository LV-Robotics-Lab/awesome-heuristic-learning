# G1 motion tracking

[Run the three squats](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#code-general-tracking) · [Inspect the extra disturbance](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?cgtTest=side&cgtFrame=126#code-general-tracking) · [Source](https://github.com/wangjingbo1219/Code-General-Tracking/tree/5fdd59a48c83a88990546993fa0f2bfb24b299e2) · [Measurements](verified.json)

The [authors’ example](https://github.com/wangjingbo1219/Code-General-Tracking/blob/5fdd59a48c83a88990546993fa0f2bfb24b299e2/scripts/example.py) asks a G1 to bend its knees and raise its arms three times. The simulated body carries an extra 2 kg in its torso. The controller predicts contacts with one model and the world applies a different contact law. Both use the project's C dynamics. The paper's 194 motion windows and SONIC comparison use a separate MuJoCo evaluation.

## What runs

Every 20 ms the controller sees 29 joint angles and velocities, orientation, angular velocity, its previous command and 46 reference poses spanning 0.9 s. It has to estimate the actual pelvis position and speed. It compares two candidate plans in a 20-step horizon, shortens an update if its cost increased, then sends the first set of targets. The world advances ten 2 ms steps. Playback speed depends on the device.

The browser fetches [pinned files](../../docs/lab/code-general-tracking/pins.js) from the authors, verifies the bytes and compiles `g1body.c` in a worker with [wasm-clang](../../docs/lab/vendor/wasm-clang/NOTICE.md). Pyodide runs the Python with NumPy and SciPy. The [runtime](../../docs/lab/code-general-tracking/runtime.js) replaces the OS shared-library loader and [translates memory addresses](../../docs/lab/code-general-tracking/ffi.js) between the Python and C heaps. The tracker source, body parameters and compiled model stay outside this distribution. The 3D view uses the G1 meshes from the [BONES viewer](../../docs/lab/boneseed/G1-LICENSE.txt) and the world pose.

**By line** pauses at selected operations. The [adapter](../../docs/lab/code-general-tracking/trace.py.txt) executes the setup and loop body from the syntax tree of the example. It captures calls using Python's profile hook and the C bindings. Repeated paths between stops carry counts. The view distinguishes the pose before a command, predicted plans and the next world state. The prediction never moves the displayed robot. **Compare plans** opens a step where the full update costs more in the original run.

## Reproduction

Use a C compiler available as `gcc`, CPython with NumPy and SciPy, Node with Playwright and a local Chrome installation. Serve from the repository root with `node tools/preview.mjs 4325`. The default runtime fetches the pinned upstream sources over HTTPS. For local offline testing of those seven files, the loader also accepts a private copy of each under `docs/media/sources/g1-tracker/` using its basename. The same digests apply. Pyodide and its packages must still be available.

```sh
git clone https://github.com/wangjingbo1219/Code-General-Tracking.git /tmp/g1-source
git -C /tmp/g1-source checkout --detach 5fdd59a48c83a88990546993fa0f2bfb24b299e2
python3 tools/code-general-tracking/native.py /tmp/g1-source /tmp/g1-results
node tools/code-general-tracking/verify.cjs /tmp/g1-results http://127.0.0.1:4325/
node tools/code-general-tracking/ui.cjs
```

The native check builds two isolated copies. One uses the author's flags and one disables fast math and floating-point contraction. The browser check runs the original script in full and compares its states and commands against the instrumented loop. Add `--write` to the verification command to save the measured summary. To rebuild the toolchain files, supply the source checkout and the [wasm-clang checkout](https://github.com/binji/wasm-clang/tree/648c4a89997a351eef75cdaec3ef5b89d4937dec) as the two arguments of `build.py`.

## Measurements

Over 400 steps the browser preserved all 36 position components, 35 velocity components and 29 commands at every step when tracing was enabled. The extra test adds 0.15 m/s of lateral velocity to the pelvis once at 2.50 s, before observation. It uses the same controller. Errors below are the maximum absolute difference from reference across the three pelvis coordinates.

| Run | Chrome peak | Chrome end | Native peak | Strict native peak |
| --- | ---: | ---: | ---: | ---: |
| Author example | 1.061 mm | 0.189 mm | 1.338 mm | 1.061 mm |
| Extra lateral velocity | 27.866 mm | 1.752 mm | 27.869 mm | 27.867 mm |

The initial lowest contact point sits on a numerical boundary. Its height in metres is about −5.38 × 10⁻¹⁷ in the browser and strict native build, and +5.72 × 10⁻¹⁷ in the default native build. On the example the largest absolute command difference from native was 0.09648 rad at step 8, falling to 0.00000569 rad against the strict build. After the disturbance even the strict comparison differed by as much as 0.08298 rad at step 193. Similar pelvis errors can coexist with different joint trajectories. This single extra trial establishes no recovery rate.
