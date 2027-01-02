# Kilobyte LIBERO · Shelve a book

[Run the 990 B policy](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kbLayout=15&kbPolicy=990&kbSet=matched#kilobyte-libero) · [Compare the 994 B policy](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kbLayout=15&kbPolicy=994&kbSet=matched#kilobyte-libero) · [Author’s experiment](https://github.com/619lyz/kilobyte-libero/tree/3174d98521c9d61bc97204ae9ce9a33129ebab68/bookfix) · [Measurements](verified.json) · [All outcomes](pairs.csv)

A Panda arm must place a black book in the back compartment of a desk caddy. Try layout 15 with both programs. Both books touch the caddy floor after release. The old policy leaves the book upright with its reference point **3.48 mm below** the lower scoring plane. The new policy leans the book by **21.1°**, lifting that point **2.00 mm above** the plane. The point turns green inside the scoring box. The physical contact test and LIBERO’s point test answer different questions.

The [author’s iteration notes](https://github.com/619lyz/kilobyte-libero/blob/3174d98521c9d61bc97204ae9ce9a33129ebab68/bookfix/README.md) explain the revised pixel calibration, new tilt during lift, and reduction of the release target from 178 to 96 mm. Simulation state was available during development. During execution, the controller sees a single noisy RGB image, a fixed English instruction, the current 20 Hz tick and seven noisy encoder readings. Only the evaluator reads the book origin and contacts.

## Scope and results

The browser implements **task 05** of the author’s modified LIBERO-10 benchmark. It runs 520 actions per episode in MuJoCo 2.3.7. The same 40 base states, indices 10–49, are tested with two different sets of destination placements and sensor seeds. The matched set was used during development. Fresh layouts test new placements and noise with the same objects and instruction.

| Policy | Layouts | Published | Native run | Browser run | Final floor contact in browser |
| --- | --- | ---: | ---: | ---: | ---: |
| 990 B | Matched | 35/40¹ | 35/40 | 35/40 | 35/40 |
| 990 B | Fresh | 33/40 | 33/40 | 33/40 | 34/40 |
| 994 B | Matched | 7/40 | 9/40 | 10/40 | 26/40 |

¹ The author ran the 1,000 B reference program on the matched set and verified that the compressed program gave the same actions on the saved observations. We ran the compressed 990 B program in closed loop on both sets.

- The score requires the book origin inside LIBERO’s volume and gripper opening strictly above 70 mm for **all ten final ticks**. Floor contact requires contact with the bottom slab and no contact with anything outside the caddy throughout the same window.
- The 990 B browser and native results agree on all 80 final outcomes and 41,596 of 41,600 point tests. Identical end scores can hide different contact trajectories. The old policy differs from the native result on index 45 and from the published result on indices 22, 36 and 39. All these outcomes remain selectable.
- Indices 18, 28, 40 and 43 show unusual first-step motion in the author’s [initialization checks](https://github.com/619lyz/kilobyte-libero/blob/3174d98521c9d61bc97204ae9ce9a33129ebab68/bookfix/results/onset.csv). All four count as misses. Native MuJoCo also emitted an instability warning at 0.548 s in three runs. These results concern simulation only.
- The interface uses the published noisy RGB frame for matched index 15. On that exact input both programs match the author’s per-step containment and release decisions throughout 1,040 ticks. Maximum absolute action errors are 0.002417 or less for the new policy and below 3 × 10⁻¹⁵ for the old one. The 990 B trajectory differs after contact.
- All other images were rendered once per initial layout in the native simulator. Browser Python applies the author’s sensor noise. Two extra browser runs of layout 15 with the local camera keep the images byte-identical across all 120 browser/native pairs. The local renderer differs from the published noisy image at 14,030 of 196,608 bytes for that layout.

## What runs in the browser

Pyodide compiles the original Latin-1 Python bytes. Open **D [ ]** to inspect the entire decompressed table and the current action and colour lookup. Click **RGB** for the original input with the selected mask and centroid. Drag the 3D view to inspect the shelf. Every tick recomputes the 7-vector command and all 25 alternating torque and physics updates. Object poses, contact flags and scores come from that live simulation. Saved trajectories and expected labels stay outside the demo.

The live trace groups repeated source statements within one action. CPython line events record table offsets and other local variables. CPython call events count calls at each selected site. Advance by line to see the pre-action pose during control and the updated pose after the physics group. The 0.5-second settling sequence precedes the first action. The orbit camera, materials, target box and marker are display aids. The scene uses the Panda surfaces shared with the [robosuite demos](../../docs/lab/rs-golf/NOTICE.md) and primitive geometry taken from the physical desk, caddy, book and mug. See [asset sources](../../docs/lab/kilobyte-libero/NOTICE.md).

## Reproduce the comparison

Use a local checkout of [619lyz/kilobyte-libero](https://github.com/619lyz/kilobyte-libero/tree/3174d98521c9d61bc97204ae9ce9a33129ebab68) at commit `3174d98521c9d61bc97204ae9ce9a33129ebab68`. Install its simulator environment including NumPy 1.26.4, robosuite 1.4.0 and MuJoCo 2.3.7. Supply [LIBERO](https://github.com/Lifelong-Robot-Learning/LIBERO/tree/8f1084e3132a39270c3a13ebe37270a43ece2a01) under `local/LIBERO` with its original task assets, BDDL and initialization files. Use an OpenGL backend that supports offscreen rendering. The recorded native run used Python 3.11 on macOS. On macOS the MuJoCo 2.3.7 loader may need the full system OpenGL framework path in its local CGL import.

Run these commands from the gallery repository root. Set `UP` to the pinned policy checkout, `OUT` to an empty output directory and `PY` to the simulation interpreter. Serve `docs` over HTTP on port 4377 in a separate terminal or supply `BASE_URL` ending with a slash. Install Playwright for Node and Chrome. The browser verifier blocks external HTTPS requests.

```sh
export PYTHONPATH="$UP:$UP/shift:$UP/sensor"
export NUMBA_DISABLE_JIT=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
T=tools/kilobyte-libero
nice -n 12 "$PY" "$T/native_runs.py" "$UP" "$OUT/native"
nice -n 12 node "$T/ui.cjs"
nice -n 12 node "$T/verify.cjs" "$OUT/browser"
nice -n 12 "$PY" "$T/compare.py" "$UP" "$OUT/native" "$OUT/browser"
```

The UI smoke test checks the default program, the recorded calls, by-line pose changes, the decoded byte table, the original source, the alternative policy and a fresh mobile layout. The native and browser batch scripts accept individual case names after their output path, such as `matched-15-990` or `fresh-17-990`. The comparison needs the full set. It checks image hashes before comparing actions and simulator values. The per-tick tolerance columns count steps where every component agrees to within 10⁻⁷. The two additional browser cases ending in `-native` use the locally rendered image. In the CSV, columns prefixed with `ui_` refer to the public demo. The native comparison columns use matched local camera inputs.

## Rebuild the runtime

Set `MJ` to [MuJoCo 2.3.7](https://github.com/google-deepmind/mujoco/tree/c9246e1f5006379d599e0bcddf159a8616d31441), `CCD` to [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) and `SDK` to an Emscripten installation containing `.emscripten` and `emscripten/emcc`. This build used Emscripten 4.0.23-git.

```sh
S=docs/lab/kilobyte-libero
nice -n 12 "$PY" "$T/build.py" "$UP" "$S"
nice -n 12 "$PY" "$T/compile.py" "$SDK" "$MJ" "$CCD" "$OUT/objects" "$S"
nice -n 12 "$PY" "$T/manifest.py" "$UP" "$CCD" "$MJ"
```

The builder removes display meshes and textures before saving the MuJoCo binary. It checks the physical parameters and site transforms against the native model. The native camera still uses the original visual assets. The manifest checks shared robosuite and LIBERO source files byte for byte. For wasm32, the collision-tree stack allocates the two-integer record by its actual size because a WebAssembly pointer is only four bytes. The Python bridge supplies the dynamics, Jacobians, observation cadence and actuator loop used by the original operational-space controller.
