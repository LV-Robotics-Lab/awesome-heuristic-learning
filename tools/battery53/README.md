# How much capacity does a cell still have?

[Run the formula][demo] · [A cell where the network wins][other] · [HUST][hust] · [Errors by cell](cells.csv) · [Source and attribution][notice]

Two cells can both report a full charge and deliver different amounts of energy. This experiment asks how much **charge** a cell can deliver compared with its rated capacity of 1.1 Ah. At 90% state of health, that is about 0.99 Ah. The two pointers on the test fixture show the estimated and measured capacity ratios. The scale extends above 100% because a cell can exceed its nominal rating.

## What the program reads

[Zaixi’s program][post] uses three numbers from the charge cycle. We identified the following columns in [Wang et al.’s feature tables][archive] by reproducing the reported error. The public posts give the expression and [fitting period][fit] but no full data loader or list of cells used in fitting.

| Input | Archive column | Unit |
| --- | --- | --- |
| `t` | CC charge time | seconds at constant current |
| `q` | CV Q | ampere hours added at constant voltage |
| `s` | CV charge time | seconds at constant voltage |

```python
f=lambda t,q,s:.792+1.56*q+t*(345-.135*t+.186*s)*1e-6
```

This expression occupies 53 ASCII bytes, excluding a trailing newline. The first two terms give an estimate from `q`. The rest adds a correction that depends on both times. Holding `t` fixed, one extra second at constant voltage raises the estimate by `0.186 × t × 10⁻⁶`. The five coefficients are visible. The expression computes a regression in one call. It makes no decisions about when to stop charging.

**Step** advances one recorded arithmetic operation. The Python interpreter evaluates [the original expression](../../docs/lab/battery53/observe.py) on three instrumented floats. For each operation the trace records the two operands, the result and the source interval from the executing bytecode. The worker checks the result against an ordinary float call. The short variable names beside the nine operations identify intermediate results. The comparison with measured capacity comes after the return. Press **Play** to continue through the rest of the selected cell. Click a term to inspect the current reading again.

## Reading the comparison

| Evaluation | Cells | Records | Formula MAPE | Archived PINN MAPE |
| --- | ---: | ---: | ---: | ---: |
| [MIT test][demo] | 23 | 14,170 | 0.30852% | 0.63574% |
| [MIT April 2018][later] | 36 | 29,119 | 0.35552% | — |
| [HUST][hust] | 77 | 144,366 | 5.03681% | — |

For each reading divide capacity by 1.1 Ah to obtain SOH. Its absolute percentage error is `100 × abs(estimate / SOH − 1)`. Average these errors over readings. A cell with twice as many readings has twice the weight in this average. Click the cohort score to see all cells, or **compare 10 runs** after a prediction to read each saved network output. The browser runs the scalar formula. The network numbers come from ten saved experiments in the [archive][archive]. We score each prediction against its archived float32 label before averaging the ten errors. The builder verifies every such label against its source capacity rounded to the same precision.

The formula wins on 20 of the 23 MIT test cells. For example, [April 2018 cell 30][other] goes the other way, with 0.530% for the formula and 0.210% for the network. **Show 3 where the network wins** opens the exceptions.

The MIT test follows the [paper’s implementation][split]. Cell numbers divisible by five go into the test set. Within each cell, keep rows within three sample standard deviations of each column mean, including the cycle index and measured capacity. Take the first row of each successive pair. This omits the last retained row of each cell. Filtering uses ground truth, even though the formula sees only the three charging measurements. The [author reports fitting on 2017 data][fit]. Seventeen test cells are from 2017 and their exclusion from fitting is unconfirmed.

The two additional groups keep all feature rows, without filtering or pairing. Six cells occur in both MIT groups. [MIT][mit] varied charge schedules. [HUST][data] instead varied discharge under a fixed charge protocol. Both the population and the evaluation rules change, so the higher error alone cannot tell us which change caused it. The two unfiltered groups have no corresponding archived network comparison in the demo.

## Reproduce

Download `wang-fujin/PINN4SOH-v1.zip` from [Zenodo][archive] and keep it intact. Use Python 3.11+ with NumPy, Node.js 22+, Playwright and Chrome. From the gallery repository root run

```sh
python tools/battery53/build.py /path/to/PINN4SOH-v1.zip
node tools/preview.mjs 4295
```

In another terminal at the same root run

```sh
HP_BROWSER=chrome node tools/battery53/check.mjs http://127.0.0.1:4295/
```

[build.py](build.py) checks the v1 ZIP directory, archive revision, member CRCs, column names, per-group counts and all ten label arrays. [check.mjs](check.mjs) drives the page’s worker through 187,655 records across three selections, including overlapping cells. It checks all 1,688,895 arithmetic events, independently recomputes the expression in JavaScript, and compares every cell with [the Python results](cells.csv). It also exercises the call list, the delay before measured capacity appears, navigation, autoplay and narrow layouts.

## 中文

健康度表示这一块电池还能放出多少电量，分母是额定的 1.1 安时。程序只读恒流时长、恒压充入量与恒压时长。点「单步」可以看 Python 当前执行的乘法、加法或减法，得到估计后才显示实测值和误差。点击误差可查看论文归档的十次网络预测，点击电池数量可以按块比较。

在 MIT 的 23 块测试电池中，公式在 20 块上的误差更低。[第 30 号电池][zh]是反例。测试筛选涉及容量标签，另有 17 块来自作者提到的 2017 年拟合时期，无法确认是否与拟合数据重叠。2018 年整批数据与 MIT 测试集重叠 6 块。换用放电协议不同的 HUST 数据并保留全部行后，公式误差升至 5.04%。

[demo]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/#battery53
[other]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sampleSet=test&cell=2018-04-12_battery-30#battery53
[zh]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&sampleSet=test&cell=2018-04-12_battery-30#battery53
[later]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sampleSet=later#battery53
[hust]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sampleSet=hust#battery53
[notice]: ../../docs/lab/battery53/NOTICE.md
[post]: https://x.com/lizaixi01/status/2138879382521602555
[fit]: https://x.com/lizaixi01/status/2138879693080453563
[archive]: https://doi.org/10.5281/zenodo.11046967
[split]: https://github.com/wang-fujin/PINN4SOH/blob/d26bc1f40dc0cdf34405cd5e599a6f6af09742e9/main_MIT.py#L42-L58
[mit]: https://data.matr.io/1/projects/5c48dd2bc625d700019f3204
[data]: https://data.mendeley.com/datasets/nsc7hnsg4s/2
