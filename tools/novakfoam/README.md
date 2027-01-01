# SO-101 spells JEPA

[Run the grasp retry](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=100&cue=retry#novak-jepa) · [Inspect a template match](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=100&cue=fit#novak-jepa) · [Compare move five](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=101&cue=split#novak-jepa) · [Per-layout results](../../docs/lab/novakfoam/pairs.json)

Aiden Novak's [frozen experiment](https://github.com/AidenNovak/open-heuristic-lab/tree/9ce2ef81f6fa6ebe1620b91a92fb8a2b37896b8d/03-heuristic-learning-experiments/exp2-jepa-rearrangement) uses a calibrated overhead camera. The planner chooses a letter, a grasp and either the goal or a temporary location. It checks a second image after each attempt and can avoid a grasp that slipped. Layout 100 illustrates why. P travels only 0.8 mm of a planned 73.3 mm on move five.

## What runs

The [worker](../../docs/lab/novakfoam/engine.js) imports the author's Python files unchanged. A small MuJoCo binding loads a binary scene for the selected seed and advances the 2 ms solver in Wasm. A separate WebGL camera renders the view used by the detector. Changing the visitor's view never moves this camera. The initial state, calibration, object shapes and randomization constants are fixed by the experiment. The policy receives no stored actions or ground-truth object poses. Ground truth is used by the evaluator.

Python monitoring records the actual call chain at selected source lines. A 50 Hz control update spans ten physics steps. Each attempt has nine named targets, with multiple control updates per target. Browsers with JSPI can suspend inside Python. On other browsers, the worker computes the episode locally before stepping through its events. The comparison table is loaded by the UI only.

## What matched

| Simulation test | Passed | Moves | Failed seeds |
|---|---:|---:|---|
| Published and native rerun | 17/20 | 312 | 102, 103, 118 |
| Chrome with a fresh camera and physics | 16/20 | 360 | 101, 102, 116, 118 |

Seeds 100–119 share the same initial poses and randomization values. The runs agree on 17 final verdicts. Ten follow the same sequence of letters, grasp indices and temporary placements. This comparison does not establish identical joint trajectories. A small difference in the edge of a mask can change a later grasp. The recorded browser test used Chrome 159 with SwiftShader and four camera samples. Results can depend on the renderer.

A separate diagnostic holds the 683 camera observations fixed and reruns detection, planning and inverse kinematics. With native OpenCV 5.1 and browser OpenCV 4.11, 325 of 331 decisions match. Matching both libraries to 4.11 yields agreement on all 331 choices, including decisions to stop. Across 2,808 six-axis targets the largest absolute difference was under 9 × 10⁻¹⁶ rad. This test isolates the same-image computation. It does not remove closed-loop rendering or contact differences.

The [hardware log](https://github.com/AidenNovak/open-heuristic-lab/blob/9ce2ef81f6fa6ebe1620b91a92fb8a2b37896b8d/03-heuristic-learning-experiments/exp2-jepa-rearrangement/real_newmat_eval10_v5.jsonl) has two trials and one success. The real arm uses a separate visual test with a different drift tolerance. None of the commands below connects to hardware.

## Repeat the checks

Use the pinned checkout with its full assets, Python 3.12.15, MuJoCo 3.15.0, NumPy 2.2.6, OpenCV 5.1.0 and Pillow. Use a second environment with the same NumPy and OpenCV 4.11.0 for the matched-library check. Install Playwright for Node and Chrome. Start `node tools/preview.mjs 4295` in a separate terminal.

```sh
tool="$PWD/tools/novakfoam"
lab="$PWD/docs/lab/novakfoam"
work=$(mktemp -d)
src="$CHECKOUT/03-heuristic-learning-experiments/exp2-jepa-rearrangement"
base=http://127.0.0.1:4295/
export OPENCV_FOR_THREADS_NUM=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
cd "$src"
python "$tool/build.py" "$src"
python sim_env.py --seeds 100..119 --out "$work/native.jsonl" --save-videos 0
python "$tool/capture.py" "$work/frames"
python "$tool/paired.py" "$work/frames"
node "$tool/paired.cjs" "$work/frames" "$base"
"$PYTHON_WITH_CV411" "$tool/aligned.py" "$work/frames"
node "$tool/check.cjs" "$base" "$work/browser.jsonl"
node "$tool/check.cjs" "$base" "$work/traced.jsonl" --trace 100
python "$tool/report.py" "$src" "$work" "$work/browser.jsonl" "$work/pairs.json"
diff -u "$lab/pairs.json" "$work/pairs.json"
```

`build.py` verifies the freeze file and rebuilds the scene deltas against the shared SO-101 binary. Use `--out` with a temporary directory to inspect the assets without changing the gallery. `--trace` compares every returned result field against a second run with monitoring off. The larger per-frame diagnostic files stay outside the gallery.

[Original code license](../../docs/lab/novakfoam/src/LICENSE.txt) · [Robot model license](../../docs/lab/novakfoam/src/model-LICENSE.txt) · [Source and model digests](../../docs/lab/novakfoam/models.json)
