# NERO · How deep should a grip go?

[Try the impeller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=reserve-47#nerogolf) · [Earlier controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=reserve-47&rule=13#nerogolf) · [Padlock](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=held-92#nerogolf) · [Paired checks](verification.json)

Select **See score**. The wrist camera has just observed an impeller. The earlier program chooses a grip with **6.1 mm** of reach below the top. The new program chooses a different pair of contacts with **16.2 mm**. The side view shows the open jaws and a slice of the measured point cloud. Press **Run** to watch the fingers close, then switch programs to calculate the other trajectory from the same start. In our Chrome run the earlier controller needed a second attempt. The new controller succeeded on the first.

## Where the score comes from

The wrist measures noisy depth at 960 × 540. The program removes the desk and bin, groups connected patches and searches 45 orientations at 17 offsets per group. Each candidate has two local support counts and two distances from a center weighted by height cubed. The top view shows the 6 × 20 mm counting windows. Tap to zoom.

1. For each finger, take the squared distance in mm² divided by one plus its point count. Keep the larger result as `q`.
2. Keep up to 48 pairs with the smallest `q`. Compute `d = min(h/2, h - tip)` in meters, where `h` is the 98th-percentile height and `tip` the planned fingertip height. For the new impeller grip the cap credits only 10.65 mm of the 16.2 mm reach.
3. Discard nonpositive depths and try smaller `q / d` first. Inverse kinematics and collision checks can still reject a candidate.

The [author’s 20-byte expression](https://github.com/yusenthebot/GraspByCode/blob/bde6ded5bc0a2cdc97c6215ded418e6f6e8dee51/sim/GOLF.md) is `-min((r*r+j*j)/~n)/d`. Here `r` is the on-axis coordinate, `j` the perpendicular offset, and signed NumPy `~n` equals `-(n+1)`. The table shows the radial distance. The earlier 24-byte count includes a lambda signature. The [standalone search](../../docs/lab/nerogolf/golf_kernel.py.txt) is 824 bytes. The [complete Python controller](../../docs/lab/nerogolf/golf.py.txt) is 7,940 bytes and keeps both ranking steps separate on lines 110 and 111. The [earlier controller](../../docs/lab/nerone/one.py.txt) is 8,717 bytes.

The [adapter](../../docs/lab/nerogolf/bridge.py) pauses at calls and decisions in the original Python program. The score pause groups the whole candidate search, including both sorts. The contact chart reads the same points and selected proposal. Only the evaluator can see scene identities. MuJoCo advances at 1 ms per physics step. The program receives joint positions after each motion command or hold. The viewer splits long holds into batches of at most 20 steps. The final two trace rows cover settling and scoring.

## What the tests show

The 12 starts include the author’s impeller development example, the first eight held-out shapes and three contrasts involving a padlock, a ribbon and a crystal. These are deliberately selected illustrations. The [published paired study](https://github.com/yusenthebot/GraspByCode/blob/bde6ded5bc0a2cdc97c6215ded418e6f6e8dee51/sim/GOLF.md#paired-tests) reports **205/208** first-try placements for each policy.

| Local simulation | First try | Delivered with retries | In bin at end |
| --- | ---: | ---: | ---: |
| golf.py · Chrome | 10/12 | 11/12 | 12/12 |
| golf.py · native | 10/12 | 11/12 | 12/12 |
| one.py · Chrome | 10/12 | 11/12 | 11/12 |
| one.py · native | 9/12 | 11/12 | 11/12 |

The [evaluator](https://github.com/yusenthebot/GraspByCode/blob/bde6ded5bc0a2cdc97c6215ded418e6f6e8dee51/sim/audit.py) checks lift, two-pad support, release and stable containment. With golf.py the padlock in `held-92` ended inside the bin but lost support for 137 ms. The limit is 5 ms. Both runtimes gave it zero delivery credit.

Browser and native delivery and containment matched in 24/24 runs. First attempts matched in 23/24. On the flexible ribbon in `held-142`, one.py needed one closure in Chrome and two natively. Bilateral sample counts matched in 20/24. The browser uses a WebGL wrist renderer and different numerical packages. Native OpenGL warned that `ARB_clip_control` was unavailable. These runs do not isolate the cause of each numerical difference or test physical hardware.

## Reproduce

Use a clean checkout of [GraspByCode](https://github.com/yusenthebot/GraspByCode/tree/bde6ded5bc0a2cdc97c6215ded418e6f6e8dee51), Python 3.12 and a working OpenGL context. From the gallery repository root, set `SRC` to that checkout. Use new output directories for each run.

```sh
git -C "$SRC" checkout bde6ded5bc0a2cdc97c6215ded418e6f6e8dee51
python3.12 -m venv .venv-nerogolf
PY="$PWD/.venv-nerogolf/bin/python"
"$PY" -m pip install -r "$SRC/sim/requirements.txt"
"$PY" tools/nerogolf/build.py "$SRC"
OUT=$(mktemp -d)
for policy in golf one
do
  (cd "$SRC" && "$PY" -m sim.trials "sim.$policy" "$OUT/native-$policy" \
    reserve-47 held-92 held-142 held-115 held-0 held-1 held-2 held-3 held-4 held-5 held-6 held-7)
done
```

Run the gallery preview in another terminal. With Chrome and Playwright Core available to Node, substitute the local preview address below.

```sh
node tools/nerogolf/check.mjs http://127.0.0.1:4322/ "$OUT/browser"
"$PY" tools/nerogolf/compare.py "$OUT" "$OUT/browser" > "$OUT/verification.json"
```

The browser check recomputes support counts, both cost terms, depth residuals and physical time increments. It checks the source cursor, score call counts, ranked proposal, closure links and final audit. [verification.json](verification.json) records each comparison. The shipped deltas contain reset models only.

GraspByCode and adaptations retain the [MIT + NO CLAUDE terms](LICENSE), including Section 2. See [model notices](../../docs/lab/nerogolf/NOTICE.md).
