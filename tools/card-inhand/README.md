# CARD InHand

[Run the twelve shapes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ballPolicy=card#ball) or [hold one shape](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?ballPolicy=card&cardItem=halo#ball). Drag to orbit. Tap a finger to disturb the hand, or tap the object to move to the next shape. **Push wrist** applies a reproducible pulse. Dragging the timeline back recomputes the selected scene and replays any earlier pushes. Reset clears them.

## What the program sees

The hand knows the shape in advance. A ring takes 24 capsule segments to describe, while a die uses one box. The 853-byte [policy](https://github.com/oceanhao/card/blob/074867f9eaadf31614170256779e09fbca568723/inhand/policy.js) uses this geometry to choose a grip. At each step it reads the clock, four joint angles and the object’s angular velocity around its local Y axis. The target is 3.8 rad/s.

Two fingers grip the object from opposite sides. When the spin slows, the feedback term increases the magnitude of both drive commands. The other three fingers curl on a timer. You can inspect both drive values beside the measured spin.

The first call sets the joint positions. Each subsequent call writes nineteen actuator targets. The [simulation](https://github.com/oceanhao/card/blob/074867f9eaadf31614170256779e09fbca568723/inhand/motion.js) advances one millisecond and the next cycle reads the new state. **Calls** shows the latest complete cycle or the part of it you have stepped through. Each loop iteration retains its own values. **Live trace** uses expanded expressions for reading. **Original** shows the two complete JavaScript files before instrumentation.

## Reproduction

The browser checks the SHA-256 digest of each [pinned file](https://github.com/oceanhao/card/tree/074867f9eaadf31614170256779e09fbca568723/inhand) before loading it. The policy, physics wrapper, geometry, twelve compiled scenes and MuJoCo 3.3.2 runtime all come from CARD. Instrumentation records values inside the original loops and at the hand’s actual calls. Three.js draws the supplied meshes using MuJoCo body poses. The local camera and hit testing use ray casting. A tap on the hand goes to CARD’s original 140-step disturbance handler. The wrist button uses a predetermined contact at the center of mass of body 2. The author’s [notices](https://github.com/oceanhao/card/blob/074867f9eaadf31614170256779e09fbca568723/inhand/NOTICE.txt) cover the runtime and geometry tools.

The [author’s viewer](https://github.com/oceanhao/card/blob/074867f9eaadf31614170256779e09fbca568723/inhand/show.js) changes objects every 3.8 seconds at 0.82× simulation speed. This page gives each shape 3,116 physics steps and switches directly between scenes. Choose a specific object or push the hand to stop automatic cycling. **Run to end** stops at the end of the selected shape’s interval.

## Check against the original

Use Node.js 22 or later with Playwright and Chromium. Set `CARD_SRC` to a private checkout of `oceanhao/card` at `074867f9eaadf31614170256779e09fbca568723`. Set `CHROME` when using a system browser. The local test server checks digests before it serves any upstream files.

    node tools/card-inhand/verify.mjs
    node tools/card-inhand/ui.mjs

The [paired test](verification.json) loads the unmodified original and the instrumented program into separate engines. Every shape runs without a push, with a wrist push and with a push on link 8. A push starts after 1,200 milliseconds. The test checks the initial state and every subsequent step, including all positions, velocities, actuator targets, body transforms, external forces and the simulation clock. It also rewinds each run across the push and checks the recomputed final state.

On Chrome 159.0.8154.113 the two engines agreed exactly across all 112,176 physics steps in 36 runs. The comparison covered 48,475,584 scalar values including the reset states. For the tetrahedral frame without a push, the mean spin after the first second was 3.822 rad/s.

The spin statistics for each run in the JSON summarize the measurements after the first simulated second. The release supplies no task success threshold. Matching the reference measures reproduction fidelity.
