# A 100 ms push to the pelvis of a walking G1

[40 N](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?newtons=40&angle=270&slot=2#g1-996) · [60 N](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?newtons=60&angle=270&slot=2#g1-996) · [Python function](https://x.com/jingze4042/status/2137995146826588307) · [Input definitions](https://x.com/jingze4042/status/2137995395225780557)

Select **Before push**, then **Step line** to follow a control cycle. G1 gets a clock, three commands, pelvis roll, pitch and yaw, and three body angular rates. Its only indication that something hit it comes from the changes in its own motion. The loop visits each leg in turn, then returns 29 joint targets. The force arrow brightens while MuJoCo applies the push. A faint arrow gives the viewer a cue in advance.

## What can we reproduce?

Jingze Zhang published the [controller](../../docs/lab/g1-996/policy.py.txt) and described a 500 Hz PD loop. We restored the indentation from the post, including the two-leg loop, and counted 996 bytes with LF endings and a final newline. The author's simulator, precise test timings, initial state and scoring code were unavailable. The gallery runs this function with an independent test setup based on [Lixin Xu's scene](https://github.com/DavidLXu/g1-heuristic-learning/blob/5f46cce8d5ef7f24faa5c3469204b6073acebc75/g1_scene.xml). Both sets of figures concern simulated robots.

| Force | Author's recoveries | Gallery Python | Gallery Chrome |
| --- | ---: | ---: | ---: |
| 30 N | 96/96 | 96/96 | 96/96 |
| 40 N | 96/96 | 96/96 | 96/96 |
| 60 N | 61/96 | 93/96 | 93/96 |

Our columns describe one deterministic grid. The difference at 60 N could depend on the scene, initialization, PD gains, measurements, timing or scoring. It cannot establish an improvement in the controller. The author's separate 96 randomized speed trials include variation in payload, heading, friction, IMU noise and delay. The gallery keeps those conditions fixed.

- Use MuJoCo 3.15.0, timestep 0.002 s. Start at a pelvis height of 0.75 m with identity orientation, zero velocity and joint positions from the zero-command call at t = 0. Use the scene's position actuators and set tangential friction on all eight foot spheres to 0.8. Measure orientation and angular velocity without noise.
- Stand for 250 ticks, then request 0.3 m/s along the initial forward axis. Each force acts on the pelvis center of mass for 50 ticks. Angles increase counterclockwise from the initial forward direction in the ground plane.
- Cross 12 directions at 30° intervals with eight equally spaced offsets in an oscillator period. The first push starts at tick 1500. Add `round(i × 500 × 2π / 9.4 / 8)` ticks for zero-based slot `i`. Each trial resets separately.
- End the run if pelvis height drops below 0.45 m. At 7 s, require mean forward velocity of 0.20–0.40 m/s and mean lateral velocity within ±0.15 m/s over the final two seconds. Compute both velocities from displacement in world coordinates. A separate no-push control checks the gait.
- At 60 N, falls occurred at [240° at 3.168 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?newtons=60&angle=240&slot=2#g1-996), [270° at 3.084 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?newtons=60&angle=270&slot=1#g1-996) and [270° at 3.168 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?newtons=60&angle=270&slot=2#g1-996). The second run crossed the height threshold only two ticks before the time limit.

## Execution and checks

[Native Python](native.py) invokes the posted function directly. Chrome checks the source digest and runs the same Python in Pyodide. The [instrumentation](../../docs/lab/g1-996/bridge.py) suspends after the statements that execute and intercepts the numeric helpers the function calls. The two passes through the leg loop therefore have different values in Calls. The input read, control write, external force and physics step are separate operations. No saved poses or target angles feed playback.

In Chrome 159.0.8154.113 and native MuJoCo all 289 trials agreed on the outcome and stopping tick. Over 1,009,751 ticks and 29,282,779 joint targets, the maximum absolute target difference was 0.00003248 rad or less. The maximum generalized position difference was 0.00000346 or less. The largest discrepancies occurred during the late fall in case 266. In the other 288 trials the maximum target difference was below 1e-9 rad. See the [native trials](trials.csv) and [browser comparisons](browser.csv), indexed in the same zero-based order with the unforced trial first.

## Run the comparison

Use Python 3.12, MuJoCo 3.15.0 and NumPy 2.2.6. Use a checkout of the cited scene with its original assets. The native command checks the compiled model digest before adjusting foot friction. The [shared engine build](../mj315/) supplies CPU and SIMD versions. Start `node tools/preview.mjs 4292` from the repository root. With Playwright and Chrome installed, use a second terminal for

```sh
python tools/g1-996/native.py /path/to/g1-heuristic-learning /tmp/g1-pulse --traces
node tools/g1-996/compare.mjs http://127.0.0.1:4292/ /tmp/g1-pulse /tmp/g1-report.json
node tools/g1-996/browser.mjs http://127.0.0.1:4292/
```

The traces require about 580 MiB of temporary storage. The comparison uses a separate buffer for native outputs. At every tick the live policy and physics step finish before the checker reads the matching reference row.
