# Tiny Shift MNIST

[Try the 358-byte program](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?tsImage=259#tiny-shift-mnist) · [Move up four pixels](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?tsImage=259&tsX=0&tsY=-4#tiny-shift-mnist) · [Upstream code](https://github.com/AfonsoZhang/tiny-shift-mnist/tree/3f66dd0da03ea89e794d63ccc451dd8254df0601)

Start at MNIST test image 259. The 358-byte program reads the original as a six. At y = −4, part of the top stroke leaves the image and every column in that row reads zero. Select a square to inspect the crop, then step back to compare the scores of zero and six. Image 241 is a nine that the program consistently calls eight. Moving a digit can preserve a wrong answer.

## What runs

The four [original Python files](../../docs/lab/tiny-shift-mnist) include their printable keys and retain their upstream bytes and MIT license. Each position runs the selected file from its input image, with a fresh namespace. No label or cached prediction goes into the classifier. Positive x moves right and positive y moves down. Shifting discards pixels outside the original frame. Drawing a new digit compares answers with the central prediction because there is no ground truth.

[The observer](../../docs/lab/tiny-shift-mnist/observe.py) wraps expression results in Python’s syntax tree. Each wrapper returns the object it received. The viewer gives temporary names to subexpressions of line 7 in execution order. Original retains the single expression. The calls list identifies observed operations at these boundaries. It does not instrument NumPy’s internal routines. On WebAssembly the exponent column explicitly uses signed 64-bit integers to preserve the reference overflow behaviour. Byte inspection displays the same wrapped powers as exact decimal integers.

The first horizontal and vertical Fourier harmonics encode position as two directions. Moving the digit rotates other frequencies by multiples of those angles. Dividing by the corresponding powers cancels the extra rotation as long as the digit stays intact. If a reference disappears the viewer stops that offset before dividing by zero. No test input needed this guard. Heatmaps use a shared scale within each step. The phase diagrams show the first two retained planes. All planes enter the score.

## Evaluation

Each program received every MNIST test image at every integer offset in [−4, +4] on both axes. The native run checked each of the 324 totals against the upstream evaluation. The browser run compared each predicted digit with its native counterpart. The four complete prediction streams agree byte for byte across 3,240,000 classifications.

| Source size | Original / 10,000 | All predictions correct / 810,000 | Lowest count at one offset / 10,000 | Images correct at all 81 positions / 10,000 |
|---|---:|---:|---:|---:|
| 358 B | 9,595 | 776,321 | 9,525 | 9,480 |
| 339 B | 9,548 | 772,542 | 9,487 | 9,420 |
| 299 B | 9,517 | 770,012 | 9,451 | 9,383 |
| 260 B | 9,327 | 754,255 | 9,228 | 9,132 |

Among the 800,000 translated image pairs, 680,774 retained all foreground pixels. Each program kept its original prediction on every one of these intact pairs. The grid includes translations that clip strokes. See [per-position counts and native hashes](native.json) and [browser hashes](browser.json).

The [fitting procedure](https://github.com/AfonsoZhang/tiny-shift-mnist/blob/3f66dd0da03ea89e794d63ccc451dd8254df0601/refit.py) uses 50,000 training examples and 10,000 validation examples. A [discrete optimizer](https://github.com/AfonsoZhang/tiny-shift-mnist/blob/3f66dd0da03ea89e794d63ccc451dd8254df0601/refine.py) uses loss derivatives and curvature to propose changes to bytes and evaluates the candidate losses. The image gradients in the final program measure changes in brightness. The author reports earlier experiments on the public test set, so these are exploratory benchmark figures. This comparison covers inference with the released keys.

## Reproduce

Use Python with 64-bit NumPy, Chrome, Node and Playwright. The checked versions are in the two JSON files. From this repository’s root, use a fresh output directory for an independent run. The scripts keep intermediate predictions there to support resuming a long run.

```sh
work=$(mktemp -d)
git clone https://github.com/AfonsoZhang/tiny-shift-mnist "$work/upstream"
git -C "$work/upstream" checkout 3f66dd0da03ea89e794d63ccc451dd8254df0601
python3 "$work/upstream/download.py"
python3 tools/tiny-shift-mnist/native.py "$work/upstream" "$work/results"
python3 -m http.server 4325 --bind 127.0.0.1 --directory docs
```

With the server running, set `work` to the same temporary directory in a second terminal.

```sh
node tools/tiny-shift-mnist/browser.cjs http://127.0.0.1:4325/ "$work/results" --all
node tools/tiny-shift-mnist/ui.cjs http://127.0.0.1:4325/
```

The full browser check uses the same observed code path with large intermediate arrays suppressed during batch inference. For every 251st image in each batch it also checks the complete 14-stop trace and its score winner. The UI check covers a correct prediction, a changed prediction, a stable mistake, drawing, switching programs, the original bytes, seeking and small screens. To check only the unshifted predictions in the browser, omit `--all`.
