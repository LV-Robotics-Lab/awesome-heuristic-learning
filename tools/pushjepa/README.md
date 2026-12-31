# pushJEPA · Wrist depth and contact planning

[Runze Lv’s program](https://github.com/lrz8/pushJEPA/tree/fb1cf8e61e3b83928391b2c6e280aa17ee65508e) moves four free white glyphs into a row with the round tip of a six-axis arm. The simulation updates at 400 Hz. The policy gets a new wrist depth image after each push. It never receives the true object poses. [The design history](https://github.com/lrz8/pushJEPA/blob/fb1cf8e61e3b83928391b2c6e280aa17ee65508e/ITERATIONS.md) describes how an agent revised the program using simulation results. The single-push version won the development comparison on total pushes. There is no network training, robot hardware or video playback in this runner.

[Start with layout 42](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=42#pushjepa). Keep the seed fixed and switch between [noisy depth](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=30000&depth=raw#pushjepa) and [corrected depth](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=30000&depth=level#pushjepa). On 30000 the uncorrected input fails at the first image. After fitting the tabletop, the local browser run finished in 12 pushes. **Edit layout** lets you drag the letters and rotate by 5°. The original `letters.valid` check runs before the arm moves. Manual starts are separate from the measured layouts.

## Evidence and limits

The [author’s protocol](https://github.com/lrz8/pushJEPA/blob/fb1cf8e61e3b83928391b2c6e280aa17ee65508e/PROTOCOL.md) permits up to 80 pushes. The controller aims for an observed error under 3.5 mm and 3.5°. A stop request leads to 200 consecutive integration steps with no commanded push. For success, every letter must remain within 8 mm, 8° yaw, 2° tilt and 0.8 mm height error across the entire half second. Collisions with the arm housing, excess penetration, falls, joint limits and board violations can stop a trial earlier.

In [the release](https://github.com/lrz8/pushJEPA/blob/fb1cf8e61e3b83928391b2c6e280aa17ee65508e/evidence/scores.csv) the main policy passed 50/50, direct pushes passed 49/50, and replanning with changed masses, friction and observation errors passed 20/20. The author separately tested fixed nominal actions under changed dynamics, with 0/20 successes. The live modes always replan. [The depth experiment](https://github.com/lrz8/pushJEPA/blob/fb1cf8e61e3b83928391b2c6e280aa17ee65508e/evidence/depth.csv) reports 0/50 with raw noise and 50/50 after correction in the image group.

The local comparison uses **12 conditions on seven layouts** chosen to expose the controls and failure modes. It is a small diagnostic sample. The numbers below are pushes started. A failure is shown explicitly. The two 40000-series layouts have no matching release row.

| Seed | Mode | Release | Native | Chrome | First mask XOR, px | Same leading letters, native vs Chrome |
|---:|---|---:|---:|---:|---:|---:|
| 42 | Staging | 21 | 19 | 19 | 3 | 16 |
| 10000 | Staging | 14 | 13 | 14 | 1 | 13 |
| 10037 | Staging | 23 | 23 | 23 | 1 | 17 |
| 10037 | Direct | 64, off board | 25 | 25 | 1 | 9 |
| 20000 | Nominal | 16 | 16 | 15 | 1 | 14 |
| 20000 | Stress | 20 | 18 | 19 | 1 | 1 |
| 30000 | Noise | 0, fit failed | 0, fit failed | 0, fit failed | 1 | 0 |
| 30000 | Level | 13 | 12 | 12 | 7 | 8 |
| 30000 | Stress + noise | 0, fit failed | 0, fit failed | 0, fit failed | 0 | 0 |
| 30000 | Stress + level | 13 | 12 | 15 | 13 | 12 |
| 40000 | Staging | — | 17 | 15 | 0 | 12 |
| 40001 | Staging | — | 18 | 20 | 1 | 17 |

[Per-case measurements](checks.json) separate three comparisons.

* **Published runs.** [records.zip](https://github.com/lrz8/pushJEPA/blob/fb1cf8e61e3b83928391b2c6e280aa17ee65508e/evidence/records.zip) and [depth.zip](https://github.com/lrz8/pushJEPA/blob/fb1cf8e61e3b83928391b2c6e280aa17ee65508e/evidence/depth.zip) contain the configurations and individual trials. The frozen main scores predate the release entry point. The source verification uses the corresponding repeat configuration where available. The author ran Linux x86-64, Python 3.12.12 and EGL. The four regenerated floating-point libraries match the number of candidates, but their SHA-256 digests differ from the author’s. The failure of direct pushing on 10037 did **not** reproduce in either local runtime.
* **Same first input.** After the independently closed loop, a separate check sends the exact native first depth array to the uninstrumented vision and policy functions in the same browser worker. All 12 masks match. Both runtimes reject both raw-noise cases. For the other ten, the selected letter and command count agree. Maximum glyph position difference is 0.00354 mm, wrapped yaw difference 0.00345°, and pin endpoint coordinate difference 0.00339 mm. The largest difference in commanded angles at the first, middle and final sample of that stroke is 0.00000821 rad. This check supplies no images, poses or actions to the live trial.
* **Independent feedback.** Both local runs use the very same four tables. They render their own first image and all subsequent images. The first masks differ by 0–13 of 786,432 pixels, with intersection over union at least 99.80%. A single edge can differ in depth by about the full glyph thickness. Small pose, ordering and integration differences accumulate. Success or equal push counts do not imply equal actions. Both runtimes pass ten cells and stop on two unresolved silhouettes. These are simulated conditions only.

## Browser implementation

* [The source manifest](../../docs/lab/pushjepa/sources.json) pins the Git commit, lengths and SHA-256 digests. The worker fetches the eight original Python modules and license from GitHub raw or the same commit on jsDelivr, using no credentials. It closes its networking APIs before importing the program. The Python source tab shows the fetched files. It is possible to inspect an active call or branch and return to the paused run.
* The original `primitives.build` generates 24,120 short, independent one-letter simulations using two slides. The gallery stores the four float64 NPY files losslessly, together with a compiled MuJoCo 3.15.0 scene and fixed stress variants. Neither bundle contains task rollouts, feedback images, solutions or action sequences. The browser uses a memory-backed NPY reader in place of mmap. The controller ranks the actual candidates and checks swept collisions online. The same six motor targets drive the free-body scene at each step. The visual overlays never enter that model.
* The default mode uses the staging waypoint. `depth=direct` omits it. `depth=raw` injects the original affine drift, noise, quantization and missing pixels. `depth=level` fits a plane to the tabletop and filters the depth. `depth=stress` varies mass, friction and measured poses. `stress-raw` and `stress-level` combine the conditions. Stress is available on 42, 10000, 10037, 20000–20019 and 30000–30049, each compiled with the author’s `mj_setConst` call. The worker checks the PCG64 parameter draws to within four floating-point spacings before using and reporting the compiled values. The affine transform on 30000 differs by one spacing between arm64 and WASM.
* The sensor projects triangle geometry from the integrated scene into the actual wrist camera at 1024 × 768 and 46° vertical field of view. It uses a software perspective depth buffer. Native uses `mujoco.Renderer`. Local OpenGL warned that it lacked `ARB_clip_control`. Rasterization, OpenCV, numerical libraries, CPU and solver rounding can change the result. The separate 3D viewer shows the same physical bodies using Three.js. The enlarged sensor view uses the most recent image and includes optional contour and candidate guides. The measured pose is frozen during a push.
* The execution adapter inserts cooperative stops into selected Python functions, preserving branches, short-circuit calls and returns. The live call chain uses suspended Python generator frames. Each template match groups one orientation. The five nested contour refinements run inside the original expression. One physics step covers the 2.5 ms integration and associated contact accounting. Autoplay groups steps. Jumping ahead executes the same code and validation loops. The slider reviews up to 640 computed display samples in memory.
* Native used CPython 3.12.15 on macOS arm64 and the author’s exact dependency versions. Chrome 159.0.8154.113 used the gallery’s [MuJoCo WASM](../../docs/lab/vendor/mj315/) with FMA and [Pyodide 314.0.8](https://github.com/pyodide/pyodide/tree/314.0.8) with Python 3.14.2, NumPy 2.4.6, OpenCV 4.11.0, SciPy 1.18.0 and Shapely 2.1.2. The [Shapely wheel](https://cdn.jsdelivr.net/pyodide/v314.0.8/full/shapely-2.1.2-cp314-cp314-pyemscripten_2026_0_wasm32.whl) loads on demand and must match the [gallery lock](../../docs/lab/pybot/python/pyodide-lock.json). Other wheels are shared with [HL Image](../../docs/lab/hlimage/wheels/).

## Reproduction

Start in the repository root with Python 3.12, Node, Playwright, Chrome, a working native OpenGL context, and an internet connection for the verified inputs. On a Linux host with EGL set `MUJOCO_GL=egl`. Use an empty temporary directory. Review the fetched source, requirements and license before importing them.

```sh
work=$(mktemp -d)
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
python3.12 -m venv "$work/env"
py="$work/env/bin/python"
tool=tools/pushjepa
"$py" "$tool/sources.py" "$work/src" --get
"$py" -m pip install --only-binary :all: -r "$work/src/requirements.txt"
"$py" "$tool/restore.py" "$work/src"
set -- 42:main 10000:main 10037:main 10037:direct 20000:main 20000:stress 30000:raw 30000:level 30000:stress-raw 30000:stress-level 40000:main 40001:main
nice -n 12 "$py" "$tool/native.py" "$work/src" "$work/native" --save-frames --cases "$@"
```

Use a second terminal to serve `docs` with `python3 -m http.server 4364 --bind 127.0.0.1 --directory docs`. Run the following checks from the original shell.

```sh
base=http://127.0.0.1:4364/
nice -n 12 node "$tool/browser.mjs" "$base" "$work/native" "$work/chrome" "$@"
"$py" "$tool/compare.py" "$work/src" "$work/native" "$work/chrome" "$work/checks.json"
nice -n 12 node "$tool/ui.mjs" "$base" en complete
nice -n 12 node "$tool/ui.mjs" "$base" zh short
```

Use `--resume` with `native.py` and `RESUME=1` with `browser.mjs` only in the same environment and revision. The optional `PUSH_SHOTS` path receives UI screenshots. The UI tests cover the source, actual branch and stack locations, one-tick stepping during contact, dragging, overlap rejection, aligned 200-tick hold, the 390 px layout and the noisy first-frame failure. The complete test also runs the corrected case to completion.

For a clean rebuild, fetch the inputs into a second empty source directory and run `nice -n 12 "$py" "$tool/build.py" "$work/rebuild"`. This checks all bytes against the packaged artifacts. Different platforms can produce different hashes. Use `--write` only in a disposable copy to replace all three derived artifacts. The independent builder executes the original four jobs sequentially. The native script checks its input tables against the gallery digests so a substitute library cannot be silently compared.

## 中文说明

Runze Lv 的六轴臂每次只用圆头推动字块。每推一次回到拍摄位，按腕部深度图重新估计字形位姿。表中是 7 个开局的 12 种条件，数字表示开始执行的推数，另列失败。两端各通过 10 项。种子 30000 在未校正的噪声输入下首帧识别失败，校正后两端均在 12 推完成。10037 取消中间点的原始记录在第 64 推越界，本机与 Chrome 则均为 25 推通过。操作者可手摆开局，手摆结果不计入原始成绩。

原生和网页分别用自己的相机形成闭环。另一次核对仅向原程序提供同一张原生首帧，不把这张图传给闭环试验。所有首帧掩码一致，10 个可识别条件的首推字母与时长一致。网页使用与本机相同的接触预测表，浮点表的哈希与作者 Linux 上构建的版本不同。这里的验证只覆盖仿真。物理积分频率为 400 Hz，最后半秒的 200 个采样都要满足位移、偏航、倾斜和高度四项限值。

## Source terms

Copyright © 2026 Runze Lv. The [complete restricted license](../../docs/lab/pushjepa/PushJEPA-LICENSE.txt) applies to the upstream work, including its generated derivatives to the extent applicable. Preserve the complete copyright, terms, restrictions and disclaimer with all copies or substantial portions. The license prohibits use by Claude, supplying code to Claude, training or preparing training data for Claude with this code, and Claude-generated contributions. See the [original notice](https://github.com/lrz8/pushJEPA/blob/fb1cf8e61e3b83928391b2c6e280aa17ee65508e/LICENSE) and [contribution terms](https://github.com/lrz8/pushJEPA/blob/fb1cf8e61e3b83928391b2c6e280aa17ee65508e/CONTRIBUTING.md). This is a custom source-available license. Third-party packages retain their own terms, including [MuJoCo](https://github.com/google-deepmind/mujoco/blob/3.15.0/LICENSE), [Pyodide](https://github.com/pyodide/pyodide/blob/314.0.8/LICENSE), [Shapely](https://github.com/shapely/shapely/blob/2.1.2/LICENSE.txt) and its [GEOS dependency](https://libgeos.org/).
