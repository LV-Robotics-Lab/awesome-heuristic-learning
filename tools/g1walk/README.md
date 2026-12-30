# Unitree G1 locomotion

[Drive the G1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#g1walk) · [Controller and test schedule](https://github.com/DavidLXu/g1-heuristic-learning/blob/5f46cce8d5ef7f24faa5c3469204b6073acebc75/minimal.py) · [Xu’s keyboard demo](https://davidlxu.github.io/g1-heuristic-learning/)

A forward command and a turn command describe where to go. The gait oscillator alternates the legs. Every 2 ms the controller reads a base quaternion and horizontal velocity, estimates tilt and drift, and sends 29 target angles to MuJoCo. Changing the measured velocity can change the ankle command even when a key is held. The orange dots trace the pelvis projected onto the floor.

Auto runs the twelve time intervals in `minimal.py` from a reset. Hold an arrow or WASD to take over, combine forward with Shift for a faster stride, and release to brake. On touch screens, Sprint latches until tapped again. The manual adapter follows the [author’s speed limits and reversal logic](https://github.com/DavidLXu/g1-heuristic-learning/blob/5f46cce8d5ef7f24faa5c3469204b6073acebc75/index.html#L630-L653). In our interface Auto restarts the reference schedule. A pelvis height below 0.45 m ends a manual run.

The 816 bytes include `from numpy import*` and the controller body with indentation and the final newline removed. This covers the twelve encoded constants. The model, initial state, input commands, drawing, and simulator step are separate. The original tab shows exactly the counted text. The trace expands operations and includes the command source and physics step.

## What agrees

The reference uses Python 3.12, NumPy 2.2.6 and MuJoCo 3.15.0 on Apple silicon.

* [Policy comparison](check.mjs) supplies the previous native position and velocity to the controller at each step. The controller keeps its own evolving oscillator, gates and filtered commands. All 551,000 joint targets matched exactly.
* [Closed-loop comparison](browser.mjs) runs the browser world independently for all 19,000 steps. The browser receives no native trajectory. Its final pelvis coordinates were (7.56886031, 2.22790848, 0.77870400) m. The lowest pelvis height was 0.74777589 m.
* The native and WebAssembly solvers begin rounding slightly differently on the first step. Maximum absolute errors over the independent runs were 1.0394 × 10⁻⁷ for commanded angles, 2.7781 × 10⁻⁷ for `qpos` and 3.5102 × 10⁻⁶ for `qvel`. The latter two arrays mix units. Both browser solver builds produced the same bytes in the check.

The input schedule and final controller are public. The tests do not reconstruct the author's search runs or evaluate physical hardware. The keyboard test checks interaction separately from the fixed 38 s comparison.

## Run the checks

Use Node 22.18 or later. Run from the root of this repository.

~~~sh
git clone https://github.com/DavidLXu/g1-heuristic-learning.git
git -C g1-heuristic-learning checkout 5f46cce8d5ef7f24faa5c3469204b6073acebc75
python3 tools/g1walk/native.py g1-heuristic-learning --trace /tmp/g1.f64
node tools/g1walk/check.mjs /tmp/g1.f64
node tools/g1walk/check.mjs /tmp/g1.f64 --scalar
~~~

With Playwright and Chrome installed, run `node tools/preview.mjs 4198` in another terminal. Then run `HP_BROWSER=chrome node tools/g1walk/browser.mjs`. An optional site URL ending in a slash checks a deployed build. The browser test hashes each step’s time, control, position and velocity as little-endian float64 values. It also tests both languages, narrow screens, keyboard takeover, touch input and all 21 trace statements.

The [native exporter](native.py) checks the pinned inputs before running the original script. Pass `--write` to regenerate the compressed binary model. The [decoder](../../docs/lab/vendor/mj315/payload.js) verifies the reconstructed 80,075,335-byte MJB before loading it. All 35 visual meshes come from the pinned scene. The [controller](../../docs/lab/g1walk/LICENSE.txt) and [Unitree model](../../docs/lab/g1walk/UNITREE-LICENSE.txt) retain their respective notices.

Build the small arithmetic module with WASI SDK 35.0. The [shared solver](../mj315/) supplies MuJoCo. The module keeps scalar trigonometry and multiply-add rounding consistent across browsers.

~~~sh
"$WASI_SDK/bin/clang" -O3 -ffp-contract=off -mexec-model=reactor \
  -Wl,--strip-all,--wrap=sin,--wrap=cos tools/g1walk/arithmetic.c \
  -o docs/lab/g1walk/arithmetic.wasm
~~~
