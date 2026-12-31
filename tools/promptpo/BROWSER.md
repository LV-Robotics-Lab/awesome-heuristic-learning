# PromptPO in the browser

[Reacher](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=reach&round=5&seed=0#promptpo) · [Swimmer](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=swim&round=5&seed=0#promptpo) · [Ant with a changed winner](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=ant&round=5&seed=52#promptpo) · [Same Ant start with the Arm64 check](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=ant&round=5&seed=52&trig=arm64#promptpo)

Pick a seed and use **To action** to see the next motor commands while the body is still at the measured pose. **Apply action** advances MuJoCo. **Score step** adds the reward. **Run R1** or **Run R5** resets both the controller and the simulation at the same seed. At the end the page compares the live return to the [native trial](paired.csv). **Values** exposes observations, initial fields, actions and simulator state. **Original** links to the current line. **Calls** opens the observed call paths.

选择种子后，点“算出动作”可在物体还没动时检查关节指令。“执行动作”推进物理仿真，“本步计分”累加回报。切换至另一轮会重置控制器和环境，保留起点。点“数值”查看输入、策略初始字段和物理状态。“原始代码”和“调用”用来核对实际执行的语句与调用关系。到达终局后才读取同一种子的原生回报并显示差值。

## Six paired tests

The [released Python policies](https://github.com/Stephanehk/PromptPO/tree/d025b783dd6d20cd31f84d42ce19b65388e855a6/representitive_policies) are variant 1, ng10, from rounds 1 and 5. Each runs on Gymnasium v5 seeds 0–63 with a new policy instance per reset. These are simulator tests of fixed programs. They do not repeat the search in the [paper](https://arxiv.org/abs/2605.30719), use an LLM service or test hardware. Each win is a strictly higher return from the round 5 policy on the same start.

| Environment | Steps in both rounds | Native R1 / R5 | Chrome R1 / R5 | Wins, native / Chrome | Exact action streams | Largest return difference |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reacher | 6,400 | −4.969 / −3.881 | −4.969 / −3.881 | 63 / 63 | 38/128 | 4.44 × 10⁻¹⁵ |
| Swimmer | 128,000 | 302.890 / 314.087 | 302.890 / 314.087 | 59 / 59 | 128/128 | 0 |
| Hopper | 128,000 | 997.558 / 997.605 | 997.558 / 997.605 | 64 / 64 | 128/128 | 0 |
| Ant | 126,040 | 735.038 / 635.887 | 735.038 / 667.773 | 25 / 32 | 0/128 | 480.55 |
| HalfCheetah | 128,000 | 84.479 / −197.188 | 84.773 / −205.939 | 0 / 0 | 64/128 | 744.57 |
| InvertedDoublePendulum | 1,138 | 53.447 / 88.734 | 53.447 / 88.734 | 61 / 61 | 128/128 | 0 |

[Native method](README.md) · [Per-run browser measurements](browser.csv) · [Maxima and seed lists](browser.json)

Native Python and Chrome ran independently through all **517,578 steps**. All 768 initial observation digests, stopping steps, terminations and time limits matched. The digests cover little-endian binary64 values. An exact action stream means every action in the episode hashed identically. At each step, the test compared observations, positions, velocities, extra sensor inputs and both reward calculations. On seed 0 it also checked all render geometry centres, rotation matrices and joint anchors at reset and after every step. Neither test compares rendered pixels.

In a separate test, a fresh policy in the browser saw the native inputs in their original order. All components matched on 503,412 of 517,578 actions. The largest component discrepancy on equal inputs was 4.44 × 10⁻¹⁶. This tests policy arithmetic alone. In a closed loop each new observation comes from the browser's own simulation.

- **Ant.** In the default NumPy setting 25 of 64 seeds changed winner. On seed 52, round 5, the first action discrepancy came at step 18. The native return was 761.329 and Chrome produced 280.775. The largest action discrepancy on this rollout reached 0.0658.
- **HalfCheetah.** On [seed 0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&round=5&seed=0#promptpo), round 5 returned −316.448 natively and −1,061.014 in Chrome. Even round 1 had different returns with identical commands. That policy uses a clock without observation feedback.
- **InvertedDoublePendulum.** All final returns and action digests agreed. The largest individual observation discrepancy was 1.11 × 10⁻¹⁶.

六项任务共 768 局、517,578 步。初始观测和停止条件均相符。默认浏览器中，四足机器人 Ant 的 64 组对决有 25 组胜负发生变化。半身猎豹的整局回报最多相差 744.57。固定原生输入检验策略算术，与用浏览器自己的反馈重新跑完整局，回答的是两个问题。后者会累积差异。

## Numerical checks

**Reset sampling.** Each seed initializes NumPy PCG64. For the uniform draws in these six tasks, the browser rounds the affine transform once using `math.fma`. The [rational check](rounding.py) found 0 differences from native arm64 across 12,288 values with one rounding, versus 5,801 with two. The draw order, ranges, normal samples and any rejection loops belong to the Gym code. The [separate stock-Pyodide check](unfused-reset.json) shows the effect of skipping that reset adapter, including two changed Swimmer winners. See [rounding measurements](rounding.json).

**Arm64 check.** The [optional binding](../../docs/lab/promptpo/phase.py) routes only the submitted Ant and HalfCheetah policies' sine and cosine calls through the existing [phase functions](../mj36/trig.c). HalfCheetah also switches the solver to that file's wide-angle hinge path. The policy files, parameters, Gym task code, stopping rules, seeds and reward calculations are unchanged. In [256 new runs](arm64.csv) with these settings all 254,040 controls, observations, joint states and rewards matched numerically, including the seed 0 geometry checks. [Summary](arm64.json). The difference between Gym and the submitted scorer within one run reached 4.44 × 10⁻¹⁶ for Ant. These observations do not establish a unique cause for the default divergence or guarantee the same results on other builds.

默认模式使用浏览器 NumPy 计算策略。可选的 Arm64 对照切换策略中的正余弦函数，半身猎豹还会切换求解器对大角度的处理。在本次 256 局复核中，动作、观测、关节状态和逐步回报均与原生程序逐值相同。这个实验没有确定默认差异的唯一成因。

## Program and scene

The [worker](../../docs/lab/promptpo/engine.js) requests exactly four pinned Python files per task on demand. Both policies, the observation builder and reward function come directly from the author repository. The gallery holds [digests](sources.json) rather than the source files. Each download must match its hash and byte count before execution. A failure to obtain matching bytes stops loading. The [online test](live.json) requested all 24 files.

The [Python bridge](../../docs/lab/promptpo/bridge.py) runs the complete Gymnasium v5 task file. It takes the original `reset`, `set_state`, `do_simulation`, `_step_mujoco_simulation`, `dt`, `get_body_com` and `state_vector` methods from the base class. It supplies the browser constructor, model buffers, seeding, package names and space metadata. The driver enforces the registered time limit alongside the task's own terminal flag. The project scorer and Gym both run on every transition.

Each policy has two separate instances. A generator built from the original method's syntax tree yields at assignments, branches, loop visits and returns. This instance appears as `act*`. The original `act` supplies the actual command. Their arrays must agree in shape, dtype and values before physics advances. Python's `sys.monitoring` observes calls from the watched frames. Consecutive equal call paths are counted. Library and binding calls mark the inspection boundary. The gallery does not trace individual NumPy kernels or internal solver instructions.

The [3D view](../../docs/lab/promptpo/stage.js) reads pose buffers after reset and each real step without adding a forward pass. Camera, material, track marks and display speed are presentation choices. Stepping back inspects already executed events of the current run. Reset creates a fresh simulation state. The [native return table](../../docs/lab/promptpo/returns.json) contains only totals and stopping metadata, and is requested by the view after a live terminal. The controller and solver receive no reference trajectory.

## Reproduce the comparisons

Use an Apple silicon Python 3.12 environment with the [same native dependencies](README.md), Node with Playwright, and Chrome. The recorded browser used 159.0.8154.113, Pyodide Python 3.14.2 and NumPy 2.4.6. Commands start at the gallery repository root. Set `PP_SRC` to the pinned PromptPO checkout and `CHROME` to the Chrome executable, or omit `CHROME` for Playwright's Chromium.

```sh
export PP_SRC=/path/to/PromptPO
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
RUN=$(mktemp -d)
python tools/promptpo/reference.py "$PP_SRC" "$RUN"
node tools/promptpo/live.mjs
node tools/promptpo/browser.mjs "$RUN" > "$RUN/browser.csv"
python tools/promptpo/compare.py "$RUN/browser.csv"
PP_ARM=1 node tools/promptpo/browser.mjs "$RUN" ant cheetah > "$RUN/arm64.csv"
python tools/promptpo/compare.py "$RUN/arm64.csv" --partial
node tools/promptpo/trace.mjs "$RUN/browser.csv"
PP_ARM=1 node tools/promptpo/trace.mjs "$RUN/arm64.csv" ant cheetah
node tools/promptpo/ui.mjs "$RUN/browser.csv" "$RUN/arm64.csv"
node tools/promptpo/navigation.mjs
```

[reference.py](reference.py) verifies each native row against the original [paired results](paired.csv) before writing temporary binary arrays. [browser.mjs](browser.mjs) checks native inputs and independent episodes with [audit.py](audit.py). Set `PP_UNFUSED=1` for the extra reset experiment. Only [live.mjs](live.mjs) insists on online access when `PP_SRC` is set. The other tests can fulfill the pinned source requests locally with the same byte checks.

[trace.mjs](trace.mjs) independently checks statement order, current input, calls, pause boundaries, pose timing, score accumulation, stopping, initial and command digests with the regular UI driver. The [interface test](ui.json) checks actual buttons, previous-step images, selected source lines, live playback, scoring and narrow layouts in both languages.

[Default trace checks](trace.json) repeated 768 episodes and 517,578 control steps, covering 11,036,649 trace stops and 518,346 pose reads. [Arm64 trace checks](trace-arm.json) repeated 256 episodes and 254,040 steps with another 5,071,768 stops. Each episode agreed with the corresponding untraced browser run on its action digest, return and stopping condition. Seed coverage leaves some branches untested. The trace never reached lines 28–31 in Reacher round 5, 47 and 78–79 in Hopper round 1, or 59 in Hopper round 5.

开启逐行跟踪后，浏览器复跑了默认模式的 768 局和可选模式的 256 局。各局动作摘要、回报和终止条件都与相应的无跟踪浏览器实验一致。上述未命中的源码行不在本次核验范围内。

[Navigation tests](navigation.json) verified the seven related menu routes and checked all seven headers across 18 widths in both languages.

## Build and attribution

[Gymnasium 1.2.3](https://github.com/Farama-Foundation/Gymnasium/tree/v1.2.3/gymnasium/envs/mujoco) supplies the Python tasks, XML and models under its [MIT license](../../docs/lab/vendor/mj36/Gymnasium-LICENSE.txt). The solver uses the [shared MuJoCo 3.6.0 recipe](../mj36/build.py), with extra [read-only fields](fields.c) and a runtime switch between the two existing trigonometric paths. Rebuild with WASI SDK 35 and local Git checkouts containing the revisions named by that recipe.

```sh
python tools/promptpo/solver.py /path/to/wasi-sdk-35 /path/to/mujoco /path/to/libccd
python tools/promptpo/assets.py "$PP_SRC"
python tools/promptpo/rounding.py
```

[MuJoCo license](../../docs/lab/vendor/mujoco-LICENSE.txt) · [Third-party licenses](../../docs/lab/vendor/mj36/LICENSES_THIRD_PARTY.md) · [libccd license](../../docs/lab/vendor/mj36/libccd-LICENSE.txt) · [Three.js license](../../docs/lab/vendor/three-LICENSE.txt)
