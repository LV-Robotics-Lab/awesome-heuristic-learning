# SwiftBox object detection

[Cyclist](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#swiftbox) · [Cat](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?boxSample=cat#swiftbox) · [NJU-SOARLAB source](https://github.com/NJU-SOARLAB/HeurSwiftBox/tree/671481abc5e2ea23ee1617f33453f9ac7ffc7848) · [Verification results](verified.json)

SwiftBox finds objects from 20 VOC categories in a photo. Its detector uses gradient features, ternary templates and boosted trees. Labeled examples were used to fit its parameters. The browser runs the released model locally. **My photo** accepts a PNG, JPEG or WebP and keeps its pixels on this device.

**Quality** runs 18 views by default. Select another preset to repeat the detection with a different search budget and overlap threshold. Each colored outline has a corresponding button below the image. Hover or tap to inspect the two corners in input pixels. The detector returns boxes down to a score of 0.01. The **Cutoff** slider starts at 0.40 and changes which of those boxes are visible without another inference. A dashed outline marks a box below the display cutoff during decoding. Scores rank detections and need not be calibrated probabilities.

## What the trace measures

The page retrieves the original [JavaScript bridge](https://github.com/NJU-SOARLAB/HeurSwiftBox/blob/671481abc5e2ea23ee1617f33453f9ac7ffc7848/web/runtime.js#L54-L95), [37,534-byte SIMD Wasm module](https://github.com/NJU-SOARLAB/HeurSwiftBox/blob/671481abc5e2ea23ee1617f33453f9ac7ffc7848/build/swiftbox.wasm) and [35,822-byte parameter file](https://github.com/NJU-SOARLAB/HeurSwiftBox/blob/671481abc5e2ea23ee1617f33453f9ac7ffc7848/models/swiftbox.sbx) on demand. SHA-256 checks precede execution. The displayed size includes the binary and model. The 4,283-byte JavaScript bridge, viewer and sample photos are separate. A browser with WebAssembly SIMD and network access to the pinned files is required.

The worker adds suspension points to the JavaScript bridge. Each **Step** resumes it up to the next observed operation. The 20 label reads and terminating lookup share one stop. The call to `sb_run` completes the entire detection in one step. The clock measures that call alone. The bridge then decodes each 24-byte record and queries the pixel dimensions of completed views. **Calls** shows the bridge operations including the five coordinate and score reads per box. Seeking reuses already computed values.

The thumbnail strip compares the reported raster sizes. Select a thumbnail to inspect its dimensions. The inset scales the input image to illustrate relative size. The engine exposes neither intermediate raster pixels nor detections for individual views. The original [still-image sizing rule](https://github.com/NJU-SOARLAB/HeurSwiftBox/blob/671481abc5e2ea23ee1617f33453f9ac7ffc7848/web/app.js#L331-L340) keeps ordinary photos within 1,600 pixels on the long edge. Extreme aspect ratios can use up to 4,096 pixels to preserve detail on the short edge.

## Reproduce the check

From the repository root run `python3 -m http.server 8080 --bind 127.0.0.1` and open [the check page](http://127.0.0.1:8080/tools/swiftbox/verify.html). It runs the unmodified bridge and instrumented bridge on identical RGBA pixels, checks all 20 label names and compares every returned coordinate, score, category and raster size in order. A mismatch fails the check. Timing is excluded.

On Chrome 160, all eight pairs matched exactly across the two photos and four presets. That covers 93 boxes and 46 view sizes. Results at the default 0.40 display cutoff were as follows.

| Preset | Views | Cyclist | Cat |
| --- | ---: | --- | --- |
| Quality | 18 | bicycle 0.889, person 0.809 | cat 0.726 |
| Detail | 3 | bicycle 0.661, person 0.598 | cat 0.700 |
| Balanced | 1 | person 0.457 | cat 0.755 |
| Fast | 1 | person 0.403 | none |

The [recorded run](verified.json) includes file and pixel hashes. Browser decoding, especially of WebP, may change the input and detections. This checks execution on two examples. The [VOC](https://github.com/NJU-SOARLAB/HeurSwiftBox/blob/671481abc5e2ea23ee1617f33453f9ac7ffc7848/reports/web/swiftbox-quality.json) and [COCO](https://github.com/NJU-SOARLAB/HeurSwiftBox/blob/671481abc5e2ea23ee1617f33453f9ac7ffc7848/reports/coco/web-shared-swiftbox.json) benchmark results come from the authors.

## Sample photos

Both files match the [upstream CC0 examples](https://github.com/NJU-SOARLAB/HeurSwiftBox/blob/671481abc5e2ea23ee1617f33453f9ac7ffc7848/examples/CREDITS.md) byte for byte.

- `cyclist.webp` — Clem Onojeghuo, [Man riding bicycle](https://commons.wikimedia.org/wiki/File:Man_riding_bicycle_(Unsplash).jpg), converted to WebP by NJU-SOARLAB.
- `cat.png` — Stefan van der Walt, [Chelsea](https://github.com/scikit-image/scikit-image/blob/v0.22.0/skimage/data/chelsea.png) from scikit-image v0.22.0.
