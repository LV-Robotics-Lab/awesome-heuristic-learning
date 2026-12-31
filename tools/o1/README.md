# O1 terrain feedback

[Run the gallery](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#o1) · [22 cm gap](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=gap22#o1) · [Direction reversal](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?o1Plan=reverse#o1) · [Author demo](https://hangtianxia.github.io/O1-Heuristic-Learning/) · [Source at b80af2a6](https://github.com/hangtianxia/O1-Heuristic-Learning/tree/b80af2a6b7e88512e8433be5ab346ead16a16fd7)

**Supervised imitation, inference only.** [hangtianxia’s O1](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/README.md) uses feedback gains fitted to labeled joint targets. The [offline pipeline](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/hl/refit.py#L16-L55) builds stage variants from groups of local demonstrations. Its [scheduled fit](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/hl/schedule.py#L22-L96) uses projections, 24 clustering updates and a regularized linear solve against the targets. Demonstration trajectories are unavailable. This adjacent approach has no documented agent search loop. The gallery executes the released coefficients, leaving fitting and hardware performance untested.

**有监督模仿，仅复现推理。** 原项目用观测和带标签的关节目标拟合反馈系数。公开材料给出了分阶段拟合、步态聚类和正则化线性求解过程，未提供原示范轨迹，也没有证据显示智能体迭代搜索控制程序。这是相邻路线。网页使用已发布的系数做闭环仿真，未复现训练，未验证真机。

## Running it

- Choose **O1 · Terrain** from **Legged walking** or from the humanoid skill list. The first selector also leads to G1 navigation. Open **Explain** for the bilingual walkthrough.
- Use **Play**, hold **W** or **S**, or switch direction. The speed slider sets a request. Changing terrain or friction resets the robot. The first observation carries a zero request. Each new request enters the next sensor history.
- **Step** and **By call** stop inside real calls. With JS Promise Integration, two pauses occur inside the unchanged WASM step at the first and final imported exponentials. Other browsers expose those measurements when the call returns. **Calls** and the small slider select previously computed events in the current tick. Returning to play continues from the latest computation. Normal playback can combine ticks for display. **Run to end** recomputes each one.
- Select a joint to follow its marker, position, target and torque. Open the depth view for all 29 angles. Orange indicates the selected gait center with greatest weight, teal shows other activations. Open **Weights** or the center grid to inspect the little-endian table, selected coefficient, byte offset and its contribution before clipping. The read-only sum never drives the simulator.
- **Test window** uses the [author’s durations](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/tests/simulation.mjs#L12-L31). The author directly asserts a forward-distance condition only on flat ground. Finishing a window upright does not establish completion of a course. **Course edge** uses the [author demo’s position bounds](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/docs/app.js#L90-L136) with a gallery cap of 100 seconds. The default up16 test runs for 12 seconds. In a separate Chrome check, the front edge was reached on tick 952 at 19.04 seconds.
- 测试时窗只统计给定时长内是否跌倒。原脚本仅在平地另设距离断言。切换到场地边界后，判定沿用作者网页的前后边界。控制拍为 20 毫秒，每拍四次物理更新。按单步或选择逐调用，查看关节反馈、并联限幅与各个物理步。右栏点选调用或拖动滑块可回看本拍内已实际执行的事件。点开步态中心或原始系数，可查权重字节和它对当前关节输出的贡献。

## Measurements

[Per-course CSV](results.csv) · [State and control digests](results.json)

At μ = 0.80 and a 0.40 m/s request, Chrome, Node and native MuJoCo recorded **15 of 16 test windows without a fall**. All fell on the 22 cm gap at tick 187, or 3.74 s. Each engine advanced 8,517 ticks and 34,068 MuJoCo steps. End poses differ. For example the final x on rough4 was 3.859 m in Chrome, 4.544 m in Node and 3.748 m in the native run. Coordinates are world positions. Starting x is 0.20 m.

| Identical inputs replayed through NumPy | Sensor frames | Joint outputs | Max absolute difference | Outside tolerance |
|---|---:|---:|---:|---:|
| Chrome 159.0.8154.113 | 8,517 | 246,993 | 8.774 × 10⁻⁵ | 0 |
| Node 26.15.0 | 8,517 | 246,993 | 6.008 × 10⁻⁵ | 0 |

The [author’s pointwise tolerance](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/tests/test_wasm.py) is `8e-5 + 1e-5 × abs(NumPy output)`. The two replays use each engine’s own observations. They establish same-input control agreement within that tolerance, without implying equal trajectories. The repository’s separate 300-frame synthetic parity test had a maximum absolute error of 5.770 × 10⁻⁵ in this environment.

Two **additional probes** use the published controller with custom commands. These probes are outside the 16 author windows.

| Gallery choice | Terrain | μ | Command sequence in ticks | Outcome |
|---|---|---:|---|---|
| [Reverse test](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?o1Plan=reverse#o1) | Flat | 0.80 | 20 × +0.40, 100 × −0.39, 100 × +0.32 | Native fell at tick 205. Chrome and Node stayed upright through 220. |
| [Speed change](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?o1Plan=change#o1) | 18 cm ascent | 0.55 | 60 × +0.28, 190 × +0.36 | No fall in any of the three runs through tick 250. |

**实测范围。** 三个运行端在 16 个原版时窗内的跌倒判定一致，均于第 187 拍跌入 22 厘米沟槽。将 Chrome 和 Node 各自的 8,517 帧同输入交给 NumPy，两个对照各 246,993 个关节输出都在原作者容差内。完整轨迹会因浮点与接触差异分叉。额外平地变速倒走的原生版本在 4.10 秒跌倒，Chrome 和 Node 到 4.40 秒仍未跌倒。这两项附加实验与原作者的 16 个时窗分别计数。

## What executes

The [observer and MuJoCo loop](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/docs/simulation.js) read 768 history values and 56 × 28 terrain depths. These rays include guard rails and exclude robot self-occlusion. The **Rails** switch only changes rendering. The [WASM controller](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/hl/feedback.c) reduces the input to 475 features, projects 96 coordinates and scores 108 gait centers using the first 20. It emits 29 normalized targets. The [actuator code](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/docs/actuators.js) computes feedback and limits three parallel pairs before each 5 ms step.

The gallery inserts pause points in verified JavaScript inside a dedicated worker. Original mode shows the upstream files. The controller binary stays byte-for-byte intact. Its observation and output exports, exponential imports, feature buffer and stair-entry latch provide trace data. Two internal offsets are specific to this binary. Runtime checks cover their layout, normalized gate sum and latch behavior. Tests also verify the gated affine blocks and individual readouts. For the same browser, all six stream digests matched the ordinary execution of the author modules across all 18 runs, including a second test with WASM suspension disabled. Hashes cover sensor inputs, normalized actions, absolute targets and every substep’s motor controls, qpos/qvel, link positions and quaternions. Node and Chrome full-trajectory digests differed on every course.

The native loop uses NumPy 1.26.4, CPython 3.12.15 and native MuJoCo 3.16.0 on macOS arm64. A synchronous bridge retains the author’s JavaScript sensor, position mapping, actuator and termination functions. Python executes the [original controller](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/hl/control.py) and advances native physics. It never consumes a browser action sequence to drive that loop. Packing the NPZ according to the [original layout](https://github.com/hangtianxia/O1-Heuristic-Learning/blob/b80af2a6b7e88512e8433be5ab346ead16a16fd7/tools/pack.py) yields exactly the 1,477,088-byte browser table.

## Verify locally

Use a separate environment with the versions above, Node 22.7 or newer, Playwright, and a local Chrome installation. Run from the gallery repository. Set `O1_SOURCE` to an independent checkout at the exact revision. The tests read and verify the checkout in place. Use a separate directory for outputs.

```sh
export O1_SOURCE=/path/to/O1-Heuristic-Learning
export O1_PYTHON=/path/to/python
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export SITE=http://127.0.0.1:4341/
out=$(mktemp -d)
(cd "$O1_SOURCE" && node --single-threaded tests/simulation.mjs)
nice -n 12 "$O1_PYTHON" -IB tools/o1/native.py "$O1_SOURCE" "$out"
```

Serve `docs` on loopback in another terminal with `python3 -m http.server 4341 --bind 127.0.0.1 --directory docs`. Then run the browser tests sequentially. If Playwright is installed outside the current project, point `PLAYWRIGHT` to its package directory.

```sh
nice -n 12 node --single-threaded tools/o1/browser.mjs "$out"
mkdir "$out/fallback"
cp "$out/node.json" "$out/fallback/node.json"
O1_NO_JSPI=1 nice -n 12 node --single-threaded tools/o1/browser.mjs "$out/fallback"
nice -n 12 node --single-threaded tools/o1/ui.mjs
"$O1_PYTHON" -IB tools/o1/report.py "$out" "$out/summary" "$out/fallback"
```

The tests open a fresh, headless browser context. Network access to the pinned public files is required. The root project does not provide a general redistribution license. Neither its controller, coefficients, XML, visual meshes nor upstream source files are included here. The gallery checks each author resource’s length and SHA-256 before use. It tries the pinned raw GitHub URL, a commit-pinned CDN and, for web assets, the author site with the same checks. If none match, execution stops. The shared [MuJoCo](../../docs/lab/vendor/mj316/LICENSE) binary is byte-identical to the author’s 3.16.0 WASM build. Rendering uses the existing [Three.js](../../docs/lab/vendor/three-LICENSE.txt) installation.
