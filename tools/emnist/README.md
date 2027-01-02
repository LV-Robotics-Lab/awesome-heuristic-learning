# EMNIST Letters in 650 bytes

[Run a handwritten A](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#emnist) · [Inspect an error](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?letterIndex=17#emnist) · [Original by 浅伤 (Qsing0)](https://x.com/Qsing0/status/2138372049890685343)

The only input to the classifier is a 28 × 28 grayscale image. It estimates stroke slant, pools four stroke directions into 16 soft spatial cells and scores 41 alternatives. The winning row maps to one of 26 letters. You can inspect the character, exponent, signed weight and feature at any of the 2,624 matrix positions. The post includes the full predictor. How the author chose the 328 characters is undocumented.

### Data credit

The [EMNIST Letters test split](https://research-data.westernsydney.edu.au/published/2d9cc060519411ecb15399911543e199) by Gregory Cohen, Saeed Afshar, Jonathan Tapson and André van Schaik is distributed under [CC BY-ND 4.0](https://creativecommons.org/licenses/by-nd/4.0/). Copyright Western Sydney University, 2017. [Dataset DOI](https://doi.org/10.26183/zn7s-gh79). Both compressed IDX files are unchanged. The gallery checks their SHA-256 digests before decoding. The [mirror](https://huggingface.co/datasets/Heliosoph/EMNIST/tree/e1ce0ec731a6482d8a708c641c2030d6a6cc1f31) serves the same files if the local copies are unavailable. Axis changes run in memory.

## What the browser runs

The worker checks the text from the encoding declaration through the final expression against a pinned SHA-256 before using it. The 650 B figure counts the CP850 source with LF line breaks and no trailing newline. It excludes the runtime, input and instrumentation. When the post cannot be fetched, the lab identifies and runs a separate [expanded NumPy expression](../../docs/lab/emnist/expanded.py) with the same [character codes](../../docs/lab/emnist/codes.json). A digest mismatch stops execution.

The [tracer](../../docs/lab/emnist/trace.py) pauses the computation at 24 expression results per image, including all four visits to the ink-weighted mean. Each event carries the location in the original source and in the expanded listing. The image index, orientation switch and true class stay outside the inference worker.

### Two details that change the answer

* EMNIST stores the image axes in the opposite order from the upright view. We transpose each test image before classification by default. The orientation switch reruns the same program on the same sample.
* The powers that build the weight matrix wrap in signed 64-bit integers on native NumPy. On WebAssembly, NumPy creates a 32-bit exponent column by default. The worker explicitly widens that column to int64 before exponentiation. Both the original and expanded expressions use this adjustment. Switching integer width changes the classifier.

| Test input | Native int64 | Chrome int64 | Chrome default int32 |
| --- | ---: | ---: | ---: |
| Upright | 18,692 / 20,800 | 18,692 / 20,800 | 441 / 20,800 |
| Stored axes | 2,787 / 20,800 | 2,787 / 20,800 | 418 / 20,800 |

Native and Chrome agree on every winning row and letter for both orientations. The upright accuracy of 89.87% matches the author's report. Native matrix multiplication issued floating-point warnings on this machine. All 852,800 scores per orientation were finite. A separate multiply-and-sum check gave the same winners. See the [native report](native.json) and [browser report](browser.json) for digests, versions and numerical errors.

## Reproduce

Use [EMNIST Letters](https://www.nist.gov/itl/products-and-services/emnist-dataset) by Cohen, Afshar, Tapson and van Schaik. Download the two test files from the [pinned mirror](https://huggingface.co/datasets/Heliosoph/EMNIST/tree/e1ce0ec731a6482d8a708c641c2030d6a6cc1f31). Save the program from the author's post beginning at `#coding:850` in `posted.py` in the same directory. Encode the file as CP850. The verifier checks all three byte digests before executing any code.

Run from the repository root with Python 3.12 and NumPy 2.2.6. The browser checks require Node, Playwright and Chrome. Use a second terminal for the last two commands while the preview server is running.

```sh
python3 -I tools/emnist/native.py /path/to/files --output /tmp/letters-native.json
node tools/preview.mjs 4292
node tools/emnist/browser.mjs http://127.0.0.1:4292/ /tmp/letters-browser.json
node tools/emnist/ui.mjs http://127.0.0.1:4292/
```

The browser test downloads the pinned data on demand and compares the result with `native.json`. Local drawings and uploads remain in the tab. They are excluded from the benchmark.
