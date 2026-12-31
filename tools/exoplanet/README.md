# Transit vetting on Kepler, K2 and TESS

Is a periodic dip consistent with a cataloged planet? Choose [EPIC_212428509](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?star=EPIC_212428509&model=141#exoplanet) and select **Compare 4**. The 141 B program misses this K2 planet. All three larger formulas recover it. For [KIC_9963461](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?star=KIC_9963461&model=141#exoplanet), a false positive, the decision reverses. All four programs miss [TIC_427761355](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?star=TIC_427761355&model=996#exoplanet).

The browser runs [Joshwong1908’s four NumPy classifiers](https://github.com/Joshwong1908/exoplanet-150b/tree/bd4047df8f05680f8ffcb91a223dd6e67dc85fbe). These programs vet targets with an existing transit ephemeris. They do not search for periods or establish new planet discoveries.

## What to try

- **Curves** shows four measured, phase-folded light curves. Drag a curve or use its slider to inspect a relative flux value. G spans one period P. L shows a window centered on the event, from −4 to +4 durations T. O and E compare odd and even events. Each plot scales vertically to its own data range. O and E share a scale.
- The dial marks phase and the event window. The disk crossing is a timing sketch with constant radii. It does not estimate a planet’s size, stellar radius, impact parameter or orbit. Time labels interpolate across the documented spans. Individual bin timestamps are unavailable. The local window can span several cycles. The dial then wraps while the elapsed-time label retains its full offset.
- **Steps** shows the eight factors of the 141 B score or the 14 features, their centers, gains, bounded values and signed polynomial terms. Select a row to run to it or revisit an earlier step. The small slider below a vector inspects its individual values. Moving either slider leaves the input unchanged.
- **Original** marks the exact expression in the compact Python text. **Calls** shows the executed Python calls between stops, including repeated standard deviations inside `k` and `S`. Operators and indexing do not require an explicit Python call. **Explain** describes each step.
- **Compare 4** executes each original file in a separate namespace on this same star. Click a row to follow that formula. Compare decisions, since the four scores have different scales.

## Observations and programs

The [dataset card](https://huggingface.co/datasets/bingbangboom/exoplanet-transit-detection/blob/927f66212ecf8acf8a460c6e7efadc6dc8d1b9c7/README.md) describes the light curve preparation. NASA Kepler, K2 and TESS observations come from MAST and the NASA Exoplanet Archive. See the [credits and transformations](../../docs/lab/exoplanet/CREDITS.md) for source citations and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) terms.

The author's test filter keeps `has_transit_params` and one of `PLANET` or `FALSE_POSITIVE`. It leaves 1,534 targets, comprising 821 Kepler, 120 K2 and 593 TESS observations. The catalog labels contain 945 planets and 589 false positives. Targets labeled `NO_SIGNAL` are outside this comparison. The author documents a [first release](https://github.com/Joshwong1908/exoplanet-150b/blob/bd4047df8f05680f8ffcb91a223dd6e67dc85fbe/freeze.md) and [subsequent formulas](https://github.com/Joshwong1908/exoplanet-150b/blob/bd4047df8f05680f8ffcb91a223dd6e67dc85fbe/freeze_sub1k.md) on the same test split. The latter note discloses prior access to this split for earlier versions.

[prepare.py](prepare.py) copies the original little-endian float32 values into 1,534 rows of 684 numbers each. The per-row order is G[201], L[81], O[201], E[201]. The separate index holds the identifier, mission, period, duration and label. The worker receives only the four flux arrays and the requested model size. No table of predictions, model parameters from a different run or test labels enter the calculation.

The [MIT notice](../../docs/lab/exoplanet/LICENSE) covers the [original files](../../docs/lab/exoplanet/upstream) and their [expansions](../../docs/lab/exoplanet/expanded). Sizes below count the submitted files, excluding observations, NumPy, Pyodide and the viewer. [expand.py](expand.py) assigns intermediate expressions to temporary variables in evaluation order. Substituting them back must recover the original Python syntax tree, preserving left association, slice boundaries and constants. The [adapter](../../docs/lab/exoplanet/bridge.py) yields after each expanded row and copies array values before in-place changes. It observes explicit calls using Python's `sys.monitoring`. Each final decision triggers an independent run of the untouched original bytes and the author's score-only expression. The trace must equal both outputs, including score dtype and NaN handling.

## Results

The [native score check](metrics.json) reproduces the author's [141 B](https://github.com/Joshwong1908/exoplanet-150b/blob/bd4047df8f05680f8ffcb91a223dd6e67dc85fbe/test_results.json) and [896–996 B](https://github.com/Joshwong1908/exoplanet-150b/blob/bd4047df8f05680f8ffcb91a223dd6e67dc85fbe/test_results_sub1k.json) metrics. [Chrome against native Python](browser.json) contains the observed maximum differences per expanded line. All 6,136 decisions agree with native Python and all four F1 and ROC AUC values match. Positive means `PLANET`.

| Program | TP | FP | FN | TN | F1 | ROC AUC | Max absolute score difference |
|---|---:|---:|---:|---:|---:|---:|---:|
| 141 B | 890 | 290 | 55 | 299 | 0.837647 | 0.824407 | 0.000003815 |
| 896 B | 871 | 215 | 74 | 374 | 0.857706 | 0.877272 | 0.000706012 |
| 970 B | 852 | 194 | 93 | 395 | 0.855851 | 0.878494 | 0.000602863 |
| 996 B | 862 | 206 | 83 | 383 | 0.856433 | 0.880619 | 0.000637054 |

- The four cutoffs are 0.034, −31, 5 and 11 in size order. Every formula uses strict greater-than. [KIC_3450040](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?star=KIC_3450040&model=141#exoplanet) is the closest 141 B case, with a browser score near 0.03430736.
- [TIC_365509373](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?star=TIC_365509373&model=141#exoplanet), TIC_310854881, TIC_399724238 and TIC_308522539 yield NaN in the 141 B program. The raw comparison returns false. Only the [AUC calculation](https://github.com/Joshwong1908/exoplanet-150b/blob/bd4047df8f05680f8ffcb91a223dd6e67dc85fbe/final_test.py#L89-L91) replaces NaN and negative infinity with 0 and positive infinity with 10¹². The larger formulas return finite scores on all targets.
- The two environments agreed on shapes, dtypes and call paths over 285,324 stops and 340,548 explicit calls. Of 6,858,514 transmitted values, 6,498,191 matched numerically with paired NaNs counted as equal. This includes array elements, captured operands, running scores and the final decision and raw score. Small differences appear in power and Fourier calculations. The largest score difference for each of the longer formulas occurred on [KIC_6209677](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?star=KIC_6209677&model=896#exoplanet).
- The [interface check](ui.json) covers all 186 expanded stops across four programs on one target and further examples for nonfinite values, close calls, changed decisions, phase readings, pause, step, review, reset, both languages and narrow screens.

## Repeat the comparison

Use CPython 3.12 with NumPy 2.4.1 and PyArrow 27.0.0. The recorded Chromium run used Chrome 159.0.8154.113, Node 26.15.0 and Playwright 1.62.1. The existing gallery runtime provides Pyodide with Python 3.14.2 and NumPy 2.4.6. The local server binds to loopback. The tests open a fresh headless browser context.

Obtain the [source revision](https://github.com/Joshwong1908/exoplanet-150b/tree/bd4047df8f05680f8ffcb91a223dd6e67dc85fbe) as `$EXO` and [test.parquet](https://huggingface.co/datasets/bingbangboom/exoplanet-transit-detection/resolve/927f66212ecf8acf8a460c6e7efadc6dc8d1b9c7/test.parquet) as `$TEST`. The dataset SHA-256 is `67842c1ae9dcdc0782c5fb5069d1d0e496193f591dc27c0c7f6a5e549be0ee08`. Set `CHROME` to a Chrome executable or use the installed Playwright Chromium. From the gallery root run

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
WORK=$(mktemp -d)
python tools/exoplanet/score.py "$EXO" "$TEST" "$WORK/metrics.json"
python tools/exoplanet/prepare.py "$EXO" "$TEST" --out "$WORK/packed"
python tools/exoplanet/reference.py "$EXO" "$TEST" "$WORK"
node tools/exoplanet/browser.mjs "$WORK"
node tools/exoplanet/ui.mjs "$WORK"
```

The preparation command writes a separate regenerated package. Omit `--out` to rebuild the published inputs in place. The last three commands use the gallery assets, compare those inputs with the original source files and test split, and write a fresh comparison under `$WORK`. The temporary per-stop arrays stay outside the public site. Scores can vary slightly between numerical libraries. A decision or AUC change fails the check.

## 中文说明

可从 [EPIC_212428509](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&star=EPIC_212428509&model=141#exoplanet) 开始，点“对比四版”。141 字节程序漏掉这颗目录标注的行星，三个较长版本均改对。换到 KIC_9963461 可以看到相反方向的变化。对 TIC_427761355，四版都漏判。

这是对已有周期和凌星时刻的候选进行分类。程序只读 G、L、O、E 四组实测折叠光变。目录标签、任务、周期和时长均不进入分类。拖动光变图可读出对应的相对光通量。G 覆盖一个周期 P，L 覆盖中心前后各四个凌星时长 T，O 与 E 对比奇数次和偶数次事件。不同面板纵轴独立缩放，奇偶两条共享纵轴。每个采样的时间由覆盖范围近似换算，圆盘大小固定，只示意时序，不反推半径或轨道。

点“计算”可查看 141 字节版的八步乘除，或三个长版本的 14 项特征、中心值、增益和多项式贡献。点一行运行到该步或回看已算过的值。“原始代码”定位到压缩文件中的具体子表达式。“调用”列出停点间实际发生的显式 Python 调用。每次结尾会另跑未修改的原作，核对布尔值和原始分数。原始源码、展开代码、许可与数据署名见上方链接。

在 1,534 个目标上，四个程序共 6,136 次判定在本机 Python 和 Chrome 完全一致，F1 和 ROC AUC 均对上原作。逐行数值仍有浮点差异，最大原分数差见上表。[TIC_365509373](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&star=TIC_365509373&model=141#exoplanet) 等四个样本使 141 字节版出现 NaN。严格大于比较时均为假，只有 AUC 排序会将其替换为 0。这些数字针对已有目录目标和固定测试集，不能解释为新行星发现率。
