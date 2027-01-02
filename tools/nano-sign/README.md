# Nano Sign Reader

[Run the classifier](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#nano-sign) · [Inspect an error](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?signIndex=10#nano-sign) · [Author’s experiment](https://saikhamhein.github.io/posts/experiment-07-traffic-signs/) · [Pinned release](https://github.com/saikhamhein/saikhamhein.github.io/blob/cca1e815a575ca38c9c008d794211ac0f78570f6/posts/experiment-07-traffic-signs/index.html) · [Checks and all 34 misses](verified.json)

Sai Kham Hein’s classifier takes a crop of one traffic sign and chooses one of 43 German Traffic Sign Recognition Benchmark classes. The [author](https://x.com/saikhamhein/status/2139286738984198392) credits Heuristic Learning as inspiration and describes learned filters. The release does not establish how the filters were optimized. **6,784 B** measures the learned data alone. The 110,039-byte WebAssembly module also contains a separate neural comparison model. This exhibit calls only Nano Sign Reader’s `predict`.

The author reports 12,199 correct classifications on the full 12,630-image test set. **966 of 1,000** matched in the downloadable interactive sample. These photos belong to that test set. The full benchmark was not rerun here.

## What to try

Use the numbered picker to inspect any of the 1,000 photos, or enter `?signIndex=0` through `?signIndex=999` before the fragment. Photo #0 has a 100 km/h speed limit. At #10 the classifier chooses a slippery road for a pedestrian sign. **My photo** accepts a local JPEG, PNG or WebP. Use a close crop of one sign. Large crops are resized to fit 1,024 pixels on the longer side. The picture stays in the browser.

Step through the red–blue contrast and brightness planes, then the local edge and color channels. Point to a cell to read the actual byte value. The two filter calls produce 24 and 12 feature maps. During scoring the ranking includes only the classes already examined. Open **Weights** to inspect all 96 packed bytes of a visited class, its bias, 192 input features and the contribution of each feature. Scores are signed integers.

## What runs

The browser fetches the original page on demand, verifies the page and module SHA-256 hashes, and uses the author’s unpack function to recover the original RGB bytes. Only the image pointer and its width and height enter inference. Ground truth stays outside the classifier.

An unchanged Wasm instance supplies each prediction. A second instance records temporary data before the program reuses its workspace. **Live trace** uses readable notation for recorded values. Playback speed changes the timing of their display. **Original** shows selected instruction bytes at offsets in the released module and the web worker excerpt. C++ source is unavailable in this release.

| Original Wasm byte offset | Observation |
| --- | --- |
| `0x05dd` | Two 32 × 32 planes written in the same loop |
| `0x223c` | 8 × 8 cells with ten channels each |
| `0x225a`, `0x2272` | Results of the two calls to function 1 |
| `0x2274` | Start of the classifier’s biases |
| `0x2387` | The score for the current class before the maximum comparison |

The added instructions copy data into separate memory without changing the original control flow. For every image, the wrapper checks both predictions and independently reconstructs all 43 integer scores. Each weight byte decodes low nibble first. Subtract eight from the nibble, multiply by the corresponding final feature, then sum all 192 products and add the bias.

## Reproduce

Use Node.js 22.7 or later from the project root.

```sh
node tools/nano-sign/verify.mjs
```

For an offline run, pass the [pinned HTML file](https://raw.githubusercontent.com/saikhamhein/saikhamhein.github.io/cca1e815a575ca38c9c008d794211ac0f78570f6/posts/experiment-07-traffic-signs/index.html) as the sole argument. The verifier restores the original contiguous image buffer, compares all predictions at their original offsets and checks 43,000 scores. The stored hashes cover labels, class scores and intermediate planes in sample order.

[Dataset and credits](https://sid.erda.dk/public/archives/daaeac0d7ce1152aea9b61d9f1e19370/published-archive.html) · [Stallkamp et al., IJCNN 2011](https://doi.org/10.1109/IJCNN.2011.6033395)
