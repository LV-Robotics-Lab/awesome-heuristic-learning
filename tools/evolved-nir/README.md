# Evolved NIR · Reproducing the released predictor

[Open the experiment](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#evolved-nir) · [Mask the three bands](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?nirTest=mask#evolved-nir) · [Try diesel sample 138](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?nir=diesel&nirTarget=d4052&sample=138#evolved-nir) · [Measured checks](results.json)

[ranxxxyu’s post](https://x.com/Comz0814/status/2138109102270369978) credits Jiayi Weng’s work. The [follow-up](https://x.com/Comz0814/status/2138109114790330446) links the [author's browser demo](https://ranxxxyu.github.io/evolved-nir/). This reproduction pins [76727bd](https://github.com/ranxxxyu/evolved-nir/tree/76727bd81966d0312c98100a0ea17d674f380175).

**The original evaluation returned KILL.** Its [decision record](https://github.com/ranxxxyu/evolved-nir/blob/76727bd81966d0312c98100a0ea17d674f380175/results/holdout_verdict.json#L1096-L1133) allows holdout error up to 25% above cross-validation error. Moisture rose 43.56% and density rose 27.62%. The lower absolute errors versus the author's six CNN baselines did not meet this separate requirement. The browser reruns the frozen predictor. The training data, locked baseline fitting scripts and search harness are outside the pinned release. Their results and costs remain author reports.

## What runs

In **Spectrum**, choose one measured sample and a target. Select a wavelength with the pointer or arrow keys. The gray dashed curve is the measurement, orange shows the perturbed input and green shows processing as it happens. The sensitivity ranges follow the author's exported band endpoints. In sample 69 the measured fat content is 7.7%. The program predicts 7.635%, then 43.587% after replacing the three bands with their training means. Masking is a perturbation test, not evidence for a causal interpretation of any single wavelength.

**Weights** reads the binary export directly. The author counts 175 effective Python lines and 1,852,561 bytes of fitted state. The browser file occupies 3,904,368 bytes. Some parameters share storage. Others are stored as two float32 values summed at double precision. Array offsets start at zero and matrices use row-major order.

**Holdout** runs all three regressions for every sample of the chosen material under the current perturbation. The measurement labels enter only the error calculation. Published and cross-validation columns always refer to the original, unmodified data. RMSEP is the square root of the average squared prediction error, expressed in each target's units.

| Material and target | Spectra | Unmodified RMSEP | Masked RMSEP | CV in original report |
| --- | ---: | ---: | ---: | ---: |
| Meat moisture, percentage points | 54 | 0.762542 | 4.963240 | 0.531181 |
| Meat fat, percentage points | 54 | 0.555277 | 34.483980 | 0.506219 |
| Meat protein, percentage points | 54 | 0.367172 | 7.038531 | 0.533673 |
| Diesel BP50, °C | 25 | 4.556039 | 22.078905 | 5.101527 |
| Diesel density, g/mL | 25 | 0.002545 | 0.020187 | 0.001994 |
| Diesel viscosity, cSt | 25 | 0.187497 | 0.499453 | 0.168237 |

## Trace and validation

The author’s [single-spectrum JS](https://github.com/ranxxxyu/evolved-nir/blob/76727bd81966d0312c98100a0ea17d674f380175/app/src/engine/nirEngine.js) supplies both the arithmetic and the stop positions. [prepare.py](prepare.py) generates a suspended iterator from that exact file. It adds entry and exit hooks to the executed helper functions and yields after their calculations. A sum or distance loop pauses after its final term. Playback advances this iterator in a worker. Pause leaves its current state intact. Clicking an earlier call displays its saved spectrum and values. The original JS and [Python source](https://github.com/ranxxxyu/evolved-nir/blob/76727bd81966d0312c98100a0ea17d674f380175/model/best_candidate.py) are available under Original.

- Each of the 79 measured spectra has three targets. We evaluated the clean spectrum, three-band replacement, a +0.2 impulse at the middle channel, a +1.5-channel slip, and two noise levels. Mild noise uses the average of the fitted roughness thresholds and higher noise uses standard deviation 0.01. For each held-out row the seed is 7 plus its zero-based row index. This yields 237 clean and 1,185 perturbed predictions. The four stress controls use the author's JS perturbation function. Only clean and masked aggregate errors are compared with published scores.
- The stepped and untouched JS returned identical predictions and identical repaired and corrected spectra in Chrome and independently in Node. Chrome executed 58,457 stops across 1,422 predictions. The maximum difference between Chrome’s and Node’s predicted values in this check was 3.27 × 10⁻⁹.
- The [Python check](reference.py) reconstructs the state from the same exported bytes and invokes the unchanged Python function once per spectrum. The Python/Node maximum absolute difference was 7.85 × 10⁻⁷ for the original input and 3.64 × 10⁻⁵ or less across all six modes in the native target units. All 1,422 processing branches agreed. The original NumPy path uses the matrix dtype for some projections while JS accumulates in double precision. The 18 sensitivity intervals agreed to the author's 0.001 nm precision.
- Against the original archive of 237 clean predictions, the largest absolute JS difference was 8.05 × 10⁻⁷. Across the six published clean RMSEPs, the largest absolute difference was 8.77 × 10⁻⁸. [results.json](results.json) records unrounded values, versions, route counts, per-condition numerical discrepancies and viewport widths.

## Reproduce the checks

Use Node 22 or newer and Python 3.12 with NumPy and SciPy. Chrome UI checks additionally require Playwright and a Chrome executable. Set `CHROME` if needed. Commands run from the project root. A local upstream checkout keeps the exact reference data outside this site.

```sh
git clone https://github.com/ranxxxyu/evolved-nir.git /tmp/evolved-nir
git -C /tmp/evolved-nir checkout --detach 76727bd81966d0312c98100a0ea17d674f380175
node /tmp/evolved-nir/scripts/verify_js_parity.mjs
python3 tools/evolved-nir/prepare.py /tmp/evolved-nir --check
PYTHON=python3 node tools/evolved-nir/check.mjs /tmp/evolved-nir
```

For the full browser check, serve `docs/` using `python3 -m http.server 4306 --bind 127.0.0.1 --directory docs` in a separate terminal, then run the following.

```sh
PYTHON=python3 node tools/evolved-nir/check.mjs /tmp/evolved-nir http://127.0.0.1:4306/
```

The verifier writes `tools/evolved-nir/results.json`. The Chrome run includes step, pause, resume, reset, original source, live calls, review, masked scoring, individual weights, a channel-specific spike, seven viewport widths, a bad digest and recovery from a valid local copy. Omit `--check` in the preparation command to regenerate the web assets from the pinned files.

## Data and attribution

- [MIT license](../../docs/lab/evolved-nir/LICENSE), © 2026 ranxxxyu. The JS engine, reference Python, model export and metric manifest are from the pinned release. The web assets omit archived predictions from the predictor input.
- The 54 Tecator spectra were recorded with a Tecator Infratec Food and Feed Analyzer. The [original distribution notice](../../docs/lab/evolved-nir/TECATOR.txt) accompanies the records and is also embedded in their file. The permission is documented in [StatLib’s mirrored description](https://mldata-static.ml.tu-berlin.de/repository/data/viewslug/statlib-20050214-tecator/index.html).
- Diesel spectra stay in the [author’s release](https://github.com/ranxxxyu/evolved-nir/blob/76727bd81966d0312c98100a0ea17d674f380175/app/public/data/nir_v2_showcase.json). Selecting Diesel requests this file from the pinned repository, with the author's demo as fallback. A local copy is also accepted. Only the exact released SHA-256 is accepted. No measurements are uploaded. See the [Eigenvector data page](https://eigenvector.com/resources/data-sets/).

## 中文导读

本实验只复算冻结程序的推理。程序通过去尖峰、偏移配准、维纳滤波和多尺度核回归预测成分或物性。作者统计 Python 有效代码 175 行，另有 1,852,561 字节拟合状态。浏览器参数文件共 3,904,368 字节。“参数”可选择任意数组并按下标查值。“原始代码”可查看作者的 Python 与 JavaScript。浏览器单步版由发布的 JavaScript 插入暂停点和调用记录生成，点选历史调用会还原当时的光谱与数值。

[从 69 号肉样开始](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#evolved-nir)，实测脂肪为 7.7%，原始预测为 7.635%。[遮挡三段敏感波长](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&nirTest=mask#evolved-nir)后，预测为 43.587%。图中灰色虚线表示实测光谱，橙色和绿色分别表示扰动输入与当前处理结果。可以点选波长，再添加尖峰。“留出集”会在当前扰动条件下重算所选数据集的全部三个目标，原报告和交叉验证两列固定使用未扰动的结果。

作者的整体判定为 **KILL，未通过**。水分和密度的留出误差相对交叉验证分别增加 43.56% 和 27.62%，均超过 25% 的上限。训练、模型搜索、CNN 和 PLSR 对照数据来自原报告。本站复测 54 条肉样光谱与 25 条柴油光谱，每条三个目标，六种输入条件共 1,422 次预测。Chrome 逐步版与原版 JavaScript 的输出逐值相同，原生 Python 与 Node 的分支选择全部一致。柴油光谱在选择时从作者处按需读取并校验，也可选择相同的本地文件。
