# CARD Rocket Chairs

[Open the arena](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=chairs&seed=74#envpool) and press **Next landing**. The highlighted rocket has just held its position on one pad for 12 physics ticks. Select an airborne rocket and step through its next decision. The last two rockets need to stay aloft if all ten pads fill.

Each rocket runs the same controller. It reads its own position, orientation and velocities, a map of the pads, a bit for whether each pad is taken and its previous target. It ranks available pads only when it needs a new target. An early arrival can trigger the occupancy sensor before landing. Two rockets headed for one pad can then part ways. The controller sends thrust and three body torques to MuJoCo.

The default is the author’s starting configuration with 12 rockets, 10 pads and seed 74. **Setup** changes the numbers independently from 4 to 16 and offers six layouts. **Seeded** delegates that choice to the original random streams. To compare a custom scene on [the author’s site](https://card.fayo.ai/rocket-chairs/?seed=74&rockets=12&pads=10), match the seed, both counts and the layout. A bare seed there also randomizes both counts.

## What runs

The [pinned release](https://github.com/oceanhao/card/tree/1bd4738723f0e2b2f6e1296b828c0fba04c1b4ba/rocket-chairs) supplies the compiled arenas, MuJoCo 3.3.2 runtime and the constants in the 825-byte JavaScript policy. The browser verifies their digests before use. The annotated implementation reproduces the controller, layout generator and referee. The 817-byte Python alternative appears in **Original** for comparison.

The simulation takes one step every 1/60 second. The controller sets initial targets at reset and runs again on every fourth step starting at tick zero. **Calls** shows the last decision that generated the selected rocket’s command and the current physics tick. **Step line** skips calls that never happened. On the three ticks between decisions it steps through physics and scoring only. A rocket that has landed cuts its motors and skips the controller. The motion in the arena comes from the rigid bodies in the current run. The rocket shells, colors and guide lines are local graphics.

A round must fill the smaller of the two counts within 18 seconds. Every rocket remains subject to the safety checks. The hold lasts at least another two seconds and must finish with 30 consecutive stable ticks. Failure to secure a pad or stay upright can fail the entire group.

## Compare the implementations

Run with Node.js 22 or newer, Playwright and Chromium. Set `CHROME` to a browser executable when using a system installation. Set `CARD_SRC` to the root of a private checkout of the pinned release. The test uses `rocket-chairs/{app.js,arena.bin,policy.js,policy.py}` and `inhand/{mj332.bin,mujoco.js}`. It checks all six files before serving them on localhost.

    node tools/card-rocket/verify.mjs
    node tools/card-rocket/ui.mjs

The test runner imports the original arena and its original policy without starting the upstream renderer. It initializes another copy of the engine for the port. [Paired runs](verification.json) compare all positions, quaternions, velocities, commands, pad assignments, contacts, stability counters and referee outcomes after initialization and every physics tick. The suite covers 12 default-count cases, 12 seed-dependent team sizes, four team sizes on each of six named layouts and 512 seeds with 16 rockets competing for 15 pads.

In Chrome 159, all 560 pairs matched across 349,468 physics ticks and 88,136 team decisions. Both implementations passed 558 rounds. With 16 rockets and 15 pads, [seed 330](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=chairs&seed=330&chairCfg=16-15-#envpool) and [seed 504](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=chairs&seed=504&chairCfg=16-15-#envpool) ended with a rocket tipping over at ticks 85 and 72 respectively. You can scrub back a few frames to inspect the approach and the thrust command.

The [author’s score](https://github.com/oceanhao/card/blob/1bd4738723f0e2b2f6e1296b828c0fba04c1b4ba/README.md) of 99.68% comes from 5,000 rounds. The paired check tests implementation agreement on selected seeds. It cannot establish the full success rate.
