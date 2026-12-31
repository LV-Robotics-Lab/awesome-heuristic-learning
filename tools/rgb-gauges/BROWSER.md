# Acrobot · six rows of RGB

[Open the three comparisons][live] · [Initial rule][a] · [Reversal][reverse] · [All 2,800 results](browser.csv) · [Checks and digest differences](browser.json) · [Interface checks](ui.json)

On one standard start the first pair reaches the line in **76 vs 64 steps**. Try the [third pair on a different start][reverse]. The program developed with training feedback takes **77** steps, the rules-only version **64**. The three pairs improve on average. Any particular start can go the other way.

进入页面后可点选左侧两台双摆中的任意一台，核对它的输入图、调用和动作。用「调用」看一次实际计算，再点「单步」实算一拍，或者直接「跑完」。切换到第 3 对，选 [4031476163120155714][reverse]，可看到 C 组用 77 步，B 组用 64 步。这里的 B、C 指**开发时**有无训练成绩反馈。两组运行时都只能读到本拍的六行 RGB 仪表图。它们共用 400 个测试开局，独立开发实验只有三对。

## Reading the display

- **A** is the starting rule. **B** and **C** received the same public rules and two revision rounds. Each round had a 4,096-byte ceiling and a soft 120-second budget. Only C saw the training report before each rewrite. [The study protocol][protocol] gives the split and development constraints. This page runs the seven frozen programs.
- Both lanes start in the same state. Each has its own Gymnasium instance and its own policy variables. Only the elbow is driven. The task is to lift the tip above height 1 within 500 steps. The cost is the number of steps for a win and 501 otherwise. The judge's score equals 501 minus the cost. The dashed horizontal line marks the threshold.
- The 257-column canvas contains the 4,626 exact input bytes converted to opaque RGBA. Column markers are enlarged for readability. Tap a row to see its column index and value. The arm drawing, motion trail and height derive from simulator state and are for inspection. The policy sees no simulator state, goal flags, other lane or playback frames.
- **Call** stops after a measured read, branch, plan update, prediction, decision or physical step. **Step** completes the decisions of both active lanes, then advances each once. Numeric playback alternates a decision with an actual 0.2 s step. The RGB strip stays on the observation that produced that command. White dashed links indicate a sensor estimate or a policy prediction before the actual move. High and low bars are +1 and −1 candidate torques. Only the first command is applied. **Finish** continues in short batches and can be paused. No saved trajectory drives this view.
- **Calls** gives actual Python stacks, first outputs and site counts for repeated helpers. Conditional counts are grouped by site. **Original** opens the selected program. A trace row takes you to its source line. **Follow** also follows the judge. Gymnasium steps are atomic and the four derivative calls of each Runge–Kutta update can be inspected after the step.

## Development pairs

| Pair | Standard B | Standard C | B − C | Wider B | Wider C | B − C |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 73.08 | 65.18 | 7.90 | 69.49 | 67.39 | 2.10 |
| 2 | 67.71 | 63.43 | 4.28 | 67.43 | 63.58 | 3.85 |
| 3 | 70.48 | 64.99 | 5.49 | 67.55 | 65.54 | 2.01 |

These are the browser means over 300 standard and 100 wider starts, also reproduced natively for the six revised programs. In the first wider comparison, C is faster 45 times, tied 8 times and slower 47 times. It still saves 2.10 steps on average. A averages 91.92 and 95.11 in Chrome. The [native table](README.md) has 91.90 for A on the standard starts.

## Numerical checks

The source is pinned to [baryon/heuristic-learning-lab][study]. The [judge][judge] wraps [Gymnasium 1.2.3][gym] in both environments. Browser results use Chrome 159.0.8154.113, Python 3.14.2 and NumPy 2.4.6. Local results use arm64 macOS, Python 3.12.15 and NumPy 2.4.1. The author's archive reports CPython 3.14.4 on x86-64 Linux.

| Comparison | Agreement |
| --- | ---: |
| Browser with pauses vs ordinary browser execution, whole episodes | 2,800 / 2,800 |
| Browser with pauses vs original on each current browser RGB input, action and reason | 198,646 / 198,646 |
| Browser vs native torque on identical native input histories | 198,641 / 198,641 |
| Independent browser vs native step count | 2,799 / 2,800 |
| Independent browser vs author step count | 2,798 / 2,800 |
| Browser vs native complete RGB, action and reason digest | 2,793 / 2,800 |
| Browser vs author complete RGB, action and reason digest | 2,793 / 2,800 |
| Native vs author complete RGB, action and reason digest | 2,793 / 2,800 |

All 2,800 runs reached the target in each environment. For the same-input test, 2,793 independent browser runs already received exactly the native RGB stream. For the other seven, a fresh copy of the unmodified program received the 1,779 corresponding native frames in order. All 2,800 resulting digests matched native Python. The live browser program used its own measurements throughout.

The only independent browser/native length difference was A on [8288083644044454022][drift]. Both chose the same torques for the first 305 steps. Native Python stopped there. Chrome and the author took 310. Matching the length does not guarantee an identical trace. Following the [original hash format][runner], each step contributes the input RGB bytes, an ASCII JSON array of the integer and original reason, and LF. The author published a digest for each episode. If it differs, that digest alone cannot say which fields changed. [The JSON summary](browser.json) lists the union of the discrepancies.

All 400 browser starts reproduced the four native reset state values and the full initial RGB image byte for byte. On [stress start 2108742464830733641][ulp] one float32 spacing unit separates the unquantized public observation from its native counterpart. No field is overwritten to compensate. The runtime verifies state bytes and the image hash and allows at most one spacing unit in each unquantized observation component.

The in-browser harness does not emulate the original Linux process restrictions or response-time budget. The T2 Python files load from their pinned public source into a dedicated worker. Each must match [the byte counts and SHA-256 hashes](../../docs/lab/classic/gauges/release.json). Source retrieval failure is reported to the viewer. See [distribution notices](../../docs/lab/classic/gauges/NOTICE.txt). No T2 Python file is included here.

## Reproduction

Use a pinned checkout in `SRC` and a Python 3.12 environment in `PY` containing [the T2 requirements][deps]. Run the following from this directory with Node.js, Chrome and Playwright Core. `PLAYWRIGHT` may point to an existing Playwright module. Numeric files are produced outside the site. Keep the phases sequential.

```sh
W=$(mktemp -d)
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
"$PY" -IB package.py "$SRC"
nice -n 12 "$PY" -IB gauge_native.py "$SRC" "$W/native"
nice -n 12 node browser.mjs "$W/native" "$W/plain"
nice -n 12 node browser.mjs "$W/native" "$W/live" --instrumented
"$PY" -IB summarize.py "$W/plain" "$W/live" "$W/report"
nice -n 12 node ui.mjs "$W/ui"
```

Use `--quick` on `gauge_native.py` for nine starts including counterexamples. `--resume` on the episode commands reuses checked rows with the same metadata. `package.py` verifies source blobs, wheel records and the installed browser package. Add `--write` only to rebuild the local archive, licenses, start checks and hashes. ZIP byte identity can depend on zlib. Only vector multiprocessing and shared-memory imports are removed from the Gymnasium package initializers. The actual Acrobot, reset, integration and scoring implementations remain intact.

[live]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&policy=gauges&gauge=B1_2&start=3088134597945439696#classic
[a]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&policy=gauges&gauge=A&start=3088134597945439696#classic
[reverse]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&policy=gauges&gauge=C3_2&start=4031476163120155714#classic
[drift]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&policy=gauges&gauge=A&start=8288083644044454022#classic
[ulp]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&policy=gauges&gauge=C1_2&start=2108742464830733641#classic
[study]: https://github.com/baryon/heuristic-learning-lab/tree/9ae18a8eebc8bdd60ec41d7883fb6c76f64fe474/experiments/feedback
[protocol]: https://github.com/baryon/heuristic-learning-lab/blob/9ae18a8eebc8bdd60ec41d7883fb6c76f64fe474/experiments/feedback/protocol.md
[judge]: https://github.com/baryon/heuristic-learning-lab/blob/9ae18a8eebc8bdd60ec41d7883fb6c76f64fe474/experiments/feedback/task/judge.py
[gym]: https://github.com/Farama-Foundation/Gymnasium/blob/v1.2.3/gymnasium/envs/classic_control/acrobot.py
[runner]: https://github.com/baryon/heuristic-learning-lab/blob/9ae18a8eebc8bdd60ec41d7883fb6c76f64fe474/.agents/skills/learn-observable-task/scripts/run.py#L81-L105
[deps]: https://github.com/baryon/heuristic-learning-lab/blob/9ae18a8eebc8bdd60ec41d7883fb6c76f64fe474/experiments/feedback/requirements.txt
