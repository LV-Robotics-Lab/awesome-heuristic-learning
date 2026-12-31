# Rulf Pen Lab · 双直径转笔

[16 mm](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rulf&seed=4024983466#pen) · [17.6 mm](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=rulf-wide&seed=4024983466#pen) · [Author’s standalone runner](https://github.com/amingclawdev/rulf-pen/tree/913911375e136894e7c7ccc2053d78e709ed642b/rulf-pen-run-06) · [Six published comparisons](https://github.com/amingclawdev/rulf-pen/blob/913911375e136894e7c7ccc2053d78e709ed642b/experiments/README.md) · [Browser results](results.json)

## Try the same release

Select pair **0304**. In round five, all 195 single moves fail and both pens hit the floor. In round six, the controller tests combinations. The curve shows the simulated pen center's height during the first 960 ms of each preview, stopping early at a floor hit. The main clock stays at zero during these tests. Use **Switch or touch** to run up to the change of phase, then step once to see the next actuator target. Both v1 and v2 are round-six menus. They select the same physical handoff on these releases.

| Pair | Release seed | R5, 16 mm | R6 v2, 16 mm | R5, 17.6 mm | R6 v2, 17.6 mm |
| --- | ---: | --- | --- | --- | --- |
| 0304 | 4024983466 | Drop 355 ms | 30.41 turns, switch 300 ms | Drop 330 ms | 30.41 turns, switch 240 ms |
| 0049 | 4019862980 | Drop 330 ms | Drop 330 ms | Drop 335 ms | Drop 335 ms |
| 0000 | 4014872751 | 30.73 turns | 30.73 turns | 30.76 turns | 30.76 turns |

**0304** 开局中，第五轮试完 195 个单动作仍未接稳。第六轮测试组合动作，16 mm 和 17.6 mm 笔分别在 300 和 240 毫秒换招。左侧曲线显示预演开始 960 毫秒内的笔心高度，若提前落地则截止，主场景在预演期间不推进。按一次“换招或接触”运行至相位切换，再单步查看新指令。**0049** 两版都落地，**0000** 维持原动作即可成功。

Each run uses a noisy camera reading, **full simulator state, known geometry and a forward model**. The reference requires hand contact, no floor hit or invalid physics, and at least ten effective net turns in 60 s. A pair passes only if both diameters pass. The optional sustained-spin test also requires three net turns in the final ten seconds.

每轮使用独立的一批开局。首两轮只在松笔时观测一次，第三轮起才利用完整仿真状态、笔径及动力学模型。第六轮在 1,024 对开局中保留原有 1,017 对成功，新增 3 对，达到 1,020 对。判定要求触过手且 60 秒内没有触地或仿真异常，有效净转至少十圈，两种笔径都通过才算一对成功。持续旋转还要求最后十秒至少转三圈。这里仅运行第五轮及第六轮的两份菜单，三组种子由作者在评测后公开，无法估计总体成功率。

The **Explain** panel shows [six paired comparisons](https://github.com/amingclawdev/rulf-pen/blob/913911375e136894e7c7ccc2053d78e709ed642b/experiments/results.csv). Each row used new starts. Only the first two challengers used one observation. Round six preserved 1,017 successes on its own 1,024 pairs and added three. The published [per-trial flags](https://github.com/amingclawdev/rulf-pen/blob/913911375e136894e7c7ccc2053d78e709ed642b/experiments/round6.csv) omit the full seed list. The browser covers the three [examples selected after evaluation](https://github.com/amingclawdev/rulf-pen/blob/913911375e136894e7c7ccc2053d78e709ed642b/rulf-pen-run-06/drops.json), which cannot estimate a success rate. Rounds one through four and K0 site validation are outside this run.

## What runs

- [prepare.py](prepare.py) checks the release manifest and the pinned upstream inputs. It uses the original reset to obtain only the seven pen coordinates and six noisy observations per release. [The browser package](../../../docs/lab/pen/rulf/) contains those inputs, the released Python files, method definitions and process declarations. No commands, chosen actions, trajectory or forecast data are loaded.
- The site retrieves [Weng’s 365-byte loop](https://github.com/Trinkle23897/beating-neural-nets/blob/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree/365b.py) on demand. SHA-256 is checked before and after Rulf's local conversion. Joint 17 receives two pose edits and the phase constant decreases by 0.750. The derived opening only supplies the starting table. This full-state controller belongs to a separate experiment from the original one-observation challenge.
- [The Python adapter](../../../docs/lab/pen/rulf/runner.py.txt) inserts suspension points in memory. The original rule functions, process order, forecast tests and scoring run in Pyodide. Live trace lines summarize executed operations. L numbers map to the unmodified `physics.py`. The calls panel uses Python entry events and the active stack. The hand receives 22 targets on the even channels at 50 Hz. Four 5 ms MuJoCo steps per command each recompute friction from current velocity.
- [The adapter](../../../docs/lab/pen/rulf/engine.js) uses the original Unitree scenes and two separate instances of [MuJoCo 3.15.0](../../mj315/README.md). The [extra bindings](state.inc) copy the complete `mjSTATE_INTEGRATION`, including the solver warm start. Restores are checked byte for byte. The controller checks that committed states match their projections.
- The [offline runner](https://github.com/amingclawdev/rulf-pen/blob/913911375e136894e7c7ccc2053d78e709ed642b/rulf-pen-run-06/run.py) computes the full baseline before attempting the rescue. Its `improve` function consumes only the first baseline check, release state and target table to decide. For the selected controller the browser calls `search` immediately after that first check, before writing a live command. It runs `actout` from the release on a rescue, or continues `control`. The R5 button runs the entire baseline separately.

页面分别建立主场景和预演场景，复制完整积分状态，逐步重算摩擦和接触。右侧展示实际执行的步骤及调用，L 行号可在原始程序 `physics.py` 中查看。原生脚本先算完基线，再用第一项检查及开局状态、动作表决定是否换招。网页拿到这项检查后直接搜索，选中就从开局执行组合动作，否则继续原控制。切至第五轮可单独运行完整基线。

## Comparison

The [18 cases](results.json) cross three starts, two diameters and three controller settings. The native run used macOS arm64, CPython 3.12.15, NumPy 2.2.6 and MuJoCo 3.15.0. Chrome 159 used Python 3.14.2 and NumPy 2.4.6. All 18 runs were repeated with the [portable backend](portable.json). The two browser backends produced identical reports apart from the backend label, including every coordinate digest. Native final trajectory hashes matched all six [author receipts](https://github.com/amingclawdev/rulf-pen/blob/913911375e136894e7c7ccc2053d78e709ed642b/experiments/acceptance.json).

- **All 18 matched** on release, first check, contact and floor steps, decisions to apply actions, final and sustained verdicts, forecast work, rescue packets and leaf reports where invoked. [commands.py](commands.py) observed native controls directly before stepping, verified the controls stayed fixed for four steps and checked that logging left the full native results unchanged. The SHA-256 digests covered all 44 channels at every write. Across all 18 runs, 54,000 control writes matched exactly. The main worlds advanced 216,000 steps and the preview worlds advanced 395,676 steps.
- **Three full coordinate digests matched**. Every comparison included 12,001 rows of 29 float64 coordinates. Fifteen runs matched the numerical checks after omitting state digests, and 15 matched to five decimal places in turns. The largest discrepancy was on 0000 at 16 mm. The first differing coordinate occurred at step 3,739. Across the full runs the largest absolute turn difference was 0.004905 or less, the largest center separation was 27.19 mm or less and the largest angle between pen axes was under 0.480 radians. Small floating-point differences in velocity-dependent friction can accumulate through contacts.
- The browser reads no reference coordinates. [browser.mjs](browser.mjs) compares the returned binary positions and decisions outside the page. It also checks the clock, unchanged positions during search, write boundaries and delay of the final verdict until all 12,000 steps are complete.

浏览器与原生对照覆盖 3 组开局 × 2 种笔径 × 3 种控制设置。全部 18 局的 44 通道控制指令、接触和落地时刻、动作切换、组合决策、成败及持续旋转判定均一致。完整坐标哈希有 3 局一致。0000 标准笔从第 3,739 步起出现数值差异，最大笔心距离约 27.18 毫米，笔轴夹角最大约 0.480 弧度，最终有效圈数最大相差约 0.004904。每个版本都独立计算摩擦和动力学。另用便携后端复跑全部 18 局，两种浏览器后端的所有轨迹哈希与控制摘要均相同。

## Repeat locally

Use a reviewed checkout of [Rulf Pen Lab](https://github.com/amingclawdev/rulf-pen/tree/913911375e136894e7c7ccc2053d78e709ed642b) and the pinned [Unitree inputs](https://github.com/Trinkle23897/beating-neural-nets/tree/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree), including the Git LFS content of `scene.npz`. With Python 3.12 and the author's `requirements.lock` environment, run from the gallery repository root. The prepared upstream inputs stay in the local checkout. Keep Python assertions enabled.

~~~sh
RULF=/path/to/rulf-pen
WENG=/path/to/unitree
RUNNER="$RULF/rulf-pen-run-06"
OUT=$(mktemp -d)
(cd "$RULF/experiments" && python3 -IB check.py)
(cd "$RUNNER" && python3 -IBS prepare.py --from-dir "$WENG")
python3 -IB tools/pen/rulf/prepare.py "$RUNNER"
cp "$WENG/365b.py" "$OUT/"
nice -n 12 python3 -IB "$RUNNER/run.py" --version v2 --pair all --scene both --output-dir "$OUT/traces" > "$OUT/native-v2.json"
nice -n 12 python3 -IB "$RUNNER/run.py" --version v1 --pair all --scene both > "$OUT/native-v1.json"
nice -n 12 python3 -IB tools/pen/rulf/commands.py "$RUNNER" "$OUT"
~~~

Serve `docs/` at a loopback origin. With Node 26, Playwright and Chrome installed, use the following commands in the same shell. Set `PLAYWRIGHT` to an absolute module path if necessary. The browser tests intercept the authorized motion file from this local directory and block remote requests. The optional `classic` navigation test also needs [PR 22’s 1000b.py](https://github.com/bingj1e/beating-neural-nets-fork/blob/471f12247e3c43930d56d27bc1a8316595e73304/unitree/1000b.py) beside `365b.py` in `$OUT`.

~~~sh
SITE=http://127.0.0.1:8000/
nice -n 12 node tools/pen/rulf/browser.mjs "$SITE" "$RULF" "$OUT" "$OUT/results.json"
nice -n 12 node tools/pen/rulf/browser.mjs "$SITE" "$RULF" "$OUT" "$OUT/portable.json" scalar
nice -n 12 node tools/pen/rulf/screen.mjs "$SITE" "$OUT" main
nice -n 12 node tools/pen/rulf/screen.mjs "$SITE" "$OUT" bad
nice -n 12 node tools/pen/rulf/screen.mjs "$SITE" "$OUT" classic
~~~

The engine can be checked with `python3 tools/pen/rulf/build.py /path/to/wasi-sdk /path/to/mujoco /path/to/libccd` using [the shared build prerequisites](../../mj315/README.md). The build appends `state.inc` in a temporary directory. It leaves the shared solver unchanged.

Rulf Pen Lab contributors retain the [Apache-2.0 license](../../../docs/lab/pen/rulf/LICENSE) and [notice](../../../docs/lab/pen/rulf/NOTICE). See [upstream terms](../../../docs/lab/pen/rulf/UPSTREAM.md), [third-party credits](../../../docs/lab/pen/rulf/THIRD_PARTY.md) and [Unitree notices](../../../docs/lab/pen/LICENSE.txt). Weng's evaluator, original motion, derived motion and scene archive are external inputs.
