# Panda + Allegro handwriting

[Write 新年好](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?inkSeed=910000&inkAt=first#hl-lab-handwriting) · [Find the first changed command](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?inkSeed=810701&inkAt=split#hl-lab-handwriting) · [Compare every trial](../../docs/lab/inkpanda/pairs.json)

Can a robot pick up a loose marker and reproduce a target image? Choose **Load and run** to run Ziyang Song's [HL Lab task](https://github.com/zysilm/heuristic-learning-lab/tree/5933bddd1261942bdd7af36b4813228f6747e1be/projects/panda_allegro_handwriting) locally. The initial illustration is a frame from the first ink contact in simulation. Loading is optional. It takes a 26.1 MiB [session ZIP](https://github.com/zysilm/heuristic-learning-lab/blob/5933bddd1261942bdd7af36b4813228f6747e1be/sessions/panda_allegro_handwriting/20270101-165415-517bb5.zip) from GitHub and the site's physics, geometry and Python packages. **Open saved ZIP** accepts the same file locally if the download fails.

## What the hand knows

- A 400 × 300 grayscale image gives the desired writing at one pixel per millimetre. The policy extracts centre lines, joins compatible segments and orders its strokes. It has no reference joint trajectory.
- At 100 Hz the simulator supplies joint positions and speeds. The program reads the angles. The initial pen measurement and subsequent samples contain a noisy position and direction. Each of two points on the barrel must be visible to at least one of three fixed cameras. New samples arrive at 10 Hz with a 20 ms delay. This is a simulated pose estimate. No RGB detector runs.
- The program sets seven Panda and sixteen Allegro joint targets in radians. MuJoCo advances five 2 ms substeps for each command. Contact and grip determine the ink and score. Neither the score nor tip force feeds back into the policy.

**Signals** exposes the current observation, joint targets and errors. **Run to** advances the policy to a chosen event. Select a line or use **Step** to review the recorded state. **Calls** counts actual Python function entries and generator resumptions between selected stops. The displayed code uses the original files and line numbers. The trace samples policy and environment operations, including every 2 ms integration, without expanding every loop inside NumPy. The preview accumulates live nib contacts. The final mask and score come from the upstream Pillow rasterizer.

## What counts as a pass

The marker must leave the table under grasp for at least 0.2 s. Writing needs actual tip contact and at least 0.02 N. The hand must end holding the marker clear of the sheet by at least 2 mm for 0.1 s. For **every** glyph, at least 75% of the ink pixels must fall within 2 mm of the target, at least 75% of the target centre line must lie within 2 mm of ink, and ink area must stay within 2.5 times the intended area. **Scores** shows the separate quality score for image match (50%), grip (20%), pressure (15%) and motion (15%). A high score can miss the pass criteria.

### Why did G fail?

On the same two development starts, select **Go Wild! · Compare** and toggle **First** and **Final**. The initial code kept old camera readings across an occlusion. The revision limits the readings to a 1.2 s window, raises the first transfer from 5.1 mm to 7.6 mm, and changes how small marks and loops are sequenced. These changes were bundled. The comparison cannot isolate the contribution of one edit.

| Seed | First changed tick | Largest changed target at that tick in Chrome | G precision in Python | G precision in Chrome |
|---|---|---|---|---|
| 810701 | 879 at 8.79 s | Panda 5, 0.386917 → 0.387059 rad | 67.8% → 97.4% | 67.5% → 97.4% |
| 810704 | 884 at 8.84 s | Panda 2, 1.400841 → 1.400717 rad | 73.7% → 95.8% | 74.0% → 95.5% |

Commands are indexed from zero. The first change affected six joint targets at the same tick in both runtimes. Both early programs failed on G. Both revised starts passed, as in the author's `round1/new.log` and `retest.log`. These two comparisons are **development examples** and stay outside the 140 published trials.

## Reproduction

| Implementation | Published starts | Passed | Mean score |
|---|---|---|---|
| HL Lab, `work/evidence/trials.csv` | All 140 | 140 | 96.384256 |
| Chrome, the same seeds and target images | All 140 | 140 | 96.383859 |
| Native Python, first seed per target | 12 | 12 | 96.273419 |
| Chrome, the same subset | 12 | 12 | 96.282281 |

The 12 target images include 32 starts on 新年好 and 108 across the other 11 images. The mean absolute score difference from the source CSV was 0.006958 points, with a maximum of 0.107377. On the 12 native checks the largest browser difference was 0.055741 points. The largest target difference was 0.003456 rad. For seed 910000 the browser recorded 18,588 ink samples and Python recorded 18,587. The 12 instrumented browser runs reproduced their uninstrumented browser results across 333,775 displayed physics steps, 224,527 ink samples and 836,694 trace events. The browser and native builds differ in numerical details. All these starts are public simulations.

### Run the checks

Use Python 3.12, Node, Playwright and Chrome or Chromium. The measured versions were native Python 3.12.15, NumPy 2.2.6, Pillow 13.0.0, MuJoCo 3.15.0 and Chrome 159.0.8154.113. The gallery ships Python 3.14.2, NumPy 2.4.6 and Pillow 12.2.0 for the web. Use a new temporary directory outside the repository. The driver runs serially and retains native states, commands, per-seed metrics and the new `pairs.json`.

```sh
python -m pip install numpy==2.2.6 Pillow==13.0.0 mujoco==3.15.0
export CHROME=/path/to/chrome
# Set NODE_PATH if Playwright is installed outside this checkout.
ZIP=/path/to/20270101-165415-517bb5.zip
AUDIT=/path/to/new/output-directory
nice -n 12 python tools/inkpanda/reproduce.py "$ZIP" "$AUDIT" --ui
```

The UI checks exercise the pinned bytes through file selection and a locally intercepted download. They check wrong-file rejection, 3D rendering, individual steps, both development policies, English and Chinese layouts and selecting another target. They do not measure GitHub availability. For an optional rebuild, use WASI SDK 35 and Git repositories containing the exact revisions in [the MuJoCo builder](../mj315/build.py).

```sh
python tools/inkpanda/pack.py "$AUDIT/work" --out "$AUDIT/manifest"
python tools/inkpanda/build_wasm.py /path/to/wasi-sdk /path/to/mujoco /path/to/libccd --out "$AUDIT/manifest/mj"
```

### Source boundary

The ZIP must match SHA-256 `ad9400820527fa8ff11634ff37e0eb881ebf13cd081bf68b128dbcc360895dbd`. The browser verifies reviewed members against [the manifest](../../docs/lab/inkpanda/archive.json). It runs the reviewed plaintext and evaluator in a dedicated worker. The original 7,328 and 7,559 byte wrappers are available for inspection. The offline verifier checks that their decoded payloads equal the corresponding 12,962 and 13,507 byte files. The site stores the reviewed digests, [asset notices](../../docs/lab/inkpanda/NOTICE.md), the packed robot, the simulation adapter and the comparison results. The browser obtains the upstream Python and target images from the pinned archive. No uploaded file leaves the device.
