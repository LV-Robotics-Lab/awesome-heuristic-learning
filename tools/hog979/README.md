# Jiufeng Li · 979-byte MNIST HOG

[Run the classifier](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?hogIndex=7#hog979) · [Original file](https://github.com/CoreSheep/MNIST-Under-1KB-Without-Neural-Nets/blob/e09413711f227d591508bc6e7f9ba263451959e7/models/mnist980_hog.py) · [Training](https://github.com/CoreSheep/MNIST-Under-1KB-Without-Neural-Nets/blob/e09413711f227d591508bc6e7f9ba263451959e7/mnist/train/hog.py) · [Author’s results](https://github.com/CoreSheep/MNIST-Under-1KB-Without-Neural-Nets/blob/e09413711f227d591508bc6e7f9ba263451959e7/results/predictions980.csv)

The program predicts a digit from 784 grayscale bytes. It estimates slant from image moments, corrects 75% of the tilt, projects the gradient onto eight directions and pools the positive cubed responses into 36 overlapping Gaussian windows. The resulting 288 features feed ten dot products. The largest score wins.

程序只接收 784 个灰度字节。先根据图像矩估计倾斜，校正其中的 75%，再将梯度投影到八个方向。每个方向保留正值、取立方，在 36 个重叠的高斯窗口中汇总。最终用 288 个特征与十组权重做点积，取最高分。

## Results · 复测

All four executions matched the author's `mnist980_hog` column on every image in the official MNIST test split.

| Execution | Correct | Published prediction differences |
|---|---:|---:|
| Native Python, original | 9,870 / 10,000 | 0 |
| Native Python, with stops | 9,870 / 10,000 | 0 |
| Chrome, original | 9,870 / 10,000 | 0 |
| Chrome, with stops | 9,870 / 10,000 | 0 |

Native and browser runs agreed exactly on all 10,000 shear coefficients. The maximum absolute differences across 2,880,000 normalized features and 100,000 class scores were 1.33 × 10⁻¹⁵ and 1.71 × 10⁻¹³ respectively. A separate [gallery-worker check](messages.json) exchanged the complete 23-stop sequence for every image and obtained the same ordered prediction digest.

原样执行和逐步执行在本机与浏览器中均逐图匹配作者的预测。10,000 个倾斜系数完全一致。归一化特征和类别得分的最大绝对差分别是 1.33 × 10⁻¹⁵ 和 1.71 × 10⁻¹³。另一次测试用网页实际的计算线程传回 230,000 个暂停点，逐张核对输入、调用顺序、输出形状和得分最高的类别。

[Per-image results](results.csv) · [Versions, digests and maximum errors](summary.json) · [Interaction checks](ui.json)

- **#7** shows how deskew changes a handwritten 9. Its score beats 4 by 2.47499.
- **#320** is the first error. A 9 is read as 8 by a margin of 0.26624. Thirty-five of the 130 mistakes have the label 9.
- **#902** has the narrowest winning margin, 0.004304 between 4 and 9. The prediction is correct.

编号从 0 开始。选 #7 观察倾斜的 9 如何被校正。#320 是第一个错例，9 被读成 8。#902 中 4 仅比 9 高 0.004304 分，仍判断正确。「下一错例」循环选择 130 个复测错误的编号，选中后重新执行原程序。没有预存特征或得分驱动画面。

## What ran · 执行边界

The upstream [project](https://github.com/CoreSheep/MNIST-Under-1KB-Without-Neural-Nets/tree/e09413711f227d591508bc6e7f9ba263451959e7) provides no general redistribution license for this classifier. This directory contains the independent runner, checks and measurements. The page retrieves the 979 bytes at the pinned commit and verifies SHA-256 before compilation. The browser needs the original file and the [MNIST test data](https://github.com/CoreSheep/MNIST-Under-1KB-Without-Neural-Nets/blob/e09413711f227d591508bc6e7f9ba263451959e7/mnist/dataset.py). The Python runtime and wheels come from the gallery. Once the runtime is ready, drawings and local PNG or JPEG files are processed on the device using the gallery's handwriting input adapter. Their results are outside the benchmark.

网页按需向作者仓库读取原文件，先核验 SHA-256，再按原始 Latin-1 字节编译。原程序没有随此处代码分发。手写和本机图片输入沿用画廊的笔迹工具，处理后的 28 × 28 像素才会交给分类程序。基准图直接使用官方测试集原始像素，不走手写预处理。运行时备妥后，手写和选图均可在浏览器离线状态下完成。

`observer.py` compiles the byte stream unchanged for the reference pass. The interactive pass inserts one generator entry stop and 21 expression stops into the syntax tree. Each suspended expression receives exactly its yielded Python object on resumption. The final return supplies stop 23. Python's monitoring API records direct calls made by `f` between stops, including `affine_transform`, `gradient`, `ndarray.reshape` and `argmax`. It does not expand library internals. Clicking a future row executes through that expression. Choosing a past row inspects a snapshot of the same invocation.

第一个暂停点在函数入口，之后 21 个暂停点位于表达式求值后，最后一步是实际返回。继续运行时，表达式得到刚才生成的同一对象。调用栏只记录 `f` 直接发起的调用。源码页可以切换转义字符和十六进制。选权重后点文件偏移，查看对应的一个字节或两个转义字节。类别条长以当次最低分为起点，数字显示原始分数。方向小图在同一阶段共用色阶。

The [exporter](https://github.com/CoreSheep/MNIST-Under-1KB-Without-Neural-Nets/blob/e09413711f227d591508bc6e7f9ba263451959e7/mnist/train/export.py) puts 576 Latin-1 characters and nine extra escape bytes into the 979-byte file. For flattened weight `i = digit × 288 + direction × 36 + row × 6 + column`, read ordinal `i % 576` and ternary position `i // 576`. Its runtime coefficient is the corresponding trit. Subtracting one recovers the trained weight. All class scores shift by the same amount. The result is unchanged for every tested image.

作者使用 55,000 张带标签图拟合权重，另留 5,000 张用于开发。加权岭回归后进行两轮三值坐标搜索。运行时 0、1、2 对应训练时的 −1、0、1。该步骤给十个分数加上相同偏移。我们只复测推理，未重训，也未把同仓库的 978 字节卷积网络计入此项目。

## Repeat locally · 本地核对

Use Python 3.12.15 with NumPy 2.5.5 and SciPy 1.18.1. The browser check used Chrome 159, Pyodide Python 3.14.2, NumPy 2.4.6 and SciPy 1.18.0. Run from the repository root with Node 22 or newer, `playwright-core` installed and the Chrome channel available. The scripts start a temporary loopback server and a clean headless browser. Native and browser commands run in sequence.

```sh
work=$(mktemp -d)
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 python -IB tools/hog979/native.py "$work"
nice -n 12 node tools/hog979/browser.mjs "$work"
nice -n 12 node tools/hog979/messages.mjs "$work"
nice -n 12 node tools/hog979/ui.mjs "$work/ui"
```

The native command also accepts `--model FILE --archive FILE --data DIR` for a local copy of the pinned program, the author's CSV and the two compressed IDX test files. The same hashes apply. The browser commands read the program and test data from the published URLs. `results.csv` contains the four measured predictions, the Chrome runner-up, the score gap and the largest native-to-browser score difference on each image. Every file written by these commands stays under the temporary output directory.
