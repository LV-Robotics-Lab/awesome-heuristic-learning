# EthanolLevel · Seven lines for four concentrations

[Open the experiment](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ethanol-window) · [Original program](https://github.com/troy-writes-code/ethanol-in-7-lines/blob/439c94b1b1b794add5d1607d347da0983bfa5d5f/ridge958.py) · [Browser checks](verification.json)

A spectrograph measured each bottle at 1,751 channels. Which of four ethanol concentrations best fits a new spectrum? The test bottles differ in type from the training bottles. The author’s search selected channels 1200 through 1669, counted from zero. Ridge regression then learns the 470 coefficients from the training split.

## Read the display

The bottle and beam illustrate the measurement. The two curves show the selected sample’s recorded readings and a closer view of the 470 channels. Channel indices follow the archive. The beam marker advances with the calculation. These data supply neither a photograph of each bottle nor a physical wavelength calibration.

Starting at the mean training concentration, the worker adds the effect of ten readings per step. Each effect is the reading minus its training mean, multiplied by its coefficient. Green effects raise the estimate and orange ones lower it. The running sum is in percentage points of alcohol. A sum in the middle of the calculation can fall outside the class range. The marker stops at the edge of the scale in that case.

After all 470 terms the worker independently computes a raw dot product plus intercept for each test spectrum. It verifies the selected estimate against the running sum and assigns the nearest concentration. Exact ties at 36.5, 39 or 42.5 go to the lower class. The last step reveals the true label, scores all 500 tests and validates the ordered predictions with the author’s digest.

**Weights** shows the measured value, training mean, fitted coefficient and computed effect for each channel. **All tests** opens the 500 test cases in their original order, including the 21 mistakes. Choose any row to rerun it. The dataset selector also switches between these scans and the separate Evolved NIR experiments.

## What the score measures

| Program | Role in the original experiment | Correct on the original test split |
| --- | --- | --- |
| R05_02 | Seven-line comparison shown here | 479 / 500 |
| R19_04 | Primary model chosen before testing | 477 / 500 |

The author highlighted R05_02 after seeing test results. Its seven Python lines assume prepared NumPy files, NumPy and scikit-learn. They do not contain the fitted coefficients. R19_04 uses a different feature pipeline. See the [author’s verification program](https://github.com/troy-writes-code/ethanol-in-7-lines/blob/439c94b1b1b794add5d1607d347da0983bfa5d5f/verify.py).

## Computation and source

The browser executes [fit.js](../../docs/lab/ethanol-window/fit.js) in a dedicated worker. It centers the training features and training concentrations, adds 0.0003 times the sum of the training population variances to the diagonal of the Gram matrix, and solves by Cholesky factorization in double precision. The original split and row order stay fixed. Each run fits from the 504 training rows. No stored coefficients or predictions are needed.

**Live trace** shows the executed JavaScript expressions. The worker records calls at the point they happen. It combines repeated calls on the same path between pauses. When the original Python file is available, line numbers link the JavaScript stops to their Python equivalents. Several stops unpack one operation on Python line 5 or 6. **Original** shows the upstream file after a pinned SHA-256 check. If it cannot be loaded, this selector shows the local JavaScript with its own line numbers, and **Source** still links to GitHub. The upstream Python is never evaluated in the browser.

## Data and attribution

[TSML Archive Maintainers, EthanolLevel (2018), v1](https://doi.org/10.5281/zenodo.11190985) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The archive [credits T. Bagnall](https://www.timeseriesclassification.com/description.php?Dataset=EthanolLevel) and describes the Scotch Whisky Research Institute collaboration. See also [Dau et al., The UCR Time Series Archive](https://doi.org/10.1109/JAS.2019.1911747).

The two local `.bin` files carry the unmodified DEFLATE streams of the official `.ts` files, stripped of the ZIP container. The figure crops and visualizes those measurements. Preparation compares every channel and label against the author’s `.txt` inputs and preserves the original train/test partitions. At runtime the browser verifies the decompressed files against SHA-256 digests.

## Reproduce

Use Python 3.11, Node.js 22 or newer, Playwright and Chrome. Set `CHROME` to a browser executable if needed. Start from this directory. The final command accepts an optional directory for screenshots and an optional local checkout of the Python file to test both the original and fallback views.

```sh
git clone https://github.com/troy-writes-code/ethanol-in-7-lines /tmp/ridge958
git -C /tmp/ridge958 checkout 439c94b1b1b794add5d1607d347da0983bfa5d5f
python3 -m venv /tmp/ridge-env
/tmp/ridge-env/bin/python -m pip install -r /tmp/ridge958/requirements.txt
curl -fL https://timeseriesclassification.com/aeon-toolkit/EthanolLevel.zip -o /tmp/EthanolLevel.zip
python3 prepare.py /tmp/EthanolLevel.zip
(cd /tmp/ridge958 && /tmp/ridge-env/bin/python prepare.py /tmp/EthanolLevel.zip)
/tmp/ridge-env/bin/python reference.py /tmp/ridge958 /tmp/ridge-output.json
node verify.mjs /tmp/ridge-output.json
node ui.mjs /tmp/spectra-check /tmp/ridge958/ridge958.py
```

The reference script runs the pinned author program locally after verifying its digest. The browser check compares all 470 coefficients, the penalty, intercept, 500 continuous estimates, 500 class assignments and 500 ground truths. It also checks every term of the first test sample. The JSON reports maximum absolute differences and lists all misclassified test rows using one-based indices.
