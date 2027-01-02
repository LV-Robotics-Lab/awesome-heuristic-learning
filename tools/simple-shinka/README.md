# SimpleShinka on BipedalWalker

[Run seed 0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&policy=simple-shinka&start=0#classic) · [Controller](https://github.com/the-puzzler/program_synth_llm/blob/74d7b80b94d1737f2c62e3278b2f1390975565f3/src/program_synth/policy.py) · [Evaluation](https://github.com/the-puzzler/program_synth_llm/blob/74d7b80b94d1737f2c62e3278b2f1390975565f3/src/program_synth/loops/bipedal_fitness_loop.py) · [Paired results](results.csv)

How far can a walker get without reading its leg angles, foot contacts or range sensors? Matteo’s [program search](https://the-puzzler.github.io/share/optimiser-i-hardly-know-er.html) produced a 699-byte rule that uses only torso pitch, pitch rate and two velocity components. Step through the code to see those four inputs become four intermediate values and then four motor commands. Only the physics step moves the body.

## Distance and return

The [selection rule](https://github.com/the-puzzler/program_synth_llm/blob/74d7b80b94d1737f2c62e3278b2f1390975565f3/src/program_synth/loops/bipedal_fitness_loop.py#L713-L757) ranks by average distance, breaking ties by average distance per step. Its defaults allow 6,000 steps on seeds 0, 1 and 2. Gymnasium normally ends the episode after 1,600 steps and charges for motor effort. Use **Step 1600** to pause at that point and **Finish run** to run the full evaluation from reset.

| Seed | Distance at 1,600 | Steps to finish | Distance at finish | Final return |
| --- | ---: | ---: | ---: | ---: |
| 0 | 22.14 m | 5,079 | 84.01 m | −144.20 |
| 1 | 25.99 m | 5,127 | 84.02 m | −147.65 |
| 2 | 26.88 m | 5,001 | 84.03 m | −136.05 |

All three reach the finish line under the search budget. None finish under the normal time limit. These results measure the released program on the three default evaluation seeds. They do not measure how often a fresh search discovers an equally good program.

## Reproduction

The page requests `policy.py` at commit `74d7b80b94d1737f2c62e3278b2f1390975565f3` and checks its SHA-256 before use. The program stays upstream. A network connection is required. A [restricted arithmetic interpreter](../../docs/lab/simple-shinka/engine.js) reads the eight tanh expressions and evaluates their sums and products in source order. It preserves NumPy 2 sensor scalar rounding and Python float outputs. The browser supplies the length check, the four-input slice, return and evaluator clipping. It never evaluates arbitrary downloaded code. The live trace records actual branches, feature calls, clipping and Box2D operations.

The browser uses the existing [BipedalWalker physics adapter](../../docs/lab/classic/box/physics.js) and the [Box2D 2.3.10 WebAssembly build](../../docs/lab/koriwalker/NOTICE.md) with a 6,000-step time limit. The only bundled scenario data are the two PCG64 initialization integers per seed. Both runners construct the terrain and recompute feedback throughout.

Across 15,207 control steps the WebAssembly runner in Node 26 matched every native 24-element observation and horizontal position. Maximum absolute command difference was under 4 × 10⁻¹⁶. Chrome matched all three finish steps and cumulative returns within 10⁻⁸ at step 1,600 and at the finish, on English desktop and Chinese mobile layouts. The native test used CPython 3.12 on macOS arm64 with the [original lockfile](https://github.com/the-puzzler/program_synth_llm/blob/74d7b80b94d1737f2c62e3278b2f1390975565f3/uv.lock) versions. Other Box2D builds may diverge.

From this directory, use a clean Python 3.12 environment and the downloaded [pinned source file](https://raw.githubusercontent.com/the-puzzler/program_synth_llm/74d7b80b94d1737f2c62e3278b2f1390975565f3/src/program_synth/policy.py).

```sh
python3 -m pip install gymnasium==1.2.3 numpy==2.3.5 Box2D==2.3.10 pygame==2.6.1
work=$(mktemp -d)
python3 reference.py /path/to/policy.py "$work"
node test.mjs /path/to/policy.py "$work" > "$work/results.csv"
```

With Playwright and Chrome available, serve the site’s `docs` directory on localhost and run `node ui.cjs http://localhost:4322/`. This checks all seeds, the guide, source, call list and switching between BipedalWalker controllers.

## 中文

程序只读躯干的四个观测，先计算四项特征，再控制两侧的髋和膝。点击 **第 1600 步** 查看 Gymnasium 常规时限内的位移，点击 **跑到终点** 从初始状态重跑作者的评测。作者优先比较平均位移，打平时再比较每步位移，最多允许 6,000 步。三个默认种子都能在延长的时限内到达终点，但都没能在 1,600 步内走完，计入电机消耗后的回报也都为负。原始程序需联网载入并通过摘要校验。
