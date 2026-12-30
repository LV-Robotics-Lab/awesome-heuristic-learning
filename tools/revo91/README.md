# One byte per joint

[Run zirui’s 91-byte controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ballPolicy=91#ball) · [Original program](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/revo3/controller.py) · [Evaluation loop](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/revo3/lab.py) · [Published results](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/revo3/results.txt) · [Browser comparisons](report.json)

A byte sets both the resting command and the phase of one motor. Every 2 ms the controller uses the simulation clock to write 21 targets. The ball’s pose, velocity and contacts feed only the evaluator. In **Explain**, select an actuator to see its waveform. The marker updates when the controller writes the command. The hand moves when MuJoCo advances. **Original** maps each live operation back to its source expression or the corresponding line of the evaluator. The browser executes the [numerical port](../../docs/lab/ball/revo91.js) and MuJoCo 4.2.0 in WebAssembly.

The [103-byte example](../ball/) remains the default for One ball. Both experiments use identical scene XML and mesh files. The earlier example runs MuJoCo 3.15.0 and estimates signed turns from joint velocity. The two turn totals use different scoring windows and calculations.

## Twenty seconds in simulation

The [author’s test](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/revo3/lab.py#L93-L106) counts signed world-Z turns from ball.cvel[2] after 200 startup steps. At each step the evaluator checks the distance from the model’s original ball center. It stops at 70 mm, a nonfinite position or a clock that fails to advance. The score subtracts seconds without ball contact, including startup. A passing run retains the ball for 20 s and makes at least one net turn. Static and low amplitude are controls reported separately.

| Program | Bytes | Net turns | Steps without contact | Peak displacement |
|---|---:|---:|---:|---:|
| [Static](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ballPolicy=91&ballTrial=static#ball) | 9 | −0.00104 | 26 | 25.31 mm |
| [Low amplitude](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ballPolicy=91&ballTrial=low#ball) | 92 | 3.60557 | 26 | 30.09 mm |
| [Original start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ballPolicy=91#ball) | 91 | 11.62153 | 42 | 30.72 mm |

The 91-byte controller passed all ten shifted starts, ranging from [10.30125](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ballPolicy=91&ballTrial=3#ball) to [12.28010](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ballPolicy=91&ballTrial=2#ball) turns. The menu numbers follow the author’s order. Each offset comes from NumPy’s full-precision uniform sample in ±3 mm per axis with seed 7. The displayed coordinates are rounded. This test covers these eleven simulated starts and the two reference controls.

## Validation

The pinned Python evaluator reproduced every field in the published results on macOS arm64 with Python 3.12, MuJoCo 4.2.0 and NumPy 2.6.0. Chrome matched all 130,000 post-step records, including 2,730,000 control values. Each digest in [report.json](report.json) covers 10,000 consecutive rows of 82 little-endian binary64 values. A row holds simulation time, all 21 controls, 28 positions, 27 velocities, ball XYZ, signed Z angular velocity and a 0/1 indicator of absent ball contact. The test checks final scores, peak distances and verdicts separately.

The physics build matters over long contact sequences. An initial trial with the general-purpose 4.2.0 WebAssembly package matched every motor command but diverged in joint position by about 1.7 × 10⁻¹⁸ at step 39 and finished at 10.51306 turns. The shipped [engine build](build.py) follows the arm64 wheel’s separate multiply and add rounding and uses the shared [hinge trigonometry](../mj36/trig.c). It also keeps a separate data buffer for rendering. Exact agreement was checked on the reference platform. A different native build can accumulate different trajectories.

Serve the repository’s docs directory, install Playwright with Chrome, and activate a Python environment with the upstream pins. Point the following commands at a checkout of [zirui/evocode](https://github.com/zirui/evocode/tree/40d7a94ca043237208373d194be26032eb807c36) at the linked commit.

~~~sh
E="$checkout/revo3"
python3 tools/revo91/native.py "$E" nominal
PYTHON=python3 node tools/revo91/check.mjs "$E" http://127.0.0.1:4198/
node tools/revo91/browser.mjs http://127.0.0.1:4198/
HP_BROWSER=chrome node tools/ball/browser.mjs http://127.0.0.1:4198/
~~~

The native script verifies the 156 input files before importing the original evaluator. It runs one case at a time. The full check alternates native calls and browser trials and keeps at most one temporary trajectory. `browser.mjs` checks the two interface languages, trace stepping, source spans, actuator marker, switches between engines and URL cleanup.

## Rebuild

Use WASI SDK 35.0, [MuJoCo 4.2.0](https://github.com/google-deepmind/mujoco/tree/de0e1b204e988a2a014e24dcf17883f272fc119c) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8). The source digests are checked before compilation. The following commands compare the regenerated artifacts with those on the site. Add `--write` to regenerate them.

~~~sh
python3 tools/revo91/build.py "$wasi35" "$mujoco" "$libccd"
python3 tools/revo91/prepare.py "$E"
~~~

The scene compiler reads the original XML and all 148 assets. To save bandwidth, [prepare.py](prepare.py) stores a lossless binary difference against the existing sphere example. The [loader](../../docs/lab/ball/revo91-world.js) reconstructs and verifies the entire 4.2.0 model before instantiating it. The simulation uses only this model. The browser needs no trajectories or test outputs.

[zirui’s license](../../docs/lab/ball/LICENSE-zirui.txt) covers the programs and evaluator. [Lixin Xu’s scene notice](../../docs/lab/ball/LICENSE.txt) credits BrainCoTech/RevoSysID. The physics library notices for [MuJoCo](../../docs/lab/vendor/mj315/MuJoCo-LICENSE.txt) and [libccd](../../docs/lab/vendor/mj315/libccd-LICENSE.txt) are shared with the original hand demo.
