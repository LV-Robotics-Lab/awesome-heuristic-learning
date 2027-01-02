# Shrink 160 · integer MNIST recognition

[Run the classifier](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#mnist-shrink160) · [Inspect error #321](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?shrinkIndex=321#mnist-shrink160) · [Sai Kham Hein’s experiment](https://github.com/saikhamhein/experiment-03-mnist-algorithm-engineering/tree/ee0816dff0c12c7ba115923b4242d9f214018e8e) · [Verification results](verified.json)

Enter a zero-based test index between 0 and 9,999. **Next miss** steps through the errors found by running the classifier on the test set. **Draw** accepts multiple strokes. On release the browser fits the ink to 20 pixels along its longest side, centers its mass within the 28 × 28 input and sends the resulting 784 grayscale bytes to the same classifier. Drawing a digit by hand has no effect on the test accuracy.

## Reading the program

1. The int classifier counts directions of increasing brightness at 120 sites. The spoke plots show these votes. Pooling with weights 1, 3, 3, 1 across columns and rows produces 24 overlapping regions.
2. A table converts the eight normalized responses in each region to integers from 0 to 127. This gives 192 features. The C++ program calls the table `root`.
3. The bottom grid holds 160 selected products. Select a cell or use the arrow keys to see its two feature indices, directions and values. Colored markers show the centers of the two regions on the digit. The viewer initially highlights a large product. Its effect on any class also depends on that class’s weight.
4. For digits 0 through 8 the detector adds a bias, 88 times the weighted sum of 192 edge features, and the weighted sum of 160 products. Digit 9 is the zero reference. The largest signed integer score wins, with ties going to the smaller digit. These scores have no probability scale.

**Weights** displays the [frozen model](https://github.com/saikhamhein/experiment-03-mnist-algorithm-engineering/blob/ee0816dff0c12c7ba115923b4242d9f214018e8e/freeze.json) decoded from the author’s module. The 5,576 bytes include ten 32-bit integers, 3,168 signed byte weights, 320 byte indices and 2,048 lookup bytes. Code and viewer assets are separate. The author selected this variant on validation data. Its 99.12% score differs from the [report’s other experiments](https://github.com/saikhamhein/experiment-03-mnist-algorithm-engineering/blob/ee0816dff0c12c7ba115923b4242d9f214018e8e/REPORT.md).

## How the trace works

The worker checks the hashes of the [released page](https://github.com/saikhamhein/saikhamhein.github.io/blob/5f51f5d4ff656d6731ca6f8eb8e5d2df2d88d6fc/posts/experiment-03-mnist-algorithm-engineering/index.html), its embedded SIMD Wasm binary, the packed integer model and four C++ files before use. The worker extracts the binary without executing page scripts. Only the integer classifier is called. The CNN embedded in the same module is unused. The source files and test set are fetched on demand.

The answer comes from the unmodified `shrink_160_int()` export. The worker reads the pooled bins, features, products and scores from the original memory immediately after the call. This compiler reuses two earlier scratch areas. A second copy of the module saves the row and horizontal pools with two extra memory copies and checks its result against the original. These offsets apply only to the exact verified binary.

**Live trace** replays snapshots in C++ program order. **Step** advances a group of measured values such as one row, one eight-element descriptor, 16 consecutive products or one class score. **Calls** identifies the corresponding C++ scopes, including compiler-inlined functions. Display time is independent of the classifier’s speed. **Original** opens the matching source line.

## Repeat the verification

From the repository root run `python3 -m http.server 8080 --bind 127.0.0.1` and open [the verification page](http://127.0.0.1:8080/tools/mnist-shrink160/verify.html). It checks all 10,000 predictions and compares two streams of intermediate values with the [native C++ digests](native.json). This full check uses about 87 MB of trace buffers. The interactive page records intermediate values only for the selected digit.

To regenerate the native digests on a little-endian system with Python 3 and a C++17 compiler, use the pinned experiment directory containing `primary.hpp`, `digit.hpp` and `stroke.hpp`, the standard MNIST test archive and the downloaded source of the pinned demo HTML. The final argument also accepts the frozen `shrink_160_int.dat` file.

```sh
python3 tools/mnist-shrink160/native.py path/to/experiment path/to/t10k-images-idx3-ubyte.gz path/to/index.html
```

The [native check](native.py) verifies each input digest and inserts output statements in temporary copies of the headers. It collects row votes and horizontal pools, then bins, quantized features, products and scores. Chrome 160 matched the native digests of all three streams, including the 10,000 predicted labels. **9,912 were correct and 88 were wrong.** The first miss was image 321, which shows a 2 and was classified as 7. [The result file](verified.json) lists the error indices and hashes.
