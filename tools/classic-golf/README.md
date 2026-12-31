# Policy Golf · Classic control

[CartPole](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=cart&policy=golf&start=300172#classic) · [Acrobot](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&policy=golf&start=300130#classic) · [MountainCar](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=mountain&policy=golf#classic) · [MountainCarContinuous](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=continuous&policy=golf#classic) · [Pendulum](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=pendulum&policy=golf#classic)

**How much does one step matter?** Run Acrobot on **300130** and then **300145**. The tip crosses the line in both runs. Only the first run passes. Each step before the crossing costs one point and the crossing earns zero. Step 101 gives −100, just enough. Step 102 gives −101.

**试试只晚一步会怎样。** 在 Acrobot 选择 **300130** 和 **300145** 两个开局，点「跑完」。两次末端都越过了高度线。第一局第 101 步越线，总回报 −100，刚好达标。第二局第 102 步越线，回报 −101，晚了一步。点「调用」可逐次查看实际求值的四个积分斜率，点源码行号可查看它们对应的原始代码。

## What runs

The browser runs [tantansir’s five Python files](https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks) byte for byte. Each takes the fresh environment observation. The [evaluator](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/common.py#L103-L114) converts discrete outputs with `int` and reshapes continuous outputs to float32 before clipping. [Gymnasium 1.4.0](https://github.com/Farama-Foundation/Gymnasium/tree/v1.4.0/gymnasium/envs/classic_control) supplies `make`, seeded reset, dynamics, rewards, termination and the time-limit wrapper. Canvas illustrates the resulting simulator state. The controller has no access to those drawings.

| Task | Bytes | Per-run test | Author | Native | Chrome¹ |
|---|---:|---|---:|---:|---:|
| CartPole-v1 | 25 | Return ≥ 475 | 500 | 500 | 500 |
| Acrobot-v1 | 22 | Return ≥ −100 | 458 | 458 | 458 |
| MountainCar-v0 | 37 | Return ≥ −110 | 500 | 500 | 500 |
| MountainCarContinuous-v0 | 20 | Return ≥ 90 | 500 | 500 | 500 |
| Pendulum-v1 | 29 | At step 200, cos θ > .99 and absolute angular speed < 1 | 500 | 500 | 500 |

¹ Counts are out of 500 per task, on the [study starts](https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311#readme) **300000–300499**. Both Chrome runtimes produced the same counts. The extra seeds 1000–1049 for comparison with other Classic controllers are outside this table. The [published results](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/verified.json) include aggregates and up to [40 failure IDs per task](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/common.py#L117-L127). All 40 Acrobot IDs matched. **300465 and 300487** are two additional failures identified independently in these runs.

The [Python bridge](../../docs/lab/classic-golf/bridge.py) keeps the original `CLASSIC` table and the Classic branch of `episode`. It loads the verified policy from memory and adds pauses after setup, policy return, action conversion, the environment update and the success test. CPython monitoring records selected live frame chains, operands, calls and returns. The Gymnasium environment classes and their numerical functions are unmodified. The browser bundle excludes multiprocessing and its imports from two vector package initializers. It uses neither a renderer from Gymnasium nor an episode recording.

- **Call** inspects one executed operation. The dynamics row shows the incoming local variables. A return row shows computed results. Under **Calls**, choose a particular derivative evaluation to see the state at that visit.
- **Step** advances a physical step. **Finish** computes the remainder. **Go** computes up to the requested step or reviews an already computed step. The slider is limited to this run’s history. The speed selector changes display cadence only.
- **Try one action** copies the selected state into two environments. The green branch follows the program. Amber replaces the first command, then follows the same program. A branch runs for 12 Acrobot steps or 24 other steps, or until termination. Earlier states are reconstructed by re-evaluating the seed. The scored run remains untouched.
- **Original** shows the policy, evaluator, selected environment and time-limit source. Selecting a line reference opens the corresponding file.

## What matched

Each runtime matched native Python on all **2,500** final verdicts, terminations and time limits. All initial states and observations were identical. Two comparisons isolate the effect of feeding the policy exactly the same inputs.

| Comparison with CPython 3.12.15 and NumPy 1.26.4 | Site runtime | Optional NumPy 1.26.4 |
|---|---:|---:|
| Applied actions equal on fixed native inputs | 519,521 / 519,521 | 519,521 / 519,521 |
| Whole action sequences equal in closed loop | 1,999 / 2,500 | 2,410 / 2,500 |
| Whole observation sequences equal in closed loop | 1,488 / 2,500 | 2,399 / 2,500 |
| Returns numerically equal in closed loop | 2,000 / 2,500 | 2,439 / 2,500 |
| Largest absolute Pendulum return difference | 2.41 × 10⁻⁵ | 1.18 × 10⁻¹¹ |

- **CartPole 300172** first differs in observed values on step 179. Enter **417** and select **Go**. In this check, Chrome chose left and native Python chose right. The two runs differ on 40 actions and both score 500.
- **Acrobot** has 11 runs with small observation differences. All applied actions match. With the site runtime, differences on the same input before integer conversion reach 1.37 × 10⁻⁷.
- **MountainCar** has identical observations in both modes. The optional runtime also matches all 74,811 continuous-car states. On the site runtime, maximum continuous-car state difference is 2.39 × 10⁻⁶.
- **Pendulum** amplifies small angle differences near horizontal when dividing by the cosine. The maximum applied torque difference is 3.10 × 10⁻⁵ N·m on the site runtime and 1.50 × 10⁻⁸ N·m on the optional one. All final verdicts match.

**逐步核对。** 两套浏览器执行环境的 2,500 局终止步数和达标判定都与原生一致。在相同的 519,521 组输入上，限幅或取整后的动作也都相同。独立闭环时，浮点差异会反馈到后续动作。可查看 CartPole 的 **300172**，在「前往」中输入 **417**。此次比对中，原生向右、Chrome 向左，最终都拿到了 500 分。两个浏览器版本分别使用站内 NumPy 2.4.6 和按需加载的 1.26.4。选择「试改一步」会复制出两条轨迹，只改黄色分支的首个动作，两条分支均不计入正式成绩。

[Site summary](checks.json) · [Site per-run CSV](results.csv) · [Optional runtime summary](checks-312.json) · [Optional runtime per-run CSV](results-312.csv)

In the CSVs, `raw` refers to policy output, `action` to the evaluator’s applied command, `obs` to the next sensor vector and `state` to the internal physical state. `first_*` is one-based, with zero for no observed discrepancy. `fixed_*` is calculated in a separate worker after the closed-loop worker terminates. Its inputs come solely from the native trace. Each closed-loop task takes only a task name and seed. No reference trajectories enter the interactive controller.

## Reproduce

Use Python 3.12 with [these packages](requirements.txt), Playwright and Chrome. The recorded checks used arm64 CPython 3.12.15, Node 26.15.0, Playwright 1.62.1 and Chrome 159.0.8154.113. Serve `docs/` locally. Run these commands at the repository root, with `SITE` pointing to the local server and `PLAYWRIGHT` pointing to the Playwright package if needed.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export SITE=http://127.0.0.1:8000/
d=$(mktemp -d)
python -IB tools/classic-golf/native.py "$d/native.jsonl.gz"
node tools/classic-golf/compare.mjs "$d/native.jsonl.gz" "$d/site"
node tools/classic-golf/compare.mjs "$d/native.jsonl.gz" "$d/compat" 312
PYTHON=$(command -v python) node tools/classic-golf/branch.mjs
node tools/classic-golf/ui.mjs
```

[Branch checks](branch.py) exercise one change on each task and re-evaluate the prefix from a later time. All 216 branch transitions per runtime had matching termination flags. The maximum absolute discrepancy across states, commands and rewards was below 6 × 10⁻⁸ on the site runtime and 3 × 10⁻¹⁶ on the optional runtime.

With a checkout of `tantansir/policy-golf` at `27be6f38f7f6bae18d95d5cf1020db3eb769c311`, preserving original line endings, `python -IB tools/classic-golf/audit.py /path/to/policy-golf` checks the published aggregates and disclosed failures. `python -IB tools/classic-golf/package.py /path/to/policy-golf` verifies the Git blobs, installed wheel records and rebuilt browser bundle. The `--write` option regenerates it. `gym.bin` is a ZIP of Python modules and license texts, stored with a fixed entry order and timestamps. [Checksums](../../docs/lab/classic-golf/release.json) cover the original programs, evaluator and bundle.

## Runtime and attribution

The default uses the site’s Python 3.14.2 and NumPy 2.4.6. The [optional runtime](../../docs/lab/py312.js) uses Pyodide 0.26.4, Python 3.12.1 and NumPy 1.26.4. Select **Load NumPy 1.26.4** or add `&golfPy=312` before `#classic`. The loader checks 25,738,405 bytes across six SHA-256-pinned files before execution. It tries jsDelivr’s default, Gcore and Fastly routes. Networks that block all three need the local cache. No remote Python runtime files are packaged here.

For an optional local cache, run `python -IB tools/classic-golf/runtime.py --fetch` before disconnecting. Run it without `--fetch` to verify existing files. The browser reads that cache only on loopback. To test public delivery, `node tools/classic-golf/cdn.mjs 0` checks real cross-origin downloads from an isolated HTTPS test page. Arguments `1` and `2` disable the earlier hosts and exercise fallback.

[Policy Golf · MIT](../../docs/lab/classic-golf/LICENSE-golf.txt) · [Gymnasium · MIT](../../docs/lab/classic-golf/LICENSE-gymnasium.txt) · [typing_extensions](../../docs/lab/classic-golf/LICENSE-typing_extensions.txt) · [Pyodide 0.26.4](https://github.com/pyodide/pyodide/blob/0.26.4/LICENSE) · [CPython 3.12.1](https://github.com/python/cpython/blob/v3.12.1/LICENSE) · [NumPy 1.26.4](https://github.com/numpy/numpy/blob/v1.26.4/LICENSE.txt)
