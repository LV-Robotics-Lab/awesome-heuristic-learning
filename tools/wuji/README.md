# Wuji Hand 2.1 · Two balls and a die

[ImDipsy’s Heuristic Hands](https://github.com/ImDipsy/heuristic-hands/tree/45ec5ddd429d387a174d81a9b6acdc2f13886058) supplies four Python policies, two MuJoCo scenes, the evaluators and the test seeds. The browser runs a JavaScript expansion of each policy against MuJoCo 3.15.0 compiled to WebAssembly. **Original** shows the exact Python file, including all packed bytes. The line view expands the policy and shows the evaluator separately. The table on the packed line shows every joint and pose in radians or decimal bytes.

| Program | Python bytes | Input to the policy | Success criterion |
| --- | ---: | --- | --- |
| [Clock](https://github.com/ImDipsy/heuristic-hands/blob/45ec5ddd429d387a174d81a9b6acdc2f13886058/baoding/clock.py) | 144 | 500 Hz step | 60 s of sustained two-ball rotation |
| [Pinky](https://github.com/ImDipsy/heuristic-hands/blob/45ec5ddd429d387a174d81a9b6acdc2f13886058/baoding/pinky.py) | 208 | Phase and two delayed, noisy joint angles | Same rotation and contact tests as Clock |
| [Lite](https://github.com/ImDipsy/heuristic-hands/blob/45ec5ddd429d387a174d81a9b6acdc2f13886058/dice/lite.py) | 171 | 50 Hz step | 6 s of continuous tumbling |
| [Paced](https://github.com/ImDipsy/heuristic-hands/blob/45ec5ddd429d387a174d81a9b6acdc2f13886058/dice/paced.py) | 218 | 50 Hz step | Tumbling plus nine ordered holds and a final settled 3 |

The counts cover the original Python, including constants. The physics engine, assets and evaluator are separate. All four drive the hand’s built-in position servos. Only Pinky uses joint measurements to change the policy. No program receives the object poses or the scorer’s state.

## Matched starts

Switch controllers with a fixed release. Labels use one-based row numbers in the published splits. These examples were chosen to expose different outcomes. Each cell summarizes an independent native run also checked in the browser. The ball score is net clockwise turns. For the die the table shows net turns about Y and, for Paced, ordered holds.

| Two balls | Seed | Clock | Pinky |
| --- | ---: | --- | --- |
| Centered | 0 | 50.5273 pass | 50.5273 pass |
| Validation 31 | 5927607605915811 | 1.2596 fail | 50.6206 pass |
| Test 1 | 7192103241176224 | 50.5355 pass | 50.5355 pass |
| Test 32 | 7512274662489546 | 1.7588 fail | 50.6241 pass |
| Test 93 | 6769068690463615 | −0.2612 fail | −0.2612 fail |

At 0.710 s on Validation 31, Pinky reads 0.256 and −0.380 rad from a shared sample delayed by 4 ms. Their weighted sum is 0.2085 rad, below 0.211. The next statement advances the phase by an extra 33 steps (66 ms). The trace records both joint reads and the one sample they share. Clock uses the same four poses on a fixed schedule.

For this seed the 60 s macOS arm64 reference gives **1.259630** turns for Clock and **50.620595** for Pinky. A separate native check reported **1.258748** and **50.623584**, respectively. Both checks used MuJoCo 3.15.0 and NumPy 2.2.6 and reached the same fail/pass decisions. Matching package versions alone cannot guarantee identical floating-point math across CPU and compiler builds. The [authors’ reproduction notes](https://github.com/ImDipsy/heuristic-hands/blob/45ec5ddd429d387a174d81a9b6acdc2f13886058/REPRODUCE.md) warn that contact trajectories can diverge. The exact per-step comparisons below use the macOS arm64 reference. The authors’ video uses this validation start for Pinky and the centered release for Clock. The table runs both on each start.

| Die | Seed | Lite | Paced |
| --- | ---: | --- | --- |
| Centered | 0 | 2.6477 pass | 2.2142 · 9/9 pass |
| Lite test 1 | 3109630861213 | 2.5363 pass | 2.2057 · 9/9 pass |
| Paired 1 | 36827279402726 | 2.7397 pass | 2.2274 · 9/9 pass |
| Paired 3 | 55198012870139 | 2.2551 pass | 2.1946 · 8/9 fail |
| Paired 55 | 68325307983991 | 2.4656 pass | 1.9731 · 0/9 fail |

Paired 3 passes the underlying continuous task with Paced, but misses an ordered hold. The UI uses Paced’s strict verdict. The [ball](https://github.com/ImDipsy/heuristic-hands/tree/45ec5ddd429d387a174d81a9b6acdc2f13886058/baoding) and [die](https://github.com/ImDipsy/heuristic-hands/tree/45ec5ddd429d387a174d81a9b6acdc2f13886058/dice) evaluators specify the remaining time windows, contact and motion checks.

The author reports 489/512 for Clock, 505/512 for Pinky and 247/256 on Lite’s original set. On the separate paired dice set, Lite and Paced pass the continuous test on 245/256 and 244/256 starts, respectively. Paced passes the stricter test on 230/256 starts. The 20 selected trials here check implementation fidelity. They do not estimate success rates. The runner accepts the centered release, 128 validation and 512 test seeds for balls, and the centered release plus both sets of 256 die seeds at standard perturbation. The separate double-perturbation experiment is outside this build.

## Rebuild and verify

From the site repository root, point `HANDS` at a checkout of the pinned revision with its results and assets. The reference environment is macOS arm64 with Python 3.12.15, MuJoCo 3.15.0 and NumPy 2.2.6.

```sh
git clone https://github.com/ImDipsy/heuristic-hands.git /tmp/heuristic-hands
HANDS=/tmp/heuristic-hands
git -C "$HANDS" checkout --detach 45ec5ddd429d387a174d81a9b6acdc2f13886058
python3.12 -m venv /tmp/wuji-env
. /tmp/wuji-env/bin/activate
python -m pip install -r "$HANDS/requirements.txt"
(cd "$HANDS" && python verify.py --starts)
python tools/wuji/native.py "$HANDS"
python tools/wuji/reference.py "$HANDS" --output /tmp/wuji-native.json
diff -u tools/wuji/native.json /tmp/wuji-native.json
node tools/wuji/check.mjs
node tools/wuji/check.mjs --scalar
```

* `native.py` checks input hashes, recompiles both MJBs and compares all generated data. Pass `--write` to regenerate the site assets. The die model stores only differences from the ball model. The loader verifies the SHA-256 of each reconstructed MJB. Both include the original collision geometry and all 22 hand meshes.
* The draw files contain only reset variations and independent NumPy variates. Pinky samples its own recent simulated joint history when its phase gate opens. No saved state trajectories, actions or sensor readings drive the simulation.
* `reference.py` calls the upstream evaluators. It wraps each native `mj_step` to hash the 20 controls, all post-step positions and velocities, and a contact summary consisting of the hand-object bit mask and maximum penetration. The reference file contains digests and final scores. The browser never loads it.
* With Node 22.12+ the two `check.mjs` runs exercise the site’s actual Runner, including individual statement and physics steps. The default uses fused multiply-add when supported. The scalar path emulates the required rounding. In each run 330,000 physics steps across 20 trials match the three native byte digests. Every final score field is compared, with absolute tolerance 1e−10 for numeric fields. Full contact manifolds are outside the digest.
* Wuji enables the engine’s `arm64_dot()` mode on its own WebAssembly instance. This matches the arm64 reference’s separate multiply/add rounding in complete 32-value dot-product blocks. Other tasks keep the engine default. Contact dynamics can diverge with other native compiler or CPU settings.

For the browser test, install Playwright and serve the site over localhost. Run the last command in a second terminal. Omit `HP_BROWSER=chrome` to use Playwright’s Chromium. Optional `WUJI_PICTURES` selects a directory for screenshots.

```sh
python -m http.server 4348 --bind 127.0.0.1 --directory docs
HP_BROWSER=chrome node tools/wuji/browser.mjs http://127.0.0.1:4348/
```

This isolated Chrome harness loads the site’s worker, 3D renderer and byte inspector. It checks all 20 complete outcomes, the first feedback branch, 80 or 120 table entries per controller, visible meshes and layouts at 1440, 375 and 320 pixels. Display lighting, textures and colors are visual choices. All object transformations come from the live MuJoCo world.

## Attribution

The policies and simulation logic are adapted from ImDipsy under the [MIT license](../../docs/lab/wuji/LICENSE.txt). The [Wuji Hand 2.1 bare right hand](https://github.com/wuji-technology/wuji-description/tree/21af8a041ede95e8e8c9993db85a2dd7c4646e72/hand2/hand2_1/body) is by Wuji Technology under its [MIT license](../../docs/lab/wuji/Wuji-LICENSE.txt). Preserve both notices with the assets.
