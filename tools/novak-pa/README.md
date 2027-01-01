# SO-101 arranges P and A

[Watch the first weak grip](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?foam=pa&seed=100&cue=grip#novak-jepa) · [Inspect the retry](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?foam=pa&seed=100&cue=retry#novak-jepa) · [Inspect the missed A](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?foam=pa&seed=109&cue=end#novak-jepa) · [Run seed 116](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?foam=pa&seed=116&cue=end#novak-jepa) · [Compare the 20 starts](../../docs/lab/novakfoam/pa/pairs.json) · [Four-letter JEPA](../novakfoam/README.md)

Aiden Novak's [V9 experiment](https://github.com/AidenNovak/open-heuristic-lab/tree/2f4e9131e28b3643a95fdcc06b37d0d239d1667c/03-heuristic-learning-experiments/exp4-pa-speed-compression) gives the SO-101 a red P and a yellow A. Both letters should face upright on the mat, P on the left. The 21,827-byte count covers `policy.py`. The camera, calibration, simulator, geometry and Python packages are separate.

## How a failed grasp changes the next one

1. The overhead camera supplies 1280 × 720 pixels. The detector maps the mat to a millimeter grid, isolates colors and fits rotated templates. Open **Masks** to see the current observations, template fit and two target circles.
2. The planner considers grasping individual strokes, moving directly to a goal or clearing space first. It solves the joint targets and checks reach, neighboring foam and past attempts. A planned move has 14 named waypoints. Jaw and joint readings can shorten or change it.
3. Seeds 100, 106, 112 and 118 impose a weak first grip. The environment limits the jaw to ±0.001 N·m. On the first close of native seed 100, the encoder reads 2,112 ticks but the load reaches just 1 unit against a required 50. The arm releases, retreats and takes another photo. The failed grip goes into the planner's memory.
4. At the end, five samples spanning 1.6 seconds must pass the camera and simulator checks separately. The position limit is 25 mm and the angle limit is 18°. Maximum drift is 4 mm and 4°. Both letters must remain flat, in order and clear of each other.

**Live trace** stops at selected expressions the interpreter actually ran. **Calls** shows the Python paths between stops. The target updates every 20 ms. Ten 2 ms MuJoCo steps follow each update. The pose comes from this same solver, with a separate display state for the camera. The evaluator alone reads object poses. In browsers with JSPI the worker can pause inside Python. Other browsers calculate the run locally before stepping through the resulting events.

## What matched

| Test | Passed | Attempts to move letters | Failed starts |
|---|---:|---:|---|
| Published simulation and native rerun | 19/20 | 103 | 116 |
| Independent Chrome camera and MuJoCo | 19/20 | 102 | 109 |

The native run reproduced the published physical scores exactly on all 20 starts. The fixed set includes six [regression layouts](https://github.com/AidenNovak/open-heuristic-lab/blob/2f4e9131e28b3643a95fdcc06b37d0d239d1667c/03-heuristic-learning-experiments/exp4-pa-speed-compression/regression_1798775843694833000.jsonl) numbered 103, 106, 108, 110, 114 and 115. V5 and V9 give the same seed numbers different objects, targets and trial conditions. Their pass counts describe different tasks.

The browser renders a new overhead image from the MuJoCo scene. The display camera can orbit independently. WebGL rasterization, lighting, OpenCV versions and floating-point contact dynamics can change the estimated centers, chosen picks and verdict. In Chrome 159.0.8154.113 the independent controller advanced 1,399,650 physics steps. Equal totals hide two changed verdicts. On seed 109, both letters reached their targets but the camera missed the A. On 116, native execution stopped after four attempts with A 141 mm off target. The browser took two more attempts and passed. Even two successful runs can differ. On 104 they selected different strokes on the seventh move and finished after 23 and 20 attempts respectively.

Two separate checks help locate the difference. Given the same native detections and grip outcomes, the browser planner matched all 123 choices, including 20 stops, with zero difference in pick and drop coordinates. Given the same native motor commands and jaw limits, MuJoCo in the browser advanced 1,402,750 steps. At all 138,615 step-call boundaries, the maximum absolute difference was zero for joint positions, body positions, rotation matrices and actuator forces. These controls isolate the camera and perception differences. The independent runs above use the browser's own pixels and commands.

On seeds 100, 116 and 119 we checked each trace stop against the simulation clock, verified that every motor command led to a physics step group and compared the final result with a fresh run without pauses. All three matched. The linked comparison file records the counts for each type of stop.

## Physical trials

Novak's [hardware report](https://github.com/AidenNovak/open-heuristic-lab/blob/2f4e9131e28b3643a95fdcc06b37d0d239d1667c/03-heuristic-learning-experiments/exp4-pa-speed-compression/REPORT.md) records 9/10 passes after earlier hardware feedback. Trial 5 aborted during release and counts as a failure. Applying the earlier, stricter tolerances to the same saved observations gives 7/10. Both letters began outside tolerance in only two trials. The gallery runs the simulation, with no hardware interface.

## Reproduce

Check out revision `2f4e9131e28b3643a95fdcc06b37d0d239d1667c` of the linked repository. Set `EXP` to its `03-heuristic-learning-experiments/exp4-pa-speed-compression` directory. The commands below run from the gallery root. Set `OUT` to an empty scratch directory. Native checks used Python 3.12.15, MuJoCo 3.15.0, NumPy 2.2.6 and OpenCV 5.1.0 with a working offscreen renderer. Packing also needs Pillow. Browser checks use Node.js, Playwright and Chromium. Set `CHROME` to choose a local browser executable.

```sh
tools="$PWD/tools/novak-pa"
(cd "$EXP" && python "$tools/native_pa.py" "$OUT/native")
python "$tools/pack.py" "$EXP" --out "$OUT/pa"
node "$tools/check.mjs" "$OUT/native" "$OUT/browser" --physics
node "$tools/check.mjs" "$OUT/native" "$OUT/browser"
node "$tools/check.mjs" "$OUT/native" "$OUT/browser" --trace 100 116 119
node "$tools/fixed.mjs" "$OUT/native" "$OUT/browser"
python "$tools/report.py" "$EXP/holdout_v9_1798775843694833000.jsonl" "$OUT/native" "$OUT/browser" "$OUT/pairs.json"
node "$tools/ui.mjs" "$OUT/screens"
```

The [source files](../../docs/lab/novakfoam/pa/src) include the original policy, scene builder, layout sampler, simulation loop, calibration, MIT license and model license. The packer verifies the simulation inputs against the author's frozen SHA-256 list. It reuses the SO-101 mesh archive and stores a lossless model delta for each layout. The browser checks the generated XML and compiled model hashes before running. Reference angles and densities may differ by a single unit in the last place between the two math libraries. The binding verifies that tolerance and substitutes their native decimal spellings before hashing the XML. A thin binding exposes the jaw force and its limit using offsets from that same aligned model build. Native control records stay in the scratch directory. They are only used to diagnose numerical differences. The optional video writer is disabled during the simulation.
