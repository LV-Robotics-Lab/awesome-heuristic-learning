# ReflexForge · Tethered cargo

[Fly seed 505](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfPolicy=lab-swing&rfSeed=505&rfCompare=1#reflex-forge). Search B delivers after 836 of the 840 allowed steps. [Add the overhead wall](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfPolicy=lab-swing&rfSeed=505&rfLayout=ceiling&rfCompare=1#reflex-forge) and B times out. The dashed trail shows [search A](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfSeed=505&rfLayout=ceiling#reflex-forge), which delivers in 473 steps with that wall.

This 2D simulator from [zxem](https://github.com/zxem/Reflex-Forge) uses pixels and steps. A drone carries a swinging box through two moving gates. Draw a rectangular obstacle, then open **Compare** to run the four controllers on the same eight starts.

### Which program is flying?

- **Gen 0** is the author’s [initial controller](https://github.com/zxem/Reflex-Forge/blob/bd16f80ac0af9e481e76219068283aaf3c201b87/src/sim/environments.ts#L180-L187). It heads directly for the pad and hits the first wall. Neither search tunes it because it has no `P` block.
- **Lab draft** is our [independent controller](../../docs/lab/reflex-forge/lab-start.js). It aims the tether midpoint at a moving gap, moves its target if a wall blocks the route, and adjusts thrust using wind and rope angular velocity. On eight development starts it cleared both gates but made five hard deliveries.
- **Lab A** is the [result](../../docs/lab/reflex-forge/lab-final.js) of running zxem’s [first local optimizer](https://github.com/zxem/Reflex-Forge/blob/bd16f80ac0af9e481e76219068283aaf3c201b87/src/sim/sandboxWorker.ts#L177-L301) on that draft.
- **Lab B** is the [result](../../docs/lab/reflex-forge/lab-swing.js) of running the [revised optimizer](https://github.com/zxem/Reflex-Forge/blob/40c2f50e6d64e2110b8b684bbdec81a24eead3fc/src/sim/sandboxWorker.ts#L177-L313) on the **same draft**. Both optimizers prioritize delivery count and break ties with mean points.

The author reports [4/8 at Gen 4](https://github.com/zxem/Reflex-Forge/blob/bd16f80ac0af9e481e76219068283aaf3c201b87/PROJECT.md#L133-L138) and [1/8 at Gen 8](https://github.com/zxem/Reflex-Forge/blob/40c2f50e6d64e2110b8b684bbdec81a24eead3fc/PROJECT.md#L135-L138) in separate cloud runs. Neither pinned revision includes the corresponding controller. We reproduced Gen 0 and ran both local searches on our draft. The browser uses the frozen parameters directly and makes no model calls.

### One flight, two scores

The browser computes one action and runs each physics engine from the same state with **the same thrust**. Tap **Scores A → B** to inspect the scoring lines. The controllers cannot read either score. The two versions give the same trajectory and apply the same delivery criteria.

[Engine A](../../docs/lab/reflex-forge/environments.ts#L321-L327) awards partial credit for distance, proximity and passing two markers. [Engine B](upstream/swing/environments.ts#L322-L331) changes these weights and markers. It also accumulates the absolute rope angle once per step. Mean swing above 0.22 rad costs up to 24 points. Progress beyond x = 250 with mean swing at most 0.28 rad earns 8 points. Both adjustments can apply.

- [Gen 0 on seed 202](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfPolicy=gen0&rfSeed=202&rfAt=31#reflex-forge) strikes the first wall on step 31. Mean swing of 0.700 rad incurs a 17-point penalty. A awards 11 and B awards 0. The later cloud report still lists 11.0 for Gen 0. The published B code gives 0.0 on the eight default starts.
- [The draft on seed 202](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfPolicy=lab-start&rfSeed=202&rfAt=307#reflex-forge) arrives at a rope angle of 0.371 rad, above the 0.34 rad limit. A awards 63 and B awards 67. The hard-delivery base rises by four points. Both count a failure.
- A clean delivery bypasses partial scoring. Both engines award the same points.

### What changed after tuning?

| Parameter | Draft | A | B |
| --- | ---: | ---: | ---: |
| `maxVx` | 2.5 | 1.375 | 0.75 |
| `kp` | 0.19 | 0.105 | 0.201 |
| `kd` | 0.17 | 0.17 | 0.207 |
| `damping` | 1.6 | 1.6 | 1.6 |
| `cross` | 24 | 24 | 18.674 |
| `limit` | 2.05 | 2.05 | 2.05 |
| `horizon` | 156 | 156 | 156 |
| `vertical` | 0.098 | 0.098 | 0.133 |
| `anticipate` | 0.7 | 2.8 | 0.7 |

Both searches use 101 and 404 as proxies before evaluating all eight starts. A logged 32 local evaluations and B logged 46, including the first evaluation. B changes the search steps, parameter limits, iteration ceiling and wall-clock budgets as well as the score. Those changes prevent attributing a difference in policy to scoring alone. Search times depend on hardware and load. Repeating either search can change the result.

On the development starts, A averaged 526.9 steps and B averaged 826.5. Averaging each flight’s mean absolute rope angle gave 0.302 and 0.202 radians respectively. B held the cargo steadier on average but left little time for a detour.

| Conditions | Gen 0 | Lab draft | Lab A | Lab B |
| --- | ---: | ---: | ---: | ---: |
| Eight development starts | 0/8 | 3/8 | 8/8 | 8/8 |
| Four new batches | 0/32 | 9/32 | 29/32 | 32/32 |
| Wind disabled | 0/8 | 3/8 | 8/8 | 8/8 |
| Added floor barrier | 0/8 | 0/8 | 2/8 | 0/8 |
| Added overhead barrier | 0/8 | 2/8 | 8/8 | 5/8 |

We froze A and B separately before testing each on the extra starts and layouts. The development seeds are 101 through 808 in increments of 101. For each new batch we added one of 1,000, 2,000, 3,000 or 4,000 to each seed, following the original app. The last three rows reuse the development seeds. Disabling wind also changes the gate phases because it skips one random draw. Each added wall retains wind and the original wall. The floor rectangle is `(454,233,38,267)` and the overhead rectangle is `(464,0,35,165)` in `x,y,width,height`.

A lost [1404](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfSeed=1404#reflex-forge) to a cargo collision and [2707](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfSeed=2707#reflex-forge) and [4404](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfSeed=4404#reflex-forge) to hard deliveries. B hit a gate in all eight floor trials and timed out on overhead starts 505, 606 and 808. [All 256 runs](results.csv) include failures, both point totals and physical quantities.

### What counts as a delivery?

The engine checks the cargo center within `0.52 × 104` pixels of pad center horizontally and within `[−20, +14]` pixels vertically. First entry ends the episode. Speed must be at most 2.6 px/step, absolute rope angle at most 0.34 rad and absolute angular speed at most 0.08 rad/step. Delivery checks precede collisions. Obstacle tests use the drone and box circles and a small disk at the cord midpoint.

**Live trace** follows the active decision. Pause, step through operations or choose a visit in Calls. Each selected tick runs again from its actual pre-step state with source probes. The trace includes the controller, the two pendulum half steps, 16 ranges and repeated collision tests. It omits scalar library calls, individual ray–rectangle intersections and the duplicate dynamics in B. The B section shows the second engine’s actual scoring lines. The white arrow is commanded thrust, the blue cue is the controller’s target height, and the dashed trail is another run on the same start. None of these programs reads the range rays.

### Reproduce locally

Use Node 26, Playwright and a Chromium browser. From the repository root run

```sh
node tools/reflex-forge/tune.mjs
node tools/reflex-forge/build.mjs
node tools/reflex-forge/verify.mjs /tmp/reflex-results
node tools/reflex-forge/ui.mjs /tmp/reflex-ui
```

Set `CHROME` to a browser executable when needed. The verification scripts start an isolated headless browser on a loopback server. [The frozen report](verification.json) compares both original TypeScript workers and the browser on 101,532 steps in Node 26.15.0 and Chrome 159.0.8154.113. Both source engines produced identical trajectories. All 256 terminal reasons, step counts and both scores matched. The maximum absolute difference across 37 scalar values per step was below 2.3 × 10⁻¹³. Every inspected step also matched normal browser execution.

[The build script](build.mjs) verifies [A](upstream/digests.json) and [B](upstream/swing/digests.json) against SHA-256 digests, strips TypeScript types and inserts probes. The browser runs fixed static functions. Only the local reference tool uses the upstream worker’s compiler with the bundled sources. The [MIT license](LICENSE) applies to the original code and derived simulator.
