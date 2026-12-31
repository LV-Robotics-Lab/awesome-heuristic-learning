# Unitree G1 backflips

[Single](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?turns=1#g1flip) · [Double](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?turns=2#g1flip) · [Triple on a 3° incline](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?turns=3&ground=4&hold=1#g1flip) · [Original simulator and reports](https://github.com/ZHT1235456/heuristic-learning/tree/b5f1c7910501565e7e289109d8d97fbe2b853379)

## When does the turn count?

Watch the eight sole contacts. Each dot represents a small sphere under one foot. On the standard platform the single flip rotates 359.36° from the initial stance to the final stance. The pelvis turns only 281.706° in the air. The rest of the motion takes place during takeoff and landing.

The double and triple have a stricter target. Both the pelvis and torso have to finish their rotations in one flight, before either foot returns to the surface. In the uphill triple the pelvis clears 1080° just 1 ms before touchdown. The lowest point on the feet is then 0.539 mm above the ground. The last pose has a net turn of 1079.23° because the body tilts back slightly on landing.

| Preset | Air time | Pelvis in flight | Torso in flight |
|---|---:|---:|---:|
| Single, platform | 629 ms | 281.706° | 285.325° |
| Double, platform | 822 ms | 721.433° | 722.707° |
| Triple, uphill 3° | 822 ms | 1080.407° | 1083.105° |

The table uses the [original scoring fields](browser-metrics.csv). The gallery displays rounded values. The eight surfaces are calibrated simulation presets. These runs measure performance on those presets and give no estimate of success on unseen surfaces or hardware.

## What the controller does

Select **Landing plan** during a single flip. On the standard platform at 1.402 s, the controller copies the descending state and tries opening its legs at different times. Expand **Calls** to see the 319 trial steps. The displayed robot remains in the air while those predictions run. The selected opening starts 409 ms after takeoff.

In the double and triple, the ground parameters select calibrated motion tables. Joint feedback and body pitch affect motor commands. **First rotation** stops when the pelvis and torso have both turned through 360° since takeoff. The net angle in the lower bar can already be larger. The clock in the trace includes 240 ms before the controller's timing origin.

Each live step advances the 29-motor free-floating model by one millisecond. MuJoCo computes the motion. The mesh follows the orientations and positions of 30 moving bodies. The trace shows a short description of the running code. It pauses at instrumented statements and records nested calls. **Original** gives access to all 17 TypeScript modules, including the calibration tables. The author’s video is available separately.

## Reproduction checks

* [Reference solver](reference.json) · Node ran the pinned simulator and its evaluator on three jumps and eight surfaces, first for 3.6, 4.0 or 4.4 seconds and then for 9.5 seconds. All 48 passed. All 24 longer trajectories have the corresponding short run as their exact prefix. The test also checks stability after the shorter run ends.
* [Chrome against Chrome](parity.json) · The gallery and the original solver computed 324,048 samples with 279 single-precision values each. All 90,409,392 values and the motion metadata matched bit for bit. The comparison also checked 972,144 state readbacks at initialization, sensing, recording and after stepping. This tests the data sent to the viewer. It does not compare rendered pixels.
* [Chrome against Node](browser.json) · All 2,016 fields across the two published CSV files matched, including the pass decisions. [44 of 48 complete motions](browser.csv) had identical hashes. Four single flips differed in floating-point values, with a maximum torque difference of 1.20 × 10⁻⁷ N·m or less. The contact counts and phase sequences agreed. The 324,000 live steps and 19,952 private trial steps were counted separately.

### Running the checks locally

Use Git, Node 26.15, the Playwright package and Chrome. The saved results used macOS on arm64, Chrome 159.0.8154.113 and MuJoCo 4.2.0. Other engines may round differently. Run from this repository's root with an empty temporary directory for the upstream checkout.

```sh
upstream=$(mktemp -d)
git clone https://github.com/ZHT1235456/heuristic-learning.git "$upstream"
git -C "$upstream" checkout --detach b5f1c7910501565e7e289109d8d97fbe2b853379
node tools/g1flip/prepare.mjs "$upstream" --check
node tools/g1flip/reference.mjs "$upstream"
HP_BROWSER=chrome node tools/g1flip/check.mjs "$upstream"
HP_BROWSER=chrome node tools/g1flip/parity.mjs "$upstream"
```

The browser checks above serve the checkout on loopback. Add `--smoke` to either browser command to check just the standard platform at the three normal durations. Pass `--write` to the full reference or browser commands only when regenerating their reports.

The gallery loads the pinned modules, model XML and meshes from the upstream project. It verifies the SHA-256 of every file before running any of the code. [The preparation script](prepare.mjs) records the spans occupied by types, which the browser blanks before inserting the trace hooks. An unavailable or altered dependency prevents the demo from starting.

For a local preview, add `--mirror` to the preparation command. Start `node tools/preview.mjs 4176`, then run `HP_BROWSER=chrome node tools/g1flip/ui.mjs http://127.0.0.1:4176/` in another terminal. The test reads all 17 source files through the actual UI and checks both languages, stepping, the prediction, all three landings and the keyboard controls after switching back to walking.

## 中文说明

单周动作的转角包含蹬地和落地。标准平台上从站立到再次站稳共转过 359.36°，其中骨盆在空中只转了 281.706°。选择「展体预测」，可以停在 1.402 秒，查看控制器如何在仿真副本中试算伸腿时机。319 个预测步不会推进画面上的机器人。

双周和三周要求骨盆与躯干都在一次腾空内转满。选择 3° 上坡的三周动作，骨盆在着地前 1 毫秒才越过 1080°，此刻足底离地仅 0.539 毫米。落地缓冲后回转了一点，所以最终净转角小于 1080°。

三种动作、八种标定地面、常规和延长两种时长，共 48 次仿真都通过了作者的判据。同一浏览器内，逐步运行版与原求解器的输出完全一致。跨 Chrome 和 Node 比较时，44 局的全轨迹逐位相同，其余 4 局出现微小的浮点差异。复测没有覆盖未标定的地面或真实机器人。
