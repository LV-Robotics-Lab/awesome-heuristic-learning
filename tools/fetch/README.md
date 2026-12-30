# Fetch · Slide, Push and Pick & Place

[Slide a puck](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=slide&layout=15&revision=8#kori-fetch) · [Push a block](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=85&revision=3#kori-fetch) · [Pick up a cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pick&layout=11&revision=1#kori-fetch) · [Original study](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/fetch/USAGE.md) · [All 1,664 trials](results.csv)

The same [12,078-byte Python program](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/fetch/arm.py) solves three manipulation tasks. Select a seed, change the policy version and rerun the same start. The controller reads the simulated positions of the object, gripper and target. It does not use a camera. The viewer evaluates the resulting rules. It does not search for new ones.

## Three comparisons

- **Slide, seed 60014.** Version 1 falls short. In version 8, select **Find shot** to pause at decision 12, before the first tap reaches the simulator. Step through the control update. The gripper moves behind the puck, measures a new direction and strikes again. The puck first enters the target on decision 48. Switch to **Top view** to see the observed path.
- **Push, seed 20084.** Direct motion and axis-aligned pushing both miss here. Version 3 slows near the goal. Open **Calls** to follow `Controller.__call__` into `push`, `axis_push` and `goto`. Version 0 bypasses `axis_push`. Version 3 first reaches the goal at decision 38.
- **Pick, seed 20010.** Both strategies finish successfully. **Find grip** pauses just before the gripper closes. Version 0 lifts first and reaches the goal at decision 21. Version 1 starts moving sideways during the lift and arrives at decision 17. The goal is above the tabletop, so height matters.

The wire sphere marks the 50 mm goal radius. The orange trail connects the object centers measured after successive decisions. Drag to orbit, use the camera control for close and overhead views, or return home to see the whole arm. The model is translucent in the overhead view.

## Paired trials

Each episode has 50 decisions. A hit requires a 3D distance below 50 mm at the measured decision. “Ever” counts episodes with at least one hit. “Final” uses decision 50 alone. The first-hit median includes only episodes with a hit, using one-based decision numbers. All medians agree across the three evaluations.

| Task | Version | Starts | Author and native ever | Author and native final | Chrome ever | Chrome final | Median first hit |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Slide | 1 Strike | 512 | 441 | 317 | 441 | 318 | 24 |
| Slide | 8 Re-aim | 512 | 501 | 501 | 502 | 502 | 30 |
| Push | 0 Direct | 128 | 79 | 48 | 79 | 48 | 22 |
| Push | 1 Axis | 128 | 125 | 125 | 125 | 125 | 32 |
| Push | 3 Brake | 128 | 128 | 128 | 128 | 128 | 29 |
| Pick | 0 Lift | 128 | 128 | 128 | 128 | 128 | 20 |
| Pick | 1 Carry | 128 | 128 | 128 | 128 | 128 | 17 |

The pinned native run matches every row in [scores.csv](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/fetch/scores.csv) on first hit, final and ever flags, successful steps, return and final distance. The native check also compares the object's initial coordinates and the planar direction and distance to the target. It uses the published start IDs for pairing. It does not reconstruct their hashes.

In Chrome, **1,662 of 1,664** final verdicts agree with the authors. On both discrepant starts the simulated puck passes in Chrome. The two notices on the page describe this comparison and have no effect on the controller.

| Version | Seed | Native gap | Chrome gap |
| --- | ---: | ---: | ---: |
| [Slide 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=slide&layout=425&revision=1#kori-fetch) | 60424 | 50.0884 mm | 49.6484 mm |
| [Slide 8](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=slide&layout=139&revision=8#kori-fetch) | 60138 | 52.3884 mm | 44.4609 mm |

Across the full panel, 1,626 trials agree on every discrete metric. First-hit times differ on 32 trials, successful-step counts and returns on 37, and the ever flag on one. The largest absolute final-distance difference is 47.40 mm. All these differences occur in Slide. Push and Pick agree on all discrete results, with maximum absolute final-distance differences below 1.14 × 10⁻¹³ m. All 1,664 policy phase schedules agree. These are results for the builds below. Other machines can give different contact trajectories.

## What does the second aim add?

On 52 of the 512 Slide starts, version 8 taps the puck and re-aims. [The study's single-strike table](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/fetch/single.csv) reuses this exact subset. It labels the comparison `single` without supplying a distinct controller file. The [8* · Single option](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=slide&layout=15&revision=single#kori-fetch) is a **local ablation**. It runs version 8 with the condition on line 193 set to false, leaving the calibration and strike rules intact. The edited code tab shows the change. Switch back to version 8 for the same start. Version 1 is a separate baseline.

| Evaluation | Single strike | Version 8 with re-aim |
| --- | ---: | ---: |
| Study | 23/52 | 43/52 |
| Native | 23/52 | 43/52 |
| Chrome | 23/52 | 44/52 |

[All 52 comparisons](single-results.csv) match the native single-strike reconstruction on every discrete metric and final distance. This agreement does not establish which edit the authors used. Chrome agrees on all 52 single-strike verdicts. One first-hit time and successful-step count differ. These starts are already included in the main panel.

## Execution and observations

The viewer loads [the original policy](../../docs/lab/fetch/arm.py.txt) into Pyodide and adds suspension points to its Python syntax tree. A branch evaluates its condition once. The trace pauses after the assignment, condition or return expression that produced the displayed value. `yield from` suspends nested calls. Python monitoring reports actual source lines and method entries. The call panel follows the suspended Python frames and the JavaScript environment calls. The shorter trace groups related statements. The source tab shows the full program.

[The model loader](../../docs/lab/fetch/assets.js) requests three byte ranges totaling 669,268 bytes from the official Gymnasium Robotics wheel. If the host sends the full archive, the loader checks its length and SHA-256 digest before extracting the required ranges. A fallback reads the same assets from the pinned Farama release. Every selected file is checked individually. The loader interprets the five XML files, 18 mesh files and one texture as data. See [credits and asset terms](../../docs/lab/fetch/NOTICE.md).

The [environment bridge](../../docs/lab/fetch/world.js) follows FetchSlide-v4, FetchPush-v4 and FetchPickAndPlace-v4. There are 768 distinct task/seed pairs. The fixture holds initialized joint states, weld settings, per-start object positions and goals, model indices and file digests. It contains no actions, trajectories or verdicts. The renderer reads current MuJoCo geometry and uses a separate data object to avoid perturbing the simulation.

Each decision processes a 25-value float64 observation, the object's achieved position and its desired position. Site Jacobians yield the linear and angular velocities. The gripper target uses the first three clipped action components scaled by 0.05 m. Pick uses the fourth component to command the fingers. Push and Slide hold them closed. MuJoCo advances 20 times by 2 ms. After each 40 ms interval the environment measures distance and returns −1 above 50 mm, otherwise 0. The success test uses a strict inequality below 50 mm.

The browser comparison executes the policy a second time without the pause points, on the **same browser observations**. All 83,200 actions and controller counters in the main panel agree exactly. This does not require native and browser observations to stay identical. The trace recorded 1,664,000 physics steps, 79,972 calls to `goto` and 4,463 to `Controller.step`. The separate ablation checks 2,600 more actions against the same local edit without instrumentation.

## Reproduce

The reference run used CPython 3.12.15 on Apple silicon, NumPy 2.3.5, Gymnasium 1.4.0, Gymnasium Robotics 1.4.3, MuJoCo 4.2.0, Node 26.15.0 and Chrome 159.0.8154.113. The site ships the Pyodide runtime with Python 3.14.2, NumPy 2.4.6 and a WebAssembly build of MuJoCo 4.2.0. The browser scripts use an installed Chrome through Playwright Core. Start from the root of this repository. Use a new temporary directory for each run.

```sh
work="$(mktemp -d)"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python3.12 -m venv "$work/env"
py="$work/env/bin/python"
"$py" -m pip install --only-binary=:all: gymnasium==1.4.0 gymnasium-robotics==1.4.3 mujoco==4.2.0 numpy==2.3.5
"$py" -m pip download --only-binary=:all: --no-deps -d "$work" gymnasium-robotics==1.4.3
wheel="$work/gymnasium_robotics-1.4.3-py3-none-any.whl"
npm install --prefix "$work" --ignore-scripts --no-audit --no-fund playwright-core@1.56.1
export PLAYWRIGHT_CORE="$work/node_modules/playwright-core"
src="$work/experiments"
git clone --filter=blob:none --no-checkout https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$src"
git -C "$src" checkout --detach 1eee18e784b768a96a762386da5f245502f4fa72
"$py" -B "$src/extensions/fetch/check.py"
nice -n 12 "$py" -B tools/fetch/native.py "$src" "$work/native.jsonl"
```

The source check validates the study's records. The native run creates a new controller at every reset and runs all seven policies in Gymnasium. [The source identities](refs.py) include the policy, both CSV files and the seed ranges. To regenerate the fixtures, policy copy and software notices in a development checkout, run `"$py" -B tools/fetch/pack.py "$src" "$wheel"`. This step overwrites those generated files. The packaged copy is ready to run.

Once the dependencies and wheel are available, serve the existing site and local wheel on loopback. The server verifies the wheel digest before serving the requested byte ranges. Open [the local demo](http://127.0.0.1:8000/docs/?fetchAssets=local&task=slide#kori-fetch) or run the commands below in the same shell. Each JSONL output must be a new file.

```sh
nice -n 12 "$py" -B tools/fetch/serve.py "$wheel" --port 8000 >"$work/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
root=http://127.0.0.1:8000/
site=http://127.0.0.1:8000/docs/
nice -n 12 node tools/fetch/browser.mjs "$root" "$work/browser.jsonl" --local
"$py" -B tools/fetch/compare.py "$src" "$work/native.jsonl" "$work/browser.jsonl" --strict --out "$work/results.csv"
nice -n 12 node tools/fetch/browser.mjs "$root" "$work/single.jsonl" --local --single
"$py" -B tools/fetch/ablate.py "$src" "$work/single.jsonl" --main-panel "$work/results.csv" --out "$work/single-results.csv"
nice -n 12 node tools/fetch/worker.mjs "$site" --local
nice -n 12 node tools/fetch/worker.mjs "$site" --local --single
nice -n 12 node tools/fetch/ui.mjs "$site" "$work/views" --local
```

With the loopback server active and Internet access, `node tools/fetch/assets.mjs "$site"` checks the PyPI wheel and all 24 pinned fallback files against the local model. It changes one byte in a test response and requires the loader to reject it. To exercise the default remote asset loader, omit `--local` and the `fetchAssets=local` query parameter. To check only the seven example runs, add `--quick` to the first browser command with a separate output file. The strict comparison checks the recorded environment, including the two final verdict differences. Omit `--strict` when comparing another browser build. The worker tests check the pinned browser measurements against a second execution through the production worker. The result table is read by the test process. The worker sees only task, version and start selection.

### Contact sensitivity

For a separate diagnostic, record six native action sequences and apply those same commands to the WebAssembly model. This test isolates the simulation and environment bridge from any subsequent policy feedback. The live demo always computes its own actions.

```sh
nice -n 12 "$py" -B tools/fetch/diagnose.py "$src" "$work/commands.json"
nice -n 12 node tools/fetch/diagnose.mjs "$site" "$work/commands.json" --local
kill "$server"
trap - EXIT
```

On the first decision of each run the object positions agree. The largest first-decision difference is about 1.1 × 10⁻¹⁶ in joint coordinates and 2.8 × 10⁻¹⁵ in joint velocities. On seed 60138, version 8, the puck first differs by more than one nanometre on decision 12. Identical commands give final gaps of 52.39 mm in native simulation and 41.45 mm in WebAssembly. The regular browser controller observes and responds to the changed state, finishing at 44.46 mm. The diagnostic demonstrates divergence under fixed commands. It does not identify a particular numerical operation as the cause.
