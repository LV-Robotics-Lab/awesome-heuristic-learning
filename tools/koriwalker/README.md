# Where should the walker put its foot?

[Try the tuned gait](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&policy=feedback&start=1009515986#classic) · [Fix the landing target](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&policy=nofoot&start=1009515986#classic) · [Gymnasium’s heuristic](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&policy=gym&start=141573682#classic) · [All 240 runs](results.csv) · [中文](#双足行走)

In **Classic control → BipedalWalker**, keep a terrain fixed and change the second menu. **Next phase** stops at the assignment that changes the controller’s state. Three independent tests let the foot swing, land and trigger push-off within a single decision. The body stays still while the Python call is suspended. The four motor bars switch from the applied command to the pending one before `env.step(a)` moves the body.

Two terrains show why the distinction matters.

- On [1009515986](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&policy=feedback&start=1009515986#classic), Kori’s tuned gait falls at step 1,185. The fixed landing target finishes in 1,437 steps.
- On [22565350](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&policy=nofoot&start=22565350#classic), the fixed target falls at step 769. The tuned gait finishes in 1,478 steps. We added the fixed-target run on this second panel.

## Finish counts

A finish requires the hull to pass x = 190 × 14/30 m. A hull collision, a retreat past x = 0 or the 1,600-step time limit stops a run. On terrain 141573682, Gymnasium’s own rule scores 306.88 at timeout and still misses the finish.

| Rule | Holdout | Replication | All finishes | Mean return | Decisions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Kori · Adapt | 37/40 | 40/40 | 77/80 | 308.09 | 116,776 |
| Kori · Fixed | 38/40 | 34/40 | 72/80 | 288.29 | 111,724 |
| Gymnasium | 3/40 | 3/40 | 6/80 | 91.97 | 68,574 |

The [study guide](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/locomotion/USAGE.md) describes `feedback`, `nofoot` and `gym`. The [holdout CSV](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/locomotion/holdout_box.csv) contains all three. The [replication CSV](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/locomotion/replication_box.csv) includes `feedback`, `gym` and a braking experiment.

Native Gymnasium reproduced the return, length, distance, fall flag, finish flag and effort of all **200 comparable rows**. In [results.csv](results.csv), `published` identifies those rows. `additional` identifies the 40 fixed-target runs on replication terrain. Chrome then matched the native runs exactly across **297,074 decisions**. The browser independently ran both the resumable Python and an untouched copy during verification. They agreed on every action and every stored phase, leg and knee target. All reachable display rows ran. The six optional braking statements stayed inactive.

**Archive only.** The authors report 30/40 finishes for `catch`. Their [released program](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/locomotion/biped_policy.py#L90-L96) tests for six extra coefficients but supplies only the first 20. The neural [SB3 TQC comparison](https://huggingface.co/sb3/tqc-BipedalWalker-v3) reached 80/80 in the authors’ [holdout](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/locomotion/holdout_box_tqc.csv) and [replication](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/locomotion/replication_box_tqc.csv) records. These are separate published measurements. Neither configuration runs here.

## What runs

[Step](../../docs/lab/koriwalker/policy.py.txt) is the original 20-coefficient Python program. The [Gymnasium class](../../docs/lab/koriwalker/gym.py.txt) comes directly from [Gymnasium 1.4.0](https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/box2d/bipedal_walker.py#L783-L851). The guide describes `nofoot` as removing two placement corrections. Our interpretation sets `p[16]` and `p[17]` to zero, matching all 40 published ablations. No calibration uses the archived actions or outcomes.

At 50 Hz each program receives 24 float32 measurements. Both use only the first 14, including tilt, angular and linear speeds, joint angles and rates, and the two foot contacts at indices 8 and 13. The final 10 lidar fractions are computed and tested. The landing target is `plant + foot × (u − fast) + heel × h`. In the fixed variant it is `plant`. Foot contact still changes phase.

The motor order is hip 0, knee 0, hip 1, knee 1. Each command sets direction and the maximum torque magnitude, capped at 80 N·m. Box2D advances 20 ms with 180 velocity and 60 position iterations. The score adds changes in `130 x / 30 − 5 |tilt|`, subtracts motor effort and uses −100 on the falling step. The summarized effort uses the source action dtype. Travel starts at the position after the reset integration.

The [bridge](../../docs/lab/koriwalker/bridge.py) inserts suspensions at assignments, evaluated conditions and return expressions in the two methods, retaining source line numbers. Call events use Python’s monitoring API, active generator frames and the genuine JS/Box2D invocations. The step display folds multiline expressions. **Original** provides the full constants and code. The fixed variant appends its three-line setup.

The page receives two PCG64 integers per seed and generates the terrain, discarded cloud samples and initial force in the same order as Gymnasium. Each seed gets a fresh world. The earlier [Classic comparison](../lbg/box2d/README.md) has a different seed protocol and its own solver profile. The website loads no saved robot states, actions or episode results.

## Matching the stock wheel

[build.py](build.py) compiles the shared [world bridge](../lbg/box2d/world.cc) against [pybox2d at ed9d7b0](https://github.com/pybox2d/pybox2d/tree/ed9d7b04f7099a15984c727dbce46c13abd64409). Only these three menu options load the separate 279,133-byte kernel. Contact trajectories are sensitive to single-rounding differences.

- Compiler IR requests a single rounding for eligible fused multiply-add expressions.
- [sample.c](sample.c) compares the public ARM64 `__sincosf` function with the double-precision evaluation rounded to float. It samples every positive binary32 argument from 2⁻¹³ up to, but excluding, 32 radians. It has no link to Box2D, a seed or a controller. The 92,020 one-ULP corrections fit in 125,243 bytes including the header. [rotation.cc](rotation.cc) applies them by magnitude and component. Outside the interval it uses the double-precision result rounded to float.
- The classic environment applies NumPy 2 scalar rounding only for the tuned and fixed rules with float32 commands. The Gymnasium rule uses a float64 output array.

The tested native stack was CPython 3.12.15, NumPy 2.6.0, Gymnasium 1.4.0, pygame-ce 2.5.7 and the stock `Box2D-2.3.10` wheel for `cp312-cp312-macosx_11_0_arm64`. The native extension SHA-256 was `df1e64856665a4eda940a0f418d5ce53b427169443c910ccd814691b24322cd2`. Chrome 159.0.8154.113 used Python 3.14.2 and NumPy 2.4.6 via Pyodide. These matches cover the listed panels and builds. Other native wheels may diverge.

## Recompute

Use the gallery root, Chrome, Node with Playwright and two read-only checkouts. Point `KORI` at the [experiment release](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72) and `BOX` at a pybox2d checkout containing the revision above. With the supplied kernel only `KORI` is needed.

~~~sh
work=$(mktemp -d)
python3.12 -m venv "$work/venv"
. "$work/venv/bin/activate"
python -m pip install numpy==2.6.0 gymnasium==1.4.0 pygame-ce==2.5.7 Box2D==2.3.10
python -B tools/koriwalker/native.py "$KORI" "$work/native"
export SITE=http://127.0.0.1:4348/
python -m http.server 4348 --bind 127.0.0.1 --directory docs >"$work/server.log" 2>&1 &
pid=$!
trap 'kill "$pid"' EXIT
WALKER_BINARY=1 node tools/koriwalker/browser.mjs "$work/chrome"
python -B tools/koriwalker/compare.py "$work/native" "$work/chrome"
node tools/koriwalker/ui.mjs "$work/native" "$work/screens"
~~~

`native.py` verifies the pinned policy, data, Gymnasium source and licenses. `--write` regenerates only the source copies, licenses and reset streams. Each comparison trace contains 32 little-endian float64 fields per row. They hold the 24 observations, four actions, immediate reward, hull x, return and cumulative effort. Row zero holds the reset observations and x, with zeros elsewhere. The browser reports a SHA-256 digest over this complete byte sequence. `WALKER_BINARY=1` also writes the bytes to the temporary test directory for a direct comparison. The user interface test observes the actual canvas transforms, displayed motor commands, branch order and paused/live frame alignment in English and Chinese at widths 320, 390, 834 and 1440.

To rebuild the separate kernel, set `WASI_SDK_PATH` to [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35). The first command extracts only the verified numeric profile from the distributed kernel. The second samples it independently on Apple Silicon.

~~~sh
python -B tools/koriwalker/build.py "$BOX" --output "$work/world.wasm"
python -B tools/koriwalker/build.py "$BOX" --sample --output "$work/sampled.wasm"
cmp "$work/world.wasm" "$work/sampled.wasm"
cmp "$work/world.wasm" docs/lab/koriwalker/world.wasm
~~~

Both builds here produced SHA-256 `ea232080573c446299e7fdf2ab9d7db19eea3288abea66804698e0c1945540ea`. See [attribution and licenses](../../docs/lab/koriwalker/NOTICE.md).

## 双足行走

在[经典控制 → BipedalWalker](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&env=walker&policy=feedback&start=1009515986#classic) 中固定地形，切换第二个菜单。**下一阶段**会停在真正改变步态的赋值语句。三个独立的条件判断可以在同一次决策里连续触发。待执行的电机指令先显示在右上角，执行 `env.step(a)` 后身体才会运动。

原程序每秒读取 50 次观测，用前 14 个数控制髋和膝，包括两脚触地信号。修正版按前进速度和躯干倾角调整落脚目标。固定版保留触地反馈，把 `foot` 和 `heel` 两项系数置零。这是对作者消融说明的解释，复跑结果与已公开的 40 次消融一致。原文可查看 20 个系数的完整精度。

在 80 个共同地形上，修正版走完全程 77 次，固定版 72 次，环境自带策略 6 次。达到 1,600 步时仍未越线就算超时。种子 1009515986 上修正版在第 1,185 步摔倒，固定版在第 1,437 步越线。种子 22565350 上固定版在第 769 步摔倒，修正版在第 1,478 步越线。

[逐局结果](results.csv)中，`published` 表示作者公开的 200 条可核对记录，得分、步数、位移、摔倒、到达和消耗均与原生复跑一致。`additional` 是我们在复核集补跑的 40 次固定落脚试验。Chrome 与原生版本全部 297,074 步的观测、动作、奖励、位置和累计量逐项一致。每局从独立的 Box2D 世界开始，网页只加载随机数发生器的初始化参数。单独编译的内核对齐了 Apple Silicon 原生安装包的浮点运算，其他平台的原生结果可能不同。

作者还记录了额外制动 `catch` 的 30/40 和神经网络 TQC 的 80/80。前者缺少六个制动参数，后者使用独立的外部模型。两者均只引用原始结果。
