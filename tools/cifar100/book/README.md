# Following a CIFAR-100 vote from pixels to five bits

Try [forest #1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?example=1#cifar100) and [mountain #0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?example=0#cifar100). The classifier gets the forest right. It calls the mountain a bridge, with 71,842 points against 71,175 for mountain. Green marks the dataset label. **My photo** center-crops a local image and resizes it to 32 × 32. Inference receives three color planes and no label.

[Jiayi Weng’s rules model](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports) learns from labeled examples. The author reports [7,207 correct out of 10,000 test images](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/results/scores.tsv) (72.07%). The 72.02% validation score used a different model, fitted to 45,000 training examples. The deployed test model used all 50,000. This reproduction covers inference with the published test parameters. It does not repeat training or validation.

In the [test-set check](verification.json), the WebAssembly and JavaScript port running under Node returned the same class ID on all 10,000 test images as the published program. That includes 7,207 correct classifications and 2,793 errors. Chrome separately ran the 36 gallery images and all 14 test images where the two highest Node scores differed by at most five points. The latter group includes 2 exact ties. All 5,000 class scores matched Node.

## Inspect a choice

On [the last page for forest #1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?example=1&rule=289&row=64&class=33#cifar100), row 64 adds 3 points to class 33. The score goes from 81,713 to 81,716. Now try [row 2, class 55](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?example=1&rule=289&row=2&class=55#cifar100). At byte 1,612,404, bit 7 and the next four bits span the bytes `80 0b`. The five-bit choice reads `10111`. Its low four bits select slot 7, counting from zero. Its high bit subtracts the value in that slot.

Each of 289 pages applies 64 rows to 100 class scores. That makes **1,849,600 individual choices**. Page and row numbers in the interface start at one. Class IDs, array indices and byte addresses start at zero. The inspector shows all 16 candidates, the choice, the score immediately before and after it and the current page scale. Its byte-offset control covers the complete verified model.

| Byte range, end excluded | Meaning |
| --- | --- |
| [0, 458752) | Four banks of 224 × 256 bfloat16 projection coefficients in 32 × 32 tiles |
| [458752, 459908) | 289 little-endian float32 page scales |
| [459908, 460308) | 100 little-endian int32 starting scores |
| [460308, 1616308) | 289 pages of 4,000 bytes, five bits per choice, low bit first |

The [published payload](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/results/payloads.tsv) is 1,624,148 bytes. That counts the 7,840-byte Linux x86-64 executable and the 1,616,308-byte [model](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/weights/rules). The browser implementation has its own size. It fetches the pinned numerical file from GitHub or jsDelivr, enforces the decoded length, and verifies SHA-256 `8e504e08c1b269f6eebc922e813bf2e1510f8891108cef7d218dc6b0eb2f5d27` before decoding. **Original** fetches the [published C source](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/native/rules.c) for reading. The model bytes are data and the C text is displayed as text.

## What runs

The [native build](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/native/build.sh) uses AVX-512 and AMX BF16. [vision.cc](vision.cc) and [matrix.h](matrix.h) implement its prediction path in a WebAssembly SIMD module with no imports. [core.js](../../../docs/lab/cifar100/book/core.js) decodes the learned bytes and performs the integer voting. The same [generator](../../../docs/lab/cifar100/book/predict.js) drives live stepping and the command-line check.

1. Apply the four treatments from [vision.c](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/native/vision.c). For each, take three angles and their reflections at five input sizes. The small input previews are clipped to displayable colors. As each six-view sum finishes, its signed measurements replace that preview.
2. Measure local colors and directional contrasts in 6 × 6 windows. Project each 256-number patch through the appropriate learned basis. Include the normalized response, its normalized square and position-dependent terms. Accumulate row products over the five scales.
3. For each view, refine a 544 × 544 matrix seven times, take even rows and odd columns, normalize and add to this treatment’s feature map. Round the sum to bfloat16. The four maps contain 295,936 values.
4. Start at index 997 and advance by 8,191 modulo 295,936. Apply a normalized 16-point Walsh–Hadamard transform to each group. Multiply by the page scale, round ties to even and clip to ±127. Every class chooses one signed integer per row. Ties among final scores go to the lowest class ID.

The SIMD kernels preserve the 32-element reduction blocks and separate even and odd sums of [matrix.s](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/native/matrix.s). Symmetric products compute one triangle and copy the other. Rotation, contrast and refinement follow the fused and separately rounded operations in GCC 13.3’s optimized expressions. The port uses binary64 arithmetic before conversion to float32 for fused operations, and JavaScript elementary functions to initialize the wave filters. The original uses x86 fused arithmetic and x87 trigonometric instructions. The reciprocal square root approximation uses the shared [RSQRT14 coefficients](../texture/sqrt14.h), with the [coefficient license](../texture/LICENSE.coefficients) and [Intel notice](../texture/LICENSE.intel).

The readable listing summarizes live operations. RGB tiles and signed tables are drawn from the same WebAssembly buffers as the active operation. The label stays separate. Each page updates the leader. Only the final return displays a result. The call log records the JavaScript calls and WebAssembly entry points made during each cycle. A cycle computes one view or one page. Dragging the page slider reuses only the current photo’s in-memory measurements and reruns the page votes from the initial scores. Switching photos clears them. The test gallery contains the first 36 records of [CIFAR-100](https://www.cs.toronto.edu/~kriz/cifar.html), by Alex Krizhevsky, Vinod Nair and Geoffrey Hinton, in unmodified test order. No prediction table or precomputed feature vectors are shipped.

## Reproduce the checks

Use Node 22.12 or later, the [official binary data](https://www.cs.toronto.edu/~kriz/cifar.html) and the pinned checkout. From this repository’s root run the following commands.

```sh
git clone https://github.com/Trinkle23897/beating-neural-nets ../beating-neural-nets
git -C ../beating-neural-nets checkout e474aa969ba603e232554e2f2ac97b1f5824fb5d
python3 tools/cifar100/book/prepare.py ../cifar-100-binary
node tools/cifar100/book/trace.mjs ../beating-neural-nets
nice -n 12 node --single-threaded tools/cifar100/book/check.mjs ../beating-neural-nets ../cifar-100-binary 36
run=$(mktemp -d)
nice -n 12 node --single-threaded tools/cifar100/book/check.mjs ../beating-neural-nets ../cifar-100-binary 10000 "$run/scores.jsonl"
```

The final command checks 10,000 class IDs in test order. It can take hours on one CPU. The optional final argument writes the 100 integer scores for each image to a new file outside the site. The comparison first verifies the author’s full prediction stream against SHA-256 `8649b63df916bdd841c7a618a522ed38d9268b175be7f866e5d8eb772eeff5c6`. The [reference](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/results/predictions.csv.gz) gives class IDs. Matching them cannot establish bitwise agreement of intermediate matrices or every class score.

[trace.mjs](trace.mjs) independently decodes each bit for all 1,849,600 choices on forest #1 and compares all 100 running scores after each page. It checks 120 sampling calls, 168 refinement calls and 18,496 row transforms. It also rejects truncated, oversized and altered models.

To rebuild the 17,424-byte [vision.wasm](../../../docs/lab/cifar100/book/vision.wasm), set `WASI_SDK_PATH` to the [WASI SDK 35.0](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) directory and run `sh tools/cifar100/book/build.sh`. The linker map generates read-only buffer offsets for the display. The original numerical binary is unchanged. Its SHA-256 is `b8a109d3505684b472ab5cacb30095f5ad83a11af8a5a7a0d19172c2bd23268b`.

For a browser check, install Playwright and Chrome and run `node tools/preview.mjs 4198`. Start the server in a separate terminal. In the shell that ran the full test, run the following checks.

```sh
node tools/cifar100/book/browser.mjs ../beating-neural-nets http://127.0.0.1:4198/ --network
node tools/cifar100/book/agreement.mjs "$run/scores.jsonl" http://127.0.0.1:4198/ ../cifar-100-binary
```

Chrome matched all 36 published predictions in the gallery, including nine mistakes. The 36-byte label stream has SHA-256 `cf4b2822af71605096f5d0f2dbb91153da079f1b3f299bceb457cc1939cacdaa`. The test also checks the signed choice above, a local PNG, source text, Chinese deep links and viewport widths from 320 to 1,440 pixels. Omitting `--network` supplies the verified source and weights from the checkout in the test harness. For a private offline preview, add `--private ../beating-neural-nets` to the preparation command. Keep those cached upstream files out of the public tree.

[agreement.mjs](agreement.mjs) compares the 100 final integer scores in ascending class-ID order. It sends only planar RGB bytes for the extra images to Chrome. The expected scores, winners and test labels stay outside the prediction function. The score digests use signed little-endian 32-bit integers in test order. To check only the gallery, omit the final directory argument. The gallery check also accepts the log from a 36-image run.
