# Camera-only Arms · 4,999 B

[Open Tabletop](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters_push&layout=500#camera4999) · [Will Wang's release](https://github.com/weivwang/camera-only-arms/tree/dfa176ce4135643c7e819e3f65dc32d6b5a5418c) · [Exact policy](https://github.com/weivwang/camera-only-arms/blob/dfa176ce4135643c7e819e3f65dc32d6b5a5418c/policy.py) · [Measured cases](checks.json)

Use the workcell picker to switch tasks. Each number is the literal seed on the author's test split, from 500 to 999. The scene changes before the program starts. The policy itself receives a single robot handle. It has to identify the task from a noisy 640 × 480 overhead image.

On **Flicks**, choose **Find flick**. The highlight stops where the simulator changes a letter's velocity. The robot gets no alert. Step through the following motion until the program asks for another image. On **Letters**, **Read gap** stops at the actual finger separation read on line 63. Compare this number with the 40 mm threshold and step again to see which branch runs. The two live gap readings below the arms are measurements for the viewer. The policy sees only the width it requests.

Click the image inset for the last RGB array actually returned by `r.see()`, including the author's random pixel noise. Rotating the spectator view leaves that sensor untouched. On the cube, markers and earbuds the grasp and handoff buttons stop at a target opening command. The arm starts moving when the controller advances physics.

## Scope

- The [author's results](https://github.com/weivwang/camera-only-arms/blob/dfa176ce4135643c7e819e3f65dc32d6b5a5418c/README.md#results) report 500/500 letter arrangements, 490/500 with flicks, 500/500 cube turns, 500/500 marker insertions and 497/500 earbud cases. That is 2,487/2,500 in the author's simulator. The published table gives aggregate counts. It does not assign a verdict to each seed.
- The 4,999 bytes are the complete uncompressed `policy.py`. The source hash is `ad331ad9cdfd486eebac4d1750e728b4f4e95a01882d512e2c15c23aea4d9f68`. The controller, inverse kinematics, camera, physics, task grading and browser instrumentation sit outside that count. This example does not use the smaller variant with extra skills in the environment.
- The policy calls `see`, `L`, `R`, `run` and, on the letter branch, `width`. Four purple marks calibrate a perspective map. Pixel counts select a routine. The policy gets no task name, seed, object pose, contact flag or push schedule. A request to open the gripper is distinct from sensing the resulting separation.
- This work uses simulated AgileX PiPER arms in the author's own MuJoCo environment. It establishes no hardware result or comparison across other authors' workcells.

## Execution and synchronization

The browser verifies the length and SHA-256 of each Python input, model and shared mesh before use. It initializes a pristine model for each of four physical scenes, then runs the released Python initializers for each trial. Both letter tasks use the same model but have different task seeds. Each reset reruns randomization, layout sampling and 600 settling steps.

The **Original** view displays the exact file. For stepping, CPython compiles its syntax tree with suspension points around the real calls, mask returns and task tests. Inserted delegates preserve the arguments and return values. The same transformation gives the released controller a pausable advance loop. The runtime reads the active frame's bytecode position to locate expressions on minified lines. Python monitoring records actual function entries, resumes, lines and selected NumPy calls. The **Trace** rows group work at those boundaries. The call list records frame entries and resumes. It omits unmonitored library routines and internal MuJoCo solver operations.

The original controller interpolates position, rotation and finger opening and computes 14 actuator controls every 20 ms. The WebAssembly solver advances twenty 1 ms contact steps per tick. The sensor reads the current simulator data at the same point in the loop as the native renderer. A separate MuJoCo data object computes spectator transforms from the joint positions for the displayed tick. The evaluator checks collisions, pending flicks and rest after motion. A pass needs an uninterrupted second in the task's accepted state, with no robot contact with objects and all movable speeds below 0.02. A task result first appears when the running episode returns.

The sensor uses WebGL 2 with the model's camera transform, projection, mesh triangles, colors, lights and shadow map. The released renderer runs on desktop OpenGL. Triangle normals, multisample coverage, filtering, floating point operations and solver builds can differ. The same seed can therefore yield different controls, elapsed times and results. The tests keep those differences visible.

## Checks

The tests used MuJoCo 4.2.0 on both sides. Native Python 3.13.18 ran NumPy 2.6.0. Chrome 159.0.8154.113 used CPython 3.14.2 in WebAssembly, NumPy 2.4.6 and SwiftShader with 4 samples and a 4096 × 4096 shadow map. Times are simulated seconds after settling.

| Test start | Native | Chrome | Chrome RGB reads | Chrome gap reads |
| --- | --- | --- | ---: | ---: |
| [Letters #500](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters&layout=500#camera4999) | Pass · 27.76 s | Pass · 28.42 s | 6 | 5 |
| [Flicks #500](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters_push&layout=500#camera4999) | Pass · 51.98 s | Pass · 51.98 s | 10 | 9 |
| [Cube #500](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&layout=500#camera4999) | Pass · 12.24 s | Pass · 12.24 s | 2 | 0 |
| [Earbuds #500](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=earbuds&layout=500#camera4999) | Pass · 37.54 s | Pass · 37.52 s | 4 | 0 |
| [Markers #500](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=markers&layout=500#camera4999) | Pass · 17.10 s | Pass · 17.08 s | 3 | 0 |
| [Flicks #593](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters_push&layout=593#camera4999) | Timeout · 260.00 s | Pass · 97.18 s | 18 | 17 |
| [Flicks #601](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters_push&layout=601#camera4999) | Timeout · 260.00 s | Timeout · 260.00 s | 776 | 5 |
| [Earbuds #817](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=earbuds&layout=817#camera4999) | Timeout · 120.00 s | Pass · 37.46 s | 4 | 0 |

- The native and browser verdicts agreed on 6 of 8 selected cases. With flicks at seed 593, both first moved P at 11.98 s. The second flick followed the state of the arrangement, at 106.34 s natively and 23.88 s in Chrome. Only the browser run recovered before the time limit. At seed 601 both reached the limit after 776 camera reads and five finger-gap readings each. Earbuds seed 817 timed out in native MuJoCo and passed under SwiftShader.
- On every listed Chrome start, direct and stepped execution agreed on the full records. For the 7 cases with no more than 32 images, native Python also received exactly the same 47 Chrome RGB frames and 31 gap measurements. The 460 resulting target commands and 512 movement requests matched in arm order, opening and requested time. The largest absolute error was 1.11e-16 m per position component and 9.021e-16 per rotation matrix element. The 32-frame limit applies only to this in-memory test. Every camera read still runs in both physical simulations.
- A separate native search for difficult cases used the two tasks with failures in the published table. Earbuds passed 317/318 starts on seeds 500 through 817. Failures occurred at #817. Flicks passed 118/120 starts on seeds 500 through 619. Failures occurred at #593, #601.

The browser check runs each selected episode twice. One execution goes through the same stepping interface used by the viewer. A second pass compiles the untouched 4,999 source bytes and calls the original `Episode.run` in CPython, with the same browser camera and MuJoCo bindings. It compares the full result and observation records, including SHA-256 streams for RGB frames, width returns, targets, requested durations, actuator controls and the joint position and velocity vectors at control writes. It also compares the initial and final generalized positions and the actual kicks. Neither execution reads expected trajectories.

The optional same-input test pipes the browser's actual sensor frames to the original native policy in memory. It supplies each requested finger gap and checks side, position, orientation, opening and duration. This isolates policy math from image and solver differences. It produces no physical score. The separate native episodes run the entire original simulator with its own camera. The paired cases were selected to cover five tasks and challenging recoveries. They do not estimate the browser's success rate.

The English and Chinese screen check covered widths of 320, 350, 390, 535, 768, 830, 1,024, 1,210 and 1,440 pixels. On the recorded test run, 34,544 displayed geometry transforms across 190 renders matched worker positions and rotations, and 15 inset images matched the worker's RGB arrays pixel for pixel. The number of renders depends on input timing. The check also exercised pause, reset, stepping, spectator rotation, decision stops, completion and source highlighting after resizing. A changed byte in a local HTTP response prevented the worker from producing a first pose. Retry succeeded with the verified response.

## Reproduce

Use an external checkout of [the pinned release](https://github.com/weivwang/camera-only-arms/tree/dfa176ce4135643c7e819e3f65dc32d6b5a5418c) with its pinned [AgileX PiPER model](https://github.com/google-deepmind/mujoco_menagerie/tree/0b8773ab17a2472e819ac366cd9f73d4df352435/agilex_piper). The release's `tools/fetch_arm_model.sh` places it under `third_party/mujoco_menagerie`. Use an environment with the release's Python requirements, a working MuJoCo OpenGL backend, Node, Playwright and Chrome. Run from this repository root. The local server should serve the contents of `docs`.

```sh
export CAMERA_SOURCE=/absolute/path/to/camera-only-arms
export CAMERA_PYTHON=/absolute/path/to/venv/bin/python
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1
"$CAMERA_PYTHON" -m http.server 4384 --bind 127.0.0.1 --directory docs
```

In another terminal with the same exports, verify the inputs and model. The preparation script checks the 82 XML-referenced meshes, matches all 154 visible arm pieces to the shared PiPER triangles, retains all collision geometry, and compares settled poses, velocities, controls and transforms with the full model at seeds 500, 701 and 999 in every scene. It writes model assets only with `--write`.

```sh
T=tools/camera4999
OUT=$(mktemp -d)
URL=http://127.0.0.1:4384/
nice -n 12 "$CAMERA_PYTHON" "$T/prepare.py" "$CAMERA_SOURCE"
nice -n 12 "$CAMERA_PYTHON" "$T/native.py" "$CAMERA_SOURCE" "$OUT/scan" --tasks letters_push earbuds --start 500 --stop 620
nice -n 12 "$CAMERA_PYTHON" "$T/native.py" "$CAMERA_SOURCE" "$OUT/scan" --tasks earbuds --start 620 --stop 818
set -- cube/500 markers/500 letters/500 earbuds/500 letters_push/500 letters_push/593 letters_push/601 earbuds/817
nice -n 12 "$CAMERA_PYTHON" "$T/observe.py" "$CAMERA_SOURCE" "$OUT/pairs" "$@"
nice -n 12 node "$T/browser.mjs" "$URL" "$OUT/pairs" "$@"
nice -n 12 "$CAMERA_PYTHON" "$T/compare.py" "$CAMERA_SOURCE" "$OUT/pairs" "$OUT/scan" "$OUT/checks.json"
nice -n 12 node "$T/screen.mjs" "$URL"
```

`native.py` appends one small JSON record per task and seed. It resumes incomplete scans. Omit its task and range arguments to run all 2,500 original episodes. The browser test uses SwiftShader for repeatability. Export both environment variables to include the optional native policy comparison. The UI test runs in English and Chinese, inspects the worker and renderer, and tries an incorrect digest in a private browser context. Each camera read performs a live shadow pass, projection and readback. An episode that repeatedly looks at the table after a failed grasp can take several minutes on a software renderer.

`pins.json` lists the independent input digests and the combined digest of the ordered arm mesh files. The original [policy and environment](../../docs/lab/camera4999/LICENSE.txt) and the [PiPER model](../../docs/lab/camera4999/PiPER-LICENSE.txt) retain their respective MIT notices.
