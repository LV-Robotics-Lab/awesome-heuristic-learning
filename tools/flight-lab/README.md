# QuadRace with two motor controllers

[Fly the official course](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airSeed=43010#flight-lab) · [Pause in the first forecast](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airSeed=43010&flyAt=84&flyOp=15#flight-lab) · [Inspect a missed gate](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?course=slalom_loop&airSeed=910008&flyAt=2964#flight-lab) · [Compare all runs](results.csv)

Xijie Huang’s [HL Flying Robotics](https://github.com/xinjiu612/hl-flying-robotics/tree/778e819caa50bb8fb56bb23ba7173f47ce0d7226) gives a quadrotor a gate to cross and a glimpse of the following gate. It must choose four motor commands every 10 ms. The gallery compiles both the C++ control policies and the upstream race simulator to WebAssembly. The hangar, airframe, lighting and camera views are for display only. Neither controller receives images.

## Follow a turn

1. Open **Inputs**. The first six numbers are displacement from the gate and velocity, both in the gate frame. The next six give roll, pitch, relative yaw and body rates. Each motor speed is divided by 1,500 rad/s and shifted down by one. The last four numbers locate the next gate and give its relative yaw. The environment uses a downward z axis.
2. Choose **Perf** and step into a forecast. At a gate change the planner evaluates 315 pairs of transit times and sorts the 21 group winners. After takeoff it can try several approaches with its internal model. Each white path comes from a real call to `preview()`. Its simulated steps take no time off the race clock. At tick 84 of official start 43010, the first call looks ahead 84 steps while the race stays at 0.83 s.
3. Step through the four motor outputs. The bars map `[-1, 1]` to 0–100%. The readings underneath show the rotor speeds. Inertia and aerodynamic loads make the actual response lag the command. The policy allocates thrust across the four motors. The equations of motion belong to the simulator.
4. Use **Compare** to change to **Compact** on the same start. Both programs perform eight allocation sweeps per tick. Compact skips the internal test flights. The source files occupy 11,537 and 3,617 bytes respectively, excluding headers, runtime, simulator and display.

**Live trace** follows the executed C++ branches. Each row records values at the corresponding source location. The trace groups inner loops and reports the actual iteration counts. The stepper shows the last committed state until the race advances. A collision can terminate a tick before the candidate state is committed. The marker shows the attempted position.

## What qualifies as a pass

The [official judge](https://github.com/xinjiu612/hl-flying-robotics/blob/778e819caa50bb8fb56bb23ba7173f47ce0d7226/python/cpp/drone_racing/race.hpp#L79-L105) requires a strictly forward plane crossing and a maximum absolute world-coordinate displacement under 0.325 m at the new position. Its frame test uses the current target’s relative height for every gate. The [procedural judge](https://github.com/xinjiu612/hl-flying-robotics/blob/778e819caa50bb8fb56bb23ba7173f47ce0d7226/python/cpp/procedural_racing/race.hpp) uses each frame’s own height and different floor and course bounds. The center of the vehicle determines clearance in both tests. A visible propeller can brush the frame and still pass.

## A paired check on 120 starts

| Policy | Native finishes | Chrome finishes | Changed verdicts | Different tick counts |
|---|---:|---:|---:|---:|
| Perf | 118/120 | 118/120 | 2 | 87 |
| Compact | 120/120 | 120/120 | 0 | 5 |

On official 43010, Chrome’s Perf finished 33 gates in 22.44 s and Compact took 31.87 s. Native Perf took 22.62 s. The same finish counts can conceal different flights. Native Perf crashed on development start 620005 and finished generated start 910008. Chrome produced the opposite pair of results. Both crashed on 910009. These tests measure simulation performance on the starts below. They are separate from the author's blind evaluation and from other drone racing projects.

- 12 official starts and 12 stress starts from `python/cpp/official.json` share seed numbers 43000–43011.
- The public development and rotated development sets contribute 24 starts each from `benchmarks/tasks/drone_racing`.
- The upstream generator supplies eight more starts for each of its six families in gallery order. Seeds run from 910000 to 910047. Odd seeds use stress settings.

In [results.csv](results.csv), outcome codes 1, 2 and 3 mean finish, crash and time limit. Chrome causes 0, 1, 2 and 3 mean no collision, frame, ground and bounds. `max_distance_m` compares positions on matching ticks while both runs are active. `first_mm_tick` is the first tick with a position difference over 1 mm, blank when none.

We checked the first 30 state fields on every tick with and without trace hooks within each runtime. Native outputs were byte-identical and the two Chrome builds agreed exactly. Cross-runtime trajectories can diverge. The Chrome check covered 675,061 race ticks and 20,995,400 trace events. It verified motor order and magnitude, allocation sweeps, state updates, gate decisions and 15,475 forecasts covering 1,150,707 internal steps.

## Why identical finish rates hid two crashes

The first difference on official 43010 was microscopic. On tick 12 the two platforms calculated slightly different observations from the same state. The largest difference in any observation component over the 240 runs was below 0.000001. In separate closed-loop runs those errors accumulated. The positions on this course first differed by more than 1 mm at tick 1,088. Near the end, equal clock times could put the aircraft 4.39 m apart.

We ran two controls.

1. **Give each component the same inputs.** [Paired results](paired.csv) record the sensor readings computed from the same browser pose, the commands from the same observation history, and the next state from the same pose and commands. We also applied the native judge at each browser step. All 675,061 gate and collision decisions agreed under this control. Positions, attitudes, angular rates and motor speeds agreed wherever compared. The largest one-step velocity difference was 0.000003815 m/s per component. Eight ticks had a command difference above 0.01 on the −1 to 1 scale. The columns ending in `changes` count ticks with a difference, `first` is the first such tick or zero, `peak` is the largest absolute component difference and `over01` counts ticks above 0.01. A terminal rejected state only exposes the proposed position.
2. **Let each aircraft fly independently, changing only the math functions.** We relinked the same native object file against selected single-precision functions from Emscripten's musl. The system control also reproduced the original native executable byte for byte. Each [row](trig.csv) records the first differing tick or zero when the exported states matched throughout.

| Native functions replaced | Runs with all ticks identical to Chrome | Different tick counts | Different outcomes |
|---|---:|---:|---:|
| System default | 0/240 | 92 | 2 |
| atan2f and atanf | 0/240 | 92 | 1 |
| asinf | 0/240 | 94 | 1 |
| Both inverse trigonometric groups | 51/240 | 37 | 0 |
| sinf and cosf | 0/240 | 92 | 0 |
| All groups | 240/240 | 0 | 0 |

With all groups aligned we obtained a byte-for-byte match for **30 exported fields at every one of the 675,061 ticks**. This covers the clock, race counters, airframe state, rotor responses and course parameters on the tested builds. Other versions of the compiler or math library may behave differently. Matching the simulator does not establish flight performance on hardware.

## What does feedback buy in a turn?

[See the separation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airSeed=43010&airGust=5&flyAt=162#flight-lab) · [Inspect the fixed flight](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?airSeed=43010&airGust=5&airSide=tape&flyAt=167#flight-lab) · [Paired results](gust.csv)

This is an LV Robotics Lab experiment using Xijie Huang’s simulator and controllers. It is separate from the blind benchmark and from [Chen Feng’s flight](https://x.com/FengChe17411381/status/2138068711852454267).

1. Run the original policy on a course. Save its four unrounded motor commands at each 10 ms tick. Keep the original wind, mass, drag and motor response.
2. Reset two independent copies to that start. At 1.00 s add the same horizontal gust to both. At 1.20 s restore the initial wind. The direction stays along the lateral axis of the gate targeted at 1.00 s. A negative sign reverses it. The extra wind never enters the observation directly.
3. **Feedback** runs the original controller on the new state. **Fixed** reads the stored actions in order. The [replay loop](gust.hpp) uses the original dynamics and judge. If a tape runs out before a verdict, stop without inventing another command.
4. Select either row under the scene to follow that aircraft and step through its program. **First Δ** seeks the first difference between the motor outputs. **Compare** runs both through their own endpoints. A red ring marks the position rejected by the judge. The simulator retains the last accepted pose on impact.

In the example above, the pulse first changes velocity in tick 101. Perf reacts in tick 102. The fourth motor gets 90.49% instead of 91.18%. At 1.62 s the aircraft are 24.3 cm apart. At 1.67 s the recorded flight hits gate 2. The feedback flight clears all 33 gates in 22.36 s in Chrome. At smaller wind changes fixed control can finish too, as in [Compact on development seed 620013](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?flight=compact&course=dev&airSeed=620013&airGust=2&airSide=tape&flyAt=2909#flight-lab).

### Finishes on all 120 starts

Each cell counts completed flights. Both controllers use the same 120 starts for every row. The zero row is an extra control with the original course wind. Each backend makes its own recording.

| Added wind (m/s) | Perf Chrome | Perf native | Perf fixed, both | Compact Chrome | Compact native | Compact fixed, both |
|---:|---:|---:|---:|---:|---:|---:|
| 0 | 118 | 118 | 118 | 120 | 120 | 120 |
| +2 | 119 | 119 | 2 | 120 | 120 | 4 |
| −2 | 119 | 119 | 1 | 120 | 119 | 7 |
| +5 | 117 | 115 | 0 | 120 | 120 | 0 |
| −5 | 111 | 112 | 0 | 119 | 119 | 0 |
| +10 | 100 | 100 | 0 | 119 | 119 | 0 |
| −10 | 96 | 96 | 0 | 120 | 120 | 0 |

Without an added gust, each backend recovered all 30 state fields at every step of its own baseline. In Chrome that covers 675,061 steps. With a gust, feedback first changed a command at tick 102 in all 1,440 pairs. Of the fixed flights, 14 finished, 1,417 hit a gate and 9 exhausted the command tape. The latter nine remain in the denominator. The two backends agreed on all 1,440 fixed outcomes and differed on six feedback outcomes. The two baseline verdict differences described above also carry into the zero row.

These trials isolate a short wind change on simulated starts. Reusing starts and changing the sign or strength gives paired interventions on those starts. It does not create 1,440 independent tracks or establish hardware performance. A stronger gust can occasionally improve a particular run.

`gust.csv` stores one row per start, policy and gust. The codes for `live` and `replay` are 0 (tape exhausted), 1 (finished), 2 (collision or limit) and 3 (time limit). A cause of 1 marks a gate, 2 the ground, 3 a bound or rate limit. `max_delta_pp` is the largest absolute difference across four commands in percentage points. The two gaps compare candidate positions at matching times up to the first termination. `axis_gate` is one-based. The six native columns use the same outcome, tick and gate definitions.

## Rebuild and verify

Use a C++17 compiler, Python 3, Emscripten 4.0.23, Node.js, Playwright and Chrome. The recorded builds used Apple clang 21 and Chrome 159.0.8154.113. The build script disables fused multiply-add contraction and Eigen vectorization and uses the upstream Eigen headers. It writes both a plain test binary and a build with probes. The original source and license texts accompany the browser module.

```sh
git clone https://github.com/xinjiu612/hl-flying-robotics /tmp/hl-flight
git -C /tmp/hl-flight checkout --detach 778e819caa50bb8fb56bb23ba7173f47ce0d7226
python3 -B tools/flight-lab/build.py /tmp/hl-flight /tmp/race-build --native --sdk /path/to/emscripten
node tools/preview.mjs 4198
```

With the preview still running, use a second terminal in the gallery root.

```sh
HP_BROWSER=chrome node tools/flight-lab/verify.mjs http://127.0.0.1:4198/ /tmp/race-build /tmp/results.csv
HP_BROWSER=chrome node tools/flight-lab/ui.mjs http://127.0.0.1:4198/
HP_BROWSER=chrome node tools/flight-lab/gust.mjs /tmp/race-build /tmp
cmp /tmp/gust.csv tools/flight-lab/gust.csv
HP_BROWSER=chrome node tools/flight-lab/gust-ui.mjs http://127.0.0.1:4198/
HP_BROWSER=chrome node tools/flight-lab/paired.mjs http://127.0.0.1:4198/ /tmp/race-build /tmp/paired.csv
```

For the additional math comparison on Apple silicon the diagnostic links the SDK's math sources locally.

```sh
python3 -B tools/flight-lab/trig.py /tmp/hl-flight /tmp/race-build --sdk /path/to/emscripten
HP_BROWSER=chrome node tools/flight-lab/paired.mjs http://127.0.0.1:4198/ /tmp/race-build /tmp/paired.csv /tmp/trig.csv
```
