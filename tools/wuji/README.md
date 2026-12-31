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

Paired 3 passes the underlying continuous task with Paced, but misses an ordered hold. The final indicator shows two verdicts for Paced, continuous followed by strict. The [ball](https://github.com/ImDipsy/heuristic-hands/tree/45ec5ddd429d387a174d81a9b6acdc2f13886058/baoding) and [die](https://github.com/ImDipsy/heuristic-hands/tree/45ec5ddd429d387a174d81a9b6acdc2f13886058/dice) evaluators specify the remaining time windows, contact and motion checks.

The author reports 489/512 for Clock, 505/512 for Pinky and 247/256 on Lite’s original set. The 20 selected trials above check implementation fidelity. The runner accepts the centered release, 128 validation and 512 test seeds for balls, and the centered release plus both sets of 256 die seeds at standard perturbation.

## Paired release test

[Try the first pair at 2×](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?wuji=paced&wujiWide=1#wuji). Switch to **1× offset** and run the same program again. The [published experiment](https://github.com/ImDipsy/heuristic-hands/blob/45ec5ddd429d387a174d81a9b6acdc2f13886058/dice/README.md) draws four numbers once per seed. The standard release varies each coordinate by up to 3 mm and yaw by up to 5°. The second release doubles those offsets to at most 6 mm and 10°. Both start with face 1 up. These are MuJoCo tests of a simulated hand. They establish no hardware success rate.

| Measure | 1× | 2× | Pass only at 1× | Pass only at 2× |
| --- | ---: | ---: | ---: | ---: |
| Lite continuous | 245/256 | 249/256 | 6 | 10 |
| Paced continuous | 244/256 | 214/256 | 35 | 5 |
| Paced strict | 230/256 | 185/256 | 59 | 14 |

Each test uses the same 256 seeds at both scales. A successful roll can still miss a timed stop. The strict test adds a fixed sequence, nine ordered holds and a settled final 3.

* [Pair 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?wuji=paced&wujiSeed=36827279402726#wuji) passes both tests at 1×. At 2× the die makes 1.9782 turns, short of the minimum of two.
* [Pair 19](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?wuji=paced&wujiSeed=41725660553863&wujiWide=1#wuji) still follows the correct face sequence at 2×. It passes the rolling test and misses the first hold.
* [Pair 22](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?wuji=paced&wujiSeed=64613031588472#wuji) misses the seventh hold at 1×. It clears all nine at 2× with identical servo commands.

The selector offers six pairs. To run another, substitute a seed from [the per-pair results](paired.csv) in the link. Use `wuji=lite` or `wuji=paced`. Include `wujiWide=1` to double the offsets. Only the second die split has this option. The centered release and Lite's first test split keep their original settings. Pressing **Paired 1 · 2×** from either loads the first paired seed.

The [upstream simulation](https://github.com/ImDipsy/heuristic-hands/blob/45ec5ddd429d387a174d81a9b6acdc2f13886058/dice/simulate.py) computes all 300 commands before stepping. Both programs use the 50 Hz tick alone. They ignore the supplied release height and third argument. The browser evaluates the same expression when each command is due. **Original** highlights the timing expression and the 20 selected target bytes. **Live trace** shows the browser operations, including the ten 2 ms physics steps per command. Select `packed` to see the actual offsets, target angles, face history and Paced hold durations. A missed flip does not change the policy.

### What matched

The [published trial table](https://github.com/ImDipsy/heuristic-hands/blob/45ec5ddd429d387a174d81a9b6acdc2f13886058/results/dice/paced/trials.csv), unmodified Python evaluators and Chrome agreed on all 1,024 outcomes across two programs and both release scales. The 25 fields returned by the native evaluator matched the published scores exactly. In Chrome the maximum absolute difference across 21,504 numeric score values was 1.17 × 10⁻¹¹. The other four fields per trial matched as strings. These checks cover scores, excluding auxiliary CSV columns such as peak body and command acceleration.

Native MuJoCo and Chrome each ran 3,072,000 steps. All starting poses and applied control digests matched. The positions and velocities matched byte for byte on 1,022 trials. Two Paced trials had floating-point differences.

* Pair 93 at 1× diverged at step 2,916. The maximum distance between die centers was 5.33 × 10⁻⁹ mm or less. Penetration differed by at most 1.80 × 10⁻⁹ mm.
* Pair 198 at 2× differed in joint velocity for four steps, by at most 5.56 × 10⁻¹⁷ rad/s.

All hand–die contact masks matched. The [comparison report](paired.json) includes the environment, digest differences, selected outcomes and the pairs that changed verdict. The [CSV](paired.csv) lists the browser results by seed, with turn counts rounded to six decimals. The browser simulation reads neither file.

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

### Reproduce the paired test

Use the environment, checkout and local server above. The first command creates an empty scratch directory. The final two comparison commands inspect only trials whose state or contact digests differ. Keep the generated files together while checking them.

```sh
scratch=$(mktemp -d)
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export HP_BROWSER=chrome
site=http://127.0.0.1:4348/
nice -n 12 python -B tools/wuji/paired.py "$HANDS" "$scratch/native.json"
nice -n 12 node tools/wuji/paired.mjs "$site" "$scratch"
nice -n 12 node tools/wuji/paired.mjs "$site" "$scratch" --probe
nice -n 12 python -B tools/wuji/differences.py "$HANDS" "$scratch"
diff -u tools/wuji/paired.csv "$scratch/paired.csv"
nice -n 12 node tools/wuji/paired_ui.mjs "$site"
```

The browser worker runs the actual WebAssembly engine and JS policy with the site’s Runner. The reference scores stay in Node. Each physics step checks the call order and records the 20 controls, state and contact summary for hashing. The worker also checks that all commands use the expected time grid. Per-block hashes use the 256 individual lowercase hexadecimal digests in test order, separated by newlines with no trailing newline. The additional stress file contains only 256 release draws. It stores the sine and cosine of half the actual release yaw, as computed by NumPy for the doubled offsets.

The separate UI test exercises both languages at widths from 320 to 1440 pixels. It checks single-step timing, the packed byte highlights, the same release seed at both scales, the two verdicts and navigation back to Pinky.

## Attribution

The policies and simulation logic are adapted from ImDipsy under the [MIT license](../../docs/lab/wuji/LICENSE.txt). The [Wuji Hand 2.1 bare right hand](https://github.com/wuji-technology/wuji-description/tree/21af8a041ede95e8e8c9993db85a2dd7c4646e72/hand2/hand2_1/body) is by Wuji Technology under its [MIT license](../../docs/lab/wuji/Wuji-LICENSE.txt). Preserve both notices with the assets.
