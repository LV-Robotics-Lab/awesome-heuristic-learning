# One tracking program, six simulated humanoids

[Run G1 with a push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?clip=unitree_g1&condition=hardware&seed=0#cbwbt) · [Try H1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?clip=unitree_h1&condition=hardware&seed=2#cbwbt) · [Fixed constants on T2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?clip=t2&condition=official_delay&seed=1&level=0#cbwbt) · [Results](results.csv) · [Sources and licenses](../../../docs/lab/x2/cross/NOTICE.md)

Watch the two knees as the robot lowers its hips. The blue figure is the reference. The other figure must find its balance with noisy joint encoders and an IMU. A controller estimates the state, plans ahead, and commands the motors every 20 ms. The actual robot advances four times for each decision. Under **Hardware sim**, an orange arrow shows a velocity impulse. A lost command stays in the history of commands sent, so the estimator has to work out what the motors actually received.

Choose **Scaled** to adjust the tuning constants to the body or **Fixed** to keep the original X2 constants. In both cases the planner uses this robot’s dynamics, geometry and actuator limits. The program reads a reference trajectory that includes up to one second of future targets. It has no access to future sensor readings.

## What the measurements cover

[The authors](https://fxxie2.github.io/cbwbt_blog/cross.html) evaluated 14 robot models on 12 motion clips, with five starts per combination. The [published counts](https://github.com/fxxie2/cbwbt_blog/blob/94e310af0566c157805ee3ba2387d6d2121e8142/numbers/cross.json) total 833/840 with scaling and 834/840 with fixed constants. The four models introduced later are included in those 14. Both settings score 237/240 on that subset. The initial fast-running test preceded changes to the simulator, estimator and motion fitting, so the later figures do not describe first attempts.

The interactive experiment uses the [six supplied models](https://github.com/fxxie2/cbwbt_blog/tree/94e310af0566c157805ee3ba2387d6d2121e8142/code_cross) and the formula-generated sequence of two squats and a turn adapted to each one. Every reference has 501 poses spanning ten seconds. No dataset clips are supplied here. The four controller files total 93,788 bytes. The robot, reference, simulator and presentation code are separate.

| Model | Controlled joints | Motor slots | Mass in kg |
| --- | ---: | ---: | ---: |
| Unitree G1 | 29 | 29 | 34.377 |
| Unitree H1 | 19 | 19 | 51.650 |
| Booster T2 | 29 | 31 | 41.994 |
| Booster T1 29DoF | 27 | 27 | 34.512 |
| EngineAI PM01 | 23 | 24 | 40.923 |
| AgiBot X2 Ultra | 29 | 31 | 41.968 |

All six models ran both settings under three conditions and seeds 0–2. Chrome with **Full**, untimed native Python, and timed native Python each finished 108/108 episodes. Each group below has 18 runs. The score shown is mean body position error in millimetres over all 14 tracked body origins and all completed steps. Lower is closer. A completion only checks the evaluator's termination, lift and head contact criteria.

| Condition | Constants | Chrome | Native | Native with CPU time |
| --- | --- | ---: | ---: | ---: |
| Offsets | Scaled | 84.3 | 90.5 | 80.1 |
| Offsets | Fixed | 89.6 | 93.7 | 96.2 |
| Offsets and lag | Scaled | 108.8 | 122.2 | 109.6 |
| Offsets and lag | Fixed | 99.6 | 120.7 | 134.2 |
| Hardware simulation | Scaled | 139.1 | 115.5 | 144.7 |
| Hardware simulation | Fixed | 148.4 | 128.6 | 170.6 |

**Full** removes the CPU deadline and computation delay while preserving the physical condition, including sensor noise and transport delays. **Timed** uses active browser time, including trace overhead. Waiting for user input is excluded. Native timing uses the reference CPU clocks. Device-dependent timing can change the trajectory. The hardware condition simulates additional uncertainty in the plant, actuators and sensors, delayed readings, packet jitter, packet loss, slope and a push. No physical robot was used.

## Three checks of numerical fidelity

1. The generator stops on statements that execute. The program and evaluator ran a second time in the same browser without the Python trace transformation. All 108 pairs had byte-identical position, velocity, control and actuator force logs at the 54,000 decision boundaries. The displayed run covers 216,000 physical steps. Planner calls to its own simulator do not advance the foreground robot.
2. Native and browser closed loops share initial conditions but each receives its own observations. The median final root separation was 7.50 mm and the largest was 390.68 mm on H1 with simulated hardware, scaled constants and seed 2. The largest separation during any clip was 442.75 mm. In the CSV, `first_*` and `peak_*` measure the largest absolute component difference within the first saved row and the whole run respectively. Each row includes the floating base and joints for `qpos` and `qvel`. The root columns use Euclidean translation distance.
3. For an independent comparison, the native estimator and planner consumed the exact packets and previous commands from Chrome, retaining their own internal state. Over 1,404,000 driven targets, RMS disagreement was 0.02097 rad. The largest single discrepancy was 2.93986 rad on T2 with fixed constants and simulated hardware, seed 0. Columns beginning with `matched_` report this input-controlled comparison. Neither controller is guaranteed to return identical joint angles across platforms.

## Reproduce

Use a checkout of [cbwbt_blog 94e310a](https://github.com/fxxie2/cbwbt_blog/tree/94e310af0566c157805ee3ba2387d6d2121e8142) for `CB`. The run used macOS arm64, Python 3.11.18, NumPy 2.4.6 and MuJoCo 3.11.0. The browser used Chrome 159.0.8154.113, Pyodide with Python 3.14.2 and NumPy 2.4.6. Install Playwright for Node and make it available to Node's module resolver. Serve the gallery with `node tools/preview.mjs 4292` in another terminal. Run from the gallery root.

```sh
export HP_BROWSER=chrome SITE=http://127.0.0.1:4292/
work=$(mktemp -d)
tool=tools/x2/cross
for level in 1 0
do
  nice -n 12 python -IB "$tool/native.py" "$CB" "$work/run" --level "$level" --log --conditions official official_delay hardware > "$work/timed-$level.jsonl"
  nice -n 12 python -IB "$tool/native.py" "$CB" "$work/run" --level "$level" --log --full --conditions official official_delay hardware > "$work/full-$level.jsonl"
done
nice -n 12 node "$tool/browser.mjs" "$work/run" "$SITE"
nice -n 12 node "$tool/twin.mjs" "$work/run"
nice -n 12 python -IB "$tool/packets.py" "$CB" "$work/run"
nice -n 12 python -IB "$tool/report.py" "$work"
nice -n 12 node tools/x2/ui.mjs
```

Add `--write` to the report command to replace the CSV with local measurements. The build tools check the input signatures in [sources.json](sources.json). The estimator has three GCC nested functions. [portable.py](portable.py) makes their captured variables explicit for Clang. Python calls the compiled C estimator and planner through a small memory bridge. The timing switch replaces the relevant clocks. The project’s original source remains available in the **Original** pane.

To check the bundles, set `GMR` to [GMR 25f56db](https://github.com/YanjieZe/GMR/tree/25f56db79ac411258b377b6d4ccba0c8ff3372ac), install `fast-simplification==0.2.0`, and set `MJ`, `CCD` and `SDK` as in the [X2 build](../README.md). Use the same version of the Python packages as above. Each command compares uncompressed content by default. Add `--write` only to regenerate it.

```sh
nice -n 12 python -IB "$tool/pack.py" "$CB"
nice -n 12 python -IB "$tool/surfaces.py" "$CB" "$GMR"
nice -n 12 python -IB "$tool/compile.py" "$CB" "$MJ" "$CCD" "$SDK"
```
