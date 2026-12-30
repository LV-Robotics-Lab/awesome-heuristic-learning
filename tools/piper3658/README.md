# PiPER Heuristics in the browser

[LIHUA919’s release](https://github.com/LIHUA919/piper-heuristics/tree/ef6c4ae88a89514ee3686ba79dee8634691d3392) uses the [Copula Lab workcell](https://github.com/copula-lab/intact-zero-hl/tree/6163712ea9c57bcf71b48c3b0063f58a51e15a58) with its own [controller](https://github.com/LIHUA919/piper-heuristics/blob/ef6c4ae88a89514ee3686ba79dee8634691d3392/sim/policy.py). Only that Python file counts toward 3,658 bytes. Its SHA-256 is `d48df1956c85b2e67059f6a2d30d6761de1eb7ce440c62eef3773f30765366f8`.

## Inspect a decision

The selector counts from one. ★ marks the same starts used for the [six filmed trials](https://github.com/LIHUA919/piper-heuristics/tree/ef6c4ae88a89514ee3686ba79dee8634691d3392/evidence/filmed-trials). Each selection starts a fresh simulation. The viewer draws the current MuJoCo bodies with the gallery’s PiPER meshes. Drag to orbit, scroll to zoom, or use **Wide** to see both arms.

| Start | What to inspect |
| --- | --- |
| [Push #318](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=318#piper3658) | As the right arm approaches A, the evaluator pushes the already placed E. **Find response** stops on line 72 during the second pass. PiPER compares the Y error to 10 mm. |
| [Push #296](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=296#piper3658) | J moves during the first approach. **Find response** stops on line 87 at hover. PiPER checks the displacement in the XY plane. |
| [Letters #54](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa&layout=54#piper3658) | The program rotates the grip offset of the first stroke using the observed orientation. |
| [Markers #3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker&layout=3#piper3658) | Two arms insert one marker each. The placement correction includes 0.17 mm for roll. |
| [Earbud #5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods&layout=5#piper3658) | The left arm rotates one earbud into a fixed open case. The right arm stays home. |
| [Cube #2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&layout=2#piper3658) | The grip points are fixed. The two grippers hold the core and a single movable layer on a stand. The evaluator measures the actual turn. |

**Step line** advances a recorded operation in the current 2 ms cycle. **Original** highlights the Python row. The CPython monitoring API reports actual lines, frame entries, generator resumes and returns. The trace also reads the exact suspension points of `run` and its nested `go`. A list iterator can keep `go` suspended on line 52 across many steps. The guide abbreviates the feedback arrays as Kp and Kd. The original arrays remain visible on line 41.

Each invocation of `Policy.step` completes once against fixed observations. Inspection can pause between the resulting events. The command reaches `d.ctrl` only after all such events, and only `mj_step` advances physics. During full-speed playback the source panel retains the latest Python cycle. During a single step through the evaluator it clears the policy cursor. **Find response** computes from reset until the decision itself. **Run to end** uses the same driver.

## Inputs and limits

The controller receives task, arm bases and targets at reset. At each step it gets read-only joint positions and velocities, object centers and rotation matrices from MuJoCo. The seed, force schedule, contact forces and score stay with the evaluator. This tests state feedback in simulation. It does not establish camera-based or physical-robot performance.

The browser instantiates the shared [Copula engine](../copula/README.md). The release’s `sim/env.py`, `sim/letters.py`, `sim/eval.py` and PiPER XML have the same hashes as that workcell. The compressed inputs contain a common MJCF template, randomized reset poses and the evaluator’s disturbance draws. The release applies no extra 5 mm shifts. No commands, motion clips, scores or per-seed outcomes are included in those inputs.

The scoring code is the gallery’s JavaScript translation of [sim/eval.py](https://github.com/LIHUA919/piper-heuristics/blob/ef6c4ae88a89514ee3686ba79dee8634691d3392/sim/eval.py). It checks finite state, warnings, collisions, loaded contact, placement, retraction and 175 consecutive settling steps. On a push it applies horizontal force for 55 steps and measures displacement after 180 steps. Prior grip and lift credit for that letter is then cleared. Both the simulator and the rendered poses use the live state. The scorer reads the same post-step arrays as the Python harness. The renderer updates kinematics separately from the current joint positions.

## Held-out checks

[The published results](https://github.com/LIHUA919/piper-heuristics/tree/ef6c4ae88a89514ee3686ba79dee8634691d3392/evidence/holdout-fresh) cover 500 distinct seeds per task. The [native run](native.json) reproduced every field in all 2,500 records. The [Chrome run](checks.json) reproduced all 2,500 verdicts and durations across 23,158,100 physics steps. Neither run reported a solver warning. The [individual browser records](results.csv) include each seed and any differing fields, with the published value first.

| Task | Native passes | Chrome passes | All fields match in Chrome | Worst final error in Chrome (mm) | Largest difference in reported error (mm) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arrange JEPA | 500 | 500 | 144 | 0.124 | 0.060 |
| Recover after a push | 500 | 500 | 135 | 0.131 | 0.059 |
| Insert markers | 500 | 500 | 495 | 0.078 | 0.001 |
| Seat one earbud | 500 | 500 | 387 | 0.051 | 0.001 |
| Turn one layer | 500 | 500 | 304 | 0.919 | 0.002 |

Native used Python 3.12.15 and NumPy 2.5.5. Chrome 159.0.8154.113 used CPython 3.14.2 and NumPy 2.4.6. Both used MuJoCo 4.2.0. In Chrome, 1,465 of the 2,500 records matched in every field. The other 1,035 differed in continuous measurements or contact counts. For instance, the largest difference in the minimum count of loaded two-finger steps was 9. Final attitude and contact are scored on live simulator values.

Across the push task, 240 pushes hit the active letter and 260 hit an earlier placement. For #318 the scorer measured 40.53 mm of planar motion. On the second pass the program saw a signed Y error of −40.51 mm at step 14,440. For #296 it measured 41.19 mm of planar motion at hover and chose to approach again at step 520.

For the six filmed starts, all 156 phase entries occurred at the published steps. Re-evaluating the 62,820 browser observations in native Python reproduced all 14 components of each command within 6 × 10⁻¹⁴. A second Chrome run reproduced the observation and command hashes. See the [command comparison](actions.json).

The detailed trace checks covered 522,010 steps on those six starts and ten more starts per task. The interface was checked at nine widths from 320 to 1,440 pixels in English and Chinese. Across 105 observed renders, all 2,382 body matrices matched the latest worker messages.

## Reproduce

Use Python 3.12 with NumPy 2.5.5 and MuJoCo 4.2.0 for preparation and native comparisons. Browser checks require Node.js with Playwright and Chrome. Run the commands from this repository’s root with `PIPER` set to the checkout at the commit linked above. The scripts only read that checkout.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1
nice -n 12 python3.12 tools/piper3658/prepare.py "$PIPER"
python3.12 -m http.server 4338 --bind 127.0.0.1 --directory docs
```

In another terminal using the same Python environment, set `OUT` to an empty private directory outside the web root. Each batch invocation resumes from the same folder. The first command runs the six filmed starts. The sample then adds every 50th row starting at 1 for each task. The full run covers all 500 rows per task once.

```sh
nice -n 12 node tools/piper3658/batch.mjs "$OUT" examples
nice -n 12 python3.12 tools/piper3658/actions.py "$PIPER" "$OUT" --save "$OUT/actions.json"
nice -n 12 node tools/piper3658/batch.mjs "$OUT" sample
nice -n 12 node tools/piper3658/batch.mjs "$OUT" full
nice -n 12 python3.12 tools/piper3658/compare.py "$PIPER" "$OUT" --complete --save "$OUT"
nice -n 12 python3.12 tools/piper3658/native.py "$PIPER" "$OUT" --save "$OUT/native.json"
nice -n 12 node tools/piper3658/screen.mjs
```

The optional `--write` flag on `prepare.py` regenerates only the input files, license copies, policy and manifest. The six compressed observation and command captures stay in the private output directory. The action check reads one timestep at a time. Only aggregate reports and scored rows accompany the code. The browser reads no reference reports. Only the offline comparison scripts open the author’s recorded scores.

## Credits

The [MIT license](../../docs/lab/piper3658/LICENSE.txt) covers the 2026 Copula Lab workcell and PiPER Heuristics contributors’ controller. The [model license](../../docs/lab/piper3658/PiPER-LICENSE.txt) credits RosenYin, 2024, for the AgileX PiPER MJCF derived from MuJoCo Menagerie. The gallery reuses the [existing PiPER display geometry and notices](../copula/README.md). The upstream [credits](https://github.com/LIHUA919/piper-heuristics/blob/ef6c4ae88a89514ee3686ba79dee8634691d3392/NOTICE.md) also cover the films, which are outside this runner.
