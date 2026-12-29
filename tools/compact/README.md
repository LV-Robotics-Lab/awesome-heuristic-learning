# Reproducing the browser examples

Run `node tools/compact/verify.mjs` with Node.js 22.18 or later. It uses the viewer's JavaScript functions and downloads four public files. To work from a local copy, pass a directory containing the following files as the first argument.

- [data.js](https://raw.githubusercontent.com/paperpaper886/mnist-byte-golf-bench/c3ba9f390b811a86a77c479929c320d5ca96d34e/data.js)
- [small_ctsubnet.ipynb](https://raw.githubusercontent.com/xchraf/small_ctsubnet/747cfe1dd04c9c17ab8b3fc1e3379c224911162d/small_ctsubnet.ipynb)
- [t10k-images-idx3-ubyte.gz](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-images-idx3-ubyte.gz)
- [t10k-labels-idx1-ubyte.gz](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-labels-idx1-ubyte.gz)

The browser reads the first two files as text when the respective example opens. The **Original** tab shows the selected submission or notebook cell. **Live trace** expands the calculation into individual steps. Each highlighted line corresponds to an operation in a local JavaScript implementation. Neither the notebook nor any third-party program runs as downloaded code.

## MNIST

The full test set contains 10,000 images. The browser gallery lets you draw a new digit or select any of 15 test samples. These include five cases where the NumPy programs disagree, so a score on this selection would be misleading. The chart displays signed class scores. Their scales differ by program.

| Program | Rule | Correct on the full test set |
| --- | --- | ---: |
| [Miles Cranmer, 154 B](https://x.com/MilesCranmer/status/2137236204248764563) | Minimum score | 9,511 |
| [aiusecaneverything, 147 B](https://x.com/SolsticeEm73365/status/2137307196853739661) | Minimum score | 9,526 |
| [aiusecaneverything, 130 B](https://x.com/SolsticeEm73365/status/2137352725448818863) | Maximum score | 9,666 |
| [Wolfino, 128 B](https://x.com/_Wolfino/status/2137360517400588661) | Maximum score | 9,666 |
| [Eugenio, 96 B](https://x.com/ke_vgeniy/status/2137479075799208140) | Maximum score | 9,513 |

In the [annotated trace](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?line=7#mnist), `key` is a byte string embedded in the classifier. The only per-example input is the 28 × 28 grayscale image. The 154 and 147 byte programs store 57 and 54 bytes respectively, including spaces. Each byte corresponds to one feature. Raising those bytes to powers 11 through 20 gives a row of weights per class. The smallest dot product wins. The three Jelly programs choose the highest score. Their traces display the byte string in hexadecimal so it can be copied without changing the encoding.

The [NumPy calculations](../../docs/lab/mnist/engine.js) use first and second finite differences. A separable inverse discrete Fourier transform evaluates only the coordinates needed for the 57 or 54 features. Integer powers wrap to signed 64-bit values before scoring. See the [independent Python check](../MNIST.md).

The [Jelly calculation](../../docs/lab/mnist/sine.js) uses products of two-pixel differences and sine projections. The 130 and 128 byte programs align the rows and use 64 parameter bytes. The 96 byte program skips alignment, transposes both edge fields, changes the sine basis divisor from ten to eleven and keeps 54 features. The trace shows Python-style equivalents of those operations. Size here uses Jelly’s single-byte code page. The full-test results agree with the [reported Jelly score](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/results.json). The [benchmark’s reference implementation](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/engine.js) documents the handling of unequal-length arrays and the projection order.

Run `python tools/compact/check_jelly.py /path/to/jellylanguage /path/to/data` with NumPy and the dependencies of the [pinned Jelly interpreter](https://github.com/DennisMitchell/jellylanguage/tree/70c9fd93ab009c05dc396f8cc091f72b212fb188). The checker validates the three program hashes and stores one byte per predicted digit in test order. The JavaScript verifier checks SHA-256 over these 10,000 predictions per program. The 130 and 128 byte outputs coincide on every image. This comparison covers the official test images. A blank drawing can leave all scores tied.

## Language ID

Run `python tools/compact/check_langid.py /path/to/micro-langid` with Node.js and a checkout of [micro-langid at 306b9e4](https://github.com/krisgale34/micro-langid/tree/306b9e4463ada92012d0cd8b4dd2c09d96bce7ad). The checker pins the source files and held-out rows by SHA-256. It runs both upstream languages and compares every class with [the browser trace](../../docs/lab/langid/model.js). All three predictions agree on 2,368 rows, 2,367 distinct strings. They get 2,212 right (93.41%, macro F1 94.55%). The language with the most matching start positions wins. Ties favor the first language. The upstream byte counts exclude the final newline.

## Speech Commands

[LotusDecoder’s NumPy formula](https://x.com/LotusDecoder/status/2137430865584238683) accepts mono audio, normalized to one second at 16 kHz. It combines short Fourier transforms, weighted time alignment and a 183-byte parameter string to choose a label. The author reports 70.9% balanced accuracy on a speaker-separated split whose individual filenames are unavailable.

For our independent test, save the 562-byte formula including its terminal newline as `golf_formula.py` and the [public test archive](https://s3.amazonaws.com/datasets.huggingface.co/SpeechCommands/v0.01/v0.01_test.tar.gz) as `test.tar.gz` in one directory. The Original tab copies the source. Run the commands below with NumPy and Node. The Python check verifies both file hashes before running the formula.

~~~sh
python tools/compact/speech.py /path/to/speech
node tools/compact/check_commands.mjs /path/to/speech
~~~

The JavaScript and NumPy predictions agree for all 3,081 recordings. Of these, 2,223 are correct (72.15% accuracy, 72.23% mean recall across 12 classes). The site includes the first correct and first missed recording by filename for each label. Those 24 illustrate decisions and errors. The file picker processes single-channel 16-bit PCM WAVs at 16 kHz locally.

**Audio credit** — Pete Warden, [Speech Commands v0.01](https://huggingface.co/datasets/google/speech_commands), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Original filenames and digests](../../docs/lab/commands/inputs.js). The WAV files have been renamed and their bytes preserved.

## Cascaded tanks

The diagram follows the [benchmark apparatus](https://www.nonlinearbenchmark.org/benchmarks/cascaded-tanks). The pump draws water from a reservoir, the upper tank drains into the lower one, and the lower one drains into the reservoir. The animation uses the pump input to vary the impeller speed. The lower tank shows measured sensor voltage in white and the model output in orange. Only the lower tank has a recorded voltage channel. The display gives no estimate of upper tank depth or physical flow rate.

The [model by xchraf](https://github.com/xchraf/small_ctsubnet/blob/747cfe1dd04c9c17ab8b3fc1e3379c224911162d/small_ctsubnet.ipynb) uses 40 float16 coefficients, or 80 bytes before base64 encoding. This counts model parameters only. [The viewer](../../docs/lab/tanks/engine.js) initializes its state with input and output samples 34 and 49. It predicts the sensor voltage before each state update. The model combines linear dynamics and three rectified features, then takes a fourth-order Runge–Kutta step per sample. Each step represents four physical seconds. The error over samples 50 through 1,023 is **0.218923 V RMSE**. The measurements after initialization are used only for comparison and scoring. Seeking integrates again from the same initial state.

[Check the notebook](check_tanks.py) on the original archive with NumPy 2.2.6. The verifier executes the pinned model and error cells, passing the two validation channels directly from the MATLAB file. The browser receives only the notebook source. On the arm64 reference system Node and Chromium matched every predicted voltage, both state variables before and after each update, all 3,896 derivative vectors and all 974 running RMSE values. The combined reference digest is `fecfd2a6c5d4bfa7e2a0753fdef348c6570369e1646e6e64eed960ce201a5f13`. A different BLAS implementation can change the last bits.

~~~sh
python3 tools/compact/check_tanks.py CascadedTanksFiles.zip
# With Playwright and the local preview server running
python3 tools/compact/check_tanks.py CascadedTanksFiles.zip --browser http://127.0.0.1:4198/
~~~

The small [multiply-add module](dot.c) preserves the arm64 rounding order of the notebook's two-column matrix products. Regenerate it with `python3 tools/compact/dot.py /path/to/wasi-sdk` using WASI SDK 35.0.

[Inspect the decoded matrix](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=759&line=2#tanks) or [check the predicted voltage](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=759&line=9#tanks) at 3,036 s. The two internal state values are about 0.865267 and 1.669491. Multiplying by the two coefficients in `P[5]` and adding `P[6, 0]` gives 9.1797 V. The 3.3380 V pump input drives the next state update. The lower sensor recorded 9.2203 V at this sample.

The [test channels](../../docs/lab/tanks/measurements.js) are from Maarten Schoukens, Per Mattson, Torbjörn Wigren and Jean-Philippe Noël (2020), [Cascaded Tanks Benchmark Combining Soft and Hard Nonlinearities](https://doi.org/10.4121/12960104.v1), 4TU.ResearchData. Both the original data and this conversion are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). To regenerate the JavaScript arrays from the full-precision MATLAB validation channels, run `python3 tools/compact/tanks.py CascadedTanksFiles.zip` with the [original archive](https://data.4tu.nl/file/d4810b78-6cdd-48fe-8950-9bd601e5f47f/3b697e42-01a4-4979-a370-813a456c36f5).
