# Sketch 4 KB · 草图补全

Arshia Afzal's [4,066-byte program](https://github.com/arshiaafzal/sketch-4kb/blob/f522476b965fbf047c2036476251e0a70b807b40/programs/mix3_4096.js) fits a stored figure to a partial drawing. It needs only the ordered points of each visible stroke. The file includes its code and all learned integers. See the [author's post](https://x.com/rshia_afz/status/2138319202364629221), [interactive original](https://arshiaafzal.github.io/sketch-4kb/) and [published results](https://github.com/arshiaafzal/sketch-4kb/blob/f522476b965fbf047c2036476251e0a70b807b40/results.json).

Arshia Afzal 的程序用已画出的笔迹匹配图形，4,066 字节包含算法和学到的整数。可试自行车第 14 幅，选 25% 墨迹时，程序把一段圆弧补成人脸。改选「预测下一笔」后，按整笔数取出六笔中的两笔，程序就能看到两个车轮。两次都没有传入类别。点「人类原图」可查看真实画稿。

## Two cuts and one drawing loop · 两种切分与手绘

- **Ink length · 按墨迹长度**. Follow [evaluate.py](https://github.com/arshiaafzal/sketch-4kb/blob/f522476b965fbf047c2036476251e0a70b807b40/evaluate.py) and [lib.py](https://github.com/arshiaafzal/sketch-4kb/blob/f522476b965fbf047c2036476251e0a70b807b40/lib.py) at 25%, 50% and 75% of total arc length. Preserve the 2% stroke-boundary exception and round the interpolated pen position to two decimals. Call `F` once. Compare the input plus all returned strokes to the complete human drawing. 按总弧长切分，保留原作距笔画边界不足 2% 的处理。程序一次返回补全，评估时将它与已知笔迹合在一起。
- **Next stroke · 预测下一笔**. Round the fraction of the stroke count, with ties to even, then clamp to one through `n−1`. Score just the first generated stroke against the next human stroke. An empty reply gives a dot at the previous tip. Faint later strokes are visible for context. 按笔画数四舍六入、正好一半取偶数，至少留一笔可见、一笔待补。只评第一笔新输出，空结果按原笔尖处的一点计。
- **Draw · 自己画**. The local pad uses 1,080 units per side. It samples movement above three units and starts on pen release. The author's separate [drawing helper](https://github.com/arshiaafzal/sketch-4kb/blob/f522476b965fbf047c2036476251e0a70b807b40/video/engine.js) simplifies the ink, accepts one usable stroke, merges a continuation at the tip and refits. It stops after an empty reply or 20 calls. An accepted stroke follows its own arc length at the [demo's speed](https://github.com/arshiaafzal/sketch-4kb/blob/f522476b965fbf047c2036476251e0a70b807b40/demo_template.html) of 2.4 units/ms at 1×. Editing starts a fresh completion from the user's ink. The viewer limits input to 32 strokes and 1,536 points. 手绘仅留在本地。松开笔后逐笔接纳并重新匹配，最多调用 20 次。再次落笔会放弃上次补全，保留自己的笔迹。自由手绘不打分。

Black is the input. Light dashed lines are actual proposals, purple is generated ink and green is the optional human overlay. Test framing follows the bounding box of the displayed paths. Hidden ink never sets the working scale. The viewer uses its own colors and controls. The small figure shows the integer parameters before fitting. **Fit** is the explained fraction of visible point variance, and the bars scale the negative log of the remaining fraction. A close fit can still yield the wrong object.

黑线是输入，浅色虚线是程序生成的候选，紫线是程序的输出，绿线只在请求对照时显示。画面按当前展示的路径取景。小图可展开查看 97 个模板共 843 笔的整数。拟合值衡量可见点的离差有多少得到解释，无法据此判断类别。可用 `?sketchGroup=bicycle&sketchIndex=14&sketchCut=25#sketch-4kb` 复查上述例子，在查询串加 `&sketchTest=next` 切换到整笔测试。

## Checks · 核对

The [machine-readable results](results.json) compare the browser with the author's [Node runner](https://github.com/arshiaafzal/sketch-4kb/blob/f522476b965fbf047c2036476251e0a70b807b40/run.js). Each completed run also compares the observer's unrounded output with a separate invocation of the untouched original inside Chrome. The 10 additional refit checks use nine test prefixes and one tap. These are separate from the 4,500 one-shot cases.

| Test / 测试 | Inputs / 输入 | Points / 生成点 | Empty / 空输出 | Matched at two decimals / 逐例吻合 |
|---|---:|---:|---:|---:|
| Ink length | 2,250 | 169,044 | 37 | 2,250 |
| Next stroke | 2,250 | 140,892 | 76 | 2,250 |

按原脚本精度保留两位小数后，309,936 个生成点全部一致。浏览器还在舍入前逐例比对插入停点的版本与未经修改的原程序。另取九份测试前缀和一次点按，与原作 `finish` 对照逐笔续画，十组都一致。上述一致率衡量实现是否匹配原作。

| Visible ink / 可见墨迹 | 25% | 50% | 75% |
|---|---:|---:|---:|
| Direct distance / 直接距离 | 0.084797 | 0.042908 | 0.021182 |
| Reduced-precision diagnostic / 低精度对照 | 0.084920 | 0.043915 | 0.024235 |
| Published distance / 作者距离 | 0.084920 | 0.043915 | 0.024235 |
| Published recognition / 作者识别率 | 52% | 73% | 84% |

Distances are symmetric length-weighted Chamfer distances. Each stroke has 24 equally spaced points. Divide by the longest side of the resampled human drawing. **Lower is better**. The direct calculation powers the viewer and averages 0.223826 on next stroke. A second CPU calculation rounds matrix operands to ten fraction bits before expanding squared distances. It approaches the three published ink means within 2×10⁻⁸. This sensitivity check does not establish the original GPU settings. The author's separately trained recognizer and Fréchet feature scores were not rerun.

页面直接计算按笔画长度加权的双向最近点距离，每笔沿弧长重采样 24 点，再除以参考图的最长边，越小越好。下一笔平均距离为 0.223826。另在 CPU 上把矩阵操作数保留十位小数部分的二进制精度，三档墨迹均值都更接近作者公布的距离。此对照仅说明数值精度会影响结果，无法据此断定作者的硬件设置。识别率取自作者，网页未复跑独立识别器或 Fréchet 特征距离。

## Source, data and checksums · 来源与许可

- The released code has no project-wide redistribution license in the selected revision. The page fetches the compact program and helper at runtime and checks [pinned SHA-256 hashes](../../docs/lab/sketch-4kb/pins.js). It optionally fetches the readable file for inspection. Only reviewed, matching source enters a dedicated worker. Inputs are numeric arrays sent as structured data. Labels, sample indices, target drawings and scores stay outside that worker. No source file from the release is bundled here.
- Trace rows correspond to checkpointed byte spans. The compact logic is on physical line 29 after an encoded string. `@` marks a zero-based offset. The Original menu includes complete source views with control bytes escaped. A step covers real work between stops. The call panel groups repeated calls. Later hand rounds group the inner search. Jumping to the end requests the remaining computation in batches.
- [Google Quick, Draw! data](https://github.com/googlecreativelab/quickdraw-dataset#sketch-rnn-quickdraw-dataset) © Google, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [adapted test data](../../docs/lab/sketch-4kb/test.json) use the official [cat](https://storage.googleapis.com/quickdraw_dataset/sketchrnn/cat.npz), [face](https://storage.googleapis.com/quickdraw_dataset/sketchrnn/face.npz) and [bicycle](https://storage.googleapis.com/quickdraw_dataset/sketchrnn/bicycle.npz) test members. In source order take the first 250 positive-length drawings with 2–16 strokes per category. Convert deltas to polylines and add cut locations and original zero-based indices. The resulting JSON contains no program predictions.

原仓库该版本未列出项目级再分发许可。本站在运行时按固定版本读取并核验源码，仅读版供查看。程序在独立工作线程中运行。追踪行按原文件字节位置拆分，`@` 后是从零算起的偏移量。快速结束会分批执行剩余计算。测试图来自 Google Quick, Draw! 的官方 Sketch-RNN 测试集，依 CC BY 4.0 使用。各类别按原顺序取前 250 幅有墨迹且含 2–16 笔的画稿，将增量坐标展开为路径，附切分位置和原始下标。

## Reproduce · 复查命令

Use Python with NumPy, Node 22.12 or later, Playwright and Chrome. Run from the gallery repository. Set `SOURCE` to a local checkout of [arshiaafzal/sketch-4kb at f522476](https://github.com/arshiaafzal/sketch-4kb/tree/f522476b965fbf047c2036476251e0a70b807b40). Inspect the pinned sources before executing them. Both Python scripts can use `--local DIR` with the three official NPZ files. Otherwise they request only ZIP ranges covering `test.npy`. They check file hashes and parse literal payloads without unpickling.

```sh
OUT="$(mktemp -d)"
python3 -B -I tools/sketch-4kb/prepare.py "$OUT/test.json"
cmp "$OUT/test.json" docs/lab/sketch-4kb/test.json
python3 -B -I tools/sketch-4kb/reference.py "$SOURCE" "$OUT/ref"
python3 -m http.server 4316 --bind 127.0.0.1 --directory docs
```

Use another terminal with the same `SOURCE` and `OUT`. Both checks use isolated Chrome contexts, route the verified original files from your checkout, and block requests outside localhost.

```sh
node tools/sketch-4kb/browser.mjs http://127.0.0.1:4316/ "$SOURCE" "$OUT/ref" "$OUT/results.json"
node tools/sketch-4kb/ui.mjs http://127.0.0.1:4316/ "$SOURCE"
```
