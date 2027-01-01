# Counting bottles on a conveyor

A fixed camera looks at a capping machine. Bottles move from right to left. The bare neck of a bottle changes appearance as soon as the machine fits its red cap. Can the program follow that bottle through the change and count it only once?

[Open the experiment](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#bottle-line-counter) · [C program](https://github.com/tsuyoshi-otake/bottle-line-counter/blob/4781743f2be7cd49b927f7ad9b965cf567054e7e/firmware/heuristic/core.c) · [Training and evaluation](https://github.com/tsuyoshi-otake/bottle-line-counter/blob/4781743f2be7cd49b927f7ad9b965cf567054e7e/firmware/heuristic/README.md) · [Browser checks](verification.json)

[First crossing](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?bottleFrame=41&bottleOp=cross&bottleSamples=1#bottle-line-counter) · [Same frame in grayscale](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?bottleFrame=41&bottleMode=grayscale&bottleSamples=1#bottle-line-counter)

## Follow a bottle

1. Turn on **Show samples**. The pale blue marks show where at least 11 of 16 pixel comparisons voted for a bottle neck. Orange dots show red cap samples. Look for the change as a neck passes through the machine.
2. Choose **Next crossing**. When the bottle first passes the yellow line the tracker estimates the crossing time from two observations. It waits for the bottle to clear the narrow band before adding one. For bottle 1 the estimate is 7.893 seconds. Confirmation arrives at 8.0 seconds.
3. Open **Calls** to revisit a specific detection, association or count. Choose **Rules** to see the 48 signed integers the program uses to recognize necks. Their 96 bytes cover only the lookup table.
4. Change **Original RGB** to **Grayscale**. The same bottle is still visible, but the cap detector depends on red exceeding both green and blue. Try moving the image down 8 pixels and then 16 pixels to see how much camera placement matters. Each input change starts a fresh tracker and recomputes through the selected frame.

## How the count works

Tsuyoshi Otake searched candidate pixel comparisons with 116 labeled boxes in 29 frames. The first two integers of each rule locate green pixels relative to an anchor at row 64. The third sets a threshold for their difference. The C program evaluates all 16 comparisons at each of 97 candidate columns. On the other side of the machine, a separate red detector looks at ten points in each of 300 columns. These scans work because the lane and camera stay fixed.

The browser supplies 104 recorded 512 × 192 RGB inputs at 5 Hz. It runs Otake’s detector and tracker in WebAssembly. It constructs the boxes and close-ups directly from these inputs. The raw rank `q` orders detections. It has no probability calibration. The program accepts no target counts, reference boxes or expected crossing times.

The trace follows the single-worker order in `host.c`. For each frame the adapter calls `scan(rgb,0)`, `scan(rgb,1)` and `finish(now)`. It records each call to `add`, the final box assignments, and the branches that actually ran for velocity, arming, interpolation and counting. Each scan groups its inner loop into one row and retains all column scores. The live view may group multiple steps between screen refreshes. **Step line** advances one recorded operation at a time. Selecting an earlier step reopens the same frame with just the detections and counts available then.

The yellow line represents x = 652.8 in source pixels. The input image is a resized crop. A box stores x, y, width and height in tenths of a source pixel. Drawing converts them back to the 512 × 192 grid with `x / 36`, `(y - 2380) / 36 + 9`, `w / 36` and `h / 36`.

## Evidence and limits

The full recording includes development frames. The last seven labeled test images include a single crossing. The author measured seven matches, one false detection and two misses on those nine labeled bottles. A second recording or a different camera would be a separate experiment. The ESP32-S3 and ESP32-P4 timing results in the release come from emulation.

[The release](https://github.com/tsuyoshi-otake/bottle-line-counter/releases/tag/heuristic-v0.1.0) contains host logs and eight firmware runs, covering both boards with one and two workers. The builder compares every emitted box, track and crossing from those eight runs with the host baseline. It builds the original code once with no observers and once with trace writes. The browser check runs both builds under the seven conditions in `stress.py` and compares every emitted line with its corresponding host log. The summary file is used only for review.

## Rebuild and verify

Use Python with NumPy, [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) and Node.js 22 or later with Playwright and Chromium. From the repository root, place `bottle-hl5k-esp32-v0.1.0.zip` from the release in a temporary folder. Set `RELEASE_ZIP` to its path, `WASI_SDK_PATH` to the SDK root and `PROOF` to a scratch directory. Optionally set `CHROME` to a local Chrome executable.

```sh
python3 tools/bottle-line-counter/build.py "$RELEASE_ZIP" "$WASI_SDK_PATH" "$PROOF"
node tools/bottle-line-counter/verify.mjs "$PROOF"
node tools/bottle-line-counter/ui.mjs
```

The build checks the archive digest, the five frozen file hashes and the input tensor digest. It stores each group of frames as a lossless delta stream under deflate compression. The browser checks each decoded block before passing it to the detector. The numerical check also compares the joined pixels with the complete tensor payload.

## Credits

- [Tsuyoshi Otake](https://github.com/tsuyoshi-otake/bottle-line-counter/tree/4781743f2be7cd49b927f7ad9b965cf567054e7e) wrote the [MIT-licensed](../../docs/lab/bottle-line-counter/LICENSE) C code and rules. The browser version adds an adapter and observation calls. **Original** shows the source from the release without these changes.
- [Capping machine in action](https://commons.wikimedia.org/wiki/File:Capping_machine_in_action.webm) by Work With Sounds / La Fonderie is available under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Otake sampled and cropped the frames. This site losslessly repacks the RGB values and adds the live annotations, close-ups and optional input transformations. See the [original credits](../../docs/lab/bottle-line-counter/VIDEO_CREDITS.md) and [dataset terms](../../docs/lab/bottle-line-counter/DATASET_LICENSES.md).
