# Three Pure HL digit classifiers

[Clean image 18](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pureIndex=18&pureBytes=577&pureCase=clean#pure-hl-mnist) · [Same digit with combined noise](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pureIndex=18&pureBytes=577&pureCase=combo#pure-hl-mnist) · [999 B under the same noise](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pureIndex=18&pureBytes=999&pureCase=combo#pure-hl-mnist)

[DonaldShawnShang’s three programs](https://github.com/DonaldShawnShang/pure-hl-mnist/tree/d2900e36114ac68353727f4de9f14f15fdb48911) classify a single 28 × 28 grayscale image. On test image 18 the 577 B program reads a clean 3 correctly. After the combined perturbation it prefers 8. The 999 B program still chooses 3.

| Total | Source excluding weight bytes | Weight bytes | Feature count | Clean | Shift | Deform | Impulse | Combined |
|---|---|---|---|---|---|---|---|---|
| 300 B | 200 | 100 | 25 | 9,016 | 9,000 | 8,471 | 8,311 | 8,066 |
| 577 B | 361 | 216 | 54 | 9,650 | 9,648 | 9,505 | 9,462 | 9,483 |
| 999 B | 519 | 480 | 96 | 9,752 | 9,755 | 9,542 | 9,595 | 9,562 |

Each column counts correct predictions on the same 10,000 [MNIST](https://yann.lecun.com/exdb/mnist/) test images. The author's [benchmark](https://github.com/DonaldShawnShang/pure-hl-mnist/blob/d2900e36114ac68353727f4de9f14f15fdb48911/bench.py) generates the four perturbations with seed 202. Each program includes all its packed coefficients in the byte count. Python and NumPy are external.

The browser runs [expanded Python](../../docs/lab/pure-hl-mnist/engine.py) with the raw numeric bytes extracted from the three pinned programs. The Python button under **Original** fetches the complete source with a digest check. The bundled input tensor contains the first 20 images from each condition as float32 after generating perturbations for the full split. The worker receives pixels and coefficients. The page reads labels separately and reveals them after argmin. The trace records calls through the NumPy proxy between successive yields. A line can represent a short group of operations ending at the displayed source line. **Weights** exposes the packed values.

## Reproduce

Check out the pinned repository, set DATA to the directory containing the two official gzipped t10k IDX files and set UPSTREAM to the checkout. Use Python with NumPy. The reference script executes only the pinned, digest-checked sources.

```sh
python3 -B tools/pure-hl-mnist/reference.py "$UPSTREAM" "$DATA"
python3 -m http.server 8000 --directory docs
# In another terminal with Playwright and Chrome
node tools/pure-hl-mnist/check.cjs http://localhost:8000/
```

[Reference results](results.json) include a digest of the predicted labels in test order. Native NumPy matched the original snippets for all 150,000 program, input and condition combinations. Chrome matched all 300 predictions in the interactive subset. These tests compare labels. They do not establish bitwise equality of floating-point intermediates across CPU and WebAssembly.
