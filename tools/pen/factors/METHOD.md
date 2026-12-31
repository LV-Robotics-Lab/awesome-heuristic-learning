# How the paired runs work · 配对方法

## Release measurement · 松笔观测

Each 16 mm trial uses the same simulated release across all conditions. Only the input to Jiayi Weng’s [365-byte policy](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/365b.py) changes. The [CPU evaluator](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/eval.py#L26-L60) converts the pen’s position and long axis to the palm frame, adds position and rotation noise, then encodes each position component as `0.25 × tanh(4 × coordinate)`. The policy uses the third entry `e[2]` and two horizontal direction components `e[3:5]`. No additional sensor reading enters the 48-command loop.

16 毫米笔的每组实验使用同一开局。真实位置与带噪观测始终由相同种子产生。替换的是传给程序的读数。位置在手掌局部坐标系中编码，`e[2]` 既不是世界坐标的落笔高度，也不是以米为单位的原始读数。只保留高度时，`e[2]` 仍含掌面倾角、笔的横向偏移和相机误差。

| Height · 高度输入 | Direction fixed · 方向固定 +X | Direction observed · 实测方向 |
|---|---|---|
| Noiseless midpoint h₀ · 无噪声中心 | `center_blind` · `[0,0,h₀,1,0,0]` | `direction_center` · `[0,0,h₀,e[3],e[4],e[5]]` |
| Observed · 实测 | `height` · `[0,0,e[2],1,0,0]` | `original` · `e` |

The release center is sampled uniformly between `[-.115,-.015,.35]` and `[-.085,.015,.65]` metres, as specified by [drop](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/eval.py#L26-L35) and [the gallery’s input generator](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/8aef451effde066e974651794a4c85dc4870bce1/tools/pen/prepare.py#L41-L62). The midpoint of these bounds is `c = (-.10, 0, .50)`. Let `p` be the fixed palm origin and `u` its local Z axis in world coordinates. The [gallery observation](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/8aef451effde066e974651794a4c85dc4870bce1/docs/lab/pen/index.js#L108-L119) gives the following constant when applied at the midpoint **without camera noise**.

~~~text
p = (0, 0, 0.0945541113615036)
u = (−0.17364817370370636, 0, 0.9848077537110311)
h₀ = 0.25 tanh(4 ((c − p) · u)) = 0.2327753274397071
~~~

The physical midpoint is prescribed by geometry. It is independent of the seeds and outcomes. It is not an average of the nonlinearly encoded observations. The fixed wrist has no joints on body 1. [run_native.py](run_native.py) checks its pose against the released MJB. [run_wasm.mjs](run_wasm.mjs) recomputes this constant from the live world after reset. In `direction_center` the direction retains its original noise. In `center_blind` the direction is fixed. Neither intervention changes the simulated initial condition.

此处固定的是公开位置范围的几何中点，经掌面变换和双曲正切换算。中心值不加相机噪声，也不从任何试验成绩或观测平均数拟合。保留方向时仍使用原本带噪的方向。只有 `center_blind` 两项输入都固定，得到第 33 拍。HL Try 原始固定读数将高度填零，得到第 18 拍。站内另外两个固定拍为筛选得到的 13 和旧演示的 36。

## Why the phase is enough · 为什么可以按拍号配对

The original timing calculation uses the imaginary component of a complex power. Tick numbers start at zero. If `a` is the phase, target `i` uses pose `floor(((a + i) mod 48) / 6)`. The only non-integer part is the constant phase. Replacing `a` with `floor(a) mod 48` gives the same pose sequence. The modulo is nonnegative. Each pose specifies 22 joint targets and lasts six 20 ms ticks. An offset rotates the loop and never delays the actual release.

[phase_check.py](phase_check.py) checks the 48 poses of every derived shift. The preparation step also calls the original program for each of six sensor conditions on all 1,152 releases. It checks every 48 × 22 matrix, including exact 0.014-radian quantization. The WASM runner independently reads the live initial pose and camera, checks the full cycle digests and checks the actual command written at every control tick up to termination. For a given seed, identical cycles share one result. No keys are shared across different seeds, pen diameters or grip libraries.

按首拍对照的依据是同一个开局和一整轮完全相同的 48 × 22 个目标角。准备阶段调用原始程序共 6,912 次，核对全部目标角。网页引擎计算松笔读数和首拍后才固定该轮起点，逐拍检查实际写入。不能仅凭两次首拍相同就跨种子、跨笔径或跨握法复用。

## Physics evidence · 物理数据范围

- **128 releases** from 845230 through 845357 have a complete 48-tick [native grid](../native-grid.csv) and [WASM grid](../phase-grid.csv). The two published Hades camera variants also appear in [a separate comparison](HADES.md). Their original sample sets comprise 16 development drops and 32 fresh drops.
- **1,024 disjoint releases** from 1845230 through 1846253 already have measured [native](../native-validation.csv) and [WASM](../validation.csv) results for observed timing and fixed tick 13. A cell uses one of those outcomes only when the actual 48-command cycle is identical. The remaining 2,824 assignments share 2,599 distinct seed/tick pairs. The new paired evaluation covers the four centered conditions above.
- The CPU run uses NumPy 2.2.6, MuJoCo 3.15.0 and the [unmodified CPU evaluator](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/eval.py#L55-L108). An observation adapter passes the selected reading to the original program. It integrates 12,000 steps of 5 ms, terminating turn credit at the first floor contact. The gallery’s original [Node/WASM path](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/8aef451effde066e974651794a4c85dc4870bce1/docs/lab/pen/index.js#L174-L231) stops integration at that contact. Both require hand contact, no floor hit, no simulation warning and at least ten effective turns for a pass.
- Original CPU records include two-decimal turn counts and verdicts. End time, floor status and other failure categories in the merged tables are WASM fields. Native versus WASM comparisons round to the published two decimals. All paired differences are right minus left in percentage points. The displayed approximate 95% intervals use the sample standard error of the per-release differences, multiplied by 1.96. They describe simulator variation across releases, not model or hardware uncertainty.

128 个筛选开局有全部拍号的真实结果，1,024 个独立开局原本只有原版和固定第 13 拍。后者另补 2,599 对开局与起拍，覆盖 2,824 个缺项。测量时间与失败细分类来自网页物理模块在 Node 下的运行，不能当作 Chromium 实测或真机表现。对照统计保留原生和 WASM 两列。差值按同一开局配对，近似区间只描述这组模拟落笔的变动。

## Reproduce · 复核方式

Use Python 3.12 with `numpy==2.2.6` and `mujoco==3.15.0`, Node 26.15 and the [pinned Unitree directory](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree), including the full Git LFS `scene.npz`. This assessment used Apple arm64. [pins.json](pins.json) identifies the gallery files and commits. To reproduce the original tests after the UI changes, use that gallery revision for `--repo`. Run the following from the directory containing these scripts, with `REPO` and `UNITREE` pointing to the two input paths. Use a separate empty `WORK` directory, then reuse that directory to resume after interruption.

~~~sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 UV_THREADPOOL_SIZE=1
python3 -IB verify.py --repo "$REPO"
nice -n 12 python3 -IB run_native.py "$UNITREE" --repo "$REPO" --work "$WORK" --prepare
nice -n 12 python3 -IB run_native.py "$UNITREE" --repo "$REPO" --work "$WORK" --smoke
nice -n 12 node --single-threaded --wasm-num-compilation-tasks=1 --v8-pool-size=1 run_wasm.mjs "$REPO" "$WORK" --smoke
nice -n 12 python3 -IB run_native.py "$UNITREE" --repo "$REPO" --work "$WORK"
nice -n 12 node --single-threaded --wasm-num-compilation-tasks=1 --v8-pool-size=1 run_wasm.mjs "$REPO" "$WORK"
python3 -IB report.py --repo "$REPO" --work "$WORK" --out "$WORK/report"
python3 -IB verify.py --repo "$REPO" --report "$WORK/report"
~~~

For a quick check of the published report without any simulation, run `python3 -IB verify.py --repo "$REPO" --report results` from this directory against the [pinned reference tree](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/8aef451effde066e974651794a4c85dc4870bce1). This uses only the Python standard library. With a newer checkout, add `--data-only` to verify the release inputs, scene and tables while omitting the implementation hashes.

The smoke checks reuse eight existing comparisons, one pass and one failure for each input. The main runs write each batch of up to 16 drops as one atomic file. The report checks the ordered worklist and engine identities and rejects incomplete results. For a quick read-only check of previous coverage, run `python3 -IB phase_check.py --repo "$REPO"`. The optional `--table missing` includes additional sensitivity checks outside the centered experiment.
