# Heuristic Mimic on Unitree R1

[Try dance 54](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#r1) · [Try dance 81](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?dance=81#r1) · [Controller](https://github.com/JiahuiLei/Heuristic-Mimic/tree/c419088d525d664a3a7426128deb498cd56528f8) · [Hardware report](https://jiahuilei.com/blog/heuristic-mimic/) · [Results](results.json) · [Attribution](../../docs/lab/r1/NOTICE.md)

The silver R1 balances under gravity. Blue shows the requested pose, aligned horizontally to the pelvis and offset 60 cm to the side as in the authors’ renderer. Hide it with **Target**. Orange rings appear where MuJoCo reports foot contact. The angle in the scene is the current average mismatch across 24 joints. The score under the scene averages absolute joint error over the 50 Hz measurement sequence.

**Inspect plan** restarts the simulation and pauses as the planner returns at 3 seconds. Expand **Calls**. The reference correction occurs only on some solves. Step forward to schedule the measured planning delay, then look for a subsequent call to `Tracking.use`. A slow computer takes longer to run the simulation without changing the configured delays.

## What runs

- Each selected motion comes from the authors’ published NPZ file at commit `c419088d525d664a3a7426128deb498cd56528f8`. The worker checks SHA-256 before parsing the arrays. The reference includes a two-second transition from the standing pose. The controller gets a 0.9 s window with updates at 50 Hz.
- MuJoCo 3.16.0 integrates at 500 Hz. Encoders, torque and IMU readings feed the estimator. The feedback controller runs at 250 Hz and the planner can accept a new job at 25 Hz. The scoring code sees global pose separately.
- The actual C++ planner, estimator, tracking law, limits and termination checks run in WebAssembly. `build.py` compiles the upstream units and extracts the control loop. `bridge.cc` replaces sockets, event descriptors and background threads with memory buffers and a single worker. It schedules results in virtual time with the authors’ seeded latency pairs. The display can suspend a C++ coroutine between operations. The browser driver ports the Python sensor packing, motor limits, interpolation and integration loop. The right panel summarizes operations in execution order. **Original** opens the unmodified published files.
- The two-iteration optimizer keeps the portable solver and disables parallel execution. The browser run excludes the robot driver. The authors report [12 completions in 26 physical attempts](https://github.com/JiahuiLei/Heuristic-Mimic/blob/c419088d525d664a3a7426128deb498cd56528f8/README.md#L62) and two failures out of two on dance 81. No hardware test was performed here.

The [v0.8 hardware clips](https://jiahuilei.com/blog/heuristic-mimic/) show motion 115 indoors and outdoors and motion 118 indoors. The authors did not report the total number of attempts for these clips. The 12/26 figure above applies to v0.3, the version you can run here.

## Four full runs

| Dance | Published duration | Chrome duration | Native duration | Published error | Chrome error | Native error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 48 | 12.30 s | 12.30 s | 12.30 s | 4.1° | 4.065° | 4.064° |
| 50 | 12.90 s | 12.90 s | 12.90 s | 3.2° | 3.224° | 3.217° |
| 54 | 12.92 s | 12.92 s | 12.90 s | 3.5° | 3.468° | 3.470° |
| 81 | 22.90 s | 22.90 s | 22.90 s | 3.6° | 3.644° | 3.623° |

Durations follow [simulate.py](https://github.com/JiahuiLei/Heuristic-Mimic/blob/c419088d525d664a3a7426128deb498cd56528f8/simulation/simulate.py) and count 50 Hz samples divided by 50. The live clock measures 2 ms integration steps. For example, Chrome stopped at 12.908 s with 646 samples on dance 54. The native run on Apple Silicon recorded 645 samples. The browser matches the four published one-decimal scores. Trajectories diverge slightly over time. For dance 81 the mean absolute difference across matching joint samples was 0.405° and the largest single difference was 14.05°. Individual builds can reach the settling threshold on different ticks.

Chrome completed 30,504 physics steps, 15,252 command updates and 1,523 plan submissions. All 253,817 operation stops were checked in the four complete runs. The test recomputes the scores from actual poses, verifies sensor and solve timing, checks the call path on planner and physics operations, and resets a paused C++ frame. The largest difference between corresponding reference components and the Python reference was 2.23 × 10⁻¹⁶ or less. The result file includes native and browser pose hashes and differences on shared frames.

## Rebuild and compare

Use a private work folder outside the site for the upstream checkout and measurements. The reference build needs a C++17 compiler, Python with the project’s simulation dependencies and Eigen 3.4.0. The web build also uses [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), C++20 coroutine support in the adapter, and the unpacked [MuJoCo npm package](https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-3.16.0.tgz). Use Chrome with WebAssembly SIMD, Web Crypto and DecompressionStream over HTTPS or localhost.

```sh
work=$(mktemp -d)
src="$work/Heuristic-Mimic"
git clone https://github.com/JiahuiLei/Heuristic-Mimic "$src"
git -C "$src" checkout --detach c419088d525d664a3a7426128deb498cd56528f8
python3 -m venv "$work/env"
py="$work/env/bin/python"
"$py" -m pip install -r "$src/simulation/requirements.txt"
curl -fsSL https://gitlab.com/libeigen/eigen/-/archive/3.4.0/eigen-3.4.0.tar.gz | tar xz -C "$work"
curl -fsSL https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-3.16.0.tgz | tar xz -C "$work"
eigen="$work/eigen-3.4.0"
"$py" tools/r1/build.py "$src" "$eigen" "$work/build"
"$py" tools/r1/native.py "$src" "$work/build/native/controller" "$work/traces"
"$py" tools/r1/build.py "$src" "$eigen" "$work/build" --wasi "$WASI_SDK_PATH"
"$py" tools/r1/assets.py "$src" "$work/package" "$eigen"
```

On macOS the reference uses pipes for Linux event notifications, serial OpenMP shims, and larger socket buffers for the first packet. The native process still runs the original simulation over datagram sockets. The reported Mac comparison used Python 3.13, NumPy 2.6.0 and MuJoCo 3.16.0.

With `node tools/preview.mjs 4292` running in another terminal and Playwright available, run `HP_BROWSER=chrome node tools/r1/check.mjs "$work/traces" http://127.0.0.1:4292/`. The script writes a summary to `$work/traces/results.json`. Keep the temporary arrays private.

## 如何阅读结果

银色机器人根据传感器反馈控制关节，蓝色模型是参考姿态。点「查看规划」会从头算到第 3 秒的一次规划求解，接着逐行检查什么时候收到新轨迹，什么时候真正改变关节指令。四段仿真都正常结束，误差按作者公布的小数位一致。原生程序和浏览器逐帧有偏差。81 号在仿真里完成，作者报告的两次真机尝试都失败。
