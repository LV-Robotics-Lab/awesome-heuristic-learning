# Maskless

[ZemingL’s Maskless](https://github.com/ZemingL/Maskless/tree/306994860edf42668151c2e1e3fcf6d4d14b67cc) tracks objects after a single annotation. Open [the gallery](../../docs/index.html#maskless) over HTTP. Try [the reflection with Refined](../../docs/index.html?maskClip=chair&maskMode=refine#maskless). The browser retrieves the pinned original programs and annotated files, checks their SHA-256 digests, and runs the compact **Core** or **Refined** generator in a Pyodide worker. The reported 1,492 and 1,829 bytes cover the tracker source alone. No upstream tracker code is bundled in this directory.

## What to look for

- In the puck clip, scrub to frame 22 after running. The red and blue pucks have just made contact. Their contours, areas and recent centroid paths all come from the computed label maps. Change the first mask to test sensitivity. Applying an edit clears prior predictions. Switching trackers keeps the edited mask, and switching clips restores the supplied annotation.
- In PUMaVOS, the target is the dark chair reflection in the glass. The green chair is a distractor. Point at a boundary to inspect it. **Posterior** isolates the foreground channels before the final label decision. Core and Refined both work at 480 × 270, and Refined also adjusts edges at full camera resolution.
- **Step** stops at one operation. One motion-search row covers eleven shifts. **Calls** shows actual nested helper and selected library calls, counted by observed path since the last stop. **Original** highlights the corresponding source expression. Live trace uses short descriptions. The highlighted output row after a complete frame explains the pixels on screen. The later padding operation remains in Calls.
- **Run** initially exposes the individual steps, then advances frame by frame. **Run to end** batches the display and executes every remaining frame. The timeline only recalls measurements from this session. The worker does not request the comparison files, later annotations, body coordinates or recorded predictions.

## Local comparison

The browser and untouched native Python processed exactly the same RGB pixels and indexed first masks. Input hashes are in [inputs.json](../../docs/lab/maskless/inputs.json). The native run and the browser run each produced 59 predictions from each 60-frame input. The [pinned evaluator](https://github.com/ZemingL/Maskless/blob/306994860edf42668151c2e1e3fcf6d4d14b67cc/metrics.py) scores the 58 interior frames for each object, averages over objects and then averages J (region overlap) and F (boundary accuracy). The table gives percentages.

| Input | Tracker | J | F | J&F | Pixel-identical masks | Largest posterior difference |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Pucks | Core | 92.40 | 100.00 | 96.20 | 59/59 | 5.36e-7 |
| Pucks | Refined | 96.57 | 99.88 | 98.22 | 59/59 | 4.47e-7 |
| Reflection | Core | 64.61 | 75.37 | 69.99 | 59/59 | 5.96e-7 |
| Reflection | Refined | 72.72 | 86.96 | 79.84 | 59/59 | 1.79e-6 |

All 67,968,000 output pixels agreed across 236 masks. The comparison also covered 76,464,000 float32 posterior values including background. Full precision is used for inference and validation. The interface shows rounded 8-bit foreground channels and samples some intermediate maps at lower resolution.

These results concern two local examples with the supplied first masks. [The authors report](https://github.com/ZemingL/Maskless/blob/306994860edf42668151c2e1e3fcf6d4d14b67cc/README.md) 56.39 and 57.54 J&F on DAVIS 2017 validation. This test does not reproduce that dataset-wide result.

- [Native output hashes, areas and scores](native.json)
- [Chrome and native per-frame comparisons](browser.json)
- [Frame attribution and terms](../../docs/lab/maskless/NOTICE.md)

## How to reproduce

Run from the repository root. Use Python 3.12 with NumPy 2.6.0, Pillow 13.0.0 and SciPy 1.18.1 for the pinned native versions. Browser testing uses Node, Playwright Core and installed Google Chrome. Set `PLAYWRIGHT_CORE` to the module location if needed. The recorded browser run used Chrome 159.0.8154.113, Python 3.14.2, NumPy 2.4.6, Pillow 12.2.0 and SciPy 1.18.0. Run within a private temporary directory for all large references.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
export VECLIB_MAXIMUM_THREADS=1 BLIS_NUM_THREADS=1 NUMEXPR_NUM_THREADS=1
WORK="$(mktemp -d)"
T=tools/maskless
SOURCE=306994860edf42668151c2e1e3fcf6d4d14b67cc
CHAIR=adc7d4cd26b7b7592d37f0bea97dbfb8b3990281
mkdir -p "$WORK/source"
for name in kernel.py kernel_readable.py refine.py refine_readable.py metrics.py
do
  curl -fLsS "https://raw.githubusercontent.com/ZemingL/Maskless/$SOURCE/$name" -o "$WORK/source/$name"
done
git init -q "$WORK/xmem"
git -C "$WORK/xmem" remote add origin https://github.com/mbzuai-metaverse/XMem2.git
git -C "$WORK/xmem" fetch --filter=blob:none --depth=1 origin "$CHAIR"
git -C "$WORK/xmem" restore --source=FETCH_HEAD --worktree -- LICENSE_PUMaVOS \
  example_videos/chair/JPEGImages example_videos/chair/Annotations

python "$T/fixture.py" "$WORK/rink"
export MASKLESS_REFERENCE="$WORK/reference"
nice -n 12 python "$T/native.py" "$WORK/source" "$WORK/xmem" "$WORK/rink" \
  "$MASKLESS_REFERENCE" --output "$WORK/native.json"
export MASKLESS_SOURCE="$WORK/source"
nice -n 12 node "$T/verify.mjs"
nice -n 12 python "$T/score.py" "$WORK/source" "$MASKLESS_REFERENCE" \
  --native "$WORK/native.json" --output "$WORK/browser.json"
nice -n 12 node "$T/browser.mjs"
```

Unset `MASKLESS_SOURCE` to test the public retrieval path. Set `MASKLESS_SHOTS` to a folder for optional browser screenshots. `verify.mjs --quick` exercises the first prediction for all four combinations. The full regression checks every label pixel and requires the largest absolute posterior difference to stay at or below 1e-5. A different platform can change floating-point or decoder behavior. A JPEG mismatch stops the reflection run instead of silently changing its input.

The browser bridge inserts suspension points after completed Python assignments. It retains the original right-hand sides and label yields. CPython monitoring records nested calls. The validation worker receives the full posterior only in test mode. It reads private references from a separate loopback-only test route after each prediction. The UI worker has no such route. `score.py` reconstructs the browser outputs from lossless runs and applies the same upstream evaluator.

## Cameras and annotations

The photographic sequence uses the [PUMaVOS chair release](https://github.com/mbzuai-metaverse/XMem2/tree/adc7d4cd26b7b7592d37f0bea97dbfb8b3990281/example_videos/chair) by Maksym Bekuzarov, Ariana Bermudez, Joon-Young Lee and Hao Li under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 60 original JPEGs and first indexed PNG are packed unchanged. Chrome decodes the JPEGs without color conversion. Each resulting RGB array is checked against native Pillow before the verified BGR array reaches the tracker.

`rink.py` builds an original MuJoCo 4.2.0 two-puck arena. Primitive geometry, planar joints and contact forces produce the recorded motion at 600 Hz. The fixed camera captures a 640 × 360 RGB frame every 20 physics steps. The pucks first touch near 0.672 s, then contact the rails. The browser runs the tracker on those camera frames. It does not run the physical simulator. The camera archive includes only the first instance map. The separate test fixture `rink-labels.z` contains the other 59 MuJoCo body-ID maps for scoring.

To inspect or regenerate the inputs, run these optional commands after the setup above. Rendering differences across drivers can change RGB bytes. The exact comparison uses the archived frames recovered by `fixture.py`.

```sh
nice -n 12 python "$T/rink.py" "$WORK/render"
nice -n 12 python "$T/pack.py" "$WORK/xmem" "$WORK/render" --out "$WORK/repacked"
nice -n 12 python "$T/fixture.py" "$WORK/render" --record "$WORK/rendered-labels.z"
```

## 中文说明

选择基础版或改进版，观察圆盘接触后的轮廓变化，或跟踪玻璃上的椅子倒影。修改首帧后会重新开始跟踪。切换算法保留当前首帧，切换片段恢复原始标注。浏览器仅向原程序提供相机画面和首帧标注。调用列表展示真实的函数调用路径，点选记录可回看当时的数值与图层。后验视图显示 8 位前景通道，计算和核对保留 float32 精度。

两段输入各 60 帧，两种程序共生成 236 张预测掩码。Chrome 与原生 Python 对全部 67,968,000 个标签像素给出了相同结果。包含背景的 76,464,000 个后验数值中，最大绝对偏差为 1.79e-6。每个片段只用去除首尾的 58 帧计算 J&F。分数适用于随附的初始标注。作者在 DAVIS 2017 验证集上报告的结果属于另一项测试。

圆盘场景使用自建的 MuJoCo 物理仿真，浏览器处理仿真相机帧。实拍序列采用 PUMaVOS 的 60 张原始 JPEG 及首帧 PNG，影像出处与许可见[署名说明](../../docs/lab/maskless/NOTICE.md)。后续标注仅用于独立评测。复现步骤、运行版本与逐帧记录见上文。
