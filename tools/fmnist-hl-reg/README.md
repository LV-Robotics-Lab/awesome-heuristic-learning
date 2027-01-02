# When one coat gets two labels

[Run the comparison](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fashionIndex=12&fashionRound=4#fmnist-hl-reg) · [Source snapshots](https://github.com/zengsihang/hl-regularization/tree/1055692fc2540bee6df8bcfe988bb0f6807e6176/runs/fmnist_hl_reg/history) · [Data and credits](../../docs/lab/fmnist-hl-reg/NOTICE.md)

The middle image is the input in both panels. Example 12 is a coat. In round 4 it becomes a dress when its neighbors join the batch. Pause on the gradient line to see edges from those neighbors. Change the neighbors while keeping the coat fixed, or switch to round 5. The example was picked to illustrate a changed label. All 2,000 test images are selectable by their zero-based position in the locked split.

[Round 4](https://github.com/zengsihang/hl-regularization/blob/1055692fc2540bee6df8bcfe988bb0f6807e6176/runs/fmnist_hl_reg/history/round_04.py#L44) runs SciPy Sobel on a three-dimensional array. Differentiating along width smooths across both height and batch. Only the immediate neighbors contribute, with weights 1, 2 and 1. The first and last images have reflected boundaries. A singleton therefore contributes all three terms itself. [Round 5](https://github.com/zengsihang/hl-regularization/blob/1055692fc2540bee6df8bcfe988bb0f6807e6176/runs/fmnist_hl_reg/history/round_05.py#L44) differentiates only along the two spatial axes. This comparison tests each round with its own fitted weights. Changing the batch within a round holds those weights fixed.

## What runs

Each Python classifier was fitted offline with the author's 500 training examples, using the original ridge solver, nine training shifts and quantization. Each binary stores ten float32 scales, ten float32 biases and 15,160 signed byte coefficients in feature-major order. Original → Weights exposes all three arrays. Original → Python retrieves the pinned source on demand with SHA-256 verification. The source link also works independently of that viewer. The upstream project publishes scripts and results but no release weights or explicit license for redistributing its Python files.

The browser computes both predictions from pixels. The worker never receives labels. It scales and shifts the pixels, computes HOG histograms and appearance features, combines five views, then evaluates ten linear scores. The 58 stops follow calls in [our JavaScript implementation](../../docs/lab/fmnist-hl-reg/engine.js). The comparison reuses preprocessing shared by the two panels. The Calls panel counts direct operations per stop. The filmstrip shows the actual input triplet. Signed image maps use mint for positive and orange for negative. Both panels share the same scale.

## Reproduction

The reference used NumPy 2.4.2 and SciPy 1.15.3 on Apple Silicon. The script runs the author's split builder with seed 42, taking 50 train images and 200 test images per class. The other 200 development examples are excluded from fitting. The test image order matters. The script verifies the original files, fits the classifiers and calls their unmodified predict functions. It computes additional score vectors with the same operations. Triplicating each test image and taking the middle prediction gives the isolated boundary case and is cross-checked against individual Python calls on all 2,000 examples.

| Round | Alone | Original batch order | Labels changed | Maximum finite score error |
| --- | ---: | ---: | ---: | ---: |
| 4 | 1,633 / 2,000 | 1,603 / 2,000 | 191 | 0.00000181 |
| 5 | 1,677 / 2,000 | 1,677 / 2,000 | 0 | 0.00002139 |

The JS and Python decisions agreed in all 8,000 comparisons. The reference and port both produced ten NaNs for round 5 image 1350 in each mode. A rolling mean of squared gradients became slightly negative in a blank region. The viewer flags this case explicitly. NumPy argmax returns class 0, counted as incorrect here. The [report](results.json) lists the two nonfinite cases separately, with 0 denoting alone and 1 the original order. It checks feature error on the first 24 unshifted images in the original batch and score error on all finite outputs. The browser and Python differ slightly in floating-point arithmetic.

Our clean batch accuracies of 80.15% and 83.85% differ from the [archived round results](https://github.com/zengsihang/hl-regularization/blob/1055692fc2540bee6df8bcfe988bb0f6807e6176/runs/fmnist_reg_locked.json) of 79.30% and 85.70%. The reason remains unverified. This exercise covers the two historical 500-example fits. The separate [60,000-example experiment](https://github.com/zengsihang/hl-regularization/blob/1055692fc2540bee6df8bcfe988bb0f6807e6176/fullscale_fmnist.py) uses a different program and training procedure.

From the gallery repository root, use a temporary directory and the four compressed Fashion-MNIST archives in the official data/fashion directory.

```sh
work=$(mktemp -d)
git clone https://github.com/zengsihang/hl-regularization "$work/hl"
git -C "$work/hl" checkout --detach 1055692fc2540bee6df8bcfe988bb0f6807e6176
git clone --depth 1 https://github.com/zalandoresearch/fashion-mnist "$work/data"
python3.12 -m venv "$work/venv"
"$work/venv/bin/pip" install numpy==2.4.2 scipy==1.15.3
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
nice -n 12 "$work/venv/bin/python" tools/fmnist-hl-reg/reference.py "$work/hl" "$work/data/data/fashion" "$work/out"
nice -n 12 node tools/fmnist-hl-reg/compare.mjs "$work/out"
```

The comparison checks the fitted artifacts byte for byte before testing the JS engine. Different BLAS builds may change the fitted arrays. The upstream dependency ranges also permit NumPy versions with different percentile precision.
