# G1 tennis

[Watch a rally](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#g1-tennis) · [Inspect a landing](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gtAt=105&gtOp=21#g1-tennis) · [Try eight serves](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gtPlay=single#g1-tennis) · [Source and reported scores](https://github.com/a1henu/heuristic-humanoid-tennis/tree/eb0b15fa1c0ed0fd7bb21a96f6fd289a5b1b544f)

Each robot reads a noisy ball flight, forecasts the bounce and decides where to meet the ball. A ball on the far side of the net still has to land. On the default Chrome run, P1 hits at 0.9280 s. The first return earns credit at 2.0940 s, 0.817 m from the target. The two events are 1.166 seconds apart. Use **Next hit** and **Landing** to follow the referee on another device.

## Follow a decision

1. Select **Calls** at a pause, then **Policy.act** and **Explain**. The 12 input fields include a target and delayed motion capture. Expand the three joint arrays. On the second side of the court the policy sees a half-turn of the world frame.
2. Step into the shot planner. The white marker moves to the proposed contact point. On a joint limit or torque row, **Explain** shows all 29 values in policy order. **Original** opens the relevant controller or referee at the actual source line.
3. **Run to end** and **Explain** show the verdict. Pick an individual serve or credited return to reopen its decision in the same simulation. **Compare** pairs native and browser scores by seed. Those stored measurements are fetched only when opening that panel.

The three original [Python policies](../../docs/lab/g1-tennis/source/) execute in Pyodide. At 50 Hz each policy produces target angles. Every 0.5 ms the environment evaluates PD control and advances MuJoCo. The [bridge](../../docs/lab/g1-tennis/bridge.py.txt) suspends the two original evaluators between decisions, wraps selected methods and records branches actually taken. Repeated integration steps are grouped. A contact splits the group, so the inspector can stop at the associated physics substep. Only the first bounded torque vector of a group is shown. Each row represents a selected call or referee operation.

## What counts

**Self-play** gives the same controller to two separate G1s. It randomizes dynamics and targets. The ball must bounce before a legal strike. Its return must land on the other side, in bounds and within 1.5 m of the assigned point. Each rally runs for up to 4,000 decisions per robot, or 80 s. The default seed 5011 illustrates a long rally. Use all 50 starts for a comparison.

**Single-player** schedules eight serves per trial. The normal interval is 1.85–2.45 s and the fast interval is 1.60–1.80 s. A hit must land in court within 2.5 m of the target. When a legal return is still airborne at a cutoff, the [single-player referee](../../docs/lab/g1-tennis/source/tennis_env.py.txt) can project its landing. The trace marks that case separately.

A shorter trial may receive fewer than eight serves. The per-trial grader divides by launches. The published headline uses all scheduled serves, including those missed by an early stop. Passing also requires a valid physics check, balance, at least 75% on target, successful forehand and backhand returns, pelvis travel of at least 3.5 m, lateral span of at least 1.4 m, smoothness at most 50 and mean torque at most 20 N·m. The backhand-only probe cannot meet the two-stroke criterion. Its useful measure is returns on target.

## Measurements

[Paired results by seed](compare.csv) include all 594 trials on each platform, including falls and physics stops. Each program uses the same seeds. Native tests used CPython 3.11.18 on Apple silicon. The browser used CPython 3.14.2 on Pyodide. Both used NumPy 2.4.6 and MuJoCo 3.6.0.

### Rallies, seeds 5000–5049

Each cell lists the mean, median and maximum number of valid returns. Agreement counts paired seeds with the same number of returns.

| Program | Author | Native | Chrome | Agreement |
|---|---|---|---|---|
| Compact | 17.5 / 5.5 / 59 | 14.88 / 5.5 / 59 | 18.80 / 6 / 59 | 23/50 |
| Precision | 13.3 / 5.5 / 59 | 14.44 / 8 / 59 | 14.48 / 4.5 / 59 | 21/50 |
| Readable | 16.0 / 4.5 / 59 | 15.34 / 4.5 / 59 | 14.40 / 6.5 / 59 | 26/50 |

### Eight serves, seeds 4000–4099

The author column gives the published rate over 800 scheduled serves. Counts under Native and Chrome are **on target / launched**. The last column shows how many of the 100 trials passed all checks, native first.

| Program | Author | Native | Chrome | Trials passed |
|---|---:|---:|---:|---:|
| Compact | 62.5% | 498/784 | 503/789 | 33 / 35 |
| Precision | 63.5% | 508/791 | 504/787 | 35 / 35 |
| Readable | 63.7% | 514/796 | 513/795 | 39 / 37 |

For example, Chrome’s compact results give 503/800 (62.9%) per scheduled serve and 503/789 (63.8%) per launched serve. The whole-trial pass rate is 35%.

### Stress tests

Each condition schedules 192 serves. Cells show **on target / launched**.

| Program | Backhand, native | Backhand, Chrome | Fast, native | Fast, Chrome |
|---|---:|---:|---:|---:|
| Compact | 135/192 | 135/192 | 96/184 | 97/185 |
| Precision | 126/179 | 126/179 | 103/188 | 106/192 |
| Readable | 129/179 | 131/179 | 106/192 | 107/192 |

[Backhand](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gtPlay=backhand#g1-tennis) uses seeds 4200–4223. [Fast feeds](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gtPlay=fast#g1-tennis) uses 4300–4323. The CSV retains the grader’s physics flag and reason for each trial. In the single-player rows, `error_m` is the referee’s `DE_m`, with the official 6 m fallback for no measured landing. In self-play it is `mean_target_err_m`.

## Separate controller error from simulation drift

[Input comparison](parity.json) covers the single-player seed 4000 and the rally seed 5009 for all three programs. The native run supplies the original reset and every observed field to a separate test worker. Across 10,998 decisions and 318,942 **unclipped** joint targets, the largest absolute difference from native Python was 1.724 × 10⁻⁹ rad. No component exceeded 10⁻⁶ rad. The counter includes both players. This isolates what the policy does on identical inputs.

In the six independent browser runs, enabling and disabling the probes produced the same grade and the same digest over positions, velocities, controls and body positions at every decision boundary. The browser can still diverge from a native closed loop. Tiny differences in a contact can affect the next observation, the next strike and the remaining duration. For example, [compact 5009](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gtSeed=5009#g1-tennis) scored 59 on native MuJoCo and 4 in Chrome. [Precision 5022](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gtPolicy=precision&gtSeed=5022#g1-tennis) scored 59 in both. A shared score alone does not establish an identical trajectory.

## Reproduce the checks

Start from the collection root with Python 3.11, Node, Playwright and Chrome. Use a new directory for a fresh batch. All scoring, source and model files for interactive runs are already served by the site.

```sh
export WORK="$(mktemp -d)"
export T="$PWD/tools/g1-tennis"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python3.11 -m venv "$WORK/env"
. "$WORK/env/bin/activate"
python -m pip install mujoco==3.6.0 numpy==2.4.6 fast-simplification==0.2.0

git clone https://github.com/a1henu/heuristic-humanoid-tennis.git "$WORK/tennis"
git -C "$WORK/tennis" checkout eb0b15fa1c0ed0fd7bb21a96f6fd289a5b1b544f
git clone --filter=blob:none --no-checkout https://github.com/GalaxyGeneralRobotics/LATENT.git "$WORK/latent"
git -C "$WORK/latent" sparse-checkout set storage/assets/unitree_g1
git -C "$WORK/latent" checkout a931da5a70320ba3f07d38debcf71458a005530d
mkdir -p "$WORK/tennis/assets"
cp -R "$WORK/latent/storage/assets/unitree_g1" "$WORK/tennis/assets/"
python "$T/batch.py" "$WORK/tennis" "$WORK"
python "$T/inputs.py" "$WORK/tennis" "$WORK/parity"
```

Start `node tools/preview.mjs 4295` from the collection root in a second terminal. Keep the first terminal for the remaining commands. The native and browser batch commands resume by completed file and by controller, task and seed, respectively.

```sh
export HOME_URL=http://127.0.0.1:4295/
node "$T/test.mjs" "$HOME_URL" "$WORK/screens"
node "$T/parity.mjs" "$HOME_URL" "$WORK/parity" "$WORK/parity.json"
node "$T/bench.mjs" "$HOME_URL" "$WORK/full.jsonl"
python "$T/collect.py" "$WORK"
```

The comparison uses the SIMD build on a browser with fused multiply-add. Devices without that support use a scalar build and may follow different trajectories. `collect.py` checks all 594 pairs before writing [compare.csv](compare.csv) and the [in-page table](../../docs/lab/g1-tennis/results.json). Only the private parity test reads recorded observations. They are never shipped with the player.

## Optional rebuild

[pack.py](pack.py) checks [asset digests](assets.json) and the [source manifest](../../docs/lab/g1-tennis/pins.js). It loads both full scenes and compares 48 sets of dynamics, geometry and indexing fields with their browser counterparts, plus names. Only noncolliding visual meshes use placeholders in the solver. The viewer separately draws reduced versions of 35 meshes from the full model at body transforms supplied by MuJoCo.

[build.py](build.py) uses [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), a local [MuJoCo checkout](https://github.com/google-deepmind/mujoco/tree/3cada28be775682d226d5cfcb5a12e0def56e6a5) and [libccd checkout](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8). Both commits are read through `git archive`.

```sh
python "$T/pack.py" "$WORK/tennis"
python "$T/build.py" "$WASI_SDK_PATH" "$MUJOCO_REPO" "$LIBCCD_REPO"
```

[Credits and licenses](../../docs/lab/g1-tennis/NOTICE.md)
