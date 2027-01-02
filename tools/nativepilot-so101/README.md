# NativePilot · SO-101 pick and place

[Inspect the crossing](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?npSeed=1&npCue=carry#nativepilot-so101) · [Inspect a miss](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?npSeed=25&npCue=end#nativepilot-so101) · [NativePilot](https://github.com/hu00yan/nativepilot/tree/bbeaa73ec39a6f04b05d315222262e5495fe7ced) · [Licenses](../../docs/lab/nativepilot-so101/NOTICE.md) · [All checks](checks.json)

## What to watch

A red cube has to cross a 35 mm divider. One jaw is fixed. The controller aims 19 mm behind the cube along the radial direction, descends, then reduces this offset to 15 mm as it closes. A jaw that closes almost completely is evidence of an empty grasp. The controller can return to the approach stage after a miss or an early drop.

Select **Lift**, **Carry** or **Lower** to reach the corresponding branch. A pale ring shows the gripper command during the solve. The green ring follows the evaluator’s randomized target, which can differ from the static marker in the original scene XML. Rotate or zoom the camera to inspect the grasp. Use **By line** for the calculations within a control period.

The [C++ policy](https://github.com/hu00yan/nativepilot/blob/bbeaa73ec39a6f04b05d315222262e5495fe7ced/policies/so101_policy.cpp) uses simulated cube coordinates with up to 1.5 mm noise per axis, the target, joint angles, gripper position, its position Jacobian, time and stage memory. It receives no camera pixels or contact forces. The stage logic sets a Cartesian goal, damped inverse kinematics sets five joint targets, and a separate command drives the jaw. The shared guard enforces joint and rate limits. A fresh action arrives every 20 MuJoCo steps of 1 ms each.

The [task evaluator](https://github.com/hu00yan/nativepilot/blob/bbeaa73ec39a6f04b05d315222262e5495fe7ced/src/sim/so101_mujoco_sim.cpp) uses true coordinates. The cube center must reach 75 mm at least once. Five consecutive checks must find the cube less than 22 mm from the XY target, below 28 mm and moving slower than 50 mm/s, with the gripper above 75 mm. The deadline is six simulated seconds.

## Browser and native results

| Run | Success on seeds 1–50 | Misses |
| --- | ---: | --- |
| Chrome, C++23 WebAssembly and MuJoCo 4.2.0 | 49/50 | 25 |
| Native Apple Clang, -O3 -ffp-contract=off | 49/50 | 25 |
| Native Apple Clang, -O3 | 48/50 | 25, 27 |

Seed 27 diverged numerically in the default native build. The reported cube position became physically implausible. Keep this case when comparing builds. Even when verdicts agree, the contact trajectories, peak heights and end positions can differ. These are simulation results for the pinned release and local toolchains.

The fixed condition disables randomization and sits outside the 50 trials. Across all 51 conditions we sent the browser’s 5,108 observation structs to the unmodified native policy compiled with floating-point contraction disabled. The next stage and stage counter matched on every call. The largest absolute difference across six requested angles was 2.39 × 10⁻⁷ rad, rounded up. This check isolates controller arithmetic from differences in the contact trajectory.

## Reproduce

The gallery runs the original C++ state machine, safety guard, seeded randomization and evaluator. [build.py](build.py) adds probes and a coroutine suspension after each control period. [bridge.cpp](bridge.cpp) replaces macOS dynamic loading with calls into the gallery’s MuJoCo 4.2.0 WebAssembly build. The JS bridge preserves the native loop’s cached transforms after integration. The call list groups instrumented operations, including the 20 physical steps, within the current tick. The layer supplies no recorded trajectories or outcomes. The display uses the original [SO-101 model](https://github.com/TheRobotStudio/SO-ARM100/tree/141aea7bcac2744d92998e30268c413202a56f96/Simulation/SO101) and the gallery’s shared STL bundle. [meshes.py](meshes.py) verifies each asset against its upstream Git blob ID.

The following uses macOS, Apple Clang, Python 3.12, WASI SDK 35, Node.js, Chrome and Playwright Core. Run from the gallery repository root with WASI_SDK set to the SDK directory. The original source omits the vector header on this toolchain, so native.sh passes -include vector. The reference binaries use the original evaluator with a reporting harness.

```sh
set -eu
work=$(mktemp -d)
export UP="$work/nativepilot"
git clone https://github.com/hu00yan/nativepilot.git "$UP"
git -C "$UP" checkout --detach bbeaa73ec39a6f04b05d315222262e5495fe7ced
python3.12 -m venv "$work/env"
"$work/env/bin/python" -m pip install mujoco==4.2.0
export MJ="$work/env/lib/python3.12/site-packages/mujoco"
python3 tools/nativepilot-so101/build.py
sh tools/nativepilot-so101/native.sh "$work/reference"
python3 -m http.server 4325 --directory docs --bind 127.0.0.1 >"$work/server.log" 2>&1 &
pid=$!
trap 'kill "$pid"' EXIT
node tools/nativepilot-so101/compare.mjs "$work/reference"
node tools/nativepilot-so101/ui.mjs
```

## 中文说明

机械臂要把红色方块越过 35 毫米高的隔板，放入绿圈。夹爪有一侧固定，策略先沿径向后撤 19 毫米再下探，夹紧时把偏移减至 15 毫米。若夹爪几乎完全闭合，可能抓空，控制器可以重新接近方块。输入来自加入噪声的方块坐标、目标、关节、夹爪位置、位置雅可比、时间与阶段记忆，未使用图像或力传感器。

浏览器每 20 毫秒运行一次原 C++ 控制逻辑，每次推进 20 个 MuJoCo 物理步。点击「搬运」可以查看如何根据方块的水平位置误差修正夹爪目标。浅色圈标出求解时的夹爪目标，绿圈标出当前种子的实际放置目标。

Chrome 和关闭浮点运算收缩的原生程序在 50 个随机开局中通过了相同的 49 个，第 25 个失败。Apple Clang 默认优化下第 27 个也失败，并出现数值发散。各版本的接触轨迹和最终误差有差异。另将固定工况与 50 个随机工况产生的共 5,108 组浏览器观测送回原生 C++ 策略，所有阶段和计数器一致，关节目标最大偏差低于 0.00000024 弧度。
