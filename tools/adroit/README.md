# Adroit Hand · Relocate and Hammer

[Move the ball](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=relocate&layout=7&revision=steady#kori-adroit) · [Drive the nail](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=hammer&layout=2&revision=feedback#kori-adroit) · [Original protocol](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/adroit/USAGE.md) · [320 paired results](results.csv)

On ball seed **20006**, choose **Offset** and run to the end. The ball first enters the target at step 83, spends 91 steps there, then slips out. Select **Soft grip** without changing the seed. This version also reaches the target at step 83 and keeps the ball inside through step 200. Use **Before lift** to pause five decisions before the policy starts aiming at the target.

On hammer seed **10001**, **Fixed** misses. **Height** adjusts pitch using the nail position, first reaches the threshold at step 78 and finishes 9.27 mm from the goal. Select **Before swing** and step through the change from gripping to striking.

## Results

Each row uses 64 paired starts. A trial lasts 200 decisions. “Ever” counts trials that passed at least once. “Final” counts trials that passed at decision 200. “More than 25” in the result file counts successful steps cumulatively, including nonconsecutive steps.

| Task | Controller | Seeds | Ever | Final |
| --- | --- | --- | ---: | ---: |
| Relocate | Center | 20000–20063 | 1 | 1 |
| Relocate | Offset | 20000–20063 | 64 | 46 |
| Relocate | Soft grip | 20000–20063 | 64 | 64 |
| Hammer | Fixed | 10000–10063 | 35 | 34 |
| Hammer | Height | 10000–10063 | 64 | 64 |

The [original ball scores](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/adroit/relocate_final.csv), [original hammer scores](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/adroit/hammer_holdout.csv), native Python and Chrome agree on all 320 trials for first success, successful step count, final success and the more-than-25 flag. The browser also checked 64,000 instrumented actions against the original Python classes on identical browser observations. All action vectors matched exactly.

Continuous states can diverge between runtimes. The largest absolute total reward differences from the published data were 2.28 × 10⁻¹² or less on Relocate and 0.000757 or less on Hammer. The largest discrepancy among the saved final observation components was 3.42 × 10⁻⁵ or less on Hammer. These components include angles and positions. Relocate stayed within the seven-decimal rounding of the recorded components. The result file reports maximum absolute component differences across both reruns against the published values. Tests cover the listed starts and models. They do not establish equivalence on every trajectory or performance on a physical robot.

## Advay’s 286-byte controller

[Try Advay’s controller on the same nail](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=hammer&layout=2&revision=pulse#kori-adroit) · [Two-line program](../../docs/lab/adroit/pulse.py.txt) · [Original post](https://x.com/advay_c/status/2138148505688461650) · [Results for each start](pulse.csv)

Select **Advay · 286 B** on seed 10001. The nail first reaches the target at step 141 and stays there for 60 steps. The height-sensitive controller in the table reaches it at step 78. Both pass at step 200.

Five smooth switches centered at decisions 10, 35, 88, 121 and 146 shape the grip, lift, swing and recovery. At each decision the formula reads one sensor value, the nail height `x[-2]` in meters. It adjusts the first arm target using `z = 0.37 − 1.85 × height`. All other commands depend only on elapsed steps. In **Original**, each calculation lights up within the same Python line. **Calls** records five evaluations of `math.tanh` for each decision. The 286 bytes include the final newline.

In our independent run, all 1,024 seeds from 0 to 1023 passed at the final step and spent more than 25 steps within tolerance. The post does not give a seed list. We also tested the 64 shared hammer seeds from 10000 to 10063 in Python and Chrome. Both passed every start and agreed on the first hit, successful step count and both verdicts. All 12,800 instrumented actions matched the published function on the same observations. The maximum absolute difference in total reward was under 1.9 × 10⁻⁹.

## What runs

Both controllers read simulator observations directly. The browser runs the published [Relocate](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/adroit/relocate.py) and [Hammer](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/adroit/hammer.py) policies, including the shared `finger` routine. The versions are fixed programs. Their comparisons show how the authors’ revisions change behavior. No training or policy search takes place while the experiment runs.

* [Relocate](https://robotics.farama.org/envs/adroit_hand/adroit_relocate/) uses a 39-value observation. The two offset versions aim 18 mm away from the ball center. The soft version reduces finger closure two decisions after lifting starts. Success requires a ball-center distance strictly below 100 mm.
* [Hammer](https://robotics.farama.org/envs/adroit_hand/adroit_hammer/) supplies 46 values. The height-sensitive branch uses the nail’s vertical coordinate to set swing pitch. Success requires the nail site to be strictly within 10 mm of its goal. This experiment uses the original Adroit height comparison. The separate conflicting-cues study is outside this viewer.
* The controller output is converted to float32 and clipped to the normalized action bounds. The environment maps it to actuator targets. Each 10 ms control interval advances MuJoCo 4.2.0 through five 2 ms steps. A separate forward-position pass on display data updates the rendered geometry while preserving the next policy observation.
* **Live trace** groups calculations by completed assignments. Pauses occur at actual Python yields inserted in a copy of the syntax tree. **Original** shows the unmodified program and the shared helper, with line visits from Python monitoring. The call list records actual helper invocations. On a late soft-grip decision, the hand is first opened, then closed, then relaxed. Only the last command reaches the actuators.
* The local model files hold the official physical models and visual meshes. The 128 starting layouts come from the original seeded resets. The viewer supplies new colors, grid, markers and lighting. The results table and this directory’s testing code are independent of the live controller. See the [source and model notices](../../docs/lab/adroit/NOTICE.md).

## Reproduce

The packaged demo needs no Python installation. Serve the repository over HTTP on localhost or HTTPS for the Web Crypto and module worker APIs. All policy, NumPy, Python and simulator dependencies are served from the site.

The commands below start at the root of a checkout containing this case. Use a fresh scratch directory and an installed Chrome browser. The reference runs used CPython 3.12.15, NumPy 2.3.5, Gymnasium 1.4.0, Gymnasium Robotics 1.4.3 and MuJoCo 4.2.0. Chrome 159.0.8154.113 ran the bundled Python 3.14.2 and NumPy 2.4.6 through Pyodide, with MuJoCo 4.2.0 compiled for WebAssembly.

```sh
set -eu
work="$(mktemp -d)"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python3.12 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install --only-binary=:all: gymnasium==1.4.0 gymnasium-robotics==1.4.3 mujoco==4.2.0 numpy==2.3.5
git clone --no-checkout https://github.com/koriyoshi2041/heuristic-learning-experiments.git "$work/study"
git -C "$work/study" checkout --detach 1eee18e784b768a96a762386da5f245502f4fa72
eval_file="$work/study/extensions/adroit/evaluate.py"
nice -n 12 "$py" -B "$eval_file" Relocate center,feedback,steady 20000 64 "$work/Relocate"
nice -n 12 "$py" -B "$eval_file" Hammer fixed,feedback 10000 64 "$work/Hammer"

npm install --prefix "$work" --ignore-scripts --no-audit --no-fund playwright-core@1.56.1
export PLAYWRIGHT_CORE="$work/node_modules/playwright-core"
nice -n 12 "$py" -m http.server 8000 --bind 127.0.0.1 >"$work/server.log" 2>&1 &
server=$!
trap 'kill "$server"' EXIT
nice -n 12 node tools/adroit/browser.mjs http://127.0.0.1:8000/ "$work/browser.jsonl"
nice -n 12 "$py" -B tools/adroit/compare.py "$work/study" "$work" "$work/browser.jsonl" --out "$work/results.csv"
nice -n 12 "$py" -B tools/adroit/pulse.py "$work/pulse.csv"
nice -n 12 node tools/adroit/browser.mjs http://127.0.0.1:8000/ "$work/pulse.jsonl" --pulse
nice -n 12 "$py" -B tools/adroit/pulse.py "$work/pulse.csv" "$work/pulse.jsonl"
nice -n 12 node tools/adroit/worker.mjs http://127.0.0.1:8000/docs/
nice -n 12 node tools/adroit/ui.mjs http://127.0.0.1:8000/docs/
```

The browser comparison runs each original action a second time only in the verification worker. Its separate Python instance uses the same observation and decision index as the instrumented policy. The comparison rejects mismatched flags, incomplete seed sets, missing trace lines, invalid floating-point outputs and discrepancies outside the tolerances in [compare.py](compare.py).

The production-worker test runs the five revisions against the result table and checks moving hand geometry, call counts and elapsed time. The interface test covers English and Chinese, both tasks, seed changes, pause, reset, line stepping, Python highlights and widths of 320, 390, 834 and 1366 pixels. Add a directory argument to `ui.mjs` to save screenshots. To regenerate the browser packages in a development copy, run `"$py" -B tools/adroit/pack.py "$work/study"` before starting the server. This overwrites the generated files under `docs/lab/adroit/`.
