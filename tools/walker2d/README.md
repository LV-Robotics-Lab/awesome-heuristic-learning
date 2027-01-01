# Walker2d under a sudden change in mass

[Try a heavier walker](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=mass&seed=6136582372#envpool) · [Try a lighter walker](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=mass&seed=6153666771#envpool) · [Original experiment](https://github.com/chivee/ppl-heustic/tree/3da8450b3d77aa6071dc418e31183e31ab56139e/inertia) · [Per-start results](verification.json)

The walker gets 17 numbers every 8 ms. Its inputs give torso height and pitch, six joint angles and nine velocities clipped to ±10. Half the starts add Gaussian noise with a standard deviation of 0.003. The walker sends six commands to the hips, knees and ankles. The evaluator changes all seven body masses and their moments of inertia by the same factor, keeping the current pose, velocity and floor friction. Only the evaluator knows the factor and the time of the switch.

## Watch the feedback

1. On start **#2**, select **Before** and then **Step line**. At 2.136 seconds the true mass jumps to 1.1698×. The controller still estimates 1.0000× because no new motion has reached its sensors.
2. Select **+80 ms**. In our Chrome run the estimate reached 1.1603×. The controller selected its heavy setting and computed a gain of 1.1297×. The six bars show the last signed commands written to the motors. Mint shows positive values, orange negative values.
3. Choose **−8.0%** for start **#1**. The estimate barely changes in the first 80 ms. At **+400 ms** our run gave 0.9189× against a true value of 0.9197×. The timing depends on which impulses the controller can measure.
4. Open **Compare** and choose **Run all four**. A second simulation runs the four programs with the same initial state and sensor noise. It leaves the visible walker and its pending Python call intact. The browser column uses local calculations. Each controller cell reports steps and cumulative reward.

The adaptive controller tracks 49 candidate mass factors between 0.76× and 1.24×. At the start it gives half its probability to normal mass. After an accepted measurement it revises the probabilities using the observed impulse and recent commands. The display shows the estimated mean mass, its standard deviation σ and the number of accepted measurements n. Estimates can hold steady for several steps. The controller can also activate corrections in response to noise or delay. A gain of 1 means no extra torque scaling from the mass estimate.

**Raw** runs the [original gait](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L807-L906). **Threshold** uses the author's height filter when the torso measurements look noisy. **Fixed gain** keeps the adaptive controller's sensing and other corrections but disables its mass decisions. Its estimate still updates.

## What the runs show

Each cell counts trials reaching step 1,000 under the [published protocol](https://github.com/chivee/ppl-heustic/blob/74dd99b516dc1cbbe134bd480b8494e970176bf6/inertia/protocol.md). All 96 mass switches are included. The 48 heavier and 48 lighter columns refer to Chrome. Each controller gets the same 96 starts.

| Controller | Published | macOS | Chrome | Heavier | Lighter | Mean return in Chrome |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Adaptive | 85 | 88 | 87 | 43 | 44 | 6,577.128 |
| Raw | 51 | 53 | 48 | 7 | 41 | 5,207.272 |
| Threshold | 49 | 49 | 46 | 5 | 41 | 5,199.753 |
| Fixed gain | 43 | 44 | 48 | 26 | 22 | 5,168.343 |

The largest improvement is on the heavier starts. All three runs count 43 adaptive completions and seven raw completions there. The lighter starts give a less consistent result. For example, the author's lighter set favors Raw by two completions. Our Chrome run favors Adaptive by three. The adaptive outcome in Chrome differs from the published log on starts 7, 53, 63 and 83. Differences in numerical execution can grow through repeated foot contacts. These runs leave the cause of each divergence unresolved.

The [published log](https://github.com/chivee/ppl-heustic/blob/3da8450b3d77aa6071dc418e31183e31ab56139e/inertia/results/changes.jsonl) uses Linux x86-64. Our native run uses the original evaluator on macOS arm64 with Python 3.12.15, NumPy 2.2.6, Gymnasium 1.2.3, EnvPool 1.4.0 and MuJoCo 3.6.0. Chrome 159 uses CPython 3.14.2 and NumPy 2.4.6 in Pyodide and a double-precision MuJoCo 3.6.0 WebAssembly build. This comparison covers the mid-episode mass switches only. The original EnvPool menu option runs a separate 256-start benchmark.

## How the browser runs the code

The [loader](../../docs/lab/envpool/mass/engine.js) requests the reviewed files at [the frozen revision](https://github.com/chivee/ppl-heustic/tree/74dd99b516dc1cbbe134bd480b8494e970176bf6) and verifies every SHA-256 digest before loading Python. The browser requires those sources on first use. They remain upstream. The bundled [EnvPool gait](../../docs/lab/envpool/walker.py.txt) matches the installed 1.4.0 method body. Its [model](../../docs/lab/envpool/walker.xml.txt) matches Gymnasium's Walker2d-v5 XML apart from the license comment.

The [Python bridge](../../docs/lab/envpool/mass/bridge.py) loads the controller definitions and provides their imports. Each run gets a new actor. The live copy yields after selected statements. **Calls** records Python frame entries and the active evaluator calls. Each displayed expression represents a completed calculation. Loops may visit a line more than once. Skipped branches stay unvisited. **Original** exposes the ten source files, including the feedback constants.

The evaluator draws the initial state and a full noise tape from the published seeds. It uses four 2 ms RK4 steps per command. Changing the physical constants uses a separate scratch buffer. Rendering has its own data buffer. The reward adds horizontal speed and a healthy-state bonus, then subtracts 0.001 times the sum of squared commands. A torso height outside the open interval (0.8, 2) metres or an absolute pitch of at least one radian ends the episode.

The [browser check](browser.mjs) also runs a second copy of each controller with no trace hooks. Across 384 episodes and 306,511 decisions it compared all 1,839,066 controls, 2,758,599 post-step position components and the 384 returns. The two browser paths matched exactly. This test checks the effect of instrumentation. The native and published comparisons above use the supplied episode totals and selected mass estimates.

## Reproduce the checks

Run these commands from the gallery repository root. Use a fresh work directory. The two upstream repositories stay outside the gallery.

```sh
work=$(mktemp -d)
git clone -q https://github.com/chivee/ppl-heustic.git "$work/source"
git -C "$work/source" checkout -q --detach 3da8450b3d77aa6071dc418e31183e31ab56139e
git clone -q https://github.com/EZfan/hl-policy-audit.git "$work/audit"
git -C "$work/audit" checkout -q --detach f01af16142d1988925ec2e78d6c61c03f7082082
python3.12 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install 'gymnasium[mujoco]==1.2.3' mujoco==3.6.0 numpy==2.2.6 envpool==1.4.0
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
"$py" tools/walker2d/native.py "$work/source" "$work/audit" "$work/native.jsonl"
```

The native runner verifies the frozen file manifest. It regenerates the 96 conditions from the published seed and checks them against the release log before running the simulation. The full controller files in the release and the frozen revision have the same digests.

Use Node.js 22 or newer with Playwright and Chrome. Set `CHROME` to the Chrome executable when using an installed browser. The local test server binds to loopback only and checks the same pinned files as the public page. It prevents external requests during these checks.

```sh
export WALKER_SRC="$work/source"
node tools/walker2d/browser.mjs "$work/browser.jsonl"
"$py" tools/walker2d/verify.py "$work/browser.jsonl" "$work/verification.json"
node tools/walker2d/ui.mjs "$work/screens"
```

The browser runner appends results and can resume the same test after interruption. Use a new output path after changing code or tools. The UI check exercises the two example starts, switch timing, source selection, controller changes and the four-way comparison. It checks English and Chinese controls from 320 to 1,460 pixels.

## Rebuild the assets

The following commands replace the bundled numerical comparisons and update the manifest. Keep the checked-in comparison file to preserve the macOS reference. The solver reuses the [MuJoCo 3.6 recipe](../mj36/README.md#rebuild-the-solver) with WASI SDK 35.0, MuJoCo revision `3cada28be775682d226d5cfcb5a12e0def56e6a5` and libccd revision `7931e764a19ef6b21b443376c699bbc9c6d4fba8`. The source and license references in that recipe apply here too. The [Walker bindings](walker.c) add mass changes and isolated rendering.

```sh
"$py" tools/walker2d/scores.py "$work/source/inertia/results/changes.jsonl" "$work/native.jsonl"
"$py" tools/walker2d/build.py --solver /path/to/wasi-sdk /path/to/mujoco /path/to/libccd --scene --hash
```
