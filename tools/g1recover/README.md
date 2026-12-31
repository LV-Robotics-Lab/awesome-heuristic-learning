# Zero-NN G1 · getting up and walking

The browser runs a scalar JavaScript port of [ottoctrl’s NumPy controllers](https://github.com/ottoctrl/zero-nn-humanoid/tree/86726ac1c7bb0800e167e36335677295d4e6c6f1/g1_hl) in MuJoCo 4.2.0 WebAssembly. The [29-DoF Unitree model](https://github.com/unitreerobotics/unitree_mujoco/tree/1eb6642e3f3fdfb7fb13a9794fd6a2dd93ea0e7d/unitree_robots/g1) supplies all 36 meshes for rendering and the original contact geometry. These are **simulation results**. The tests cannot establish autonomous recovery or walking on a physical robot.

## Try the five modes

Append a query and fragment to the gallery URL. Pick a G1 skill to change mode. The camera follows the pelvis. Drag to orbit or use the home button to restore framing. The eight dots and floor marks come from ground contacts at the displayed pose. The support weights in the program come from a gait clock and feedback.

| URL suffix | Controller | Simulation and test |
| --- | --- | --- |
| `#zero-nn-g1` | Lv.2 supine | Simulate a damped drop for 350 steps before reset. Roll, rise and walk for 11.5 s. At 11 s require gait stage 5, pelvis z > 0.65 m and horizontal distance from origin > 4 m. |
| `?mode=prone#zero-nn-g1` | Lv.2 prone | Start from the published joint configuration. Rise and walk for 9.5 s. At 6 s require stage 5, z > 0.60 m and distance > 2.5 m. |
| `?mode=walk#zero-nn-g1` | Lv.1 standalone | Walk for 10 s. At 4 s require forward position x > 5 m and z > 0.55 m. |
| `?mode=push&dv=1.2&trial=17#zero-nn-g1` | Lv.3 graceful | Target 1.15 m/s forward for 8 s. Each of 64 trials receives two horizontal base velocity increments. Select 0.4, 0.6, 0.8, 1 or 1.2 m/s. |
| `?mode=omni&trial=32#zero-nn-g1` | Lv.3 graceful | Follow seven commands for 15.2 s, including turns, lateral steps, a stop and reversing. Select any of 32 trial starts. |

**Start walking** stops midway through the 100 ms torque handover. Use **Step line** to advance through the live calculation. **Calls** shows the ordered visits in this controller update. **Explain** describes the inputs and units. **Original** opens the pinned Python, parameter files, tests and robot XML. The highlighted statements condense the running JavaScript port. The browser reads no saved rollouts.

The [integration tests](https://github.com/ottoctrl/zero-nn-humanoid/blob/86726ac1c7bb0800e167e36335677295d4e6c6f1/tests/test_controllers.py#L85-L140) run for less time than the [README examples](https://github.com/ottoctrl/zero-nn-humanoid/tree/86726ac1c7bb0800e167e36335677295d4e6c6f1#readme). The site records each test at its specified time and continues the example. During recovery the torso’s measured orientation decides whether to roll first. The controller updates every 2 ms while rolling, then every 4 ms with a held torque between updates. MuJoCo always steps by 2 ms. We retained the standalone ankle gain of 86.0829 and the post-recovery walking gain of 86.082904.

The [Lv.3 evaluator](https://github.com/ottoctrl/zero-nn-humanoid/blob/86726ac1c7bb0800e167e36335677295d4e6c6f1/g1_hl/eval_lv3.py#L138-L231) checks survival after every pair of physics steps. Pelvis z must stay above 0.42 m and absolute roll and pitch below 0.78 rad. A failure persists. The graceful policy estimates height from joint angles and body orientation. World xyz enters the evaluator only. The visible trial number is the one-based row in the original batch. NumPy PCG64 seed 7777 generates the omni starts and 4200 + round(100 × dv) generates the push starts. The first push at 2.5 s follows angle (trial − 1) × 360° / 64. The second at 5 s adds 135°. This evaluator changes qvel directly. The arrow indicates the increment, without a simulated external impactor.

## What matched

We ran all 355 configurations independently with the pinned Python and with the browser code in both Node and Chrome. Every pass/fail decision and first failure index agreed. All three runtimes passed all 355. The seven original unit and integration tests also passed on the local Python installation.

| Measurement | Upstream report | Pinned Python here | Chrome here |
| --- | ---: | ---: | ---: |
| Standalone and recovery integration tests | 3 tests | 3/3 | 3/3 |
| Seven-command survival | 32/32 | 32/32 | 32/32 |
| Forward / lateral RMSE in m/s | 0.385 / 0.295 | 0.436 / 0.284 | 0.436 / 0.284 |
| Two pushes, each of 0.4, 0.6, 0.8 or 1.0 m/s | 64/64 each | 64/64 each | 64/64 each |
| Two pushes, each of 1.2 m/s | 48/64 | 64/64 | 64/64 |

The strongest push and velocity errors differ from the [historical summary](https://github.com/ottoctrl/zero-nn-humanoid/blob/86726ac1c7bb0800e167e36335677295d4e6c6f1/g1_hl/params/lv3_graceful_summary.json#L87-L98). Repeating the strongest push with the original batch evaluator gave 64/64 here. The cause of the difference is unresolved. The README describes 63 graceful parameters. The [saved vector](https://github.com/ottoctrl/zero-nn-humanoid/blob/86726ac1c7bb0800e167e36335677295d4e6c6f1/g1_hl/params/best_lv3_graceful.json) and controller specification both contain 62 values. This test covers the specified flat-ground modes. The other Lv.3 controller, obstacle courses and separate Lv.1 robustness sweeps are outside its scope.

[Chrome results](chrome.csv) and [Node results](node.csv) include the native and ported final positions by trial. Across 355 trials the largest absolute difference in any final pelvis position component was 0.03136 m in Chrome and 0.00778 m or less in Node. The largest Chrome final velocity component discrepancy was 0.02524 m/s or less. Independent numerical trajectories can drift after contact even when the verdict agrees.

For the first three modes we compared all applied torques, qpos and qvel after each of 15,500 simulation steps. Entries below are maximum absolute Chrome differences per component. Position and velocity arrays combine world coordinates, quaternions, joint angles and their respective rates.

| Mode | Control updates | Torque (N·m) | qpos | qvel |
| --- | ---: | ---: | ---: | ---: |
| Supine | 3,600 | 0.002166 | 2.822 × 10⁻⁵ | 8.323 × 10⁻⁴ |
| Prone | 2,375 | 1.478 × 10⁻¹¹ | 8.438 × 10⁻¹⁴ | 2.599 × 10⁻¹² |
| Standalone | 2,500 | 1.592 × 10⁻¹¹ | 2.745 × 10⁻¹⁴ | 1.575 × 10⁻¹² |

We separately fed identical Python observations and controller memory to the JavaScript policy in Node for all three main examples, omni trial 1 and push trials 1, 17 and 38 at each magnitude. Over 42,275 decisions the largest discrepancy across 29 torque outputs was 9.95 × 10⁻¹⁴ N·m or less. All sampled randomized starts matched exactly. The largest change in the nine memory values relative to the Python update was 4.45 × 10⁻¹⁶ or less.

## Reproduce

The recorded run used macOS arm64, Python 3.13.18, NumPy 2.6.0, MuJoCo 4.2.0, Node 26.15.0 and Chrome 159.0.8154.113. Supply the two pinned checkouts and a scratch directory outside the web root. Install Playwright in the Node environment and make the Chrome channel available. Start the repository’s static server in another shell. The example uses port 4305.

```sh
node tools/preview.mjs 4305
```

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export ZERO=/path/to/zero-nn-humanoid
export UNITREE_MUJOCO_DIR=/path/to/unitree_mujoco
export OUT=/path/to/local/numbers
python -m pip install numpy==2.6.0 mujoco==4.2.0
PYTHONPATH="$ZERO" python -m unittest discover -s "$ZERO/tests" -v
python tools/g1recover/prepare.py "$ZERO" "$UNITREE_MUJOCO_DIR"
python tools/g1recover/native.py "$ZERO" "$UNITREE_MUJOCO_DIR" "$OUT" --sweep
node tools/g1recover/check.mjs "$OUT" --all --csv "$OUT/node.csv"
node tools/g1recover/check.mjs "$OUT" --all --site http://127.0.0.1:4305/ --csv "$OUT/chrome.csv"
node tools/g1recover/ui.mjs http://127.0.0.1:4305/
```

* [prepare.py](prepare.py) verifies [the source hashes](pins.json). Add `--write` to regenerate the web payload. Compression preserves the source triangle coordinates, ordering, winding and duplicates. MuJoCo ignores STL facet normals and attributes. Recompiling the reconstructed triangles in Python matched all 499 checked numeric arrays byte for byte. Different C++ libraries enumerate the same convex faces in different orders. The browser checks each face by its vertex list, restores the native traversal order, retains the computed normals and verifies a digest of all five derived arrays. No contact threshold or body parameter is changed.
* [native.py](native.py) observes the original main functions and batch evaluator, using one simulation worker. It records incoming observations and outgoing controls in the scratch directory. The comparator uses recorded states only in the separate matched-input test.
* [check.mjs](check.mjs) starts independent simulations from the trial options. Omit `--all` for the three primary modes or substitute `--smoke` for nine cases. Additional regression checks flag final position and velocity component drift of 0.05 m or 0.05 m/s, and main-episode torque, qpos and qvel errors of 0.01, 0.0001 and 0.005 respectively. These diagnostics never change the upstream verdict.
* [ui.mjs](ui.mjs) checks every yielded operation in five representative episodes in Chrome. It compares worker poses, contacts, visible values, selected lines, calls and reset states against an independent live runner. It also checks both languages, narrow screens and source selection.

The [controller license](../../docs/lab/g1recover/LICENSE.txt) is MIT, copyright 2026 ottoctrl. The [Unitree model license](../../docs/lab/g1recover/UNITREE-LICENSE.txt) is BSD 3-Clause, copyright 2016–2024 HangZhou YuShu TECHNOLOGY CO., LTD. The site shares its existing MuJoCo 4.2.0 and Three.js builds.

## 中文核对说明

本页在浏览器里运行原版 NumPy 控制器的 JavaScript 移植和 MuJoCo 4.2.0 物理仿真。仰卧先模拟带阻尼的落地，再根据胸口朝向选择是否翻身。俯卧从公开参数里的姿态起步。「起步交接」停在站立和行走两组力矩的 100 毫秒交接期。点「逐行」可查看实际执行的控制分支，点「原始代码」可切换 Python、参数、测试及机器人 XML。

Chrome、Node 和本机 Python 在三项行走与起身测试、32 局全向和 320 局双次扰动上判定一致，355 局均通过。Chrome 末态骨盆坐标各分量的最大绝对偏差约 3.14 厘米。每次 1.20 米/秒的扰动，作者历史汇总为 48/64，本机直接运行公开评测器为 64/64。全向速度均方根误差也有差异，原因尚未确定。页面保留两组结果。试验只覆盖上述仿真任务，不能据此推断人形机器人在真机上能独立站起或行走。
