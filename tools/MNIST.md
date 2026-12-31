# Checking the MNIST classifiers

We extracted five programs from records 1, 2, 4, 5 and 6 in the [benchmark data](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/data.js). All five SHA-256 values matched [results.json](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/results.json). The [78-byte program](https://github.com/AngadBasandrai/mnist-78/tree/ad08a42ef3ec24ba9eeae4605375cafee631009e) comes directly from its author. We evaluated the NumPy programs with independent implementations and the Jelly programs with both the original interpreter and the viewer.

- [Miles Cranmer, 154 B](https://x.com/MilesCranmer/status/2137236204248764563) and [self-imposed rules](https://x.com/MilesCranmer/status/2137489204334506114)
- [aiusecaneverything, 147 B](https://x.com/SolsticeEm73365/status/2137307196853739661)
- [aiusecaneverything, 130 B](https://x.com/SolsticeEm73365/status/2137352725448818863) uses the Jelly code page.
- [Wolfino, 128 B](https://x.com/_Wolfino/status/2137360517400588661) shortens the Jelly encoding while retaining the same 64 parameter bytes.
- [Eugenio, 96 B](https://x.com/ke_vgeniy/status/2137479075799208140) describes [removing deskew and refitting](https://x.com/ke_vgeniy/status/2137479677950230959).
- [Angad Basandrai, 78 B](https://x.com/AngadBasandrai/status/2137844243133784074) credits @MancerAI_’s 80 B design and reports reducing the number of passes and frequencies and replacing the weights.
- [MancerAI, 80 B](https://x.com/MancerAI_/status/2137703007429263416) smooths the image nine times. The [search notes](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/six/README.md#how-the-choices-were-made) separate 50,000 fitting images from 10,000 validation images within the training split. The [79 B and 86 B pair](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/compact_loop/README.md) uses a separate set of frozen weights for each readout. The [85 B classifier](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/README.md#how-the-8486-byte-programs-were-chosen) projects onto seven sine modes.
- [MNIST test images](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-images-idx3-ubyte.gz) and [labels](https://storage.googleapis.com/cvdf-datasets/mnist/t10k-labels-idx1-ubyte.gz) are the unmodified gzipped files referenced in [bench.py](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/bench.py). Both headers indicate 10,000 samples.

## Two evaluation paths for 154 B

[Build the table](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=154&kernel=table#mnist) and switch back to **FFT** on the same image. [Yasuhiro Matsumoto’s Go implementation](https://github.com/mattn/go-neo-mnist/blob/154eb1c916245a8e0a318bb55915dea3e3f0e8dd/classify.go) moves the transform into a one-time initialization. Its 367.5 KiB table depends only on the 57 key bytes. [Check the arithmetic and every test prediction](neo/).

## Interactive test

Open [image 290](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=290&model=154#mnist) to compare ten predictions on a single image. Select **Test all** to run the complete test set in the browser. Follow the [interpreter comparison](compact/README.md#check-all-ten-programs) to verify each of the 100,000 decisions against the two Python submissions and eight Jelly submissions.

## Attribution and license information

No license file was present in the benchmark repository or in [small_ctsubnet](https://github.com/xchraf/small_ctsubnet/tree/747cfe1dd04c9c17ab8b3fc1e3379c224911162d). The [benchmark credits](https://github.com/paperpaper886/mnist-byte-golf-bench/tree/c3ba9f390b811a86a77c479929c320d5ca96d34e#credits) attribute the programs and weights to their authors and credit Yann LeCun, Corinna Cortes and Christopher J. C. Burges for MNIST. No separate reuse license was found in the posts for the programs, videos, or thumbnails. Accompanying media provenance is recorded in [the media index](../data/media.json).

## Independent check of the NumPy programs

With Python 3 and NumPy installed, run `python3 make_samples.py` beside the four original local files. The script validates file digests, extracts only the packed bytes from the two Python submissions and implements both classifiers. As in the benchmark, each test image is a single 28 × 28 array of unsigned eight-bit pixels. The input has no additional normalization or preprocessing.

The program was run on the 10,000 official MNIST test images with NumPy 1.26.4 and 2.5.4. Both runs yielded 9,511 correct predictions for the 154-byte model and 9,526 for the 147-byte model. Both were correct on 9,324 images. Only the 154-byte classifier was correct on 187 images, only the 147-byte classifier on 202. The two models agreed on the same wrong answer 223 times and predicted different wrong answers 64 times. These are fixed-program test scores. No claim is made about how the authors chose their weights or how the programs generalize.

The 15 records in `samples.json` include the first joint success for each digit, two successes exclusive to each model, and one case where neither was right and the predictions differed. Disagreement cases are chosen in index order within each group with distinct ground-truth digits. Indices are zero-based. Pixels are stored in row-major order. Each prediction and every pixel were checked again against single-image arithmetic and the IDX files. This NumPy check covers the two Python entries. The separate [browser verification](compact/README.md) compares the JavaScript implementations against complete test-set results. The Jelly comparison checks the order of the labels as well as the total correct.
