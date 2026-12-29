# How a few bytes vote for a photograph

Compare the same mountain with [42 rules](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=wasm42&example=0&rule=42#cifar100) and [812 rules](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py812&example=0&rule=812#cifar100). The smaller program calls it a lawn mower. The larger program recognizes the mountain. Both receive exactly the same RGB values.

The gallery contains the first 36 test photographs in their original order from [CIFAR-100](https://www.cs.toronto.edu/~kriz/cifar.html), by Alex Krizhevsky, Vinod Nair and Geoffrey Hinton. Scores in the header describe the full test set. A personal photo is center-cropped, resized to 32 × 32 and converted into three planes in the browser. Only the pixels reach the predictor. No upload is made.

## Where the parameters live

Each program comes from [Jiayi Weng's CIFAR-100 experiment](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports). The [training code](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/python/train.py) compares proposed measurements against labels and revisits the rules in a fixed-size set. Inference uses the learned bytes. Training images are not required to run any of these five programs.

| Model | Total inference bytes | Learned bytes | Rules or blocks | Correct out of 10,000 |
| --- | ---: | ---: | ---: | ---: |
| [py17](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py17#cifar100) | 758 | 317 | 17 | 1,190 |
| [wasm42](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=wasm42#cifar100) | 1,696 | 898 | 42 | 2,185 |
| [py42](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py42#cifar100) | 1,704 | 898 | 42 | 2,185 |
| [prefix1704](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=prefix1704#cifar100) | 1,704 | 1,020 | 53 | 1,448 |
| [py167](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py167#cifar100) | 4,079 | 3,273 | 167 | 3,199 |
| [py812](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py812#cifar100) | 16,334 | 15,528 | 812 | 3,815 |
| [cooccur](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=cooccur#cifar100) | 16,380 | 15,182 | 857 | 4,347 |
| [columns256](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=columns256&example=11&rule=256#cifar100) | 21,192 | 16,200 | 256 | 4,449 |
| [pairs256](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=pairs256&example=11&rule=256#cifar100) | 21,192 | 16,200 | 256 | 5,009 |
| [columns1024](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=columns1024&example=11&rule=1024#cifar100) | 69,240 | 64,200 | 1,024 | 5,225 |
| [pairs1024](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=pairs1024&example=11&rule=1024#cifar100) | 69,240 | 64,200 | 1,024 | 5,696 |

**Parameters** shows the current rule's byte range, actual bytes, comparison indices, threshold, scale, signed vote and selected labels. Open the disclosure for the full stream or download the model. The 42-rule program contains 100 starting scores and 42 records of 19 bytes each. Each record has four indices, two calibration bytes and a 13-byte class mask. A set bit gives the same signed vote to that class. The 17-rule classifier packs 149 bits per rule, so adjacent records can share an edge byte. The co-occurrence model begins with 100 scores, a one-byte count and 128 four-byte feature definitions. Its records occupy 17 bytes each.

## What fits in 1,704 bytes?

[py42](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=py42#cifar100) uses the same 898 bytes of learned state as the Wasm program. The Python source takes 806 bytes. They make the same 10,000 predictions. One of their 7,815 mistakes is the mountain at image 0.

[prefix1704](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=prefix1704&rule=53#cifar100) puts a 684-byte [x86-64 interpreter](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/native/prefix.s) before 1,020 bytes of learned data. Its first 53 records each specify a little-endian class mask, four regions, a threshold and a scale. The remaining 13 bytes cannot complete another record. All classes start at zero. The JavaScript version reads only the complete records and breaks ties in favor of the lowest class number.

## What changes if you sample different pairs?

On image 11 the [fixed columns](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=columns1024&example=11&rule=1024#cifar100) predict crocodile. The [distributed pairs](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=pairs1024&example=11&rule=1024#cifar100) predict skunk correctly. Both programs need 69,240 bytes. Try the [apple](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=columns1024&example=9&rule=1024#cifar100) as well. The columns get it right, while the [pairs](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=pairs1024&example=9&rule=1024#cifar100) predict sweet pepper. On the full test set the difference is 471 correct classifications in favor of the distributed sampler. Each sampler uses its own published weights.

The [assembly](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/native/pairs.s) converts color and edge measurements into a matrix of similarities across 256 patches. Orange dots show the first grid in each of three spacings, then its reflection. Six iterations combine the matrix with its self-products. The column sampler takes eight entries at fixed positions from each group of 32. The pair sampler uses a fixed sequence of indices spread across the matrix.

The [class scorer](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/native/pairs.c#L54-L86) starts with a signed two-byte bias per class. For each block, each class uses five bits to pick one of 16 measurements and its sign. Under **Parameters** choose a class and drag the block slider. For image 11 in pairs1024, class 75 uses the last five bits of byte 64,184 in the final block. Its word is `10111`, which subtracts the eighth measurement, −2. The score goes from 855 to 857.

The browser [encoder](texture/texture.cc) implements the tiled BF16 products and the reciprocal square root approximation in WebAssembly SIMD. The [scorer](../../docs/lab/cifar100/texture.js) reads the original weights. Published sizes include the x86 executable and weights. The browser port has its own size. We verify every predicted class on 10,000 test inputs for each program. The published predictions do not establish bitwise agreement of the intermediate matrices.

To rebuild [texture.wasm](../../docs/lab/cifar100/texture.wasm), set `WASI_SDK_PATH` to an unpacked [WASI SDK 35.0](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) and run `sh tools/cifar100/texture/build.sh`. The build has no imports. The [reciprocal square root coefficients](https://docs.rs/architectura-core/0.6.0/src/architectura_core/approx_tables.rs.html) come from architectura-core 0.6.0 and Intel's reference tables. See the [MIT notice](texture/LICENSE.coefficients) and [Intel notice](texture/LICENSE.intel).

## Verify the test scores

Use Python 3.11 or later and Node 22.12 or later. From the project root, with the [official binary archive](https://www.cs.toronto.edu/~kriz/cifar.html) extracted next to this repository, run

```sh
git clone https://github.com/Trinkle23897/beating-neural-nets ../beating-neural-nets
git -C ../beating-neural-nets checkout e474aa969ba603e232554e2f2ac97b1f5824fb5d
python3 tools/cifar100/prepare.py ../beating-neural-nets ../cifar-100-binary --offline
node tools/cifar100/check.mjs ../beating-neural-nets ../cifar-100-binary
```

The [Chrome test](browser.mjs) opens the gallery, inspects a prefix vote, checks both texture samplers on image 11, verifies the final five-bit choice for two classes and compares every model against the published prediction digest. Install Playwright and Chrome, run `node tools/preview.mjs 4198` and use another terminal for the check.

```sh
node tools/cifar100/browser.mjs ../beating-neural-nets ../cifar-100-binary
```

## Two independent checks at 1,704 bytes

[reference.py](reference.py) runs the author's Python predictor and the original Linux x86-64 program on the same 10,000 test images. On Linux x86-64, install GNU binutils and run the following command from the project root.

```sh
python3 tools/cifar100/reference.py ../beating-neural-nets ../cifar-100-binary
```

The 684-byte header plus the learned records must match the [archived executable digest](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/results/payloads.tsv) before the binary runs. On Apple silicon we assembled the header with Clang targeting x86-64 Linux, naming two address offsets with `.set`, and extracted `.text` with llvm-objcopy. The resulting complete executable had SHA-256 `494d56c5c2c64903fcbc17e8b004dcc4006cc119a168ada64333d0242a39af9a`. We ran it under [Blink](https://github.com/jart/blink). Pass `--header FILE --emulator PATH_TO_BLINK` to use a verified header, or `--header FILE --result FILE` to check a saved 10,000-byte label stream.

| Program | Correct | SHA-256 of class IDs in test order |
| --- | ---: | --- |
| Python, 42 records | 2,185 | `d103ec1c699bdb9ea9a37db401c82ff9b420135df6441677f94adba6a9f4de33` |
| Linux x86-64, 53 records | 1,448 | `12e0c7e7055e11f56a9d85ca23dd80243ffd7e0120069a0a97aeec6559ef3656` |

Both digests match Chrome. The test checks the predicted class for every image, including the errors.

## Assets and training

The builder checks the prefix source and its 1,020 bytes of data separately because the archive lists the combined file. It validates labels and [published per-file digests](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/results/payloads.tsv) before packaging numerical parameters and example images. The optional flag keeps verified upstream code and the original Wasm in the private offline archive. The [independent JavaScript implementation](../../docs/lab/cifar100/rules.js) performs the integer comparisons with typed arrays. Each complete prediction stream matches the corresponding [published hash](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/cifar100/no-imports/results/scores.tsv).

The 1,696-byte program uses a single 64 KiB page and has no imports. **Wasm + JS** indicates that the original module was verified and its scores agree with the local trace. **JS** works independently if the original file is unavailable. The check compares all 100 final scores on each of the 10,000 images and every prefix on the gallery sample. This tests inference with released parameters. It does not repeat the training search.
