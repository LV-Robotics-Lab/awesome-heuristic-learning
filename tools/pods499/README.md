# AirPods in 499 bytes

[Open the demo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#airpods499) · [Release](https://github.com/yuefengw/airpods-499b/tree/525fd4095e6bbc0e6113a6e412b72bb547ff8050) · [English post](https://x.com/yuefengw12/status/2138125632211148886) · [中文原帖](https://x.com/yuefengw12/status/2138124831363317824) · [Trial results](trials.csv) · [Checks](checks.json)

The coincidence is real. The [policy](https://github.com/yuefengw/airpods-499b/blob/525fd4095e6bbc0e6113a6e412b72bb547ff8050/docklab/characters/policy499.py) occupies **499 UTF-8 bytes** including imports, parameters and the final newline. It passed **499 of 512** standard trials in the author's logs and in an independent run with native MuJoCo. NumPy, the pose estimator, robot, physics, evaluator and viewer are separate.

## Try it

- [Seed 3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?calls=1#airpods499) is the author's example. The first insertion is about 9.2 mm off. The left bud needs nine shifts. The right starts about 1.3 mm off and seats on the first probe. **Go to probe** executes the original program from reset to the last control cycle before the first probe. Step through the motor command and the physics call. **Dock view** frames the two holes. **Track jaws** follows the midpoint of the simulated finger pads.
- Expand **XY search** to see the initial noisy pose estimates before probing. Later the diagram shows only the offsets already computed by Python. Each circle spans another 5 mm in radius. The orange line marks the 146 mm threshold on the lift plot. A and B indicate contact with each finger. Floor indicates contact with the bottom of the case. The motor table compares the latest applied targets with measured joint positions.
- Try [a pose failure](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=test&layout=30007#airpods499), [a blocked insertion](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=test&layout=30019#airpods499), [a timeout](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=test&layout=30237#airpods499) or [the difficult stress trial](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=stress&layout=40101#airpods499). **Run to end** computes all remaining steps. The player gets the verdict from that run.

### What the controller sees

The [experiment](https://github.com/yuefengw/airpods-499b/blob/525fd4095e6bbc0e6113a6e412b72bb547ff8050/docklab/experiment.py) supplies a single 3 × 3 array with x, y and yaw for the left earbud, right earbud and case. Each coordinate has independent uniform noise up to 4 mm and each yaw error is bounded by 0.043 rad. Identities are given. After that the only sensor input to the policy is the lift encoder. It gets no images, live earbud poses, contact flags, future actions or labels. The visualizer and scorer have separate access to simulated state.

Both ears use the same two 11-byte strings. The highlighted column comes from the current interpolation loop. The top byte divided by 580 gives metres. The lower byte counts 10 ms commands. For example, the pinch stage uses 40 ÷ 580 m for 42 ticks, about 69 mm for 420 ms. At the probe stage the encoder overrides the interpolated height for 45 commands. The new target is 0.3 mm below each reading. A final reading above 146 mm causes another approach at a new offset. Its radius is the square root of the retry count divided by 390 in metres. The direction rotates by −2.4 rad on each retry. Python tries the centre and up to 23 shifts. The released log field `retries` includes the centre. The player counts only shifts.

### Physical model and success

The [scene](https://github.com/yuefengw/airpods-499b/blob/525fd4095e6bbc0e6113a6e412b72bb547ff8050/docklab/scene.py) describes a simulated SCARA arm with shoulder, elbow, vertical slide, rotary wrist and two actuated fingers. The two earbuds are free rigid bodies. A grip must emerge from contact forces. The fixture is about three times life size. The buds stand upright in shallow nests, the case stays open, and each hole has straight sides. The release reports no hardware validation. The browser draws the procedural geometry. The [author's replay](https://github.com/yuefengw/airpods-499b/blob/525fd4095e6bbc0e6113a6e412b72bb547ff8050/docklab/characters/AirPods-499B.mp4) uses a separate cosmetic model. It opens separately through **Original video**.

Each motor command advances ten 1 ms steps in [MuJoCo 3.2.7](https://github.com/google-deepmind/mujoco/tree/61973a33c967c2dd2dd3a074bca29f153c09b39a). The harness then refreshes contacts and the tool position. Each bud must be held by both pads above 75 mm for at least ten samples. During the final 50 samples, horizontal error must stay below 5 mm, height error below 1.5 mm, tilt below 6°, yaw error below 12° and speed below 15 mm/s. The bud must touch its seat floor in more than 80% of the samples. Both pads must withdraw and tool height must stay above 150 mm. A warning, nonfinite state, either ear failing, or reaching 4,000 commands fails the trial. On stress starts the bud mass increases from 21 to 28 g, pad friction drops from 1.30 to 0.83, and bore radius shrinks from 13.3 to 12.3 mm.

## Measurements

| Trial group | Release | Native | Chrome | Chrome motor commands | Encoder reads |
| --- | ---: | ---: | ---: | ---: | ---: |
| Example 3 | 1 / 1 | 1 / 1 | 1 / 1 | 2,396 | 506 |
| Test 30000–30511 | 499 / 512 | 499 / 512 | 499 / 512 | 1,046,836 | 188,084 |
| Stress 40000–40127 | 112 / 128 | 111 / 128 | 112 / 128 | 309,921 | 68,505 |

The standard Chrome verdicts matched 512 of 512 records. On all 640 standard and stress trials Chrome matched the published number of commands and both individual earbud flags. The standard set included two timeouts, the stress set seven. Native Python differed from the published stress verdict on seed 40101. The left earbud stopped on the rim after all 24 probes. Chrome matched all 128 published stress verdicts. The first phase difference on that seed followed command 2,978. The native lift read 147.983 mm, above the 146 mm threshold, so the arm retried. Chrome read 144.599 mm and moved on to insertion.

Across 1,359,153 Chrome commands and 257,095 lift readings the largest absolute difference on the same feedback was 1.78e-15 in native units (metres or radians), covering 8,154,918 scalar targets. Native and Chrome independently selected the same active ear and phase at every tick on 512 of 512 standard trials and 127 of 128 stress trials. Contact dynamics can differ across builds. On the demonstration with live feedback the maximum difference from the author's saved lift targets was 1.781e-05 mm in native Python and 2.189e-05 mm in Chrome.

Tested on Darwin arm64 with Python 3.11.18, NumPy 2.3.3 and MuJoCo 3.2.7, and in Chrome 159.0.8154.113 using one simulation worker.

The release supplies a full action trajectory for seed 3 and trial summaries for the test and stress splits. We checked the 2,396 six-motor commands in the saved demonstration against the compact and [readable](https://github.com/yuefengw/airpods-499b/blob/525fd4095e6bbc0e6113a6e412b72bb547ff8050/docklab/characters/explained.py) controllers. On each independent native run the readable version received exactly the lift samples that the compact controller had read. Every motor target matched exactly.

For each browser run the offline comparison fed native Python the exact noisy estimate and encoder readings from Chrome. It required the same active ear and phase on each step, the same number of lift reads and a maximum absolute target error below 10⁻¹¹. This checks the controller independently of contact dynamics. The CSV also reports differences when the two simulators ran independently. A blank in the final live-control comparison means that the two runs followed different phase schedules. Control digests cover the row-major matrix of six target values per tick as little-endian float64.

The sweep uses development seed 3, all 512 standard test starts and all 128 stress starts. The other 223 development starts are selectable in the player and excluded from these measurements.

## Browser implementation

The worker checks the byte lengths and SHA-256 digests of five published Python files and [the manifest](https://github.com/yuefengw/airpods-499b/blob/525fd4095e6bbc0e6113a6e412b72bb547ff8050/docklab/characters/locked.json) at commit `525fd4095e6bbc0e6113a6e412b72bb547ff8050`. It fetches them on demand. No license for redistributing that Python source was found at this revision. This package contains the viewer, debugger, tests, simulator and numerical comparisons. It excludes the upstream Python files, models, videos, trajectories and reference labels from the player. Network access to the pinned sources is required unless a verified local copy is supplied.

[bridge.py](../../docs/lab/pods499/bridge.py) runs the original Python code in Pyodide with Python 3.14.2 and NumPy 2.4.6. It selects the tested `measure`, `trial`, `observe` and `reset` functions and instantiates the policy in memory. Narrow adapters connect MuJoCo and skip the command-line harness. AST instrumentation inserts debugger stops after actual operations and relays those stops separately from the original motor tuples. The controller still owns each command and the evaluator still owns the timeout. Stage names come from the live generator frame after it yields. On timeout the driver obtains an extra tuple before applying the limit. The extra tuple never reaches the motors.

The live statements come from verified source lines. **Original** shows the policy, experiment and score driver. Python monitoring records line visits, generator starts and resumes, the lift callback, and selected NumPy and physics calls. A repeated generator resume can appear in the call tree several times before a single motor target. The call tree ends at native functions. Initialization and the internals of the physics solver are outside this trace.

[engine.js](../../docs/lab/pods499/engine.js) uses the site's MuJoCo 4.2.0 MJCF parser to read the XML generated by the released scene. [world.c](world.c) transfers the named model arrays to a separate 3.2.7 reactor. It applies 3.2.7 defaults, restores the scene's explicit integration options, computes model constants and checks dimensions. Only this 3.2.7 engine advances dynamics. The display computes forward positions in a separate 4.2.0 state from each displayed configuration. Rendering cannot change the controller's feedback.

An [independent display check](display.json) applied freshly recorded native commands on seeds 3, 30007, 30237, 40101. Across 10,858 ticks it compared all 231 geometry transforms against the simulator after each forward pass. Before the viewer's float32 conversion, the largest differences were 1.67e-16 m in position and 2.33e-15 in rotation-matrix elements. The same check reports any drift between native and WebAssembly physics under those fixed commands. These inputs are confined to the offline diagnostic.

## Reproduce

Use a clean Python 3.11 environment with the release's pinned requirements. Chrome and Node with Playwright are required for the browser checks. Keep the checkout and outputs outside the served tree. Start a server from the root of this collection in another terminal.

```sh
python3 -m http.server 4198 --bind 127.0.0.1 --directory docs
```

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
run_dir="$(mktemp -d)"
export DOCK_ROOT="$run_dir/upstream"
git clone --filter=blob:none --no-checkout https://github.com/yuefengw/airpods-499b.git "$DOCK_ROOT"
git -C "$DOCK_ROOT" sparse-checkout init --no-cone
git -C "$DOCK_ROOT" sparse-checkout set --no-cone '/docklab/*.py' '/docklab/requirements.txt' '/docklab/characters/*.py' '/docklab/characters/locked.json' '/docklab/characters/results/*/499/trials.jsonl' '/docklab/characters/results/demo/499/3.npz'
git -C "$DOCK_ROOT" checkout --detach 525fd4095e6bbc0e6113a6e412b72bb547ff8050
python3.11 -m venv "$run_dir/venv"
. "$run_dir/venv/bin/activate"
python -m pip install -r "$DOCK_ROOT/docklab/requirements.txt"
export BASE=http://127.0.0.1:4198/
node tools/pods499/assets.mjs "$DOCK_ROOT"
nice -n 12 python tools/pods499/native.py "$DOCK_ROOT" "$run_dir/cpu" demo test stress
nice -n 12 node tools/pods499/browser.mjs "$run_dir/chrome" dev:3 test stress
nice -n 12 python tools/pods499/report.py "$DOCK_ROOT" "$run_dir/cpu" "$run_dir/chrome" "$run_dir/metrics"
nice -n 12 python tools/pods499/calibrate.py "$DOCK_ROOT" "$run_dir/cpu" "$run_dir/metrics/display.json"
nice -n 12 node tools/pods499/screen.mjs
```

The test harness supplies the checked source files through loopback HTTP when `DOCK_ROOT` is set. To exercise the public source path, unset that variable and run `NETWORK=1 node tools/pods499/screen.mjs`. To verify a smaller sample, pass `dev:3 test:30007 test:30237 stress:40000` to the browser capture and `--subset 3,30007,30237,40000` to the report script. For a deterministic repeat, set `COMPARE` to the existing browser capture directory and pass that same directory to `browser.mjs`. It compares each fresh result and the digest of the entire control, encoder, ear and phase stream without replacing the capture.

### Rebuilding the engine

Use [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), a checkout of MuJoCo containing commit `61973a33c967c2dd2dd3a074bca29f153c09b39a` and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) containing commit `7931e764a19ef6b21b443376c699bbc9c6d4fba8`. Set the three paths for the command below. The build reads these pinned Git objects and compiles in one process at a time.

```sh
nice -n 12 python3 tools/pods499/build_engine.py "$WASI_SDK" "$MUJOCO" "$LIBCCD" --out "$run_dir/rebuilt"
```

The measured build produces a 529,172-byte uncompressed module with SHA-256 `10f4a3bb64e1dea1b43ecff435c2abf799477ab78cd0be127c7a38b5b0eec494`. The runtime checks the uncompressed length and digest. The package includes the [MuJoCo Apache 2.0 license](../../docs/lab/pods499/LICENSE-MuJoCo.txt), [libccd BSD license](../../docs/lab/pods499/LICENSE-libccd.txt) and [WASI runtime notices](../../docs/lab/pods499/LICENSE-WASI.txt). The build and adapter follow the collection's [Gao engine integration](../gaofive/).
