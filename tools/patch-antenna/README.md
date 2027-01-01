# How a slot changes a radiation pattern

[Open a U patch](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?patch=3#patch-antenna) · [SheenaAsuka’s study](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/ANTENNA.md) · [Paired results](results.csv) · [Sources and attribution](../../docs/lab/patch-antenna/THIRD_PARTY.md)

At 5 GHz two points on a patch can sit equally far from the center feed and carry different currents. A slot forces the current to go around it. H9 estimates these paths from the top metal. H10 solves the interior propagation problem and accounts for the exposed edges with a fitted boundary model.

Both programs take **one 64 × 64 binary mask**. One pixel covers 1 mm². The input has a 4 × 4 central metal pad and at least one exact symmetry about the feed. The ideal conductor sits above a 1.524 mm RO4003C substrate with a finite ground and a 50 Ω center feed. Each program returns complex Eθ and Eφ and normalized power at 456 directions. The metal changes between examples. Frequency, feed and material properties stay fixed.

## Where feedback enters

[The search report](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/ANTENNA.md#L200-L217) describes using numerical feedback to revise the expressions and their coefficients. In H10 the authors fitted boundary terms using 160 training masks with current data. They evaluated 156 radiation configurations over four rounds on 271 training masks, then used 64 separate validation masks for model selection. The validation ablation also changes the links, regularization and some training sets. It cannot isolate the effect of adding boundary terms.

The gallery runs the frozen predictors. It reproduces inference and error measurement. The original search and the full-wave field simulation are outside this run.

## Measurements

| Test masks | Model | Below 0.1 | Power RMSE | Complex error | Phase MAE |
| --- | --- | ---: | ---: | ---: | ---: |
| Original | H9 | 31/64 | 0.11215 | 77.82% | 38.43° |
| Original | H10 | 63/64 | 0.02711 | 12.86% | 4.02° |
| New | H9 | 27/64 | 0.11969 | 80.94% | 42.06° |
| New | H10 | 64/64 | 0.02268 | 11.83% | 3.62° |
| Both | H9 | 58/128 | 0.11592 | 79.38% | 40.24° |
| Both | H10 | 127/128 | 0.02490 | 12.35% | 3.82° |

The table gives our browser measurements. H10 had lower power RMSE on **127 of 128 boards**. The browser and native runs agreed on the threshold for 256/256 predictions. The browser agreed with the published scores on 256/256 decisions. The largest absolute browser vs. published RMSE gap was 5.11e-14.

The largest absolute differences between native Python and the browser were 3.45e-14 in RMSE, 1.07e-13 in relative complex error and 0.000429° in phase MAE. Over all 116,736 directions the largest real or imaginary component gap was 1.76e-13, and the largest absolute normalized power gap was 1.7e-13.

With tracing enabled, both runtimes preserved their respective untraced scores on all 256 predictions. The H9 and H10 intermediate render quantities were checked against the source utilities on ten boards in native Python. The labels stay out of the prediction calls.

The [per-mask CSV](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/results/antenna/scores.csv) gives a mean H9 field error of 80.94499% on the fresh split. Our table rounds it directly to 80.94%. The corresponding cell in the study reads 80.95%. We use the direct H10 solver. The five-step iterative variant labeled `H10_5` in that CSV is a separate experiment.

The two 64-board sets contain four examples in each of 16 shape families. All 128 masks contribute equally. **Below 0.1** counts boards whose power RMSE is strictly smaller than 0.1. This threshold summarizes agreement with the simulator.

[Original E patch 20](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?patch=20#patch-antenna) corresponds to board 148 in the author's gallery. [Original parasitic patch 28](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?patch=28#patch-antenna) corresponds to board 156. The first is H10’s only power RMSE above 0.1 at 0.11655. The second shows why normalized power alone can be misleading. H10 reaches 0.05313 power RMSE despite 79.81% relative field error. [Original E patch 36](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?patch=36#patch-antenna) is the only mask where H9 scored better on power RMSE, 0.05181 versus 0.05768. Both E patches remain in every result above. The app uses zero-based indices within each set. The query parameter `patch` is the stacked index from 0 through 127.

## How to read the display

**Layers** separates the metal, substrate and ground in the view for inspection. The dashed line marks the feed. Pick a metal cell to inspect the binary mask index. After a voltage solve, select an edge bar to read the complex midpoint voltage as magnitude and phase. This only moves the rendered layers. The prediction still uses the original mask and material geometry.

- **H9** samples 64 rays through the mask and processes two surface-current branches. The rendered current diagnostic pools squared magnitudes on adjacent edges of each metal cell. It uses the branch's complex modal response before radiation. The Original tab exposes 993 decoded float64 values and seven constants in the formulas.
- **H10** merges equivalent vertices, then eliminates interior unknowns with a banded solve. The reduced system combines 26 boundary terms. The bars show the magnitude of the complex mean of each edge's endpoint voltages, scaled to the largest edge magnitude on this board. There are 144 links to 64 moment pairs, six shared shape parameters and 170 complex coefficients.
- **Both** show a 3D lobe with radius √P. Color represents peak-normalized power P on a linear scale. The reference is a white wire mesh. Error mode maps the absolute power difference to color and saturates at 0.2. The numeric probe reports the actual signed difference. Click a surface point or move the probe with the arrow keys. The angle button cycles through power, Eθ and Eφ.
- **Live trace** shows an execution recorded when loading or rerunning a board. Play advances between actual snapshots for readability. Step visits one Python event, including call entry, completed lines, generator yields and returns. The scene holds the last computed quantity until another is available. Same-line comprehensions yield one completed assignment. The call tree includes generator resumptions. It covers inference and [gallery scoring](../../docs/lab/patch-antenna/score.py), excluding imports and library internals. Array previews show the shape in brackets followed by the first element. For example, [81] denotes a vector of length 81. The H9 current readout is a diagnostic derived from intermediate variables. It never feeds a value back to prediction.

## Score and limits

For each direction, add |Eθ|² and |Eφ|². Normalize each pattern by its own maximum. The power score is the square root of the mean squared difference weighted by sin θ. The complex error divides the weighted field difference norm by the reference norm without aligning phase or scale. Phase MAE is the absolute wrapped phase difference in degrees, weighted by reference energy and sin θ. Each score uses the original 19 × 24 samples. Only the renderer connects adjacent samples.

The stored reference comes from a finite-difference time-domain simulation with one grid cell through the substrate. No comparison with measured antennas or a finer simulation is available here. The tests use new geometries within the same families. Other frequencies and materials, absolute gain and S-parameters remain untested.

## Reproduce

We used CPython 3.11.18, NumPy 2.4.6 and SciPy 1.15.3 on the host. Chrome 159.0.8154.113 ran CPython 3.14.2, NumPy 2.4.6 and SciPy 1.18.0 in the site’s Pyodide worker. This browser run loaded H9 values from the original LZMA payload.

Use a private directory outside the checkout for the original data and raw outputs. After installing the dependencies, run these commands from the repository root.

```sh
work=$(mktemp -d)
testdir="$PWD/tools/patch-antenna"
python3.11 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install numpy==2.4.6 scipy==1.15.3
npm install --prefix "$work" playwright@1.62.1
"$work/node_modules/.bin/playwright" install chromium
export ANT="$work/data" NODE_PATH="$work/node_modules"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1
nice -n 12 "$py" "$testdir/prepare.py" "$ANT" --download
nice -n 12 "$py" "$testdir/native.py" "$ANT"
nice -n 12 node "$testdir/browser.mjs"
nice -n 12 "$py" "$testdir/compare.py" "$ANT" "$work/results.csv" "$work/comparison.json"
SWEEP=1 nice -n 12 node "$testdir/ui.mjs" "$work/screens"
```

To use existing inputs, populate the private directory with the verified paths from [the manifest](../../docs/lab/patch-antenna/manifest.js) plus the [author's scores](https://github.com/SheenaAsuka/heuristic-learning-poisson/blob/9c69e27137a392a0847ed14fe0593e290090679a/results/antenna/scores.csv). Omit `--download`. The browser test reads those files through a local HTTP server. With `LIVE=1` it checks the public source route instead. `CHROME` may specify an installed executable.

Native preparation expands H9's original LZMA payload, reconstructs the 993 float64 parameters, and compares every byte to the published CSV. The browser also unpacks the original LZMA payload and uses the unmodified upstream modules. Both inference bodies keep the original line numbers. H10 uses the readable direct solver, `stage2.py`.

The native and browser tools save unrounded field channels in the private directory. The released CSV contains our scores and maximum absolute gaps for each board. The component gap covers the real and imaginary parts of Eθ and Eφ separately. `comparison.json` on the site contains the browser's power scores for the inspection table.
