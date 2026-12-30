# Images and code

The reflection sequence is **PUMaVOS, chair** by Maksym Bekuzarov, Ariana Bermudez, Joon-Young Lee and Hao Li. See [XMem++](https://arxiv.org/abs/2307.15958), [the dataset](https://github.com/mbzuai-metaverse/XMem2#pumavos-dataset) and [the original files](https://github.com/mbzuai-metaverse/XMem2/tree/adc7d4cd26b7b7592d37f0bea97dbfb8b3990281/example_videos/chair). These files are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The [full license](PUMaVOS-LICENSE.txt) accompanies this copy.

The first indexed annotation and the 60 JPEGs numbered 000000 through 000059 are packed byte for byte into `chair.bin`. The browser draws its own overlays. Any changes made with the brush remain local to the session. All later annotations are withheld from the demo and used only in separate evaluation. No endorsement is implied.

The two-puck sequence is an original MuJoCo simulation made for this gallery. The camera frames and the initial instance labels are losslessly packed in `rink.bin`.

[Maskless](https://github.com/ZemingL/Maskless/tree/306994860edf42668151c2e1e3fcf6d4d14b67cc) is by ZemingL. The browser retrieves the two compact programs and their readable versions from the pinned upstream revision and verifies their SHA-256 hashes. No license for the tracker is implied by the image license.

# 影像与程序

倒影序列出自 Maksym Bekuzarov、Ariana Bermudez、Joon-Young Lee 和 Hao Li 发布的 PUMaVOS 椅子序列，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权。首帧索引标注和编号 000000 至 000059 的 60 张 JPEG 逐字节保留。浏览器自行绘制图层，画笔修改仅保留在本次会话。后续标注只在独立评测中使用。

圆盘序列由本图库自行搭建的 MuJoCo 场景生成，保留原始相机像素与首帧实例标签。Maskless 程序由 ZemingL 发布，运行时从固定版本读取并核对 SHA-256。影像授权不涵盖跟踪程序。
