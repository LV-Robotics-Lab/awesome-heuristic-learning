# Fashion-MNIST with two visual dictionaries

[Run the ankle boot](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fashion=0#four-cv) · [Try a misclassification](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fashion=17#four-cv) · [Numerical checks](check.json)

What happens when Jiayi Weng keeps the algorithm from ImageNet 6.3 and fits it to clothing? The [experiment plan](https://github.com/Trinkle23897/beating-neural-nets/blob/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/plan.md) describes fitting the projections, two 512-component Gaussian mixtures and a ridge classifier on Fashion-MNIST. The program uses learned parameters. Three bits refers to each packed index in the classifier, and other arrays use higher precision.

The browser runs the frozen Fashion-MNIST experiment. Omniglot, CamVid and NYU Depth in the same repository have separate procedures. The browser downloads the two model archives and test data on demand, checks their SHA-256 digests and passes the model and the selected 784 pixels into a worker. The evaluation labels and author rankings stay outside the worker. The [original CUDA code](https://github.com/Trinkle23897/beating-neural-nets/blob/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/author/model.py#L401-L429) and [ten-class adaptation](https://github.com/Trinkle23897/beating-neural-nets/blob/03d967bee58caa0905c6925443251a72d97fabfd/four-cv-tasks/class_controls.py#L26-L52) are available under **Original**.

## Reading a run

1. Select an image from the [Fashion-MNIST test set](https://github.com/zalandoresearch/fashion-mnist), numbered 0 through 9,999. The ten thumbnails show the actual crops, rotations and changes in brightness. The first two views coincide for a square image.
2. Each view goes through two dictionaries, each with an original and mirrored pass across 13 resolutions. The four panels show edge strength, the highest-weight component for each patch in each dictionary, and the first 256 values of the current feature vector. Component hue identifies the pattern and brightness encodes its share. The maps face the same way as the input for comparison. Normal playback keeps the most recent 384-pixel maps visible. **Step line** or **Slow** shows the smaller scales.
3. The worker accumulates Fisher statistics from 1,077,640 patches. It combines the mirrored pairs, aggregates ten 163,840-component descriptors, centers and rescales the resulting vector, then unpacks the three-bit indices and scores all ten classes. The final table compares raw scores and published ranks.
4. **Live trace** groups the operations into pseudocode. **Calls** lists the actual JavaScript and WebAssembly calls for the current view. Normal playback batches completed calls. Single stepping resumes the generator once.

## Numerical comparison

The published single-image rankings in `reference.npz` give **9,361 correct out of 10,000** against the test labels. The WebAssembly check covers **12 images**. It compares the first ten images and two failures, #17 and #25. The entire ordered top five matches the published ranking on all twelve. The largest absolute score difference across 120 scores is **0.0000591** relative to the saved batch output `whole_hard3` in `clothes.npz`. The CPU implementation uses SIMD float32 with explicit half-precision rounding at selected stages. CUDA reduction order and intermediate rounding can change scores and close rankings. No full-test-set browser accuracy is inferred from this check.

## Run the check

Use a recent Node.js with native ESM, Web Crypto and SIMD WebAssembly. Run the following from the repository root. The download command writes six hash-checked files to an empty directory. Model and dataset URLs are listed in [assets.js](../../docs/lab/four-cv/assets.js).

```sh
DATA=$(mktemp -d)
node tools/four-cv/check.mjs "$DATA" --fetch
node tools/four-cv/check.mjs "$DATA" 0 17
node tools/four-cv/check.mjs "$DATA" > "$DATA/check.json"
```

To rebuild the included WebAssembly module, set `WASI_SDK_PATH` to a WASI SDK 35 installation. The checked-in header gives offsets into the two digest-verified NPZ archives. It can be checked before building.

```sh
python3 tools/four-cv/layout.py "$DATA" | diff - tools/four-cv/layout.h
sh tools/four-cv/build.sh
```
