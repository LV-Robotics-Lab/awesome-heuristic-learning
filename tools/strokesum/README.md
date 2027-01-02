# StrokeSum v2 on MNIST

[StrokeSum v2](https://github.com/bookworm1000-cyber/strokesum-13/tree/b7736f395b73ed25fa8f8292ab2c375cd4a5409f) packs eight independent 13-bit choices in `digits.ss2`. A checksum rule derives one more stroke in each group of five. The decoder writes ten 16-bit words. [Scribble](https://github.com/Karaoki15/scribble/tree/bea8ebf20f82124901677fe88523ce38270a720e) supplies the stroke generator, image features and distance calculation. The 13-byte count excludes the decoder and interpreter.

With `SCRIBBLE` and `STROKESUM` set to the respective checkouts and `DATA` containing the official gzipped MNIST test images and labels, run

```sh
clang -std=c11 -O3 "$SCRIBBLE/scribble.c" -lm -o /tmp/scribble-mnist
cd "$STROKESUM"
python check.py /tmp/scribble-mnist --cache "$DATA" --out /tmp/strokesum-test.json
```

[Our output](test.json) matched the author's full prediction digest on macOS arm64 with 9,504 correct predictions in 10,000. The count pertains to the custom language. A Python source contest would need separate rules.

## Browser replay

[Run StrokeSum](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?strokeIndex=0#strokesum) to follow the decoder, six variants of each stroke, the image features and the ten scores. Select a stroke after its prototype is built to inspect all 177 coefficients and its bias. The trace records direct calls inside the browser implementation’s classification loop. Scribble’s synthetic calibration runs once before the trace.

From the gallery repository root with the same MNIST files, run

```sh
node tools/strokesum/compare.mjs "$DATA"
```

The command verifies the 13-byte program digest, the complete prediction digest and the 30 stops on each interactive example. It uses the JavaScript implementation in [engine.mjs](../../docs/lab/strokesum/engine.mjs). The full test shares prototype construction across images. The interactive loop rebuilds the same prototypes for each image. Agreement covers class predictions, with no claim of bit-identical floating-point scores.

Use `--write` after the data path to regenerate the gallery inputs from MNIST test indices 0–19 in order. The worker receives the 28 × 28 pixels. The display checks labels separately, after prediction. Images 6 and 18 show two errors on this slice.
