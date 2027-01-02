# Omniglot · one example per class

[Try query 03](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?glyph=2#omni) · [Inspect a mistake](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?glyph=0#omni) · [See all 400 score comparisons](check.json)

Can you pick the same character drawn by another person? Each of the twenty cards shows the only training example for its class. The query is a different drawing. Choose an image from the first [Omniglot episode](https://github.com/brendenlake/omniglot/tree/master/python/one-shot-classification) to see Jiayi Weng’s weighted ridge classifier make a match. The cards follow the dataset’s 01–20 numbering. The URL, code and JSON use indices 0–19.

## Scope and results

This is the `whole_hard` variant of [Weng’s one-shot experiment](https://github.com/Trinkle23897/beating-neural-nets/blob/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/one_shot.py). The comparison uses the two dictionaries fitted to the background alphabet split, then just twenty labeled examples to fit the classifier for this episode. The separate supervised background-class variant uses a different representation.

| Check | Result |
| --- | --- |
| Top choice agrees with Weng on the first episode | 20/20 |
| Correct against the dataset labels on that episode | 15/20 for both implementations |
| Maximum absolute difference over 20 queries × 20 scores | 0.00000460 |
| Published choices checked against all twenty episodes | 256/400 correct |

The first three checks run the browser’s WebAssembly and JavaScript in Node.js. The last row recounts the author’s archived results. Only episode 1 runs here. The browser can differ from CUDA at rounding boundaries because floating-point reduction order differs.

## What the browser computes

1. **Fit.** The [support bank](../../docs/lab/omni/support.gz) caches one 163,840-component descriptor per training example. It contains no test pixels, labels or scores. To reproduce it, the preparation script obtains the twenty original images, generates the paired OpenCV views with seed 0 and runs the same WebAssembly encoder as the query. It combines the quantized first view with 0.85 times the second and stores signed values in the range −31 to 31.
2. **Solve.** For each run, compute the centered Gram matrix from the support bank. Set the regularizer to 1.5 times its trace divided by 163,840. Weng’s [small-sample solve](https://github.com/Trinkle23897/beating-neural-nets/blob/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/heads.py) uses 26 for the positive weight and 31 for each negative. Divide each row and its target by its weight, then run a Cholesky solve and calibrate on the training scores.
3. **Describe.** The worker receives the selected 105 × 105 image and makes ten views. For each view it runs both dictionaries, two orientations and thirteen image scales. The previews show the largest scale for each pass, aligned with the query. **Calls** records the operations within the current view. Each query uses 1,077,640 patches. The encoder uses the grayscale specialization of the [same Fisher algorithm](../four-cv/fashion.cpp), with Omniglot’s image dimensions, crop sizes and half-precision output.
4. **Choose.** Compare the centered descriptor with the twenty examples, apply the fitted coefficients and calibration factors and return the highest score. Only then does the page compare this choice with the dataset label and [Weng’s published scores](https://github.com/Trinkle23897/beating-neural-nets/blob/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/predictions/omni/pred.npz). The worker never receives these answers.

## Reproduce the checks

Use a recent Node.js with native ESM and SIMD WebAssembly, Python with NumPy and OpenCV, and an empty working directory. The recorded support views used NumPy 2.2.6 and OpenCV 4.12.0. Run these commands from the repository root.

```sh
DATA=$(mktemp -d)
node tools/omni/download.mjs "$DATA"
python3 tools/omni/prepare.py "$DATA"
node tools/omni/encode.mjs "$DATA"
node tools/omni/check.mjs "$DATA" > "$DATA/check.json"
```

The download script verifies the three upstream [file digests](../../docs/lab/omni/data.js). The encoder regenerates the support bank in the site directory and writes query descriptors only under `$DATA`. An optional `--support-only` flag skips the test queries. The SHA-256 of the uncompressed bank is `7f09d25a9d3ec192a5eafb1199f7463fc0b1578431a28f923113de4b40875bd2`.

To rebuild the included WebAssembly binary before encoding, set `WASI_SDK_PATH` to a WASI SDK 35 installation and run `python3 tools/omni/build.py`. The build reuses the Fashion-MNIST encoder source and substitutes the [Omniglot preprocessing](https://github.com/Trinkle23897/beating-neural-nets/blob/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/encode.py). The model and original dataset are downloaded when needed.
