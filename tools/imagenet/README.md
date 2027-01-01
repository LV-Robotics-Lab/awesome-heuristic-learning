# ImageNet 6.3 in the browser

The default curated demonstration intentionally mixes eight correct first choices and two mistakes across all nine available classes, and is not used to estimate accuracy. Each original class group and every one of the 90 original photo links remains available. Try [a giant panda](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?photo=11#imagenet), [a mistake](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?photo=13#imagenet), or your own photo. The demo runs automatically unless the browser requests reduced motion. Pick **Run** or **Step line** to resume a paused trace. Use the menu above the predictions to compare the browser result before and after reranking with either version of Jiayi Weng's published predictions.

## What does the program learn?

The code fixes how to cut up a photograph, measure edges and color, and combine local evidence. Training determines which patterns to recognize and how they contribute to each class. The visual vocabulary and the scoring rules need [the released 62.18 MiB checkpoint](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/imagenet/6.3/model/data.pt).

1. A central RGB crop has a short side of 480 pixels. At nine scales, each patch covers four by four cells. Select **Edges** to see the strongest local direction in color and its magnitude in brightness.
2. The recognizer assigns a soft vote to each of 992 patterns. **Patches** shows the strongest assignment at the largest scale. Move the pointer or use the arrow keys. This is a local match. It describes one patch within the photograph.
3. Each pattern aggregates count, 120 mean and 120 variance terms from the original and reflected descriptors. Together these produce 239,072 signed bytes. Subtract a learned center and normalize the vector.
4. The first classifier unpacks coefficients from one-bit and two-bit planes. **Weights** shows the byte offset in `data.pt`, the bits, scale values, decoded coefficient and its contribution to the dot product. Pick a pattern from the photo or by number. Change the class and the same image features receive different weights.
5. Scores are divided by their standard deviation. A learned adjustment uses other class scores to refine the top 25, with a separate frequency term for every class. Read the results as relative scores.

The [trace](../../docs/lab/imagenet/engine.js) advances with actual [WebAssembly operations](photo.cpp). It uses expanded notation. **Original** fetches and verifies the author's [Python](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/imagenet/6.3/model/model.py). Only 6.3 runs here. The browser reads fixed tensor offsets from a known checkpoint and never deserializes Python objects. You may select that same file locally under **Original**. No photo you choose from disk is uploaded. The worker takes the RGB crop as input. Truth labels and archived predictions remain on the page outside the classifier.

## What can run while the checkpoint downloads?

The [worker](../../docs/lab/imagenet/worker.js) starts one transfer. It keeps every accepted byte in place, even if a server ignores a resume request and sends the file again. The two SHA-256 checks apply to the exact regions used by the [WebAssembly code](photo.cpp). Local files use the same checks.

| Live operation | Checkpoint requirement |
| --- | --- |
| Crop, gradients, nine scales and 4 × 4 patch grids | Only RGB pixels |
| Match each patch in both orientations and pool 239,072 features | First 1,272,832 bytes verified against `7dd536fa5b2dae2886eace5334bac2b22fce76e79afc5723d7e92c69cf571d10` |
| Center the signature, score classes, rerank and inspect weights | Full 65,197,749 bytes verified against `a4464d7572c30c4390dc0676ef354e207d60446f52ada644ebe590c4a21ff001` |

The prefix ends where `head::scale` begins in [layout.h](layout.h). The dictionary includes the projection matrices, pattern coefficients, statistics and biases. No class weight enters the patch computation. While either section is pending the viewer keeps the latest measured grids or pooled field on screen. The progress counter reports bytes received. Pausing freezes both panels while network reads can continue. A failed integrity check stops inference before the affected stage. Retry downloads the checkpoint again. **Original → Load data.pt** opens a local copy.

The [controlled transfer test](streaming.mjs) holds the stream at 64 KiB and again at the dictionary boundary. It checks that the edge grids and then the pooled features have appeared, that the trace and both canvases stay fixed during pauses, and that class scores remain absent until verification. It also tests both corrupted sections, a short response followed by an HTTP range request and local-file recovery.

## Two separate checks

**Published predictions.** [Recount](recount.py) joins both versions on filename, verifies identical photo hashes and maps labels to WordNet IDs. [The paired counts](outcomes.csv) come from the released CSVs. No local run over all 60,000 photos is implied.

| Set | Metric | 6.2 correct | 6.3 correct | Gained | Lost |
|---|---|---:|---:|---:|---:|
| ImageNet validation, 50,000 | Top 1 | 29,648 | 32,997 | 6,109 | 2,760 |
| | Top 5 | 39,727 | 41,948 | 4,147 | 1,926 |
| ImageNetV2 Matched Frequency, 10,000 | Top 1 | 4,420 | 5,212 | 1,336 | 544 |
| | Top 5 | 6,522 | 7,143 | 1,136 | 515 |

**Fresh inference.** We take every complete non-metadata JPEG in the first 12 MiB of the [pinned ImageNetV2 archive](https://huggingface.co/datasets/vaishaal/ImageNetV2/tree/d626240be2538720e83103a0e1178d24aca8b12c). This yields 90 images in archive order, ten from each of nine classes. They provide a test of the implementation and are too clustered to estimate accuracy. Against their dataset labels, the published 6.3 ranks, local CPU ranks and earlier browser ranks each give 57/90 Top‑1 (63.33%) and 72/90 Top‑5 (80%). The Italian greyhound class alone gives 2/10 Top‑1; this is a fixed, single-class group, not the entire model or gallery. The curated demo group is intentionally hand-selected from these photos, so its accuracy is not a benchmark. Each JPEG must match the SHA-256 recorded by the author. The browser fetches one JPEG at a time using a byte range. The photos and weights are not redistributed here.

| Implementation | First choice agrees with published 6.3 | Same five in the same order |
|---|---:|---:|
| [Python on CPU](native.csv) | 90/90 | 84/90 |
| [WebAssembly in Chrome](browser.csv) | 90/90 | 85/90 |

Chrome 159 on Apple silicon and Pillow agreed byte for byte on all decoded RGB buffers and all 90 resized crops. The two implementations agree with each other on 90 first choices and 85 ordered lists. See `before` and `after` in [browser.csv](browser.csv) for the effect of the final adjustment. A match with the author can include agreement on a wrong answer.

[Upstream CPU and MPS support](https://github.com/Trinkle23897/beating-neural-nets/pull/14) keeps the rounded operands and promotes the products to float32. The measurements in this table use the earlier pinned CPU adapter. See the [upstream Mac instructions](https://github.com/Trinkle23897/beating-neural-nets/blob/534a76f5f96d96003623579c8688f964e093af1e/prompts/imagenet/6.3/mac.md).

The [upstream evaluation](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/REPRODUCE.md#imagenet) uses CUDA. The CPU run imports the pinned model unchanged and maps the checkpoint to the CPU. For the CUDA-only `mm` and `bmm` calls with half inputs and float output, the runner promotes the rounded half inputs before multiplication. The WebAssembly implementation uses SIMD, preserves half precision at conversion boundaries and accumulates locally. Matrix reductions and floating-point results can differ. The Python and browser records retain differences in rank. In Chrome, 89 of 90 photos had the same set of five labels as the published result. On [photo 17](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?photo=17#imagenet) the set differed. On photos 1, 11, 28, 54 and 90 the [browser check](check.mjs) reconstructs all 239,072 terms of the winning class from the weight inspector and verifies that they reproduce its raw score. Neither test measures GPU latency or retrains the model.

## Repeat the comparison

Run the commands from this repository's root. Python reference environment used here was CPython 3.12.15, PyTorch 2.16.0, NumPy 2.2.6 and Pillow 12.2.0. Browser checks use Playwright and Chrome. The archive has a `.tar.gz` suffix but contains an uncompressed tar stream at this revision.

```sh
work=$(mktemp -d)
rev=e474aa969ba603e232554e2f2ac97b1f5824fb5d
root="https://raw.githubusercontent.com/Trinkle23897/beating-neural-nets/$rev"
src="$work/src/imagenet"
for v in 6.2 6.3; do
  mkdir -p "$src/$v/evaluation"
  for file in valid.csv.gz v2.csv.gz classes.csv; do
    curl -fsSL "$root/imagenet/$v/evaluation/$file" -o "$src/$v/evaluation/$file"
  done
done
mkdir -p "$src/6.3/model"
curl -fsSL "$root/imagenet/6.3/model/model.py" -o "$src/6.3/model/model.py"
curl -fsSL "https://media.githubusercontent.com/media/Trinkle23897/beating-neural-nets/$rev/imagenet/6.3/model/data.pt" -o "$src/6.3/model/data.pt"
curl -fsSL --range 0-12582911 --max-filesize 12582912 \
  "https://huggingface.co/datasets/vaishaal/ImageNetV2/resolve/d626240be2538720e83103a0e1178d24aca8b12c/imagenetv2-matched-frequency.tar.gz" \
  -o "$work/v2-head.tar"
curl -fsSL https://raw.githubusercontent.com/pytorch/vision/v0.24.0/torchvision/models/_meta.py \
  -o "$work/metadata.py"

python3 tools/imagenet/recount.py "$work/src" "$work/outcomes.csv"
cmp tools/imagenet/outcomes.csv "$work/outcomes.csv"
python3 tools/imagenet/reference.py "$src/6.3" "$work/v2-head.tar" "$work/native.csv"
python3 tools/imagenet/manifest.py "$src" "$work/metadata.py" "$work/native.csv" \
  --output "$work/examples.json"
cmp docs/lab/imagenet/examples.json "$work/examples.json"
python3 tools/imagenet/layout.py "$src/6.3/model/data.pt" > "$work/layout.h"
cmp tools/imagenet/layout.h "$work/layout.h"
```

Use `--cuda` with `reference.py` on a suitable GPU to run the original CUDA path. [Class names](https://github.com/pytorch/vision/blob/v0.24.0/torchvision/models/_meta.py) follow TorchVision v0.24.0, with the [BSD 3-clause notice](LICENSE-torchvision.txt). [Manifest generation](manifest.py) reads them as literals and checks that both synset files agree.

To build the WebAssembly module, point `WASI_SDK_PATH` to WASI SDK 35. To use the checked-in module, skip the compile step.

```sh
"$WASI_SDK_PATH/bin/clang++" tools/imagenet/photo.cpp -std=c++17 \
  -ffp-contract=off -fno-fast-math -O3 -msimd128 -mbulk-memory \
  -fno-exceptions -fno-rtti -fno-math-errno -Wall -Wextra \
  -mexec-model=reactor -Wl,--strip-all -o docs/lab/imagenet/photo.wasm
python3 -m http.server 4214 --directory docs --bind 127.0.0.1 &
server=$!
export HP_BROWSER=chrome
node tools/imagenet/check.mjs "$work/v2-head.tar" "$work/browser.csv" http://127.0.0.1:4214/
cmp tools/imagenet/browser.csv "$work/browser.csv"
node tools/imagenet/gallery.mjs "$work/v2-head.tar" http://127.0.0.1:4214/
node tools/imagenet/stages.mjs http://127.0.0.1:4214/
node tools/imagenet/probe-preview.mjs docs/lab/imagenet/preview.js docs/lab/imagenet/photo.wasm "$src/6.3/model/data.pt"
node tools/imagenet/streaming.mjs "$work/v2-head.tar" "$src/6.3/model/data.pt" http://127.0.0.1:4214/
kill "$server"
```

Set `WEIGHTS="$src/6.3/model/data.pt"` in the browser check environment to supply the same checkpoint via Playwright. It still has to pass the in-browser digest check. `PIXELS_ONLY=1` skips all model downloads and checks JPEG and resize hashes only.


### Independently rerun the curated tour and retained failure

A December 30 check used Node 24 and the same checked-in WebAssembly engine and Pillow 13 RGB decoder. Every source JPEG, decoded RGB buffer, and input crop matched the pinned hashes. All ten curated tour photographs returned the author's exact ordered top five, giving 8/10 correct Top‑1 and 9/10 Top‑5. An additional cowboy hat photograph (#90) reproduced the author's miss. The [11 inference records](node-curated.csv) include before/after predictions and the known labels; timings from Node are not phone/browser or GPU latency. This is a fresh numerical replay of the site engine, not a fresh browser graphics test or new benchmark.

```sh
# Prepare the archived images and pinned model following the download commands above.
python3 tools/imagenet/node-inputs.py "$work/v2-head.tar" "$work/rgb"
node tools/imagenet/node-check.mjs "$work/rgb" "$src/6.3/model/data.pt" "$work/node.csv"   1,11,21,28,32,41,54,61,74,81,90
# Omit the final comma-separated list to run all 90.
# The timing column is not expected to match across computers.
```

The full follow-up retained every one of the 90 photographs, not just the demonstration. [The fresh Node WASM results](node-full.csv) exactly matched the previous browser’s ordered five before and after reranking on all 90. Against the dataset labels, Top‑1 was 51/90 before reranking and 57/90 (63.33%) after reranking; Top‑5 was 72/90 (80.00%) both times. Compared with the published 6.3 results, first choices matched 90/90, Top‑5 label sets matched 89/90, and ordered Top‑5 matched 85/90. All source bytes, decoded RGB buffers and resized crops matched their recorded hashes. These are the same nine archive-order classes, not a new representative ImageNet sample.
