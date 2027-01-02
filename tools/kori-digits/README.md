# Two-pixel shifts on MNIST

[Run #167](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?shiftIndex=167&shiftDir=right#kori-digits) · [Inspect #92](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?shiftIndex=92&shiftDir=up#kori-digits) · [Original experiment](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/digits/USAGE.md) · [Verification results](verified.json)

A two-pixel shift turns the 5 in test image #167 into a 3 or a 9 for both programs. The [centering step](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/digits/center.py) moves the center of ink toward pixel (14, 14) and restores the correct prediction in all four directions. In #92 the shift upward has the opposite outcome. Both programs initially recognize the 9 and switch to 4 after centering.

Draw on the left tile or choose any MNIST test index from 0 to 9,999. The highlighted direction is the current input. The two digits on either side of each arrow belong to the 147 B and 154 B programs, in that order. Select any direction to revisit the corresponding calculations. Open a model to read its complete key and inspect ten scores. The lowest score wins. The drawing stays in the browser and has no assumed label.

## What runs

The browser uses Pyodide and NumPy. Kori’s MIT-licensed [center.py](../../docs/lab/kori-digits/center.py) runs unchanged. Each copy moves two pixels from the original, padding with zeros. The repair sees only the shifted image. It weighs each pixel by its intensity, finds the horizontal and vertical offsets, rounds to the nearest integer with ties to even and moves the image again. Cropping can lose ink. If a drawing leaves the frame entirely, the trace skips centering because there is no mass to divide by.

The [147-byte](https://x.com/SolsticeEm73365/status/2137307196853739661) and [154-byte](https://x.com/MilesCranmer/status/2137236204248764563) Python sources come from the [pinned byte archive](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/data.js). Each source passes a SHA-256 check before execution. Both programs use spatial intensity differences, a real inverse Fourier transform and a string of packed numbers. NumPy’s `gradient` measures differences in the image. No training takes place in this test. The byte counts exclude centering.

The worker runs both byte strings unchanged. Because wasm32 NumPy defaults to 32-bit integers, the execution namespace provides a 64-bit `c_[11:21]` exponent column. This reproduces native NumPy’s signed overflow when building the weight matrix. The trace groups each one-line scoring expression into a single display step. Its call list records both gradient calls, the inverse transform and the minimum selection. Select **Original** to read the relevant program.

## Checks

A digit earns one point only if **all four shifted copies** receive the correct label. Each row below uses the same 10,000 original test images.

| Program | Direct | Centered | Newly correct | Newly incorrect |
| --- | ---: | ---: | ---: | ---: |
| 147 B | 5,009 | 9,518 | 4,509 | 0 |
| 154 B | 5,265 | 9,506 | 4,242 | 1 |

Native NumPy matched every flag in [hits.csv](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/digits/hits.csv). The 160,000 shifted predictions cover 10,000 images, four directions, two models and two preprocessing paths. The two unshifted columns per model add 40,000 flags. Chrome also matched the native prediction labels for all 160,000 shifted cases, checked by SHA-256 in 16 ordered batches of 10,000 bytes. The original outcome flags never enter browser inference.

## Reproduce

Use Python with NumPy on a 64-bit host. Supply the original [MNIST test images](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-images-idx3-ubyte.gz) and [labels](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-labels-idx1-ubyte.gz), the [classifier archive](https://raw.githubusercontent.com/paperpaper886/mnist-byte-golf-bench/c3ba9f390b811a86a77c479929c320d5ca96d34e/data.js) and [Kori’s flags](https://raw.githubusercontent.com/koriyoshi2041/heuristic-learning-experiments/1eee18e784b768a96a762386da5f245502f4fa72/extensions/digits/hits.csv). The verifier also accepts raw image and label bytes without IDX headers.

```sh
python3 tools/kori-digits/verify.py t10k-images-idx3-ubyte.gz t10k-labels-idx1-ubyte.gz data.js hits.csv
```

For the browser check, install Playwright and Chrome, serve the project’s `docs` folder locally and pass its URL. Use `CHANNEL=chromium` for Playwright Chromium.

```sh
node tools/kori-digits/browser.cjs http://127.0.0.1:4325/
```
