# Recomputing G1 joint targets

[Open the walking example](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?wbcClip=22#g1-wbc) · [Recording and schema](https://github.com/mornight-lab/code-as-wbc/blob/42b3141eac8be0b60760e02482e30dc8bb58161f/data/README.md) · [Hardware report](https://github.com/mornight-lab/code-as-wbc/blob/42b3141eac8be0b60760e02482e30dc8bb58161f/reports/hardware.md)

## What you can test

How much of the movement came from the controller, and how closely did the robot follow its commands? Select a joint to mark it in orange. The solid body follows measured angles. The teal overlay shows the targets that the browser computes for the legs and waist at that same instant. The two poses share the measured orientation and interpolated odometry. The apparent floor height comes from foot contacts in the model. Hands are fixed and the tether is outside the model.

Select commands 20, 21 and 22. The recorded robot moved backwards by 9.25 cm and 4.48 cm during the first two forward requests, then advanced 63.95 cm during the third. The menu reports net displacement in the initial local frame of each interval. The session also includes a disturbance around 327 s and another around 359 s. The safety tether caught the robot during the latter. This recording cannot establish an autonomous recovery rate.

## Numerical check

The worker resets the controller once, then runs the entire sensor history in sequence, including idle ticks. Seeking reviews that execution. Each tick receives 29 angles, 29 angular velocities, three gyro readings, gravity in body coordinates, heading, three requested speeds, four pose targets and 14 arm references. No odometry or target logs enter the controller. The worker loads the two comparison streams after computing all targets.

| Comparison | Rows | Axes per row | Maximum absolute error |
| --- | ---: | ---: | ---: |
| Policy target | 22,217 | 15 | 0 rad |
| Active write | 222,127 | 15 | 0 rad |

The [native replay](stats.json) and the browser run agree. The write check uses the recorded tick index for each successful write. Some targets repeat, and 46 ticks have no corresponding write. An exact match here means the target calculations agree. The measured angle can still differ from its target.

## Execution trace

The [build adapter](adapt.py) instruments selected locations in the original C++ controller. Each tick records the executed branch and the intermediate vectors. The viewer groups loop iterations into a single source row, with call names and fixed loop counts taken from the source. Calls covers these checkpoints only. Use Step to inspect a branch and Original to see the surrounding code. A shared link preserves the paused tick, source line and joint. The trace counter starts at 1 and the log index in the URL starts at 0.

## Rebuild

Follow the [pinned compiler, dependencies and licenses](../../docs/lab/g1-wbc/NOTICE.md). Then run the following from the gallery root in the same shell.

```bash
"$PYTHON" tools/g1-wbc/pack.py "$work/source" "$work/build/wasm/wbc.wasm"
node tools/preview.mjs 4322
```

Open [the local run](http://127.0.0.1:4322/#g1-wbc) in a browser with WebAssembly exception handling. The browser checks the file hashes in the generated manifest. To repeat the native check, install the pinned upstream package and run `code-as-wbc verify-hardware "$work/source/data/g1-walking.npz" --exact`. The browser build runs offline with local assets and exposes no hardware interface.
