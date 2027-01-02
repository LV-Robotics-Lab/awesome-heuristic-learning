# HL Lab · Horizontal pen spinning

[Try drop 5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=swivel&seed=1861891138#pen) · [Compare the baseline](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=swivel-base&seed=1861891138#pen) · [Paired results](checks.json) · [Upstream project](https://github.com/zysilm/heuristic-learning-lab/tree/5933bddd1261942bdd7af36b4813228f6747e1be/projects/dex5s_pen_spinning) · [Session archive](https://github.com/zysilm/heuristic-learning-lab/blob/5933bddd1261942bdd7af36b4813228f6747e1be/sessions/dex5s_pen_spinning/20270101-015726-7f2628.zip)

Can one noisy reading before a catch set up a full minute of horizontal spinning? Switch between **Base** and **Swivel** to keep the same release. On drop 5, Base loses the pen after about two seconds. Swivel catches it and makes 10.74 effective turns in the browser. **First loop** advances to the first repeating command or an earlier failure. In **Explain**, pick a joint to compare its target with its actual angle.

## From a release to a motion

The simulator draws a starting pose and a noisy six-number reading for each seed. Three numbers encode the position in the palm frame. Three give the shaft direction. Both programs see only this one reading. They return an opening and a repeating sequence of 22 joint targets. The hand's actuators track those targets as the pen moves.

Base uses a ratio of direction components to choose its opening. Swivel recovers the pose, chooses one of twelve catches and uses six coefficients per catch to estimate where the pen will land along the hand. That estimate selects one of four pullbacks. The repeating motion swaps the two ends of the pen each half turn.

The browser fetches the selected Python member of the pinned archive by byte range and checks its SHA-256 before execution. A server that ignores ranges may return the full archive. **Original** includes the packed parameters. The browser runs this Python in Pyodide with NumPy. **Live trace** groups events from the one-time Python call, then shows command selection, actuator writes and physics steps. Python's tracing and profiling hooks record the branch values and direct calls before the first simulated motion. Each command lasts 20 ms. MuJoCo 3.15.0 recomputes contacts at 5 ms intervals and the runner updates joint friction before each step.

## Results on the 256 public development releases

| Program | Published task | WebAssembly task | Published horizontal | WebAssembly horizontal | Same horizontal verdict |
| --- | ---: | ---: | ---: | ---: | ---: |
| Swivel | 215 | 217 | 214 | 217 | 235 |
| Base | 36 | 34 | 36 | 33 | 217 |

The two programs used the same 256 seeds in the author's `work/hx/pair4_*.csv` files. These results describe that development set. The private judge and physical hardware are outside this comparison.

All 512 command arrays matched native Python byte for byte, including the commands after early falls. Each array has 3,000 rows of 22 float32 targets. The full sweep used the gallery's SIMD WebAssembly engine under Node. Individual contact trajectories can diverge across runtimes. The archive counts contact pairs in MuJoCo's contact list. The browser checks hand contact through the shared engine and estimates floor contact from the cylinder's lowest point at the previous physics step. Both stop at the end of a command.

On the first five drops per program, native MuJoCo reproduced the archive's task and horizontal verdicts, elapsed times and effective turns within 1e-8. We also passed the ten WebAssembly pose histories and contact flags to the original Python scorer. All verdicts agreed with the browser scorer and the largest absolute difference across compared numerical metrics was below 8e-14. This second check isolates scoring from physics.

## What counts as horizontal?

The task requires 60 seconds, at least one hand contact, no floor contact or simulator warning and at least ten effective turns. Effective turns use the absolute sum of signed cross products of consecutive horizontal projections of the unit shaft, divided by 2π. A pen tilted far out of plane earns less credit.

The stricter check in `work/hxfull.py` also tests the motion after the first two seconds. It uses the final rotation direction and a fixed palm center at (−100, −5) mm.

- The 95th percentile and maximum shaft elevation must stay within 25° and 40°. The 95th percentile midpoint drift must stay within 46 mm.
- The shaft must turn at least 0.55 times in every five seconds and more than 0.04 times in every two seconds.
- Each end must circle the palm center at least ten times, turn at least 0.45 times in every five seconds and stay at least 45 mm from that center.

## Reproduce the comparison

Use a clean Python environment with NumPy 2.2.6 and MuJoCo 3.15.0, Node 22 or later, Git and curl. Review the pinned upstream code before running it. The scripts execute the original policies. From the root of this gallery, run

```sh
lab="$(mktemp -d)"
git clone --filter=blob:none --no-checkout https://github.com/zysilm/heuristic-learning-lab.git "$lab"
git -C "$lab" sparse-checkout set projects/dex5s_pen_spinning sessions/dex5s_pen_spinning
git -C "$lab" checkout --detach 5933bddd1261942bdd7af36b4813228f6747e1be
project="$lab/projects/dex5s_pen_spinning"
session="$lab/sessions/dex5s_pen_spinning/20270101-015726-7f2628.zip"
scene="$lab/data/cache/04d32013c179d2f3272e0d4bb07e473465a25f9193ab30be94ae449903fd22cc/scene.npz"
python "$project/prepare.py"
tool=tools/pen/swivel
python "$tool/prepare.py" "$session" "$scene" "$project"
python "$tool/native.py" "$session" "$scene" "$project" > "$lab/plans.json"
node "$tool/check.mjs" "$session" "$lab/plans.json" sample "$lab/poses" > "$lab/sample.json"
python "$tool/metrics.py" "$session" "$scene" "$project" "$lab/sample.json" "$lab/poses" > "$lab/native.json"
node "$tool/check.mjs" "$session" "$lab/plans.json" all > "$lab/sweep.json"
python "$tool/report.py" "$lab/sweep.json" "$lab/native.json" > "$lab/checks.json"
```

The browser stores just the seven starting pose coordinates and six observation values per drop. To regenerate those inputs and the source manifest from the pinned files, add `--write` to the gallery's `prepare.py` command.
