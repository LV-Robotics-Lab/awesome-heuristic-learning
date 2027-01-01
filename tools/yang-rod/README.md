# Where does the heat go? / 铝杆的热量去了哪里？

[Run the reconstruction](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rodAt=300&rodTC=3#yang-rod) · [仅导热对照](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&rodModel=none&rodTC=3&rodAt=300#yang-rod) · [Fixed loss at 1 Hz](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rodModel=constant&rodHz=1&rodAt=300#yang-rod)

[Jianwei (Jerry) Yang](https://x.com/jw2yang4ai/status/2138908009334284781) reports giving GPT-6.3 one chance to improve a diffusion solver on six heating trials. The change adds a loss to air proportional to the temperature above ambient. The equation is the proposed edit. Fitting its coefficients is a separate least-squares calculation. Yang did not publish his solver, integration method, exact sample selection or fitting limits. We independently reconstructed this experiment. The generation step and the separate industrial surrogate example in his post remain unverified.

Start at TC3 in trial `100al1`. During 240–300 s the measured mean rise is 42.03 °C. Diffusion alone gives 54.88 °C. With proportional cooling it gives 42.69 °C. Every equation sees the same two outer readings. Select the dashed blue legend to change the comparison, choose a probe and toggle ΔT to see the signed error. Changing a coefficient recomputes the interior state from the start. **Fit six** runs a fresh search in the browser. **Test three** scores the current coefficients on three hotter trials without further fitting.

## Public measurements

Lauren Tomanek and Daniel Stutts (2021), [Data on the Validation to Determine the Material Thermal Properties Estimation Via a One-Dimensional Transient Convection Model](https://doi.org/10.17632/sbcf36976g.1), [Mendeley Data V1](https://data.mendeley.com/datasets/sbcf36976g/1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [data paper](https://doi.org/10.1016/j.dib.2021.107632) describes the original wind-tunnel apparatus and a separate thermal-property estimation problem. The present question uses the two measured outer probes as boundaries. The original data authors made no claim about heuristic learning.

The heater is wound from nichrome wire. The six recorded thermocouples on the aluminum 6061-T6 rod are indexed from nearest to farthest from the heater. The three labels 50, 75 and 100 °C denote test settings. The computed and measured signals are **rises above ambient** at a fixed flow of 5 m/s. A negative reading is possible. The drawing is schematic. Colors on the rod interpolate the observed ends and reconstructed interior. Arrows visualize the model's instantaneous cooling rate in °C/s. Their lengths scale with the square root of its magnitude up to 6 °C/s. The display neither infers heat flux in watts nor changes the recorded power or airflow.

The [extract](../../docs/lab/yang-rod/aluminum.bin) keeps TC1–TC6 over 0–300 s inclusive, drops power and later rows, and losslessly stores centidegrees in 162,108 bytes. The [attribution and change notice](../../docs/lab/yang-rod/NOTICE.md) accompanies the data. The UI verifies SHA-256 before reading them. There are 81,054 measured temperatures and no saved predictions.

## Numerical experiment

Train on `50al1–3` and `75al1–3`. Test on `100al1–3`. Initialize all probes at time zero. On every interval use only TC1 and TC6 at the beginning and end to propagate four interior estimates. Reveal TC2–TC5 after making all predictions. The score pools squared residuals over trials, times and interior probes and then takes the square root. Initial values do not count. Each equation has 18,000 test residuals at 5 Hz and 3,600 at 1 Hz. Both rates come from the same nine experiments. The 1 Hz sensitivity test keeps every fifth reading.

For interior probe `i` the equation is

`dθᵢ/dt = k(θᵢ₋₁ − 2θᵢ + θᵢ₊₁) − βθᵢ − c`.

Here `k = α/Δx²` is in s⁻¹. We fit the rate directly without assigning a physical sensor spacing. Diffusion sets both loss terms to zero. Proportional loss fits β in s⁻¹. Constant loss fits c in °C/s. The [Python reference](reference.py) diagonalizes the four-dimensional operator numerically and uses SciPy filtering. The [browser program](../../docs/lab/yang-rod/solver.js) builds the normalized sine basis analytically and advances each mode with an explicit recurrence. Both integrate the linearly interpolated boundaries exactly within each interval, subject to floating-point error. Subsequent interior measurements affect only the residuals.

| Model | Yang, °C | Independent 5 Hz, °C | Independent 1 Hz, °C | k at 5 Hz | Loss at 5 Hz |
|---|---:|---:|---:|---:|---:|
| Diffusion | 8.62 | 8.61558 | 8.62288 | 0.106735 | 0 |
| Proportional | 0.49 | 0.48858 | 0.48913 | 0.660515 | β = 0.067298 |
| Constant | 4.20 | 4.19961 | 4.20272 | 6.121458 | c = 13.427567 |

These scores use the independent [SciPy fits](metrics.json) on the six cooler trials. Rounding gives Yang's numbers for both sample rates. This agreement does not identify his settings. The task assumes measured boundary histories and tests a single new temperature setting at unchanged airflow. It provides no evidence for prediction with unknown boundaries or for other materials.

## What happens if the fit changes?

The UI starts with the SciPy coefficients and lets you recompute the fit. [fit.js](../../docs/lab/yang-rod/fit.js) profiles the error in the orthonormal basis. It searches positive k logarithmically, minimizes over β/k for proportional cooling and solves for the nonnegative c/k analytically for fixed cooling. The ordinary search brackets a minimum starting at k = 1. The wide search adds a geometric scan from 10⁻⁵ to 10⁷ s⁻¹. Both refine by golden sections. No 100 °C trial enters the search.

At 5 Hz the local search for fixed cooling gives 1.797136 °C training error and 4.199615 °C test error. Broadening the search brings training error down to 1.796700 °C but raises test error to 4.212737 °C. k reaches the upper limit and c grows with it. At 1 Hz even the ordinary search runs to the limit. Large rate pairs can give similar scores. Treat their individual values cautiously. Yang also reported a limit on diffusivity for this control, without specifying its value. The limits above are choices of the browser implementation.

## Replayable checks

* [Native input and split checks](check.json) verify the raw input, a stationary linear temperature profile, initialization, blanked interior targets after time zero, and unchanged predictions through 80 s after changing only later boundary samples.
* [Per-trial table](results.csv) and [runtime summary](runtime.json) compare every interior value at both rates against Python. Node and Chrome each checked 194,400 predictions with the frozen coefficients and another 194,400 after halving each k and multiplying each nonzero loss by 1.5. Maximum absolute differences were 7.82 × 10⁻¹⁴ and 7.11 × 10⁻¹⁴ °C. These are implementation discrepancies, distinct from the errors against physical measurements. Peak sensor numbers refer to TC2–TC5. Peak sample indices begin at 1.
* [Fresh fits](refits.csv) cover local and wide searches in Node and Chrome. [UI checks](ui.json) exercise the interactive gallery and its compute worker. [The actual source](../../docs/lab/yang-rod/solver.js) yields after evaluated statements. **Step** advances to the next such stop. **Calls** shows the current sample and can recompute through any selected operation. At high playback speeds all intervening samples are integrated and only the latest cycle is expanded. The two comparison models advance with their own state. Only the selected model expands its helpers. Worker fitting and batch testing have separate source tabs.


## Reproduce

The tested environment used Python 3.12.15, NumPy 2.4.6, SciPy 1.18.1, Node 26.15.0, playwright-core 1.56.1 and Chrome 159.0.8154.113 on arm64 macOS. Run from the project root with those modules available. Python accepts the bundled extract by default.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 python3 -B -s tools/yang-rod/reference.py > /tmp/rod-fit.json
nice -n 12 python3 -B -s tools/yang-rod/verify.py
PYTHON=python3 nice -n 12 node tools/yang-rod/compare.mjs
```

To independently verify the crop and encoding, save the [V1 archive](https://data.mendeley.com/public-api/zip/sbcf36976g/download/1) locally and run the following. The extractor checks the archive SHA-256 before reading the CSV members, never unpacks them and never executes third-party files.

```sh
nice -n 12 python3 -B -s tools/yang-rod/verify.py --archive /path/to/sbcf36976g-1.zip
nice -n 12 python3 -B -s tools/yang-rod/reference.py --archive /path/to/sbcf36976g-1.zip > /tmp/rod-archive-fit.json
```

The committed [measurement check](check.json) includes that archive comparison. The archive hash is `9226632888404fe792358bc5a33cf2edacbb16e35352a36a6c0c1c4c155e723a`. The extract hash is `22561d286ed57a1107b49c892f710f84e90f0ea1ecc45734557a7b26948c3745`.

`compare.mjs` runs the Python model with the committed coefficients, stores the numeric comparison file temporarily, checks the production modules in Node and in a clean loopback-only Chrome context and removes the temporary file. It updates `results.csv`, `refits.csv` and `runtime.json`. A fresh least-squares fit may differ slightly across platforms. The gallery page and worker can be tested separately.

```sh
node tools/preview.mjs 4176
# In another terminal
nice -n 12 node tools/yang-rod/ui.mjs http://127.0.0.1:4176/
```

The UI check writes `ui.json` and blocks off-site traffic. Set `ROD_SNAPSHOTS` to an optional output directory for inspection images.

## 中文说明

[Jianwei Yang 的原帖](https://x.com/jw2yang4ai/status/2138908009334284781)介绍了一次方程修改。GPT-6.3 看过六次较低温的实验，加入了与温升成正比的空气散热项。模型修改的是方程，数值系数另用最小二乘法拟合。作者没有给出可比对的求解器、采样细节或具体的拟合界值。这里使用相同的公开实测数据独立推导并运行三种方程。没有重跑生成过程，也没有核实原帖另一个工业模拟器案例。

数据由 Tomanek 和 Stutts 在 2021 年公开，见[原始数据](https://data.mendeley.com/datasets/sbcf36976g/1)、[实验论文](https://doi.org/10.1016/j.dib.2021.107632)和[许可及变更说明](../../docs/lab/yang-rod/NOTICE.md)。铝杆靠近镍铬丝加热端的热电偶是 TC1，最远的是 TC6。每个值是该点相对空气的温升，可以小于零。50、75、100 °C 是三组加热条件。九次实验的风速均为 5 m/s。

使用每次实验的前 300 秒，先以六个实测值初始化，再给出两端随时间变化的读数，预测中间四点。四个内部点的实测值只在预测后用于评分。每段时间内对两端读数做线性插值，利用四个模态解析积分。原始 5 Hz 的三次 100 °C 留出实验每种方程共计 18,000 个误差。合并均方根误差依次为 8.61558、0.48858、4.19961 °C，对应仅导热、按温升散热、固定散热。每五个样点取一个、按 1 Hz 重新拟合后，三种误差仍可舍入到 Yang 报告的 8.62、0.49、4.20 °C。这项检验只覆盖给定两端测量记录、风速相同且换一档温度的情况。

[打开 TC3 对照](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&rodAt=300#yang-rod)。在 `100al1` 的最后一分钟，TC3 实测平均温升为 42.03 °C，仅导热预测为 54.88 °C，按温升散热后为 42.69 °C。点击热电偶选位置，点击蓝色虚线图例换对照，点击温升看带符号误差。调节参数会从起点重新计算。散热箭头长度随局部散热率绝对值的平方根增加，6 °C/s 后封顶。数据和程序可从上面的命令复核。

“拟合 6 组”只用 50 和 75 °C 各三次数据。“检验 3 组”在三个留出实验上固定使用当前系数。5 Hz 下，放宽搜索范围使固定散热模型的训练误差由 1.797136 降到 1.796700 °C，测试误差却从 4.199615 升到 4.212737 °C。此时 k 与 c 一起增大，k 达到本页设置的上界。它们的单独数值难以从这批实验中确定。

[逐次核对](results.csv)在两种频率、九次实验、三个方程和四个内部测点上比较了 Python 与浏览器的每个预测。固定拟合系数的 194,400 个预测值最大差异为 7.82 × 10⁻¹⁴ °C。再将 k 减半、非零散热系数调至 1.5 倍，另 194,400 个预测值最大差异为 7.11 × 10⁻¹⁴ °C。它们衡量数值实现的一致性。与真实实验温度之间的偏差见上表。
