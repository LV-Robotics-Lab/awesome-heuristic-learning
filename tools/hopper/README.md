# Three backflips on one leg

[Run the simulation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#backflip) · [Policy and evaluator](https://github.com/ljding94/backflip-hl/tree/246784b86fe5e134da53671ef436b5a848d010c1) · [Browser results](report.json)

The two early controllers miss the three-flip goal on every published test start. Round 2 and its 223-byte version each land three clean flips on all 100 starts. They use the same Gymnasium Hopper model. They differ in the feedback they send to its three motors.

The browser computes each action from the live state. Each 8 ms command spans four MuJoCo steps. Fourth-order Runge–Kutta evaluates the contact callback four times per step, giving 16 calls per command. The trace exposes the controller decision and the resulting physics update separately. The seeds select initial states, never animation frames.

## Check the browser against Python

Use Python 3.12, Gymnasium 1.4.0, NumPy 2.6.0 and MuJoCo 4.2.0. Check out the source at the commit above. With an empty working directory outside this repository, run the following from the project root.

```sh
python3 tools/hopper/record.py "$checkout" "$work" --traces
CHROME_CHANNEL=chrome node tools/hopper/check.mjs "$work" > "$work/report.json"
```

The first command runs the native evaluator. The second needs Playwright and Chrome. It checks 100 seeds (1000–1099) for each of the four policies. It compares each native trial with the published record and checks the browser against the native traces for all 400,000 actions. Timing varies by machine. These tests cover the published starts in simulation.

## Rebuild the physics module

Use [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), [MuJoCo](https://github.com/google-deepmind/mujoco/tree/de0e1b204e988a2a014e24dcf17883f272fc119c) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8). The build checks the source file hashes against those Git commits.

```sh
python3 tools/hopper/build.py "$wasi35" "$mujoco" "$libccd" "$work/hopper.mjb" "$build" --write
```
