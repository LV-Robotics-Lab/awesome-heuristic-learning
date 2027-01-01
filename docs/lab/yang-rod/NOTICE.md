# Measurements / 实验数据

Lauren Tomanek and Daniel Stutts (2021). [Data on the Validation to Determine the Material Thermal Properties Estimation Via a One-Dimensional Transient Convection Model](https://data.mendeley.com/datasets/sbcf36976g/1). Mendeley Data, V1. [DOI 10.17632/sbcf36976g.1](https://doi.org/10.17632/sbcf36976g.1). [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). [Companion data article](https://doi.org/10.1016/j.dib.2021.107632).

`aluminum.bin` is a transformed subset of those data. The nine aluminum trials are ordered by the nominal heater setting (50, 75, 100 °C), then trial number (1, 2, 3). Each retains TC1–TC6 from 0 to 300 s inclusive at 0.2 s intervals. We removed the time, power and all other columns, omitted later readings and converted the six temperature differences to signed 16-bit little-endian centidegrees. All retained values are reversible. Shape is [9, 1501, 6], sensor last. Divide by 100 for °C above ambient. The 1 Hz option selects every fifth sample.

The instrument drawing is a new schematic, with illustrative probe spacing. Color between sensor positions is interpolated. Outward arrows visualize the model’s local cooling term. No measured heat flux is inferred from an arrow or from the color of the winding.

[Jianwei (Jerry) Yang’s report](https://x.com/jw2yang4ai/status/2138908009334284781) motivated this independent boundary-conditioned comparison. The measurements predate the report. The data authors did not make the equation-edit claim. Credit the data authors, link the license, and identify any changes when sharing this extract.

---

`aluminum.bin` 取自上述 Tomanek 与 Stutts 的公开测量数据，遵循 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。按 50、75、100 °C 加热条件排列，每档三次。仅保留每次 0 至 300 秒内每隔 0.2 秒记录的六个热电偶温升，删去时间、功率等列与后续记录。保留值无损转为小端有符号 16 位整数，形状为 [9, 1501, 6]。除以 100 即为相对环境温升，单位 °C。1 Hz 模式每五个样点取一个。

实验装置为重新绘制的示意图。图中间距不代表实物尺寸，测点之间的颜色来自插值，箭头表示模型散热率，线圈颜色随 TC1 读数变化。它们不代表实测热通量。数据发表早于 Yang 的报告。方程修改来自 Yang 的描述，计算方法由本页独立实现。再利用本数据节选时请保留作者署名、原始链接、许可与变更说明。
