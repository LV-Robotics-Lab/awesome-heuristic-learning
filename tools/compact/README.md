# Reproducing the browser examples

Run `node tools/compact/verify.mjs` with Node.js 22.18 or later. It uses the viewer's JavaScript functions and downloads nine public files. To work from a local copy, pass a directory containing the following files as the first argument.

- [data.js](https://raw.githubusercontent.com/paperpaper886/mnist-byte-golf-bench/c3ba9f390b811a86a77c479929c320d5ca96d34e/data.js)
- [model78.jelly](https://raw.githubusercontent.com/AngadBasandrai/mnist-78/ad08a42ef3ec24ba9eeae4605375cafee631009e/model78.jelly)
- [digit79.jelly](https://raw.githubusercontent.com/Paulander/mnist-146/4de54519a4050d3b59e13e2947d1a17180864657/compact_loop/digit79.jelly), [digit80.jelly](https://raw.githubusercontent.com/Paulander/mnist-146/4de54519a4050d3b59e13e2947d1a17180864657/six/digit80.jelly), [digit85.jelly](https://raw.githubusercontent.com/Paulander/mnist-146/4de54519a4050d3b59e13e2947d1a17180864657/digit85.jelly), [digit86.jelly](https://raw.githubusercontent.com/Paulander/mnist-146/4de54519a4050d3b59e13e2947d1a17180864657/compact_loop/digit86.jelly)
- [small_ctsubnet.ipynb](https://raw.githubusercontent.com/xchraf/small_ctsubnet/747cfe1dd04c9c17ab8b3fc1e3379c224911162d/small_ctsubnet.ipynb)
- [t10k-images-idx3-ubyte.gz](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-images-idx3-ubyte.gz)
- [t10k-labels-idx1-ubyte.gz](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-labels-idx1-ubyte.gz)

The browser reads the first three files as data when the respective example opens. The **Original** tab shows the selected submission or notebook cell. **Live trace** expands the calculation into individual steps. Each highlighted line corresponds to an operation in a local JavaScript implementation. Neither the notebook nor any third-party program runs as downloaded code.

## MNIST

Each of the six programs takes a 28 × 28 image. The chart shows the selected program’s signed class scores. The score scales differ across programs. The gallery starts with 15 examples, including five where the NumPy programs disagree. You can also draw your own.

Select **Test 10,000** to load the official test images and labels. Use **Test all** to compare every program when viewing a single test image. A browser worker runs all ten programs on the images. The viewer compares the predictions with the labels, which stay outside the worker. **Next error** finds a mistake by the active program. **Disagreement** finds one of the 1,317 images on which the predictions differ. On 52 images all ten programs are wrong. At [test index 290](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=290&model=154#mnist) the label is 8 and only the 147 B program gets it right. The 78, 79, 80 and 85 B programs get [image 115](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=115&model=78#mnist) right. Image indices start at zero.

| Program | Rule | Correct on the full test set |
| --- | --- | ---: |
| [Miles Cranmer, 154 B](https://x.com/MilesCranmer/status/2137236204248764563) | Minimum score | 9,511 |
| [aiusecaneverything, 147 B](https://x.com/SolsticeEm73365/status/2137307196853739661) | Minimum score | 9,526 |
| [aiusecaneverything, 130 B](https://x.com/SolsticeEm73365/status/2137352725448818863) | Maximum score | 9,666 |
| [Wolfino, 128 B](https://x.com/_Wolfino/status/2137360517400588661) | Maximum score | 9,666 |
| [Eugenio, 96 B](https://x.com/ke_vgeniy/status/2137479075799208140) | Maximum score | 9,513 |
| [Angad Basandrai, 78 B](https://x.com/AngadBasandrai/status/2137844243133784074) | Maximum score | 9,508 |
| [MancerAI, 79 B](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/compact_loop/digit79.utf8) | One pass over 31 features | 9,522 |
| [MancerAI, 80 B](https://x.com/MancerAI_/status/2137703007429263416) | Balanced rows of 32 or 31 bits | 9,526 |
| [MancerAI, 85 B](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/digit85.utf8) | Seven sine modes per axis | 9,570 |
| [MancerAI, 86 B](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/compact_loop/digit86.utf8) | Two passes through the same 310 bits | 9,494 |

In the [annotated trace](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?line=7#mnist), `key` is a byte string embedded in the classifier. The only per-example input is the 28 × 28 grayscale image. The 154 and 147 byte programs store 57 and 54 bytes respectively, including spaces. Each byte corresponds to one feature. Raising those bytes to powers 11 through 20 gives a row of weights per class. The smallest dot product wins. The eight Jelly programs choose the highest score. Their traces display the byte string in hexadecimal so it can be copied without changing the encoding.

The [NumPy calculations](../../docs/lab/mnist/engine.js) use first and second finite differences. A separable inverse discrete Fourier transform evaluates only the coordinates needed for the 57 or 54 features. Integer powers wrap to signed 64-bit values before scoring. See the [independent Python check](../MNIST.md).

The [Jelly calculation](../../docs/lab/mnist/sine.js) uses products of two-pixel differences and sine projections. The 130 and 128 byte programs align the rows and use 64 parameter bytes. The 96 byte program skips alignment, transposes both edge fields, changes the sine basis divisor from ten to eleven and keeps 54 features. The trace shows Python-style equivalents of those operations. Size here uses Jelly’s single-byte code page. The full-test results agree with the [reported Jelly score](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/results.json). The [benchmark’s reference implementation](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/engine.js) documents the handling of unequal-length arrays and the projection order.

The separate [78 B source](https://github.com/AngadBasandrai/mnist-78/blob/ad08a42ef3ec24ba9eeae4605375cafee631009e/model78.jelly) combines adjacent rows seven times, transposing at each pass. Its two sine projections yield 25 complex numbers. In the [browser version](../../docs/lab/mnist/binary.js), the 38 parameter bytes become a 302-bit integer in Jelly’s base-250 notation. Split it into 10 rows. The first two rows use 31 bits each and the other eight use 30. Each set bit selects a term in the score. A row can see only the first 30 or 31 of the 50 real values.

[MancerAI’s 80-byte program](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/six/README.md) uses nine passes and six frequencies. Its 40-byte key encodes 318 bits. Each bit selects a feature. The [85-byte version](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/README.md) has seven frequencies and 358 bits. Its key begins with byte 127, printed as `¶`. Preserve that byte when loading the program.

### What changes on the second pass?

[Image 2118](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=2118&model=86#mnist) goes from 0 to the correct answer, 6. [Image 245](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=245&model=86#mnist) goes from a correct 3 to 7. Cyan ticks on the final chart hold the first scores. For the same 86-byte program, pass two changes 159 answers, fixes 66 mistakes and introduces 58. Accuracy rises from 94.86% to 94.94%. The remaining 35 switches exchange one wrong answer for another.

Both passes use the same binary matrix `W`. If `s = W @ f[:31]`, the final vector is `s + W[:, :10] @ s / 16`. The image transform is nonlinear. The two score calculations together still form one linear map. The [separately fitted 79-byte program](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/compact_loop/README.md) also has 310 bits but a different matrix. It scores 95.22%, which puts it ahead by 28 images.

Run `python tools/compact/check_jelly.py /path/to/jellylanguage /path/to/data` with NumPy and the dependencies of the [pinned Jelly interpreter](https://github.com/DennisMitchell/jellylanguage/tree/70c9fd93ab009c05dc396f8cc091f72b212fb188). The checker validates the eight Jelly program hashes and stores one byte per predicted digit in test order. The JavaScript verifier checks SHA-256 over these 10,000 predictions per program. The 130 and 128 byte outputs coincide on every image. This comparison covers the official test images. A blank drawing can leave all scores tied.

### Check all ten programs

Put the [benchmark data](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/data.js), [model78.jelly](https://raw.githubusercontent.com/AngadBasandrai/mnist-78/ad08a42ef3ec24ba9eeae4605375cafee631009e/model78.jelly), the four `digit*.jelly` files linked above and the two [MNIST test archives](../MNIST.md) in one directory. Start `node tools/preview.mjs 4198` in another terminal. The browser check uses Playwright with Chrome. Pass a deployed site URL as the final argument to test that build.

```sh
python tools/compact/check_digits.py /path/to/data
python tools/compact/check_jelly.py /path/to/jellylanguage /path/to/data
node tools/compact/browser_digits.mjs --data=/path/to/data --viewer
```

[Check the two-pass display](two_pass.mjs) on test images 2118 and 245, including both rounds, the final prediction and the model selector on narrow displays. Run `node tools/compact/two_pass.mjs http://127.0.0.1:4198/` with Playwright.

The [Python check](check_digits.py) verifies each Python submission byte for byte, then runs it on one unsigned 8-bit image at a time with 64-bit NumPy integers. The [browser check](browser_digits.mjs) compares each prediction from the trace with its interpreter result. All 100,000 agreed. The [digests and counts](digits.json) cover test order. Identical decisions do not imply bitwise equality of intermediate floating-point values.

## Language ID

Run `python tools/compact/check_langid.py /path/to/micro-langid` with Node.js and a checkout of [micro-langid at 306b9e4](https://github.com/krisgale34/micro-langid/tree/306b9e4463ada92012d0cd8b4dd2c09d96bce7ad). The checker pins the source files and held-out rows by SHA-256. It runs both upstream languages and compares every class with [the browser trace](../../docs/lab/langid/model.js). All three predictions agree on 2,368 rows, 2,367 distinct strings. They get 2,212 right (93.41%, macro F1 94.55%). The language with the most matching start positions wins. Ties favor the first language. The upstream byte counts exclude the final newline.

## Speech Commands

[LotusDecoder’s 562-byte NumPy formula](https://x.com/LotusDecoder/status/2137430865584238683) processes one second of mono audio at 16 kHz. It aligns short Fourier spectra by cumulative energy. A 183-byte string supplies class weights. The program assigns one of 12 labels, including silence and an “other word” class.

[The specified test list](https://x.com/LotusDecoder/status/2137434448136430075) is `testing_list.txt` in the [full Speech Commands v0.01 archive](https://storage.googleapis.com/download.tensorflow.org/data/speech_commands_v0.01.tar.gz). It names 6,835 spoken clips. [Every prediction](speech-list.csv) matched between Chrome 159 and the posted formula. The 10-way evaluation considers only the first ten scores, with the same features and weights.

| Input | Possible answers | Correct | Recall |
| --- | ---: | ---: | ---: |
| Ten commands | 10 | 1,918 / 2,567 | 74.72% |
| Ten commands | 12 | 1,883 / 2,567 | 73.35% |
| Twenty other words | 12 | 1,437 / 4,268 | 33.67% |

The first and last rows reproduce the two published figures to one decimal place. The author’s 7,092-example test includes 257 extra noise samples. The post names the six source recordings without listing the clip offsets. The reported 70.9% balanced accuracy remains unverified.

A [separate public test archive](https://s3.amazonaws.com/datasets.huggingface.co/SpeechCommands/v0.01/v0.01_test.tar.gz) contains 3,081 files. Both implementations agree on every prediction, with 2,223 correct (72.15% overall, 72.23% mean recall across 12 classes). These sets overlap. The gallery includes the first correct and first missed file in filename order per class. The 22 spoken examples come from the specified list. The two silence examples come from the separate archive. The file picker accepts 16 kHz mono PCM16 WAV files locally.

Save the formula including its terminal newline as `golf_formula.py`. Place both archives in the same directory, named `speech_commands_v0.01.tar.gz` and `test.tar.gz` respectively. Use Python 3.12 with NumPy and Node with Playwright and Chrome. The checks verify the SHA-256 hashes of the program and archives. The browser test sends only PCM samples to the classifier and separately tests the 24 interactive examples in both languages.

~~~sh
python3 tools/compact/speech.py /path/to/speech --split both
node tools/compact/check_commands.mjs /path/to/speech/manifest
node tools/compact/check_commands.mjs /path/to/speech
node tools/preview.mjs 4198
~~~

In another terminal run `node tools/compact/browser_commands.mjs --data=/path/to/speech`. To test the deployed page, append `https://lv-robotics-lab.github.io/awesome-heuristic-learning/`. Use `--write` with `--split both` to regenerate the prediction table and the gallery examples.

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
