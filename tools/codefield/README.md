# Heuristic Code Field

Explore the [interactive field](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?budget=10kB#codefield) or inspect the [pinned Python programs by henry123-boy](https://github.com/henry123-boy/heuristic-code-field/tree/634381d0dc3d430b50be6ea196e5d86e6b270e22). The [MIT notice](../../docs/lab/codefield/original/LICENSE) accompanies the originals and the numerical port.

## What runs

The field selector loads a complete, unmodified Python file from the chosen budget. The page verifies the original payload against its SHA-256 manifest. A Web Worker implements the corresponding decoder in JavaScript. It decodes the packed integer coefficients, builds the original grid and extracts the surface with Surface Nets. The 496-byte field uses 19 mirrored logistic windows. The other fields combine 96, 128 or 160 separable terms and evaluate a small colour network.

WebGL interpolates vertex colours. Rotating changes the directional correction in every field except the 496-byte one. Picking a triangle selects a nearby vertex and runs a fresh point query. **Calls** records actual entries in the port, including the three interpolation visits. **Step line** suspends the query between operations. The listing groups numerical operations and has its own line numbers. **Original** shows the Python source, renderer, evaluation script and decoded integer arrays. **Term** highlights one term’s signed density contribution while keeping the full mesh. **Shape** uses illustrative lighting to reveal the tessellation.

The viewer uses no stored mesh, rendered view or evaluation image. The nine byte budgets count each original field and its decoder. Libraries, the shared renderer and the viewer are separate. For the 30 kB field, the browser builds 1,935,963 vertices and 3,876,572 triangles. Its position, colour and index arrays alone occupy about 148 MiB. The 10 kB default is less demanding.

## Numerical checks

The [result record](results.json) separates published values, local Cycles scores and comparisons between the browser engine and Python.

- For each field, 65 vertex queries and four additional points were evaluated in the original Python and in JavaScript. The same 621 queries passed through the shared runner with 8,793 recorded operations. The maximum absolute error in field value or RGB was 4.45 × 10⁻¹⁶ or less.
- On all nine fields, the full vertex buffers agreed after float32 conversion. All triangle index buffers agreed after grouping the browser’s crossing pairs by edge axis, preserving the original vertex order and winding. The browser processes two adjacent grid slices at a time.
- The 20 kB model differed in one of 3,558,870 base colour values, by 3.73 × 10⁻⁹ or less. The 30 kB model differed in four of 15,487,704 directional coefficients, by at most 1.17 × 10⁻¹⁰. All remaining float32 colour and direction buffers agreed by hash.
- Each budget was rendered at validation camera 13. Against the three available upstream previews, 16, 82 and 140 of 640,000 pixels differed at 496 B, 9,926 B and 29,879 B respectively. Comparisons use decoded RGB.
- Chrome 159 loaded all nine fields at desktop width. Additional layout checks covered 834, 390 and 320 CSS pixels. Desktop and emulated touch checks exercised picking, camera changes, term selection, tracing, source inspection, expansion and field switching. Physical phone performance remains unmeasured.

## Validation

The [original evaluation script](https://github.com/henry123-boy/heuristic-code-field/blob/634381d0dc3d430b50be6ea196e5d86e6b270e22/render.py) uses the [NeRF Synthetic](https://www.matthewtancik.com/nerf) Lego validation split. The [local input mirror](https://github.com/XiaokaiDu/homework_NeRF_data_lego/tree/10a9d8222ca8e1ca632937f501f74331e10a9b28) is pinned by commit and each required file is checked against its Git blob ID. Validation data and rendered outputs stay local.

The original Blender 4.3.0 Cycles renderer uses Raw emission, a white world, box filtering, eight samples per pixel and 800 × 800 output. The comparison uses the mean of per-image PSNR in dB after compositing the references on white. Foreground restricts the error to reference alpha above 0.5. The authors used these validation views for candidate selection. The 200 test views are excluded. These single-scene scores describe Cycles output. Browser rasterization has different antialiasing.

| Field | Original bytes | Published mean RGB | Local mean RGB | Local mean foreground |
|---|---:|---:|---:|---:|
| 500 B | 496 | 18.404 | 18.4040 | 14.1353 |
| 10 kB | 9,926 | 26.669 | 26.6694 | 22.0381 |
| 30 kB | 29,879 | 30.035 | 30.0354 | 25.2676 |

The in-page table derives all nine RGB means from the authors’ [per-view scores](../../docs/lab/codefield/original/psnr.csv). Its foreground column reproduces the published means. The [results file](results.json) identifies exactly which views were independently rendered for each field.

## Reproduction

Use Python 3.11 and Node.js 22.12 or later. The commands below assume a clean working directory at the repository root and a separate checkout of the pinned upstream. Set `SRC` to that checkout and `DATA` to the Lego directory containing `transforms_val.json` and `val/`.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python3.11 -m venv .venv-codefield
. .venv-codefield/bin/activate
python -m pip install -r "$SRC/requirements.txt"
for budget in 500B 5kB 6kB 7kB 8kB 9kB 10kB 20kB 30kB
do
  nice -n 12 python tools/codefield/official.py "$SRC" "$budget"
done
for budget in 500B 10kB 30kB
do
  nice -n 12 python tools/codefield/official.py "$SRC" "$budget" --val "$DATA"
done
for budget in 20kB 30kB
do
  nice -n 12 python tools/codefield/official.py "$SRC" "$budget" --no-render --arrays
done
nice -n 12 node tools/codefield/coefficients.mjs
nice -n 12 node tools/codefield/check.mjs
FULL_ARRAYS=1 nice -n 12 node tools/codefield/check.mjs 20kB 30kB
nice -n 12 node tools/codefield/trace-check.mjs > render-qa/trace.log
nice -n 12 python tools/codefield/score.py --data "$DATA"
python tools/codefield/summarize.py
```

The optional `reference.py` helper obtains and verifies only the reference images and pose metadata needed for evaluation. It can also read a ZIP of the pinned mirror with `--archive`. The official harness checks the source hashes before loading the originals. It limits Blender to a single render thread and collects mesh and sample measurements around the original scene builder. The diagnostic `check.mjs` mode reorders faces only for comparison. The helper `pin.py` refreshes the bundled source copies when supplied with the original checkout and the pinned Git tree JSON.

To repeat UI checks, serve `docs/` via localhost and install `playwright-core` in an isolated environment. Run `node tools/codefield/browser.mjs` with `LAB_URL` set to the server address and `CHROME` set to the Chrome executable. Browser source integrity checks require HTTPS or localhost.
