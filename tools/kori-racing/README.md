# Adaptive racing

[Open a paired track](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?raceSeed=957407521&raceMode=4#kori-racing) · [Policy and harness](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/extensions/racing) · [Published scores](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/racing/scores.csv) · [Per-run checks](verified.json)

On track `957407521`, V0 runs out of time after 1,000 decisions. V4 finishes in 843. Select **First turn** to pause at the first steering magnitude of at least 0.16 from decision 45 onward. Toggle **Slow trace** to advance one operation at a time. The readout fills in as the policy computes each quantity. The scan strip shows the red and green input channels with blue set to zero. The camera sees the car before it moves. The chassis advances at the physics step.

Both versions steer toward the midpoint of the road band nearest the center of row 54. V0 targets a fixed speed of 54 in dashboard units. V4 looks up four central columns for the first road edge, sets a higher target on long straights and changes the start-up rule. The controller only sees pixels. The map, exact hull pose, return and tile count are for the viewer.

The [other CarRacing driver](../drive/README.md) implements [ziangit’s 996-byte policy](https://github.com/ziangit/beating-driving-nns-with-1kb/tree/10c87b66fed2b8c02708f4b889f26abbb7154330). It uses a different pixel mask, controller state and evaluation seeds. The two projects share the Gymnasium CarRacing-v3 physics implementation.

## Reproduction

The browser runs the [JavaScript port](../../docs/lab/kori-racing/driver.js) and advances Box2D at 50 Hz. The original Python is available in the **Original** tab. The browser generates the track and sensor samples locally. The on-screen track and car are an independent drawing of that state.

| Published split | Completed laps | Decisions | Mean return |
| --- | ---: | ---: | ---: |
| V0 paired | 17/24 | 22,943 | 893.268750 |
| V4 paired | 24/24 | 18,644 | 922.316667 |
| V4 extra | 75/76 | 60,746 | 920.035000 |
| V4 combined | 99/100 | 79,390 | 920.582600 |

Compare V0 and V4 on the same 24 tracks. Only V4 has 76 additional published cases. The gallery includes its unfinished run on [track 373961389](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?raceSeed=373961389&raceMode=4#kori-racing).

All 124 native episodes and browser episodes match the published lap flags, step counts and returns rounded to hundredths. The native and browser packet digests match across 102,333 decisions. Each digest covers the ordered concatenation of these 758-byte packets.

| Offset | Data in time order |
| ---: | --- |
| 0 | 192 red and green bytes from row 54 across all 96 columns |
| 192 | 488 red and green bytes from rows 64 through 4 in descending order, columns 46 through 49 |
| 680 | 30 red bytes from rows 85 through 94, columns 12 through 14 |
| 710 | Steering, gas and brake as three little-endian float64 values |
| 734 | Post-step hull position x and y, yaw, velocity x and y and yaw rate as six little-endian float32 values |

This test covers the pixel channels read by the published policy. It makes no claim about unrelated pixels or other rendering backends. The reference run used macOS arm64, CPython 3.12.15, Gymnasium 1.4.0, NumPy 2.6.0, Box2D 2.3.10 and pygame-ce 2.5.7 with NEON smooth scaling. Different backends can round pixels differently. The verifier records the Chrome version in its output.

## Run the checks

Use a clean Python environment matching the versions above, Node with Playwright and installed Chrome. Run from the repository root. In another terminal serve the gallery with `python -m http.server 8000 --directory docs`. A fresh output directory forces a fresh native evaluation.

```sh
work=$(mktemp -d)
git clone --filter=blob:none --sparse https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$work/upstream"
git -C "$work/upstream" sparse-checkout set extensions/racing
git -C "$work/upstream" checkout 1eee18e784b768a96a762386da5f245502f4fa72
python tools/kori-racing/native.py "$work/upstream/extensions/racing" "$work/reference"
node tools/kori-racing/verify.cjs "$work/reference" http://127.0.0.1:8000/ > "$work/verified.json"
node tools/kori-racing/ui.cjs "$work/reference" http://127.0.0.1:8000/ "$work"
```

The UI check compares visible samples, steering and the hull pose with the native packets. It exercises forward and reverse stepping, the call list, both original files, track switching, completion, reset and eleven viewport widths in English and Chinese.

## Build and attribution

Use WASI SDK 35 with `wasm32-wasip1-clang++` on PATH or set `WASI_CXX` to its full path. Run `python tools/kori-racing/build.py` to rebuild `sensor.wasm`. It shares the pinned projection code from [camera.cc](../drive/camera.cc). The [shared road build](../drive/README.md) provides the Box2D world. See the [shared notices](../../docs/lab/drive/NOTICE.md) for Gymnasium, Box2D and the WASI runtime. The original driver and runner are distributed under the [upstream MIT license](../../docs/lab/kori-racing/LICENSE.txt).

## 中文说明

两版都从第 54 行的像素里找最近的路面中心。V0 目标车速固定为 54，V4 还向前扫描中间四列，按前方可通行的距离调速。点击「首个弯道」，再开启「慢速逐行」，可以看到车速、路面区间、方向和油门依次算出，随后车辆前进 20 毫秒。地图和车身位置仅供观察。

对比时使用相同的 24 条赛道，V0 跑完 17 条，V4 跑完 24 条。额外 76 条只有 V4 的原始记录，其中 1 条未完成。全部 124 次运行的采样像素、控制量和步进后车身状态均与原始 Python 环境逐次记录的摘要吻合。
