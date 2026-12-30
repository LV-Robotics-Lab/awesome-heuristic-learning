# How extra rules change a classifier

[Xisen Wang’s Phase 2 experiment](https://github.com/xisen-w/hl-imagenet/blob/64cf016273a511edf1b89a8620b2c9dc996c7b11/docs/phase2/blog.md) · [Prediction code](https://github.com/xisen-w/hl-imagenet/blob/64cf016273a511edf1b89a8620b2c9dc996c7b11/hlinet/classifier/predict.py#L149-L207) · [Every prediction](predictions.csv)

The classifier sees one 64 × 64 photo and must choose one of ten labels. A color histogram can support several guesses. Yellow, for example, is evidence for both a banana and a school bus. The first program scores all ten labels and compares the strongest contenders in pairs. The second runs eight more checks that can replace the winner.

The last checks helped on the pictures used to write the rules. On fresh pictures they overturned more correct decisions than they repaired.

| Split | Images | After pairwise reranking | After all checks | Fixed | Broke | Still wrong with a different label |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Training | 2,000 | 1,107 (55.35%) | 1,680 (84.00%) | 579 | 6 | 104 |
| Validation | 2,000 | 1,038 (51.90%) | 1,011 (50.55%) | 167 | 194 | 280 |

Each row compares two calls to the public `predict` function on the same images. **Fixed** counts errors turned into correct answers. **Broke** counts correct answers turned into errors. A switch from one incorrect answer to another changes the label without changing accuracy. The four rates match the [author’s summary](https://github.com/xisen-w/hl-imagenet/tree/64cf016273a511edf1b89a8620b2c9dc996c7b11#current-reproducible-results) at the displayed precision. Python’s `format(1011 / 2000, '.1%')` prints 50.5% because of binary floating-point rounding. The exact fraction is 50.55%. We compared the reported rates. The per-image file contains our own predictions.

## Reconstructing the split

The [dataset description](https://github.com/xisen-w/hl-imagenet/blob/64cf016273a511edf1b89a8620b2c9dc996c7b11/docs/phase2/phase2_eda.md) lists class IDs, ranges and image statistics. Sort the 500 JPEG filenames within each class alphabetically, including their number as text. Take positions 0–199 for training and 200–399 for validation. The first four filenames end in `_0.JPEG`, `_1.JPEG`, `_10.JPEG` and `_100.JPEG`. Only 121 of the first 200 are also in the first 200 by numerical suffix.

We identified the order by comparing the mean hue, saturation, value and Laplacian variance for each class to the published training statistics. All **40 of 40** values matched at the published precision. The numerical order matched **0 of 40**. For golden retrievers, the reported averages are 36.9, 90.5, 141.7 and 5,976. The numerical split gives 38.9, 90.2, 140.8 and 5,835.

The numerical order is a useful diagnostic. It gives 1,076 and 1,394 correct predictions for the first 200 suffixes per class, then 1,071 and 1,277 for suffixes 200–399. The latter range includes examples used to tune the rules. These counts cannot measure generalization.

## Reproduce the comparison

Use Python 3.12 on a machine with Git. Our run used CPython 3.12.15 on Apple silicon. The original JPEGs come from the [Stanford archive](https://cs231n.stanford.edu/tiny-imagenet-200.zip). The script checks the commit and archive digest, keeps the upstream Python and parameter files unchanged, and calls OpenCV on the original JPEG bytes. It does not train a model or rerun the agent that wrote the rules.

~~~sh
work=$(mktemp -d)
git clone https://github.com/xisen-w/hl-imagenet "$work/hl"
git -C "$work/hl" checkout 64cf016273a511edf1b89a8620b2c9dc996c7b11
curl -fL https://cs231n.stanford.edu/tiny-imagenet-200.zip -o "$work/tiny.zip"
python3.12 -m venv "$work/env"
. "$work/env/bin/activate"
python -m pip install numpy==2.2.6 opencv-python-headless==4.12.0.88 \
  scikit-image==0.26.0 scipy==1.17.1 networkx==3.7
python -B tools/hlimage/evaluate.py "$work/hl" "$work/tiny.zip" "$work/predictions.csv"
cmp tools/hlimage/predictions.csv "$work/predictions.csv"
~~~

For the diagnostic, repeat the Python command with `--order number` and a different output filename. No test-set accuracy is reported.

## Run the photographed examples

[Compare two fruit photos](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#hlimage) · [Compare a bus and a sports car](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pair=vehicles#hlimage) · [Browser output](browser.csv)

Choose **Run both**, then **Rule**. For the fruit pair, both guesses start at orange. The [comparison on line 688](https://github.com/xisen-w/hl-imagenet/blob/64cf016273a511edf1b89a8620b2c9dc996c7b11/hlinet/classifier/predict.py#L686-L691) asks whether the ratio of dark to bright warm pixels exceeds 0.6686. Both photos pass. The ratio is 0.7073 for a bunch of bananas and 3.9520 for an orange. The same edit fixes one answer and spoils the other.

The six pairs illustrate this effect. They were chosen because the same assignment changed the leader in both photos. Estimate accuracy on the full split in the table above. **Try my photo** takes a center crop of a local JPEG or PNG, scales it to 64 × 64 and forces a choice among the same ten classes. The selected image stays in the tab.

### What runs in the browser

- [The manifest](../../docs/lab/hlimage/source.json) pins 41 source and parameter files. The worker checks their SHA-256 digests before importing the author's Python. **Original** shows the same `predict.py`. [The photos](../../docs/lab/hlimage/examples.json) come from a [mirror of Tiny ImageNet](https://github.com/KKaanDurmaz/tiny-imagenet-200/tree/0056d67b3817e421ae001079c2372f82979eb003/train). The page checks compressed bytes and decoded pixels against the Stanford archive. The classifier receives only image data.
- [The observer](../../docs/lab/hlimage/observe.py) records `sys.monitoring` line events in `predict` and assignments that swap the leading class in its eight verification functions. At line 185 the first label gives the pairwise decision. The program then continues with the checks. The displayed scores are internal values, so a lower-scoring label can finish first. A highlighted line is about to run. On browsers with WebAssembly JSPI, stepping suspends Python. Other browsers support reviewing the completed trace.
- CPython 3.14.2, NumPy 2.4.6 and OpenCV 4.11.0 run in Pyodide 314.0.8. The page reuses [PyBot's runtime](../../docs/lab/pybot/python/) and installs 13 [official Pyodide wheels](https://cdn.jsdelivr.net/pyodide/v314.0.8/full/) on demand. The wheels retain their bundled license files. [The download script](wheels.py) verifies each digest in the Pyodide lockfile. The optional NetworkX plotting dependency is unused.

### Pixel and color checks

[The diagnostic table](diagnostics.csv) lists the 683 photos with a label difference at any stage. A comparison across all 4,000 photos isolated three sources of disagreement. OpenCV's JPEG decoder in the WebAssembly build produced different pixels from the native build. Decoding with Chrome's `createImageBitmap` and disabling color management matched all 4,000 native RGB hashes. Then the BGR to HSV conversion needed the rounding behavior of the native [OpenCV ARM kernel](https://github.com/opencv/opencv/blob/4.12.0/hal/carotene/src/colorconvert.cpp#L1087-L1209). [The Python adapter](../../docs/lab/hlimage/hsv.py) implements this operation on 64 × 64 BGR8 inputs. [An exhaustive test](colors.py) compared all 16,777,216 colors with OpenCV 4.12 on Apple silicon. No channel differed. The [pyramid filter](../../docs/lab/hlimage/pyramid.py) also follows [OpenCV's ARM order of operations](https://github.com/opencv/opencv/blob/4.12.0/modules/imgproc/src/pyramids.cpp). The [test](pyramid_test.py) compares every output pixel for 256 random float32 arrays at each of three sizes. These changes concern the image-processing library. The classifier and its parameters are byte-for-byte the author's release.

| Browser input and color conversion | Matching first labels | Matching final labels |
| --- | ---: | ---: |
| WebAssembly OpenCV JPEG and HSV | 3,786 | 3,398 |
| Chrome JPEG and WebAssembly OpenCV HSV | 3,998 | 3,992 |
| Chrome JPEG and native-compatible HSV | 4,000 | 3,999 |
| Chrome JPEG, native-compatible HSV and image pyramids | 4,000 | 4,000 |

[One school bus](https://github.com/KKaanDurmaz/tiny-imagenet-200/blob/0056d67b3817e421ae001079c2372f82979eb003/train/n04146614/images/n04146614_260.JPEG) illustrates how a tiny numerical difference can decide the label. Both implementations initially picked sports car. A low score prompted a switch to school bus. [Line 1512](https://github.com/xisen-w/hl-imagenet/blob/64cf016273a511edf1b89a8620b2c9dc996c7b11/hlinet/classifier/predict.py#L1509-L1513) can switch it back if the middle level of the image pyramid contributes more than 0.31938702526 of the detail energy. The standard WebAssembly filter gave 0.319387039012. The native build gave 0.319387025257. Matching the order of floating-point additions and fused operations preserves the native decision. The threshold stays unchanged.

The [browser comparison](check.mjs) uses Chrome 159 and feeds one JPEG at a time into the same worker. It compares answers outside the browser. The fourth column of `browser.csv` lists verification lines that swapped the top candidate, in order. The fifth is the hash of the RGB pixels. This verifies our browser output against our native run. The original report provides aggregate rates.

### Repeat the browser comparison

With the original archive and Python environment from above, install Playwright in a Node environment and make Chrome available. Serve the repository with `node tools/preview.mjs 4214`. In another terminal run the commands below. The color test targets the ARM64 build. Other OpenCV builds may use a different kernel.

~~~sh
python -B tools/hlimage/colors.py
python -B tools/hlimage/pyramid_test.py
python -B tools/hlimage/decode.py "$work/tiny.zip" "$work/rgb.csv"
HP_BROWSER=chrome node tools/hlimage/check.mjs "$work/tiny.zip" "$work/browser.csv" http://127.0.0.1:4214/
HP_BROWSER=chrome node tools/hlimage/gallery.mjs http://127.0.0.1:4214/
cmp tools/hlimage/browser.csv "$work/browser.csv"
cut -d, -f1,5 "$work/browser.csv" | cmp "$work/rgb.csv" -
~~~

The browser run uses the checked-in manifests and wheels. To regenerate them, run `python -B tools/hlimage/manifest.py "$work/hl"`, `python -B tools/hlimage/examples.py "$work/tiny.zip"` and `python -B tools/hlimage/wheels.py`.
