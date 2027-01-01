# AgiBot X2 Ultra · two revisions of CBWBT

[Run 91,074 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?tracker=91#cbwbt) · [Run 82,355 B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?tracker=82#cbwbt) · [Push during the dance](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?tracker=91&clip=dance&condition=hardware&seed=1#cbwbt) · [Sources and licenses](../../../docs/lab/x2/v91/NOTICE.md)

**How quickly does the knee follow a new command?** Watch the silver robot next to the blue reference, or overlay them. Step through a decision to compare the measured bend, the planned angle and the target that has reached the motor. The lag estimate can change as the observer sees more motion. Pause on a condition both controllers support, then switch versions. The worker reruns from the same seed to the corresponding command. Hardware stress is unique to 91 KB here. Switching from that condition to 82 KB starts a new offsets-and-delay run.

## What changed

The [new controller](https://github.com/fxxie2/cbwbt_blog/tree/1ea3412d004e88407d7dc9efed5748ae3e58a94d/code/controllers/x2) totals **91,074 bytes** across `controller.py` (7,838), `estimator.c` (21,854), `plan.c` (60,238), `launch.dat` (260) and `rise.dat` (884). This excludes the simulator and reference motions. **Original** includes the source and unpacked data. The [earlier release](../README.md) remains available from the same motion menu.

- **Sensing.** Every 5 ms the evaluator collects a pelvic IMU sample and 31 pairs of encoder positions and velocities. Each sample carries 72 numbers. Every 20 ms the controller receives recent rows, issued commands and up to 51 reference poses. A command in history may still be in transit. The new observer estimates both the command delay and the age of the sensor readings.
- **Planning.** The planner uses the estimated state and a separate model to predict contacts for 16 steps of 20 ms. It uses three rows of contacts per foot. A shared 14 ms deadline can now interrupt estimation as well as planning. An interrupted call returns the previous command. The last two head targets are fixed at zero.
- **Actuation.** The evaluator queues targets for the simulated motors, applies speed limits and advances the full contact simulation four times. The reference pose never drives the silver robot directly after initialization. The knee readouts highlight the operation that last changed a quantity. Stepping across an estimate or a plan leaves the physical pose in place.
- **Calls.** The trace pauses at selected Python statements in the evaluator and controller. The C kernels run to completion within a call. Entry and return instrumentation collects nested paths and counts, including repeated planner rollouts. The calls panel groups repeated paths within a step. It does not single-step the C arithmetic.

The [upstream evaluator](https://github.com/fxxie2/cbwbt_blog/tree/1ea3412d004e88407d7dc9efed5748ae3e58a94d/code) limits scoring to 500 decisions. This covers the whole 10 s squat sequence and the first 10 s of the 14 s dance. Hardware stress models a slope up to one degree, IMU offsets, transport delay and jitter, stale measurements, packet loss and a single impulse in simulation.

## What the checks show

[Paired comparison](paired.csv) runs both controllers through the same newer native evaluator on the five shared conditions, two clips and seeds 0–2. The earlier controller reproduced the earlier native state digest in all 30 pairs. Both completed 30/30. The newer version earned a higher return in 21/30 pairs. Mean normalized return rose from 0.97284 to 0.97459 while mean body position error rose from 38.35 to 44.43 mm. Return combines several quantities.

| Condition | Pairs | 82 KB return | 91 KB return |
| --- | ---: | ---: | ---: |
| Clean | 6 | 0.98939 | 0.98985 |
| Official | 6 | 0.95752 | 0.95442 |
| Official with delay | 6 | 0.94583 | 0.95396 |
| Push | 6 | 0.98503 | 0.98488 |
| Mismatch | 6 | 0.98642 | 0.98985 |

[Native and browser runs](results.csv) add the six hardware stress cases. With compute clocks disabled, both completed 36/36 episodes, each with 18,000 decisions and 72,000 physics steps in total. The browser saw 16 dropped commands and 12 pushes. No guard or controller fault fired. Mean return was 0.96387 in native Python and 0.96649 in Chromium. The largest absolute return difference was 0.07094, on squat with hardware stress and seed 1. That run ended with 340 mm between pelvis positions. The largest separation during any run was 368 mm.

The browser produced the same state digest with and without call tracing in all 36 runs. Feeding the browser sensor packets, issued history and reference back through the native controller gave 522,000 paired active joint targets. RMS difference was 0.01148 rad. The largest single difference was 1.455 rad on dance with hardware stress, seed 0, decision index 17 and joint index 10. Floating point differences can grow in the estimator and contact planner.

[Timed samples](timing.csv) retain a second run of the 36 cases per platform. All completed without a guard on this machine. Native code uses its thread clock. The browser counts active worker time, including instrumentation, and excludes pauses between steps. These clocks depend on the host and have different meanings. The default comparison disables both clocks to separate arithmetic differences from scheduling. There are no hardware trials or motion-capture benchmark scores in these checks.

## Rebuild and compare

Use the [pinned toolchain and dependencies](../README.md), including MuJoCo 3.11.0, libccd, WASI SDK 35.0, a C compiler and Node with Playwright. The checked run used arm64 Python 3.12.15 and NumPy 2.3.5, Chromium 159.0.8154.113 with Pyodide Python 3.14.2 and NumPy 2.4.6. Set `CHROME` to an isolated test browser executable if needed. Set `S` to the new checkout’s `code` directory and `O` to the [earlier checkout’s code directory](https://github.com/fxxie2/cbwbt_blog/tree/c9f1f516afe6f3689a7bcc1bd84315aacfdc99d6/code). The scripts validate the [source hashes](sources.json) and reuse the common X2 surface bundle.

```sh
T=tools/x2/v91
OUT=$(mktemp -d)
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 MKL_NUM_THREADS=1
nice -n 12 python "$T/build.py" "$S"
nice -n 12 python "$T/compile.py" "$S" "$MUJOCO" "$LIBCCD" "$WASI"
nice -n 12 python "$T/native.py" "$S" --clock full --modes official official_delay clean mismatch push hardware --out "$OUT/native" >"$OUT/native.jsonl"
nice -n 12 node "$T/browser.mjs" "$OUT/full" >"$OUT/full.jsonl"
nice -n 12 node "$T/twin.mjs" "$OUT/full.jsonl" "$OUT/inputs" >"$OUT/twin.log"
nice -n 12 python "$T/packets.py" "$S" "$OUT/full.jsonl" "$OUT/inputs" >"$OUT/packets.log"
python "$T/compare.py" "$OUT/results.csv" --native "$OUT/native" --browser "$OUT/full" --packets "$OUT/packets.log"
nice -n 12 python "$T/paired.py" "$O" "$S" "$OUT/paired.csv"
nice -n 12 node "$T/ui.mjs"
```

For timed checks rerun the native command with `--clock thread --real` and the browser command with `ROUND=wall`. Use fresh output directories. Omit `--packets` from the comparison. Each CSV keeps the seed, completion fields, failure reasons, guards and faults alongside performance. `paired.py` compares the earlier controller against the checked-in native records for both revisions.

The build lifts five GCC nested functions to file scope for Clang, passes their captured values explicitly, and adds a native bridge and optional call recording. It preserves the upstream Python, C and data for source inspection. The test scripts serve the checkout over loopback and launch a separate headless browser.
