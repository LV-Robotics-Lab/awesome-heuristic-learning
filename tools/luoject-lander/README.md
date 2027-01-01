# Luoject’s NumPy lander

[Fly the saved controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&policy=luoject&start=10999#classic) · [Inspect the timeout](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&policy=luoject&start=11135#classic) · [All 60 flights](results.csv)

Luoject’s [Python project](https://github.com/Luoject/software_as_llm/tree/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS) ships its own 20 Hz NumPy lander alongside an optional Gym backend. All six [console runs](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/HL_logs/hl_train_console.log) identify `numpy_fallback`. The gallery runs that simulator. The other landers on the same menu use Box2D with different dynamics, reset conditions and scores.

## What changes between flights

The [controller](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/heuristic_lunar_lander.py#L120-L155) reads horizontal position, height, two speeds, tilt, angular speed and two contact flags. It scores four commands every 50 ms. The two side jets change spin. Main thrust changes vertical speed and adds horizontal speed proportional to the sine of the tilt. Coasting can win even with the engines enabled.

**Initial** reads the hand-set `default_raw()`. **Released** reads the [restored parameter file](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/HS_checkpoints/heuristic_lunar_lander_best.json). In both cases `raw_to_params` maps 18 numbers through bounded tanh functions. **Explain** shows the exact values in use. **Original** includes the raw checkpoint. The [search](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/hl_train.py#L38-L99) samples candidate parameters, scores them and updates the sampling distribution. The [patch rules](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/hl_agent.py#L13-L54) are scripted. The browser runs inference only.

## Results and limits

The training script defaults to evaluation seed 1,000. Its [final evaluation](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/hl_train.py#L176-L203) adds 9,999 and [evaluate](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/hl_eval.py#L24-L55) increments by 17 for each episode. We used all 30 starts from 10,999 to 11,492 for each parameter set.

| Evidence | Landed | Mean return | Minimum return | Steps |
| --- | ---: | ---: | ---: | ---: |
| [Author’s evaluation file](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/HS_checkpoints/final_evaluation.json) | 30/30 | 194.15 | 177.29 | Unspecified |
| Saved parameters, native and Chrome | 29/30 | 187.79 | 4.64 | 2,656 |
| Initial parameters, native and Chrome | 0/30 | −222.78 | −249.17 | 6,281 |

The author’s evaluation file omits seeds and backend. None of its 30 returns matches the corresponding default-seed run within 10⁻⁹. The [last console summary](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/HL_logs/hl_train_console.log#L243-L247) gives another mean of 184.65 and 93.33% success. The saved checkpoint records a restoration from an iteration 7 snapshot. These artifacts leave the provenance of the published sequence unresolved. The CSV pairs the author’s values by **index** only. It makes no claim about the seeds used for that file.

The simulator sets both contact flags on touchdown when the absolute horizontal offset is below 0.6, tilt is below 0.4 radians in magnitude and both speed magnitudes are below 1. The evaluator requires each speed magnitude below 0.5. Seed 11,135 timed out on step 300 with height 0.06343, still above the 0.05 threshold, and zero contact flags. Training also requires a NumPy mean of at least 195, success of at least 85% and a minimum return above 50. Neither the published mean nor the new mean meets that target.

## Trace and checks

A dedicated worker loads Python and NumPy through Pyodide. Four pinned upstream files are checked against [sizes and SHA-256 digests](../../docs/lab/classic/luoject/files.json) before use. If verification fails, the demo stops. The author’s score list and native traces stay outside the worker.

The [stepping adapter](../../docs/lab/classic/luoject/bridge.py) adds generator suspension points to copies of `rollout`, `select_action`, `step` and `_shaping`. It evaluates each branch or returned expression once and collects the active Python frames, file, line and value. Initialization uses the original reset and parameter conversion. **Line** stops after an executed statement or test. **Step** finishes the control cycle. Continuous playback samples the action selection, state write and reward update. Only the [state write on line 117](https://github.com/Luoject/software_as_llm/blob/91053c6c12282e1c8610f4120afd04ab37bc4a03/lunar_lander_v2_PPO/lunar_lander_HS/hl_env.py#L117) moves the lander. The terrain, craft geometry and exhaust are illustrations drawn around the measured state. The NumPy simulator tests a single position against a flat pad.

The native check compared unmodified Python, Python with return probes and stepped Python. The browser check ran the production worker over all 8,937 actions, then repeated each flight with **Run to end**. Actions, episode lengths and verdicts all agreed. The largest absolute differences between Chrome and native Python were 5.11 × 10⁻¹⁵ in state, 1.25 × 10⁻¹⁴ in scores or control demands, 7.47 × 10⁻¹⁴ in step rewards and 1.14 × 10⁻¹³ in final return.

The test environment used Python 3.12.15, NumPy 2.3.5 and Chrome 159.0.8154.113 with Python 3.14.2 and NumPy 2.4.6 in the worker. The UI checks cover English and Chinese, 1440, 880, 390 and 340 px widths, live source tracking, same-seed switching, timeout, autoplay, expansion and returning from Box2D.

## Repeat the checks

Use a clean Python environment with NumPy and no Gym, plus Node, Playwright and Chromium. Run from the gallery repository. The first command fetches and verifies missing inputs. Keep the input directory dedicated to this experiment. The worker reads the same four verified source files via the localhost test fixture. The two browser checks use the [shared loopback harness](../dyno/local.mjs).

```sh
work=$(mktemp -d)
python tools/luoject-lander/native.py "$work/source" "$work/native.json"
node tools/luoject-lander/browser.mjs "$work/source" "$work/native.json" "$work/results.csv"
node tools/luoject-lander/ui.mjs "$work/source" "$work/screens"
```

Set `CHROME` to a Chromium executable when Playwright has no bundled browser. A repeat run can differ slightly in floating-point values. The browser comparison rejects absolute numerical differences of 10⁻⁹ or greater and any change in command, episode length or verdict.
