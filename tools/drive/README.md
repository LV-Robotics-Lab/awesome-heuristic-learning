# A 996-byte driver on CarRacing-v3

[Live experiment](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?track=2#drive) · [Source and licenses](../../docs/lab/drive/NOTICE.md) · [Per-track results](results.csv) · [Test profile and operation counts](summary.json)

## What the car sees

Choose **Split lanes** on development track 2. On decision 290, scan row 26, the selected road is centered at x = 62. Averaging all asphalt-colored samples on that row would aim at x ≈ 36.6, in the gap. The cyan path drives the controller. Orange marks a diagnostic mean when separate strips put it more than two pixels outside the chosen strip. This comparison illustrates the motivation in the [author’s development history](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/hl_iterations.json). It does not run or score an earlier policy.

The shortcut restarts the simulation and stops as soon as nine such disagreements occur by row 26 in a single upward scan. A track without that event runs to the end. **Brake** finds the first positive brake decision. **Explain → Find lost road** starts held-out track 1052 and suspends the first search turn. It loses the path for 118 of 1,000 decisions, returning 512.676056. **+1 frame** finishes the current control cycle, or advances one whole cycle when already at its end. **Step line** resumes one measured operation. **Calls** retains repeated row and wheel visits.

The first decision is `t = 0`, displayed as cycle 1. During warm-up the inset previews the current camera. From `t = 32` onward it retains the actual input to the current decision while the chassis and wheels advance. The controls identify the command being formed or the most recent applied command by its own index. Speed is measured by the environment. Estimate comes from the controller’s four-number memory. Both use simulator distance units per second.

## Reproduction boundary

- The [original rule](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/policies/carracing.py) consists of **996 bytes of Python**. The browser runs [an independent JavaScript implementation](../../docs/lab/drive/program.js) of its equations. The byte count excludes the environment, viewer and port. The optional GitHub reader checks SHA-256 before displaying Python as text. It never evaluates the response.
- Each seed starts NumPy-compatible PCG64 draws. The browser constructs the [track](../../docs/lab/drive/track.js), including rejected layouts, static road sensors and painted borders. [The vehicle](../../docs/lab/drive/car.js) uses a Box2D hull, four wheel bodies with motorized revolute joints, tire slip, road-dependent friction, brake torque and the original 50 Hz integrator. [The bridge](bridge.cc) calls Box2D with 180 velocity and 60 position iterations. Its contact callbacks update tile membership. Reset includes Gymnasium’s initial null step.
- [The native evaluator](native.py) runs the hash-checked original policy on Gymnasium’s 96 × 96 × 3 RGB arrays. It masks rows 84 onward and passes float32 controls as in the [release harness](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/evaluate.py#L144-L172). The driver reads exactly `obs[65:10:-3, ::2, 1]` after warm-up. That region excludes the HUD. The browser [camera](camera.cc) projects live geometry into the original 1000 × 800 coordinate system and computes only the 19 × 48 green components in that region. It covers edge antialiasing, road color changes on contact, camera zoom, vertical flip and integer area resampling. No full RGB renderer is claimed.
- The large [overhead illustration](../../docs/lab/drive/arena.js) follows the simulated car. Decorative objects, timing stripe, route, measured speed and geometric overlays never enter the policy. The smaller view colors the sampled data and can hide annotations via **Trace**. The policy receives those samples, time and its four retained numbers. No track, frame, action or body-state sequence is stored in the application.
- Each newly visited tile earns `1000 / tile_count`. Each action costs 0.1. The episode stops at full coverage, Gymnasium’s start-tile lap condition, an exit from the field or 1,000 actions. A request of 0.9 becomes 0.899999976 after the evaluator’s float32 cast. The wheel-lock branch therefore has zero visits here. The search branch ran 456 times on tracks 1039, 1052 and 1073.
- The [engine](../../docs/lab/drive/engine.js) maps each suspended operation to the statement directly before its yield. Call paths come from the live generator stack and helper invocations. Pausing on an earlier visit in the log inspects its recorded value while the scene remains at the current execution point.

## Measurements

Each browser rollout starts from a seed alone. Only after it finishes does the separate Node verifier open the Python reference for that seed. It compares SHA-256 digests of the complete binary packets, then checks lengths, scores and both stopping flags. A matching digest covers every value, including signed zeros. The initial physics reading is included. Camera checks include warm-up frames even though the controller ignores them.

| Seeds | Tracks | Actions | Native mean | Chrome mean | Sample SE | Return ≥ 900 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Development 0–15 | 16 | 14,296 | 904.750714 | 904.750714 | 4.765857 | 9 |
| Held out 1000–1099 | 100 | 91,330 | 895.778119 | 895.778119 | 5.239578 | 53 |

All **100 held-out** results matched the [published step counts and returns](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/carracing100.csv) to the CSV precision of six decimals. The author’s history gives **908.75** on development seeds 0–15. Both fresh runs measured **904.750714** there. The release contains no per-seed development table to explain the difference. The [reported neural baseline](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/summary.json) received full frames with the HUD and averaged 834.487060 on held-out tracks. This verification covers the heuristic only.

Across all 116 tracks the two implementations matched on 96,330,912 sampled green values, 5,075,616 float32 physics readings, 105,626 three-component float32 actions, 422,504 float64 policy-memory entries, 422,504 wheel-spin readings and 105,626 step rewards. The 48 physics fields cover hull position, orientation, linear and angular velocity, the corresponding values for each wheel, joint angle, local-axis projection, road contact count, visited tiles and the new-lap bit. The checks do not compare unrelated pixels or hidden solver storage. The gallery runner emitted 18,222,858 operations in these runs.

## Repeat the checks

Use a separate checkout of [ziangit’s pinned revision](https://github.com/ziangit/beating-driving-nns-with-1kb/tree/10c87b66fed2b8c02708f4b889f26abbb7154330). No media or pretrained model is needed. The native script executes the local controller after checking its digest. Keep transient binary references outside the served directory. The tested profile was macOS ARM64, CPython 3.12.15, NumPy 2.6.0, Gymnasium 1.4.0, the stock Box2D 2.3.10 wheel and pygame-ce 2.5.7 with NEON smoothscale. Chrome 159.0.8154.113 ran the browser side. Changes in wheel arithmetic or resampling backend can change a closed-loop trajectory. Install Playwright for Node and make Chrome available.

```sh
# From the gallery root, with the upstream checkout and a working directory.
export UPSTREAM=/path/to/beating-driving-nns-with-1kb
export WORK="$(mktemp -d)"
python3.12 -m venv "$WORK/venv"
"$WORK/venv/bin/python" -m pip install \
  'numpy==2.6.0' 'gymnasium==1.4.0' 'Box2D==2.3.10' 'pygame-ce==2.5.7'
nice -n12 "$WORK/venv/bin/python" tools/drive/native.py "$UPSTREAM" "$WORK/native" \
  --seeds $(seq 0 15) $(seq 1000 1099)

# Serve docs from a second terminal.
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs

# In the first terminal. OUT writes newly measured summaries only.
export HP_BROWSER=chrome SITE=http://127.0.0.1:8080/
OUT="$WORK/check" nice -n12 node tools/drive/compare.mjs "$WORK/native"
nice -n12 node tools/drive/ui.mjs "$WORK/native" "$UPSTREAM"
```

For a quick test, use `--seeds 2 1001 1052` and pass the same numbers after the reference directory to `compare.mjs`. The UI test uses these three seeds. It validates the wheel drawing transforms, projected midpoint, 912 painted green bins, current source, repeated calls, pause and playback, recovery, terminal states and 112 layout checks spanning 14 widths and two languages. It also simulates a changed GitHub response and checks that the reference viewer discards it. Set `REMOTE_SOURCE=1` to test live retrieval of the three verified text files.

### Rebuild the WebAssembly modules

Use WASI SDK 35, Python 3.12 and a local pybox2d checkout containing `ed9d7b04f7099a15984c727dbce46c13abd64409`. [build.py](build.py) reuses the gallery’s [ARM64 profile builder](../koriwalker/build.py) and its verified 125,243-byte trigonometric correction table. The table is a function of floating-point angle inputs and contains no simulator traces. This profile also requests fused rounding on the corresponding float32 products. A fresh build matched the distributed binaries byte for byte.

```sh
export WASI_SDK_PATH=/path/to/wasi-sdk-35
nice -n12 python3.12 tools/drive/build.py /path/to/pybox2d --out "$WORK/wasm"
cmp "$WORK/wasm/road.wasm" docs/lab/drive/road.wasm
cmp "$WORK/wasm/camera.wasm" docs/lab/drive/camera.wasm
```

## 中文说明

原项目的 Python 驾驶策略长 **996 字节**。本页独立实现其数学规则，使用原版 Box2D 物理模型、每秒 50 次控制和实时道路投影。大图是独立绘制的俯视示意，车辆位置和四个轮子的运动来自仿真。控制器看不到地图、真实车速或 HUD。相机只计算策略使用的 19 行、每行 48 个绿色分量。前 32 次决策按时间起步，此时小窗显示相机预览。之后小窗保留产生本次动作的输入，车身可在同一轮稍后前进 20 毫秒。

在开发赛道 2 点击“双路面”。第 290 次决策从零开始计数，对应第 291 轮。扫描到 y = 26 时，连通路面中点为 x = 62，而整行均值约为 36.6，落在两段路之间。橙色均值仅用于解释早期方法的局限。点“刹车”可检查首次制动。讲解中“查看丢失路面”会从头运行留出赛道 1052，停在第一次进入寻路分支的位置。该局有 118 帧未找到路面，最终回报为 512.676056。

浏览器和原版 Python 独立运行了 16 条开发赛道与 100 条留出赛道，共 105,626 步。96,330,912 个绿色采样值、每帧 48 项物理读数、三维动作、四个记忆量、四轮转速和逐步奖励均逐位一致。留出集每局的步数和回报与作者 CSV 全部吻合，平均 895.778119，53 局达到 900。两个实现实测的开发集均值均为 904.750714，作者迭代记录列为 908.75。原项目未附逐局开发数据，差异原因未确定。神经网络基线只引用作者记录，本次没有重跑。

原生核对栈、独立浏览器复测、界面测试与重建命令见上文。浮点实现或图像缩放后端不同可能改变闭环轨迹。页面未打包上游 Python 文件、神经网络、原始表格或录像。主动选择 GitHub 项时才会请求原文，核对 SHA-256 后仅作阅读。
