# Comparing two pose policies on 11M-ACT

[Run Gerald’s controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&revision=gerald-strong&layout=1#kori-five) · [Run Shuai on the same cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&revision=strong&layout=1#kori-five) · [Per-trial comparison](comparison.csv) · [Summary](summary.json) · [Source calls](calls.json)

On the first strong cube push, both controllers turn a layer by −90°. Gerald leaves the cube standing. Shuai leaves it upside down. The test checks the base orientation, height and tool clearance as well as the joint angle. For an example in the other direction, try the same strong push on [letters #29 with Gerald](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&revision=gerald-strong&layout=29#kori-five) and [with Shuai](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&revision=strong&layout=29#kori-five).

Choose the same task, push condition and start number in the two 11M-ACT groups. Four tasks share 80 starts apiece across the clean, mild and strong settings, giving **960 public tests per policy**. Page starts 1–80 correspond to Gerald’s indices 0–79 and the [original 11M-ACT case IDs](https://github.com/rippuzzle/11M-ACT/blob/8533bf30343477ed0408229fa8af19685395bbd8/test/cases.json) 720–799. Shuai’s additional two-push experiment, replay and 300-start sets have their [own checks](../kori/README.md).

## What the page executes

[Gerald’s 2,545-byte file](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/push/pose.py) stores compressed Python in a Latin-1 string. Its decompressed bytes match [pose_src.py](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/push/pose_src.py) exactly. The viewer verifies and executes that 6,160-byte plain source. The download in **Original** retains the exact packed bytes. The package check parses the entire wrapper, replaces just the data literal in the syntax tree and checks the two operations against a fixed template. It restores the literal’s Latin-1 bytes and limits raw DEFLATE output to the published size. This establishes source identity. We executed the reviewed plaintext in both environments and did not execute the self-extracting file. The size excludes the simulator, Python, NumPy, SciPy, the task harness and the viewer. [Shuai’s 5,035-byte controller](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/five/controller.py) is plain Python. Those byte counts measure different packaging.

Both programs receive the task name and direct access to simulation poses. Neither needs camera images. The scene contains two PiPER arms in MuJoCo 4.2.0. A Python generator sends 16 actuator targets at 20 Hz. Each decision spans twenty 2.5 ms physics steps. The [original benchmark](https://github.com/rippuzzle/11M-ACT/blob/8533bf30343477ed0408229fa8af19685395bbd8/sim/__init__.py) clips targets, interpolates them over five blocks and applies prescribed forces and torques. The [CPU evaluator](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/five/simulate.py) requires ten successive successes at the end and rejects invalid positions or a peak absolute velocity above 50.

Gerald uses the same inverse-kinematics workspace for both arms. The bridge runs MuJoCo kinematics once per request, then updates all referenced tool transforms in place. The cube policy uses the movable face’s position during the handover. For the two markers the generator advances both hands before yielding their combined command. CPython reports each generator start and resume. **Original** points to the active yield, which can stay on a single line for many commands.

## Rerun and comparison

The [input audit](inputs.json) matched all 320 integration states, goal coordinates, fixed placements, four XML models and the PiPER mesh bytes against the original archives. It also verified every force schedule against Gerald’s records. The 640 pushed trials contain 298,400 samples of seven force and torque values. Each binary64 sample matched the published input exactly. Neither the benchmark’s [demonstration data](https://github.com/rippuzzle/11M-ACT/releases/tag/v1.0) nor its video supplies commands to the viewer.

The native test used CPython 3.12.15 on macOS arm64, MuJoCo 4.2.0, NumPy 2.4.6 and SciPy 1.18.1. **880 of 960** attempts passed. Verdicts, step counts and final-ten counts matched [all 960 published pose records](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/results/push/pose-public.jsonl). All common fields matched for 847 trials. Reported end poses differed in 110 trials, peak speeds in three and displacement in two. These sets overlap.

The paired native runs give 694 cases in which both controllers passed, 186 in which only Gerald passed, 24 in which only Shuai passed and 56 in which neither passed. Each cell below shows **Gerald / Shuai** passes out of 80. The [Shuai results](../kori/browser.csv) come from the same native setup. The largest gains are on the cube and markers. Shuai does better on letters under strong pushes.

| Task | Clean | Mild | Strong |
| --- | ---: | ---: | ---: |
| Letters | 80 / 80 | 74 / 73 | 53 / 60 |
| Cube | 80 / 80 | 80 / 34 | 55 / 10 |
| Markers | 80 / 80 | 78 / 52 | 74 / 24 |
| Earbud | 80 / 80 | 66 / 65 | 80 / 80 |

We [reran all 960 Shuai tests](regression.json) in Chrome with the new controller option installed. All command array hashes, step counts, final-ten counts and verdicts matched the [existing Chrome report](../kori/browser.csv).

The browser run uses Chrome 159.0.8154.113 with CPython 3.14.2, NumPy 2.4.6, SciPy 1.18.0 and MuJoCo 4.2.0 compiled to WebAssembly. Chrome also passed **880 of 960** trials. All verdicts and final-ten counts matched native results. The two runs stopped on the same decision in 959 trials. Both failed the velocity check on [letters, strong push #18](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&revision=gerald-strong&layout=18#kori-five). Native stopped after 179 decisions with a peak absolute velocity of 50.0917. Chrome stopped after 180 with a peak of 50.4166. Both exceeded the limit of 50. Their final positions in that failed trial differed by up to 1.548 m.

Both browser policies use the same [11M-ACT adapter](../../docs/lab/kori/world.js). MuJoCo integrates the scene. JavaScript applies rate limits and scores the resulting states. Native NumPy adds the limited increment to the starting target and subtracts that starting target again before dividing by five. The adapter divides the limited increment directly. These expressions can round differently. We did not isolate a single cause for the trajectory differences.

The command streams were never bit-identical for an entire episode. Across the 842,895 common decisions, all joint and jaw target differences stayed within 10⁻⁶ for 897 of the 960 episodes. The maximum absolute joint difference was 3.3024 rad and the maximum jaw difference was 5.19 mm. These occurred on failed strong letter pushes. For the single length mismatch, the comparison stops before Chrome’s extra command.

[comparison.csv](comparison.csv) aligns each author record, native run, Chrome run and the [Shuai baseline](../kori/browser.csv) by task, force group and index. Position errors are the largest Euclidean differences over tracked body centres. The native evaluator rounds those centres to five decimal places in metres. Command differences cover all 16 targets through the last decision executed in both environments, with revolute angles in radians and finger positions in metres. After an early stop, the unused part of each planned horizon is zero-filled for hashing. The first differing decision uses a threshold of 10⁻⁶ in each target’s own units. A blank value means no target crossed that threshold. Separate SHA-256 columns cover the little-endian binary64 arrays. The reviewer reads native commands in Node only after Chrome returns its independently computed episode.

## Other published results

[Source record checks](records.json) cover two additional comparisons. The [camera policy](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/push/camera_src.py) passed 824 of the 960 public tests in the author’s results. It receives the task, fixed arm geometry, joint readings and three 160 × 120 RGB images on request. Its [published evaluation used a CUDA rasterizer](https://github.com/rippuzzle/11M-ACT/blob/8533bf30343477ed0408229fa8af19685395bbd8/sim/render.py). The [released CPU check](https://github.com/geraldpeng6/robot-homework/blob/4da5b97aa21bb40cde0b867089b57970fafcbe5c/push_check.py) instead renders with MuJoCo, then downsamples from 320 × 240 using OpenCV. The author warns that this can change individual outcomes. Only the two pose controllers run here.

On [2,400 additional trials](https://github.com/geraldpeng6/robot-homework/tree/4da5b97aa21bb40cde0b867089b57970fafcbe5c/results/push), the records show 2,206 passes for Gerald’s pose program, 1,791 for Shuai’s, 2,044 for the camera program and 998 for the single-task ACT networks. Those policies use different inputs. We matched all four record sets by task, group and seed. The ACT and camera records also agree on all listed initial-state hashes and disturbance parameters. Each task uses 200 seed values across three groups. The 2,400 reported initial hashes are distinct. The pose records omit these hashes and the release does not specify how to reconstruct the complete new states from those seeds. These numbers are recounts of the author’s records. They are excluded from our live and rerun totals.

## Reproduce the checks

Use the pinned repositories below. The [benchmark scenes](https://github.com/rippuzzle/11M-ACT/tree/8533bf30343477ed0408229fa8af19685395bbd8/sim) load from upstream with digest checks in the browser. For offline tests, ACT_ROOT lets Playwright serve those same XML files from disk. The pose policy retains the [Gerald](../../docs/lab/kori/LICENSE-Gerald.txt) and [Shuai](../../docs/lab/kori/LICENSE-Policy.txt) notices. The [mesh license](../../docs/lab/kori/LICENSE-PiPER.txt) applies to the PiPER meshes.

From the gallery checkout, create the three source trees and run these commands with Python 3.12, Node.js, Playwright and Chrome available.

```sh
export WORK="$(mktemp -d)"
export GERALD="$WORK/robot-homework" SHUAI="$WORK/study" ACT_ROOT="$WORK/11M-ACT"
git clone https://github.com/geraldpeng6/robot-homework.git "$GERALD"
git -C "$GERALD" checkout --detach 4da5b97aa21bb40cde0b867089b57970fafcbe5c
git clone --filter=blob:none --sparse https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$SHUAI"
git -C "$SHUAI" sparse-checkout set five
git -C "$SHUAI" checkout --detach 1eee18e784b768a96a762386da5f245502f4fa72
git clone --filter=blob:none --sparse https://github.com/rippuzzle/11M-ACT.git "$ACT_ROOT"
git -C "$ACT_ROOT" sparse-checkout set sim test
git -C "$ACT_ROOT" checkout --detach 8533bf30343477ed0408229fa8af19685395bbd8
python3.12 -m venv "$WORK/venv"
export PY="$WORK/venv/bin/python" TAPES="$WORK/commands"
"$PY" -m pip install mujoco==4.2.0 numpy==2.4.6 scipy==1.18.1
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
"$PY" tools/gerald-push/records.py > "$WORK/records.json"
"$PY" tools/gerald-push/inputs.py > "$WORK/inputs.json"
"$PY" tools/gerald-push/native.py --tapes "$TAPES" > "$WORK/native.jsonl"
```

Serve the gallery with `node tools/preview.mjs 4216`. In the original shell, keep the commands directory outside the web root.

```sh
export BASE=http://127.0.0.1:4216/ HP_BROWSER=chrome
node tools/gerald-push/browser.mjs > "$WORK/browser.jsonl"
"$PY" tools/gerald-push/report.py "$WORK" "$WORK/results"
node tools/gerald-push/ui.mjs
POLICY=shuai node tools/gerald-push/browser.mjs > "$WORK/shuai.jsonl"
"$PY" tools/gerald-push/regression.py "$WORK/shuai.jsonl" > "$WORK/regression.json"
```

Use `-n 1` with the native script and `1` as the browser script’s argument for one start per task and condition. The report requires all 960. [calls.json](calls.json) lists the Python generator call paths and suspension lines observed on the first public start in each condition.
