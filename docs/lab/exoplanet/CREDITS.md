# Transit vetting

Joshwong1908 wrote [exoplanet-150b](https://github.com/Joshwong1908/exoplanet-150b/tree/bd4047df8f05680f8ffcb91a223dd6e67dc85fbe).
The four files in [upstream](upstream) retain the original program bytes.
The [expanded](expanded) files introduce temporary variables for stepping.
Both sets include the [MIT notice](LICENSE).

bingbangboom (2026), [Exoplanet Transit Detection Dataset](https://huggingface.co/datasets/bingbangboom/exoplanet-transit-detection/blob/927f66212ecf8acf8a460c6e7efadc6dc8d1b9c7/README.md),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This page uses the [test split](https://huggingface.co/datasets/bingbangboom/exoplanet-transit-detection/tree/927f66212ecf8acf8a460c6e7efadc6dc8d1b9c7).
We retained the 1,534 eligible targets in their original order. We concatenated four existing float32 views per target without refolding or resampling them. The separate index lists the ID, mission, period in days, duration in hours and binary catalog label. Display coordinates between the ends of each view are approximate.

The observations come from NASA Kepler, K2 and TESS via [MAST](https://archive.stsci.edu/) and the
[NASA Exoplanet Archive](https://doi.org/10.26133/NEA4). The dataset card cites
[Lightkurve](https://ascl.net/1812.013), the [Kepler Robovetter](https://doi.org/10.3847/1538-4365/aab4f9),
[Shallue and Vanderburg](https://doi.org/10.3847/1538-3881/aa9e09),
[Howell et al. on K2](https://doi.org/10.1086/676406) and
[Ricker et al. on TESS](https://doi.org/10.1117/1.JATIS.1.1.014003).

## 数据与代码

原作来自 Joshwong1908 的 MIT 项目。四个压缩文件保留原始字节，展开版本只引入便于单步查看的临时变量。

使用 bingbangboom 于 2026 年发布的 CC BY 4.0 数据集。原始观测来自 NASA 的 Kepler、K2、TESS 任务。测试集中符合条件的 1,534 个目标按原顺序保留。每项的四组折叠光变按 float32 原样拼接，未重新折叠或采样。独立索引保存编号、观测任务、周期、时长与目录标签。图上时间按视图覆盖范围近似标注。来源、许可与原观测引用见上方链接。
