# Rulf Go2 · Two pushes

[Run A](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=rulf#go2) and jump to **Decision**. At 3.132 s the early gate proposes action 4. The [pitch rule](https://github.com/amingclawdev/rulf-go2-lab/blob/f7e7e3c6615a291b92405c715288e6b2d71164eb/decision.py#L62-L67) keeps that lift if the pitch rate changed by less than 546 mrad/s in 32 ms. A reads 536 and passes at 795 mm. [B](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=rulf&rulfTrial=B#go2) reads 555, keeps the base action and passes at 760 mm. Change the cutoff to 535 to lose A or 556 to lose B.

[Try the later decision on C](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=rulf&rulfTrial=C&rulfMode=later#go2). The frozen rule travels 467 mm. Steering at 3.464 s reaches 681 mm and clears the 650 mm goal, but the second recovery window reaches 243 mrad. The limit is 200 mrad. **Score** shows all seven checks. Recovery uses the 600–900 ms interval after each scheduled push onset. The other limits are 400 mm lateral excursion, 600 mrad tilt, 450 mrad absolute yaw, 120 mm/s peak horizontal speed in the final half-second and zero faults.

## What runs

The [pinned lab](https://github.com/amingclawdev/rulf-go2-lab/tree/f7e7e3c6615a291b92405c715288e6b2d71164eb) supplies the Python controller, intervention rules, simulator loop and judge. A Pyodide worker loads the original files from `program.bin` and poses, friction, terrain and push schedules from `starts.bin`. [The adapter](../../docs/lab/rulf-go2/bridge.py) routes MuJoCo calls to the site's 3.15.0 WebAssembly build. Control runs every 4 ms from the current observations. MuJoCo advances twice per cycle, taking 3,250 steps in 6.5 s. The later test first runs the frozen policy to find a rearm opportunity, then runs the candidate from rest. The viewer reads `references.bin` separately for score comparisons.

[Trace instrumentation](../../docs/lab/rulf-go2/observe.py) yields after selected statements and samples Python call frames and branch values. **Step** advances one recorded operation. **Calls** follows the observed nesting, and the line number opens the original source. The displayed pose updates after a physics step. The guide covers selected operations, so a step may span several source lines.

[Round 37](https://github.com/amingclawdev/rulf-go2-lab/tree/f7e7e3c6615a291b92405c715288e6b2d71164eb/archive37) is a separate experiment. Select the terrain and toggle pushes on the [same start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=rulf&rulfRow=2281#go2). A pair passes only if both walks pass. Native reruns evaluated each controller independently, including cases where the original archive reused V20.

| Native sample | Pairs | V20 | V29 | Raw distance rule |
| --- | ---: | ---: | ---: | ---: |
| Targeted 30 mm step | 1,024 | 822 | 839 | 839 |
| Balanced terrain | 256 | 233 | 233 | 233 |

These fixed simulations measure neither new starts nor hardware performance.

## Verification

[Results](browser.json) and [per-run evidence](walks.jsonl.gz) record version numbers, interventions, failure reasons, measurements, recovery windows and trajectory digests. The gzip contains one JSON object per native run. Each row includes the direct browser result. The 39 instrumented runs also include a trace summary.

- Native arm64 Python 3.12.15 matched the archived verdict, failure reasons, step count, seven measurements and trajectory digest in 7,700 of 7,700 comparisons. This includes repeated modes that resolve to the same archived action. The remaining job, later C, has no frozen action record. The runner checks its distance, recovery and failure separately.
- Chrome 159.0.8154.113 ran all 7,701 jobs. These cover 21 A/B/C settings and all three controllers on 2,048 targeted and 512 balanced Round 37 walks. All verdicts, failure reasons, decisions, recovery windows and step counts agreed. Seven integer measurements matched on 7,695 runs. For [row 890](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=rulf&rulfRow=890#go2), all three controllers recorded 2 mm/s final-window speed in Chrome and 1 mm/s natively. For [row 2493](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walk=rulf&rulfRow=2493#go2), all three traveled 876 mm in Chrome and 875 mm natively. All 7,701 trajectory digests differed between platforms.
- A separate 39-run check covered all 21 A/B/C settings plus rows 396, 397, 2176, 2177, 2280 and 2281 under all three controllers. All seven measurements matched native. Tracing preserved all 39 direct Chrome trajectory digests across 126,750 physics steps. This sample overlaps the larger comparison.

## Reproduce

From the repository root, use Python 3.12, Node.js and locally installed Chrome. The checked browser run used Playwright 1.62.1. Start with a fresh output directory and keep the server running.

```sh
RUN=$(mktemp -d)
echo "$RUN"
git clone https://github.com/amingclawdev/rulf-go2-lab.git "$RUN/src"
git -C "$RUN/src" checkout --detach f7e7e3c6615a291b92405c715288e6b2d71164eb
python3.12 -m venv "$RUN/env"
"$RUN/env/bin/python" -m pip install -r "$RUN/src/requirements.txt"
npm install --prefix "$RUN" playwright@1.62.1
node tools/preview.mjs 4292
```

In another terminal at the repository root, set `RUN` to the printed directory. The packer checks [input hashes](inputs.json), verifies the Unitree XML against the shared viewer model, and refreshes the compressed inputs, model binaries, notices and pins. The simulation uses the same pinned source for native and browser runs.

```sh
. "$RUN/env/bin/activate"
export NODE_PATH="$RUN/node_modules" HP_BROWSER=chrome
BASE=http://127.0.0.1:4292/
T=tools/rulf-go2
python -IB "$T/pack.py" "$RUN/src"
python -IB "$T/native.py" "$RUN/src" "$RUN/native.jsonl" --full
node "$T/browser.mjs" "$BASE" "$RUN/native.jsonl" "$RUN/browser.jsonl" --full
node "$T/browser.mjs" "$BASE" "$RUN/native.jsonl" "$RUN/trace.jsonl" --trace
python -IB "$T/report.py" "$RUN/native.jsonl" "$RUN/browser.jsonl" "$RUN/trace.jsonl" "$RUN/browser.json" --log "$RUN/walks.jsonl.gz"
node "$T/ui.mjs" "$BASE" "$RUN/screens"
```

To resume an interrupted direct sweep, add `--resume` to the browser command with the same build and output path. The default report requires all 7,701 jobs. For a partial comparison, pass `--prefix=N` to the direct browser command and `--prefix N` to the report. For a short check, omit `--full` from the native command, use a fresh filename and run the trace command against that file. The full report needs the full native log. Floating-point digests and rounded scores can vary across platforms.

The [lab license](../../docs/lab/rulf-go2/LICENSE.txt), [notice](../../docs/lab/rulf-go2/NOTICE.txt), [third-party credits](../../docs/lab/rulf-go2/THIRD_PARTY.txt) and [Unitree terms](../../docs/lab/rulf-go2/UNITREE-LICENSE.txt) accompany the worker.
