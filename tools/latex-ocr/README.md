# Formula recognition in the browser

[Open the integral and series](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#latex-ocr) or [try a quadratic](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?formula=quadratic#latex-ocr). Select a symbol to inspect local alternatives. **Show descriptor** returns to the feature extraction step when a matching crop was recorded. **Original** follows the Python source. **Copy** takes the exact compact string returned by the recognizer.

## Reproduction scope

The worker runs Po Tsui’s [LaTeX OCR Without Neural Nets](https://github.com/PoTsui99/latex-ocr-without-neural-nets/tree/a88956b9c952e0230d0249df3af72a6cc0e5ac80) in Pyodide with NumPy, Pillow and OpenCV. [The MIT-licensed files](../../docs/lab/latex-ocr/original/) include the five unmodified Python modules, the 4,925,244-byte bank, the five upstream images and the [license](../../docs/lab/latex-ocr/original/LICENSE). The worker checks source, bank and bundled image bytes against [the SHA-256 manifest](../../docs/lab/latex-ocr/hashes.json). No expected strings or stored inference traces enter the worker.

The bank includes 4,849 normalized 513-dimensional prototypes across 332 classes, with fitted linear and kernel weights. This demonstration runs inference. It does not retrain the bank or measure benchmark accuracy. The author's [training script](https://github.com/PoTsui99/latex-ocr-without-neural-nets/blob/a88956b9c952e0230d0249df3af72a6cc0e5ac80/train.py) describes how those coefficients were obtained.

[The observer](../../docs/lab/latex-ocr/observe.py) uses Python frame tracing for each run. The player steps through selected checkpoints after recognition finishes. It captures the grayscale crop, foreground mask, component rectangles, main glyph descriptors, the first eight score batches and all larger batches, grouped symbols, recursive region returns and the compact output. The component readout is sampled just after the OpenCV call. Paths show the active Python frames, including repeated recursive calls. They omit the internals of compiled libraries. Rewinding inspects the recorded data.

For each main glyph, the preview shows the 28 × 28 tile, eight 7 × 7 direction maps and an 11 × 11 density map. Each descriptor block uses its own maximum for display. Local rankings can exceed one. Geometry and layout can subsequently change an interpretation. For example, the two strokes of an equals sign start in separate connected components.

A local PNG, JPEG or WebP is decoded by the browser, composited over white and passed to the same recognizer as a PNG. Files remain in the browser. Use a tight crop with both sides at least 8 pixels, at most 1,600 × 640 pixels and up to 8 MiB. To limit memory use the observer rejects images with more than 260 components, more than 4 million total symbol-mask pixels or more than 600 checkpoints. Empty crops return an explanation.

## Check against native Python

Run from the repository root in a Python environment with [the upstream dependencies](../../docs/lab/latex-ocr/original/requirements.txt).

```sh
python3 -B tools/latex-ocr/native.py
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the comparison page](http://127.0.0.1:8080/tools/latex-ocr/verify.html) in a browser. The native run first calls the uninstrumented recognizer and then checks that observation preserves its output. The page compares the worker with [native.json](native.json) for grayscale and foreground hashes, component rectangles, top-level symbol boxes, kinds, labels and mask hashes, main descriptor locations, recursive region roles, depths and text, recorded call stacks and final compact LaTeX. The checks exclude floating-point score equality. [verified.json](verified.json) contains the matching browser outputs.

| Example key | Components | Top-level symbols | Region returns | Checkpoints |
| --- | ---: | ---: | ---: | ---: |
| demo | 32 | 28 | 16 | 48 |
| quadratic | 16 | 9 | 5 | 25 |
| rotation_matrix | 24 | 21 | 5 | 34 |
| schrodinger | 13 | 11 | 3 | 20 |
| dark_screenshot_sce | 15 | 10 | 4 | 23 |

These five examples check consistency with the pinned implementation. Agreement can include recognition errors. In particular, the rotation matrix uses the upstream array syntax and spacing verbatim.
