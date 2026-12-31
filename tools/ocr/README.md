# OCR Without Neural Nets

The [browser experiment](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ocr) runs the six Python files and three fitted indexes released by Xingsong Ye and colleagues at [5629076](https://github.com/YesianRohn/ocr-without-neural-nets/tree/5629076e619c3a6cf2fdf10a5c69f6dfa63984b2). In [Section 1.1 of their report](https://arxiv.org/html/2612.47867v1#S1.SS1), the authors credit Jiayi Weng's experiments and say they used Codex during development. Inference uses OpenCV, NumPy and Pillow. The 797 lines include training, comments and blank lines. The three fitted archives add 57,391,390 bytes.

## What to try

1. Start with **Mixed print**, **Page**, **Chinese + Latin**. Pause at the orange rectangle. The top classifier score helps decide how much of a row to treat as one character. The reader subtracts its character charge and a cut penalty before comparing the resulting prefix score with the best previous score at that endpoint.
2. Click a candidate to inspect its numerical weights, template bytes, geometry and, for the smaller models, kernel coefficients. **Original** opens the specific source statement. **Calls** groups actual Python and OpenCV call paths between stops. Choose a recorded visit to inspect the image, intermediate values and code together.
3. Change the language to **English** on the same mixed sample. A strong local score can go with an incorrect reading. **Auto** runs the original script test. **Boxes** returns the detector's unpadded boxes before character recognition. **Crop** runs the single-line inference branch.
4. Try the [authors’ additional samples](https://huggingface.co/spaces/Yesianrohn/ocr-without-neural-nets/tree/3652e17db0051624c3f5bf86fb6e851841a678c9/examples), type a short phrase, or open a still PNG or JPEG. Typed text is rasterized in the browser. The reader receives the PNG bytes, language and task. A local image can have up to 1,500,000 pixels, 2,400 pixels per side and an 8 MiB file size. Use clean print with some margin.

The detail view follows the first span of each batch of classifier inputs, the current proposed split, and finally the first selected span of the last decoding pass. The returned result can differ from that pass when the reader compares multiple masks. The bars use a relative scale within each group. Scores are ranking signals and can exceed one. For large inputs the display keeps the first 720 detailed stops, then reports the actual final result.

## Native and browser checks

[Machine-readable results](verification.json) cover 12 configurations on the six released samples, 10 browser-rendered phrases, and the same blank control in two modes. The first example reproduces [the authors’ four published lines and boxes](https://github.com/YesianRohn/ocr-without-neural-nets/blob/5629076e619c3a6cf2fdf10a5c69f6dfa63984b2/README.md). The 24 checks measure agreement on fixed inputs. Some deliberately use the wrong language.

| Compared quantity | Outcome |
| --- | --- |
| Input grayscale dimensions and SHA-256 | 24/24 match |
| Final result including boxes, words and rounded similarities | 24/24 match |
| Lists of selected segmentation spans | 24/24 match, including empty lists |
| Top local label on the same candidate span | 1,065/1,073 match |
| Browser execution with two suspension mechanisms | 3,480 stops across 24 checks with identical event digests |

The browser ran CPython 3.14.2, NumPy 2.4.6, OpenCV 4.11.0 and Pillow 12.2.0 in Chrome 159.0.8154.113. Native Python 3.12.15 on arm64 macOS used the [pinned native packages](https://github.com/YesianRohn/ocr-without-neural-nets/blob/5629076e619c3a6cf2fdf10a5c69f6dfa63984b2/requirements.txt). For 401 Han-bank spans the descriptor had 656 entries. For the other 672 it had 388. Across all spans the largest absolute differences were 0.05981 in a descriptor value, 0.07266 in the top score and 0.08838 in a proposed path score. All eight differing local winners came from the generated Portuguese input. Both runtimes read `AÇÃO` as `AÇAO`, `CẢM` as `CAM` and `CITTÀ` as `CITTA`. Native NumPy emitted divide, overflow and invalid-value warnings in matrix products. The recorded candidate feature and score arrays were finite throughout.

In Chrome the observer uses `sys.monitoring` and WebAssembly stack switching on the original Python statements. A second run forces the fallback, which inserts coroutine suspensions at the same source positions via the Python syntax tree. Each stop follows a completed statement and resumes on demand. The event digests include image data, source locations, call counts, descriptor grids and scores at inspected stops. Running to the end releases the pending computation and collects events in batches. The regression test forces both implementations in Chrome. It does not establish compatibility with every browser.

## Interpreting the paper

[Table 3](https://arxiv.org/html/2612.47867v1#S6.T3) reports 99.11% top-1 for **isolated 40 px Noto Sans SC glyphs with known boundaries**. The authors ran 6,763 Han characters at two sizes in each of two fonts, giving 27,052 isolated tests. Real pages also require detection and segmentation.

On 9,143 public inputs the authors’ [full evaluation](https://github.com/YesianRohn/ocr-without-neural-nets/blob/5629076e619c3a6cf2fdf10a5c69f6dfa63984b2/results/comparison.csv) gives 20.63 versus Tesseract's 23.50 as a mean of three benchmark scores. The [comparison script](published.py) counts 4/5 wins on ICDAR, 9/23 on CC-OCR and 3/7 on OCRBench v2, giving 16/35. It also checks the four example rows directly against the pinned README. For that file it uses the SHA-256 of the actual Git blob, as the README entry in the authors’ manifest differs at this revision. All six Python files, three fitted indexes and the PNG example matched their release manifest. The authors report comparing versions on these data during development. Those are published native measurements. The local checks above did not rerun the full benchmarks or retrain the indexes.

## Loading and local input

The release and Space snapshot lack an explicit redistribution license for their program, fitted models and sample images. They are fetched from pinned public locations on demand. The gallery contains the observer, interface and [fixed digests](../../docs/lab/ocr/pins.js). First load checks approximately 85.73 MB, including the site's Pyodide distribution and wheels. A missing optional Space example is omitted. Any size or digest mismatch blocks startup.

Before the file and typing controls are enabled, the loader checks all fetched bytes and starts an opaque-origin sandbox with a private message channel and `connect-src 'none'`. The worker resolves runtime packages from the verified bytes in memory and clears the package map once Python starts. The host never sends a local filename to the worker. It keeps input bytes in the current page so the same input can be rerun. The worker removes its temporary file after the run. Leaving the experiment disposes of the sandbox. The gallery implementation does not upload input images or recognition results. External source links open only when selected.

## Reproducing the checks

Use a local Python 3.12 environment with the native dependencies above, Node.js, Playwright and Chrome. Serve `docs/` at a loopback origin. On a machine with another open port set `SITE` to that origin. Keep the temporary directory outside the repository and the web root.

```sh
python -m http.server 4336 --bind 127.0.0.1 --directory docs
```

In a second shell at the repository root, run the following commands. The browser launches in a temporary profile. The public fixture download is for local testing only.

```sh
export SITE=http://127.0.0.1:4336/
export LP_NUM_THREADS=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
work=$(mktemp -d)
nice -n 12 python -B tools/ocr/provision.py "$work"
nice -n 12 python -B tools/ocr/manifest.py "$work/upstream"
nice -n 12 node tools/ocr/browser.mjs "$work/tests"
nice -n 12 node tools/ocr/browser.mjs "$work/tests" --await
nice -n 12 python -B tools/ocr/native.py "$work/upstream" "$work/space" "$work/tests"
nice -n 12 node tools/ocr/ui.mjs "$work/tests"
```

Set `PLAYWRIGHT` to the installed module path if Node cannot resolve the package. For offline repeats after provisioning, set `OCR_FIXTURES="$work"` to serve the verified source and samples through Playwright. The [recorded checks](verification.json) used the public HTTPS locations. The script compares the same PNGs within a run. Font rasterization and therefore the generated images may differ on another system.

The UI checks intentionally corrupt one worker byte and verify that startup and input are blocked. They restore the original resource and retry, disconnect after loading, exercise English and Chinese controls, and test local inputs, stepping, pause, history, source lookup and numerical weight inspection. Test artifacts include source material and extracted outputs. Keep them local.
