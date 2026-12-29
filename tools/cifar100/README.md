# How a few bytes vote for a photograph

Compare the same mountain with [42 rules](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=wasm42&example=0&rule=42#cifar100) and [812 rules](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py812&example=0&rule=812#cifar100). The smaller program calls it a lawn mower. The larger program recognizes the mountain. Both receive exactly the same RGB values.

The gallery contains the first 36 test photographs in their original order from [CIFAR-100](https://www.cs.toronto.edu/~kriz/cifar.html), by Alex Krizhevsky, Vinod Nair and Geoffrey Hinton. Scores in the header describe the full test set. A personal photo is center-cropped, resized to 32 × 32 and converted into three planes in the browser. Only the pixels reach the predictor. No upload is made.

## Where the parameters live

Each program comes from [Jiayi Weng's CIFAR-100 experiment](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports). The [training code](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/python/train.py) compares proposed measurements against labels and revisits the rules in a fixed-size set. Inference uses the learned bytes. Training images are not required to run any of these five programs.

| Model | Total inference bytes | Learned bytes | Votes per image | Correct out of 10,000 |
| --- | ---: | ---: | ---: | ---: |
| [py17](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py17#cifar100) | 758 | 317 | 17 | 1,190 |
| [wasm42](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=wasm42#cifar100) | 1,696 | 898 | 42 | 2,185 |
| [py42](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py42#cifar100) | 1,704 | 898 | 42 | 2,185 |
| [prefix1704](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=prefix1704#cifar100) | 1,704 | 1,020 | 53 | 1,448 |
| [py167](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py167#cifar100) | 4,079 | 3,273 | 167 | 3,199 |
| [py812](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py812#cifar100) | 16,334 | 15,528 | 812 | 3,815 |
| [cooccur](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=cooccur#cifar100) | 16,380 | 15,182 | 857 | 4,347 |

**Parameters** shows the current rule's byte range, actual bytes, comparison indices, threshold, scale, signed vote and selected labels. Open the disclosure for the full stream or download the model. The 42-rule program contains 100 starting scores and 42 records of 19 bytes each. Each record has four indices, two calibration bytes and a 13-byte class mask. A set bit gives the same signed vote to that class. The 17-rule classifier packs 149 bits per rule, so adjacent records can share an edge byte. The co-occurrence model begins with 100 scores, a one-byte count and 128 four-byte feature definitions. Its records occupy 17 bytes each.

## What fits in 1,704 bytes?

[py42](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py42#cifar100) uses the same 898 bytes of learned state as the Wasm program. The Python source takes 806 bytes. They make the same 10,000 predictions. One of their 7,815 mistakes is the mountain at image 0.

[prefix1704](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=prefix1704&rule=53#cifar100) puts a 684-byte [x86-64 interpreter](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/native/prefix.s) before 1,020 bytes of learned data. Its first 53 records each specify a little-endian class mask, four regions, a threshold and a scale. The remaining 13 bytes cannot complete another record. All classes start at zero. The JavaScript version reads only the complete records and breaks ties in favor of the lowest class number.

## Verify the test scores

Use Python 3.11 or later and Node 22.12 or later. From the project root, with the [official binary archive](https://www.cs.toronto.edu/~kriz/cifar.html) extracted next to this repository, run

```sh
git clone https://github.com/Trinkle23897/beating-neural-nets ../beating-neural-nets
git -C ../beating-neural-nets checkout e474aa969ba603e232554e2f2ac97b1f5824fb5d
python3 tools/cifar100/prepare.py ../beating-neural-nets ../cifar-100-binary --offline
node tools/cifar100/check.mjs ../beating-neural-nets ../cifar-100-binary
```

The [Chrome test](browser.mjs) opens the gallery, inspects the byte range of the final prefix vote and compares every model against the published prediction digest. Install Playwright and Chrome, run `node tools/preview.mjs 4198` and use another terminal for the check.

```sh
node tools/cifar100/browser.mjs ../beating-neural-nets ../cifar-100-binary
```

The builder checks the prefix source and its 1,020 bytes of data separately because the archive lists the combined file. It validates labels and [published per-file digests](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/results/payloads.tsv) before packaging numerical parameters and example images. The optional flag keeps verified upstream code and the original Wasm in the private offline archive. The [independent JavaScript implementation](../../docs/lab/cifar100/rules.js) performs the integer comparisons with typed arrays. Each complete prediction stream matches the corresponding [published hash](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/results/scores.tsv).

The 1,696-byte program uses a single 64 KiB page and has no imports. **Wasm + JS** indicates that the original module was verified and its scores agree with the local trace. **JS** works independently if the original file is unavailable. The check compares all 100 final scores on each of the 10,000 images and every prefix on the gallery sample. This tests inference with released parameters. It does not repeat the training search.
