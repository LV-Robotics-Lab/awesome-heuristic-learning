# ReflexForge · Tethered cargo

Fly a suspended box past a wall and two moving gates in [zxem’s simulator](https://github.com/zxem/Reflex-Forge/tree/bd16f80ac0af9e481e76219068283aaf3c201b87). The program chooses two thrust commands from state observations at each step. Compare the three programs with identical starts. Add a rectangular obstacle to change the route. The simulator uses abstract pixels and steps in 2D.

### Which policy is running?

- **Gen 0** is the author’s [entire initial policy](https://github.com/zxem/Reflex-Forge/blob/bd16f80ac0af9e481e76219068283aaf3c201b87/src/sim/environments.ts#L180-L187). It heads directly for the pad. In all eight development cases the drone strikes the first wall. The parameter search leaves this code alone because it has no named `P` block.
- **Lab · initial** is our [independent controller](../../docs/lab/reflex-forge/lab-start.js). It aims the midpoint of the tether at a moving gap, changes the target if a wall blocks it, and corrects thrust from measured wind and angular velocity. It cleared the gates on all eight starts. Five boxes arrived outside the soft delivery limits.
- **Lab · tuned** is the [same program with three coefficients changed](../../docs/lab/reflex-forge/lab-final.js). We ran the author’s [local optimizer](https://github.com/zxem/Reflex-Forge/blob/bd16f80ac0af9e481e76219068283aaf3c201b87/src/sim/sandboxWorker.ts#L177-L301) once on the initial Lab program, then froze the result before running any other batches. Search preferred more deliveries, then a higher mean score. The browser runs the frozen parameters directly.

The [project report](https://github.com/zxem/Reflex-Forge/blob/bd16f80ac0af9e481e76219068283aaf3c201b87/PROJECT.md#L133-L138) gives **4/8** for Gen 4. The pinned release contains no corresponding controller. We have reproduced Gen 0 and the local search on a separate Lab design. We did not run the cloud model loop. The website requires no model credentials.

| Parameter | Initial | Tuned | Effect |
| --- | ---: | ---: | --- |
| `maxVx` | 2.5 | 1.375 | Lower the horizontal speed target in pixels per step. |
| `kp` | 0.19 | 0.105 | Reduce acceleration for a given speed error. |
| `anticipate` | 0.7 | 2.8 | Give the current gate velocity more weight in vertical tracking. |

The optimizer logged 32 local evaluations in 258.3 ms including the initial evaluation. Its first phase uses 101 and 404 as proxies. The candidate passed all eight on confirmation, so the second phase needed no further mutations. The 220 ms and 550 ms budgets depend on hardware and load. Rerunning the search can yield a different program.

### Results

| Conditions | Gen 0 | Lab · initial | Lab · tuned |
| --- | ---: | ---: | ---: |
| Eight development starts | 0/8 | 3/8 | 8/8 |
| Four fresh batches | 0/32 | 9/32 | 29/32 |
| Wind disabled | 0/8 | 3/8 | 8/8 |
| Added floor barrier | 0/8 | 0/8 | 2/8 |
| Added overhead barrier | 0/8 | 2/8 | 8/8 |

The development seeds run from 101 to 808 in increments of 101. For each fresh batch, we added one of 1,000, 2,000, 3,000 or 4,000 to each seed, following the original app. The last three rows reuse the development seeds. Disabling wind also skips one random draw, changing gate phases. Each added wall retains wind and the original wall. The floor rectangle is `(454,233,38,267)` and the overhead rectangle is `(464,0,35,165)` in `x,y,width,height`.

On [seed 1404](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfSeed=1404#reflex-forge) the tuned policy clipped the first wall with the cargo. On [2707](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfSeed=2707#reflex-forge) and [4404](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rfSeed=4404#reflex-forge), swing exceeded the landing limit. The extra floor barrier caused five drone strikes at gates and one cargo collision. [All 192 outcomes and final quantities](results.csv) are available.

### What counts as a delivery?

The engine tests the center of the cargo within `0.52 × 104` pixels of pad center horizontally and within `[−20, +14]` pixels vertically. First entry ends the episode. Speed must be at most 2.6 px/step, absolute swing at most 0.34 rad and absolute angular speed at most 0.08 rad/step. The delivery check precedes collision checks. The obstacle tests use the drone and box circles and a small disk at the midpoint of the cord. The maximum duration is 840 steps.

**Live trace** follows the active decision during flight. Pause, step through operations or choose a visit in Calls. The browser recomputes the selected tick from its actual pre-step state with source probes. A visit shows the values available at that point, including each pendulum half step and each repeated collision test. The trace omits scalar library calls and individual ray–rectangle intersections. The white arrow is commanded thrust, the blue cue is the controller’s target height, and the dashed trail is another run on the same start. The 16 ranges are available to both controllers. Neither reads them.

### Reproduce locally

Use Node 26, Playwright and a Chromium browser. From the repository root run

```sh
node tools/reflex-forge/tune.mjs
node tools/reflex-forge/build.mjs
node tools/reflex-forge/verify.mjs /tmp/reflex-results
node tools/reflex-forge/ui.mjs /tmp/reflex-ui
```

Set `CHROME` to a browser executable when needed. The verification scripts start an isolated headless browser on a loopback server. [The frozen report](verification.json) compares the original TypeScript and generated browser JavaScript on 51,930 steps in Node 26.15.0 and Chrome 159.0.8154.113. All 192 terminal reasons, scores and step counts matched. The maximum absolute difference among 35 scalar values per step was 2.28 × 10⁻¹³ or less. Every inspected step also had to match the normal browser path.

[The build script](build.mjs) checks the pinned files against [their SHA-256 digests](upstream/digests.json), strips TypeScript types and inserts probes. Browser policies are fixed static functions. Only the local command-line reference uses the original worker’s compiler with the bundled sources. The [upstream license](LICENSE) applies to the original code and derived simulator.

