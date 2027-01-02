# Cruzr S2 precision assembly

[Try the assembly trace](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#cruzr-assembly) · [Upstream snapshot](https://github.com/pyromind-dynamics/Zero_NN_CasP_Humanoid_Precision_Assembly/tree/05cd97ac77634673080d6328b039ccd1db4db752) · [Browser comparison](verified.json)

The left gripper lifts an orange flywheel over a 60 mm guide pin, lowers it onto the rotary support, lets go, then picks it up again and sets it on the desk. **Insert** jumps to the first of three calculated heights. The **By line** control lets you see how observed alignment, clearance and load affect the next decision.

The [authors’ iteration history](https://github.com/pyromind-dynamics/Zero_NN_CasP_Humanoid_Precision_Assembly/blob/05cd97ac77634673080d6328b039ccd1db4db752/docs/HL_ITERATION_HISTORY.md) describes how people and a coding agent used failed trials to revise the perception and control code. A tall, narrow pin occupied too few pixels for a height percentile to detect it reliably. Testing the central region separately helped distinguish the pin from the casting.

## What runs where

| Step | Computation |
| --- | --- |
| Native run | The original `tools/jx4/bench.py` ran the clean Part 1 desk-dropoff layout 0. The simulator produced the camera observations, wrist fits, collision-free plans, contact history and motion commands. |
| Browser drive | The original NumPy `DriveServo.reference` and `apply` recompute 20 targets at each of 2,128 independently restored checkpoints. The saved state has zeros in those 20 control slots. Other drives, previous forces and contact settings come from the original run. |
| Browser physics | MuJoCo 4.2.0 WebAssembly advances the complete 77-body, 1,516-geom model by one substep per checkpoint. Each next checkpoint restores the measured inputs 40 ms later. There are 2,116 steps of 250 µs and 12 steps of 125 µs. The original run starts the policy after 400 ms of settling, enters the finished phase at 85.44 s and records through 85.52 s. |
| Insertion | The original `feed_heights`, `Support`, `Residual.measure`, `Guide.fit` and selected `PilotSeat` statements calculate the three strokes, bounded corrections and release test from recorded observations. The selected branch would stop if the recorded motion failed the guard. |
| Scoring | The browser reruns the lift tests, seat predicates, desk thresholds and final conjunction. The contact-role measurements, reference envelope, peak penetration and native Shapely footprint test are inputs. A controller's permission to release and the independent assessment that the part landed correctly are separate decisions. |

This is a sampled reconstruction of one native simulation. Changing camera or playback speed leaves that trial fixed. It does not run an independent continuous trajectory, vision pipeline, motion planner, spindle task or hardware experiment. No success rate follows from one layout.

The display uses the author’s robot surfaces, including the head, torso and base textures. The part and support are colored for contrast. A cropped room scan is omitted from the display. The simulator still loads the entire scene. The XY distance and vertical rise overlays come from simulated poses and never enter the policy.

## Results

The native run passed first pick, lift, rotary seating, regrasp lift and desk placement. The measured raises were 120.07, 120.09 and 123.07 mm. The depth fit before opening gave 33.3618 mm of engagement with a 0.7749 mm radial margin. After the gripper withdrew, the final desk clearance was 290.71 mm and tilt was 0.48°.

All 42,560 recomputed drive targets matched the native C++ drive exactly in the recorded Chrome check. The largest absolute difference after a physics substep was 8.33 × 10⁻¹⁶ for position coordinates and 3.35 × 10⁻¹² for velocities. Every contact count agreed. [The comparison file](verified.json) records the measured differences, per-line counts and task values.

## Loading the original files

[UBTECH asset terms](https://github.com/pyromind-dynamics/Zero_NN_CasP_Humanoid_Precision_Assembly/blob/05cd97ac77634673080d6328b039ccd1db4db752/THIRD_PARTY_NOTICES.md) restrict robot assets to non-commercial research evaluation and simulation reproduction. Separate redistribution or commercial use requires permission from UBTECH Robotics. The site ships checkpoint inputs and a SHA-256 manifest. The original XML, meshes, textures and upstream Python files stay with their owners.

The first visit checks 340 files from the pinned GitHub repository, with a CDN fallback, and may take several minutes. For a faster first load, download the [original .tar.gz archive](https://github.com/pyromind-dynamics/Zero_NN_CasP_Humanoid_Precision_Assembly/archive/05cd97ac77634673080d6328b039ccd1db4db752.tar.gz) and choose **Open .tar.gz** in the viewer. Leave the archive compressed. The browser verifies the required members locally. No selected file is uploaded.

## Repeating the comparison

The native recording used Python 3.12.15, MuJoCo 4.2.0, NumPy 2.6.0, SciPy 1.18.1, OpenCV 5.1.0, Shapely 2.2.0 and a CPU C++ compiler on Apple silicon. The upstream simulator needs a working OpenGL backend. Use the upstream snapshot and its dependencies in a separate environment. Keep the unpacked repository, intermediate scene and private reference data outside the web root.

From the root of this gallery, with absolute paths to the unmodified upstream checkout and its original archive, run the following in Bash.

```bash
tools="$PWD/tools/cruzr-assembly"
src=/absolute/path/to/Zero_NN_CasP_Humanoid_Precision_Assembly
archive=/absolute/path/to/original.tar.gz
work="$(mktemp -d)"
python_bin="$(command -v python3)"
(
  cd "$src" || exit 1
  export TMPDIR="$work" COAP_AUTO_CYCLE=0
  export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
  export COAP_IK_THREADS=1 COAP_CYCLES_THREADS=1 OPENCV_FOR_THREADS_NUM=1 NUMEXPR_NUM_THREADS=1
  export COAP_PERCEPTION_CUDA=0 COAP_PERCEPTION_FIT_CUDA=0 COAP_ONEPOLICY_IK_CUDA=0
  source ./env_standalone.sh
  export LP_NUM_THREADS=1
  nice -n 12 "$python_bin" -B -P "$tools/record.py" "$work/native"
)
python3 "$tools/build.py" "$src" "$work/native" "$work/generated"
cmp "$work/generated/assets.json" docs/lab/cruzr-assembly/assets.json
```

The build checks the native verdict and matches every sampled post-step position to the upstream float32 audit. If a different simulator build changes the run, inspect its evidence separately. To verify that particular run, use a private working copy of the site with its regenerated `assets.json`, `inputs.bin` and `states.bin` together.

Serve the matching `docs` directory at `http://127.0.0.1:4377/` and make Playwright and Chrome available to Node. Run the check from the gallery root in the same shell.

```bash
BASE_URL=http://127.0.0.1:4377/ HP_BROWSER=chrome \
  nice -n 12 node "$tools/verify.cjs" "$archive" "$work/native/expected.bin" > "$work/browser.json"
```

The comparison harness blocks external requests and supplies the original archive to the browser. Only the verifier reads the private expected commands and physics outputs. The normal gallery uses the same runtime without that reference file.
