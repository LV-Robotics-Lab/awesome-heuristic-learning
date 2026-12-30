# Writing MNIST in 396 bytes

[Run V4](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?digit=6&ink=4&draw=0#ink396) · [Compare V3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?digit=6&ink=3&draw=0#ink396) · [Original experiment](https://github.com/zirui/evocode/tree/40d7a94ca043237208373d194be26032eb807c36/diffusion) · [Original license](../../docs/lab/ink396/LICENSE-EvoCode.txt)

A class and 21 normal variates are enough to draw one digit. Each of the ten templates fits in nine ASCII bytes. The program shrinks the noise six times. Eighteen values move the nine points, two change the geometry of the sampling grid and the last changes the thickness. A cubic spline sampled at 54 positions supplies the stroke. Pixel intensity falls with distance to the nearest sample.

Choose digit 6, keep the same draw and switch revisions. Version 4 restores an earlier shape for 6 and increases the displacement of the control points. The dashed path previews the effect of the current noise on those points. The solid curve appears when the spline runs. A distance map precedes the final 28 × 28 image. The original Python source and the exact nine bytes used for a digit are visible together in the player through **Original** and **Live trace**.

The live trace follows a JavaScript translation. The browser reads the packed bytes and constants from each pinned 396-byte program. It implements SciPy’s default cubic interpolation by solving the mirror-boundary prefilter equations and sampling at 54 endpoint-aligned positions. The two binary inputs contain only the evaluator’s Gaussian vectors in class-major order, 100 per digit, 21 little-endian float64 values per vector. The sample slider is one-based. A link stores its zero-based index in `draw`. All four development programs receive the same draws. The separate test samples run only on V4.

## What the scores mean

The [original evaluator](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/diffusion/evaluate.py) compares 100 generated and 500 real images per digit. It averages 2 × 2 pixel blocks, combines two radial kernels on squared distance and computes the biased squared maximum mean discrepancy for each class. Reward equals one minus half the mean of those ten discrepancies. It describes a distribution. A single generated image has no individual accuracy or reward.

| Program | Noise scale for points | Development reward | Test reward |
| --- | ---: | ---: | ---: |
| V1 | 0.5 | 0.87123 | — |
| V2 | 0.5 | 0.93569 | — |
| V3 | 0.4 | 0.93055 | — |
| V4 | 0.6 | 0.94675 | 0.94613 |

The native evaluator reproduced the [released scores](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/diffusion/results.jsonl), including each class discrepancy, within 10⁻¹². [Chrome checks](browser.json) cover all 5,000 draws, including the 21 noise outputs, 54 complex curve samples, 784 warped coordinates and 784 intensities per draw. The largest absolute intensity difference was below 1.26 × 10⁻¹⁴. Multiplying by 255 and truncating as in the original PNG writer gave identical values for all 3,920,000 pixels. The studio shows the published batch rewards while it generates individual samples locally.

## Reproduce

Use Python 3.12 with NumPy, SciPy and Pillow, then Node.js with Playwright and Chrome. Provide the four unmodified MNIST gzip files from [the MNIST mirror](https://github.com/fgnt/mnist). The script checks the SHA-256 of the four archives, Python sources, license, evaluator and saved scores before running the pinned code. Keep native reference outputs outside the served folder.

```sh
git clone https://github.com/zirui/evocode.git /tmp/evocode
git -C /tmp/evocode checkout 40d7a94ca043237208373d194be26032eb807c36
python3 tools/ink396/reference.py /tmp/evocode /path/to/mnist /tmp/ink-check
node tools/preview.mjs
```

In another terminal, substitute the URL printed by the preview server if the port differs.

```sh
node tools/ink396/verify.mjs /tmp/ink-check http://127.0.0.1:4176/
node tools/ink396/screen.mjs http://127.0.0.1:4176/
```

`reference.py` also regenerates the two input files, license and manifest. Append `--save` to the numeric check to update `browser.json`.
