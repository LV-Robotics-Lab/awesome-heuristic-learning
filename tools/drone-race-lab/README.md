# Drone Racing Lab

[Fly Alpha](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#drone-race-lab) · [Bank for the fourth gate](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fishMs=3854#drone-race-lab) · [Black camera](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fishMode=mask&fishMs=900#drone-race-lab) · [No brake](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fishMode=blind&fishMs=4100#drone-race-lab)

A gate is only 24 cm high and tilts 45°. Can the controller see it soon enough to bank? The yellow ring marks the next opening. The orange line shows one second of the latest plan and the teal trail follows the simulated body. Tap the inset for the actual 352 × 352 sensor image. White rings identify detected patches. They are drawn after perception and never enter the policy.

## What runs

The worker loads the [original JavaScript](https://github.com/heartxuxuxu/heuristic-learning-drone-racing-lab/tree/c2acbd0d91960fc562a42e9ff39ddfb78eb89bbc) by commit and checks each file against its SHA-256 digest before execution. The browser uses the upstream MuJoCo 4.2.0 WebAssembly and Three.js 0.180.0 versions. It simulates the complete flight locally, then lets you replay or inspect the computed steps. Each new configuration runs the original simulator again. The page does not ship precomputed flight paths or recordings. It needs network access to the pinned files on first use.

The pilot gets a synthetic fisheye photograph every 50 ms, the exact body state and noisy waypoints. It pairs opposite colours, corrects the gate estimates and returns a timed path. A separate controller computes four motor commands every 2 ms. The motors lag these commands. The four bars show delivered thrust as a percentage of each motor’s 9 N limit. The simulated rigid body advances every millisecond. Clearance and crossing events are available to the evaluator only.

**Key steps** keeps the latest occurrence of each selected instruction. **All steps** expands the instrumented camera update and the current motor interval. **Calls** and **Step** retain repeated observations and skipped branches. The highlighted row is an actual recorded operation. An active camera plan can be up to 50 ms older than the latest physics update. **Next frame** stops at capture, before the optional blackout. Select a row to inspect its value and open the exact upstream file and line. The spectator scene uses the evaluator’s actual gates, rotor centres and rotor radii. The building, airframe detail and blade rotation illustrate the simulation. They do not feed the fisheye model.

## Matched tests

| Alpha with seed 314159 | Gates | Outcome |
| --- | ---: | --- |
| Vision at 10 m/s | 8/8 | Final centre crossing at 7.602 s, rotors clear at 7.628 s |
| Black camera | 0/8 | Braking begins at 0.900 s |
| Black camera with braking disabled | 3/8 | Rotor 4 hits gate 4 at 4.101 s |
| Vision at 12 m/s | 3/8 | Rotor 4 hits gate 4 at 3.700 s |
| Original timing at 10.128 m/s | 8/8 | Final crossing at 7.530 s |
| Sprint at 10.128 m/s | 8/8 | Final crossing at 7.376 s |

The two 10.128 m/s runs compare the checked-in [Sprint schedule](https://github.com/heartxuxuxu/heuristic-learning-drone-racing-lab/blob/c2acbd0d91960fc562a42e9ff39ddfb78eb89bbc/experiments/race1/sprint.json) with the original timing rule at the same configured speed on Alpha. This single pair does not test generalization.

The [per-flight results](results.json) cover all 56 cases of the author’s [vision benchmark](https://github.com/heartxuxuxu/heuristic-learning-drone-racing-lab/blob/c2acbd0d91960fc562a42e9ff39ddfb78eb89bbc/vision-bench.mjs) plus the pair above. All 48 shifted and S-turn layouts finished at 8 m/s with at least 3 cm clearance. The browser matched Node on status, gates passed, collision part, braking time and the 3 cm test. The largest discrepancies were 6 ms in individual gate times, 2 ms in reported flight time, 1.026 cm in minimum clearance and 0.061 m/s in peak speed. Neither environment evaluates physical hardware.

The trace was also checked against an uninstrumented run in the same browser. The results, 52,010 recorded keyframes, 10,415 camera buffers and their plan samples matched exactly in all 58 flights. The checker verifies 519,266 physics steps and the controller cadence. These checks cover the official settings and the additional pair. Custom combinations can give different results.

## Reproduce

Use Node 26, Python 3, Playwright and Chrome. In a separate checkout, build the official reference reports.

```sh
git clone https://github.com/heartxuxuxu/heuristic-learning-drone-racing-lab.git /tmp/fisheye
(
  cd /tmp/fisheye
  git checkout c2acbd0d91960fc562a42e9ff39ddfb78eb89bbc
  npm ci --omit=dev --ignore-scripts
  node vision-bench.mjs
  node vision-bench.mjs --heldout
)
```

From the gallery root verify the source and serve a local preview. The optional cache lives under an ignored directory and is used only on loopback.

```sh
python3 tools/drone-race-lab/pins.py /tmp/fisheye --cache
node tools/preview.mjs 4322
```

In a second terminal run the numerical and interface tests.

```sh
node tools/drone-race-lab/verify.mjs /tmp/fisheye http://127.0.0.1:4322/ /tmp/fisheye-check.json
node tools/drone-race-lab/ui.mjs http://127.0.0.1:4322/
```
