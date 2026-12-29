# Landing and walking with live Box2D

[Fly the lander](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&start=1009#classic) · [Watch the walker](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&start=1025#classic) · [Lander source](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/hl_benchmark/policies/lunar_lander.py) · [Walker source](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/hl_benchmark/policies/bipedal_walker.py)

Keep the seed fixed and use the second menu to change the rule. In flight, every 20 ms the agent reads eight numbers and chooses one of four discrete thrust commands. On the ground, the original walker times its swings by a sine wave. The later controller reacts to measured joint angles, speed and foot contact. It produces four motor commands per step and remembers which leg is supporting the body.

## Two comparisons

- On seed 1009 the [initial flight controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&policy=initial&start=1009#classic) drifts out of bounds and scores −150.92. The [tuned controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&policy=tuned&start=1009#classic) lands and scores 270.22. It changes the horizontal velocity gain, vertical position gain and engine deadband. The separate contact variant adds explicit landing branches.
- On terrain 1025 [Gait 2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&policy=gait2&start=1025#classic) falls on step 805. [Gait 3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&policy=improved&start=1025#classic) stays up through step 1,600. The last gait changes the target speed, action multiplier and damping for torso rotation. Reaching the time limit says how long it survived. The benchmark also rewards forward progress and charges for effort.

## Evidence

The [original ledger](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/results/trials.jsonl) has one score and length per start. Each row below covers seeds 1000 through 1049. Trial numbers are one-based lines in that pinned file. These eight configurations include the initial and tuned policies and successive contact rules. The tests evaluate the published controllers with their fixed parameters.

| Task | Rule | Trial | Gymnasium | Mean return | Decisions | Exact results |
| --- | --- | ---: | --- | ---: | ---: | ---: |
| LunarLander-v3 | Initial | 71 | 1.3.0 | 199.1308 | 13,400 | 50/50 |
| LunarLander-v3 | Contact | 72 | 1.3.0 | 148.7883 | 10,513 | 50/50 |
| LunarLander-v3 | Tuned | 79 | 1.3.0 | 274.8770 | 14,164 | 50/50 |
| BipedalWalker-v3 | Rhythm 1 | 74 | 1.3.0 | −129.2163 | 7,525 | 50/50 |
| BipedalWalker-v3 | Rhythm 2 | 80 | 1.3.0 | −120.9452 | 2,860 | 50/50 |
| BipedalWalker-v3 | Gait 1 | 704 | 1.2.3 | 277.2484 | 80,000 | 50/50 |
| BipedalWalker-v3 | Gait 2 | 717 | 1.2.3 | 284.3692 | 78,587 | 50/50 |
| BipedalWalker-v3 | Gait 3 | 727 | 1.2.3 | 294.4260 | 80,000 | 50/50 |

1. [record.py](record.py) runs the original Python policies and their respective Gymnasium versions. It compares unrounded scores and lengths against the pinned ledger.
2. [check.mjs](check.mjs) runs the browser implementation in Node, first in the original seed order and then with direct access to each seed. It checks initial observations, every motor command, all subsequent observations, every reward, the stop step and the cumulative return. All 287,049 decisions agree with the Python runs.
3. [browser.mjs](browser.mjs) uses Chrome to select every version and seed through the actual page in reverse seed order. The [400 comparisons](episodes.json) use full scores, with a separate check on the rounded readout. A second run through the published browser modules compares all eight [SHA-256 digests](hashes.json) of the ordered streams of actions, next observations and rewards, serialized as little-endian float64. See the [Chrome output](browser.txt).

Only the first comparison has a per-episode reference from the authors. The step-level reference comes from our independent execution of their Python programs. Scores reflect these specific holdout runs. We did not rerun the search for parameters.

## What the browser computes

[policy.js](../../../docs/lab/classic/box/policy.js) reads the current simulated state and [parameters.js](../../../docs/lab/classic/box/parameters.js) provides the trial settings. The trace combines related arithmetic into readable lines. **Original** opens the author's Python, and **Trial parameters** links to the corresponding record. [physics.js](../../../docs/lab/classic/box/physics.js) generates terrain and disturbances, applies forces and computes rewards. [world.cc](world.cc) creates the same rigid bodies, solves contacts and reports state. The [illustrations](../../../docs/lab/classic/box/stage.js) follow positions, angles, contacts and engine commands. They do not affect physics.

Two details matter for repeatability.

- **Rotations.** The stock macOS wheel produces different returns on these sensitive trajectories. Both builds below disable fused multiply-add and use a small [rotation routine](rotation.h) with the [glibc 2.39 single-precision coefficients](https://github.com/bminor/glibc/blob/glibc-2.39/sysdeps/ieee754/flt-32/s_sincosf_data.c). This is an empirical match on the specified trajectories. Other environments or angles need separate tests.
- **Reset order.** Gymnasium rebuilds the walker in the same Box2D world for 50 consecutive starts. Releasing the last terrain and robot leaves an empty collision tree with a particular ordering of free slots. Box2D later sorts overlapping pairs by proxy ID. Creating an entirely fresh tree can change contact ordering, even with the same terrain and starting observation. [order.bin](../../../docs/lab/classic/box/order.bin) holds only the permutations of 407 free slot IDs for the 49 later starts of each walker version, as little-endian unsigned 16-bit integers. Each permutation is read after all bodies have been destroyed. The sequential check regenerates it without reading the file. [seeds.json](../../../docs/lab/classic/box/seeds.json) contains the initial PCG64 state and increment per seed. The website never loads the reference traces or the test scores.

## Rebuild and verify

Use Python 3.12, a C++ compiler, [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) with `WASI_SDK_PATH` set, a recent Node release, Playwright and Chrome. Run from the gallery root. Check out [the pinned essay](https://github.com/Trinkle23897/learning-beyond-gradients/tree/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15) as `../learning-beyond-gradients`. The build script reads revision `ed9d7b04f7099a15984c727dbce46c13abd64409` from a local clone of [pybox2d](https://github.com/pybox2d/pybox2d).

```sh
work=$(mktemp -d)
python3.12 -m venv "$work/py"
. "$work/py/bin/activate"
python -m pip install setuptools==80.10.2 swig==4.5.1 numpy==1.26.4 pygame-ce==2.5.7 gymnasium==1.2.3
python -m pip install --no-deps --target "$work/v13" gymnasium==1.3.0
python tools/lbg/box2d/build.py ../pybox2d --native "$work/native"
python tools/lbg/box2d/build.py ../pybox2d
for gym in "$work/v13" "$work"; do
  PYTHONPATH="$work/native/library:$gym" python tools/lbg/box2d/record.py ../learning-beyond-gradients "$work/checks" --write
done
node tools/lbg/box2d/check.mjs "$work/checks" --sequential --write
node tools/lbg/box2d/check.mjs "$work/checks"
node tools/preview.mjs 4198
```

In another terminal run `node tools/lbg/box2d/browser.mjs`. Pass the gallery URL as the first argument to check a deployment. The browser loader verifies the Wasm and reset data digests. Different toolchains can change the Wasm binary. Check the numerical results before adopting a new digest.

This gallery uses an altered [Box2D build](../../../docs/lab/classic/box/Box2D-LICENSE.txt), ports the [Gymnasium](../../../docs/lab/classic/Gymnasium-LICENSE.txt) environments and uses the [NumPy](../../../docs/lab/ant/NumPy-LICENSE.txt) random number convention.
