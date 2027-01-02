# Muse Rover · Go and browser reproduction

[Original experiment](https://github.com/nanodo2026/muse-rover-heuristic-learning/tree/926487d835343f091473aa0fb015751df260526f) · [Go policy](https://github.com/nanodo2026/muse-rover-heuristic-learning/blob/926487d835343f091473aa0fb015751df260526f/policy/v20.go) · [Simulator](https://github.com/nanodo2026/muse-rover-heuristic-learning/blob/926487d835343f091473aa0fb015751df260526f/sim/sim.go) · [Paired results](results/summary.md) · [Trial data](results/trials.csv.gz)

The simulated rover knows the room map. Every 100 ms, its policy receives projected obstacle rows, target cues and noisy yaw rate. It estimates pose, plans a path and commands steering and speed. The simulator checks arrival within 10 cm, collision and a 150 s limit per leg. All results concern simulation.

## What reproduced

On the author's held-out seeds 200–299, v62 reached the goal **100/100** times under each heading distribution in both native Go (macOS arm64) and Chrome WebAssembly. Both completed 15/20 standing-person and 16/20 crossing-person trials. On the chained door → sofa → wall → long table → door route, Chrome completed 20/20 loops and native Go 19/20. Native seed 17 collided on leg two.

Across 1,430 paired cases, 7 outcome labels differed. Four changed success versus failure. No full native result JSON matched Chrome byte for byte. Within Chrome, the runner requires the plain and instrumented builds to emit identical result JSON for every case. Both builds capture the person-scenario result before the simulator prints its aggregate.

## Inspect the stop decision

[Open seed 9 at 10.5 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?museSeed=9&museTask=standing&museRev=62&museTick=105&museLine=1417#muse-rover). Step from the zero-speed return to the simulator. Select v61 on the same seed to see the earlier collision. The Go worker runs each trip locally before playback. The trace records selected operations in execution order. Call paths use the enclosing Go functions and their call sites. The blue markers show the estimate and a sample of 36 particles. The inset compares measured columns with those evaluated for one high-scoring particle.

Run `node tools/rover/ui.mjs http://127.0.0.1:8765/` to check the handoff, widths and outcomes for v57, v61 and v62.

## Controls and metrics

[Cases](bench.mjs) combine policy revision, scenario, condition and seed. `uniform` samples all headings and `perturb75` starts within ±75° of the goal bearing. Older revisions use selected seeds. Turn-in-place became available with v50, so cross-revision differences also reflect changed action rules.

The [bridge](../../docs/lab/rover/bridge.go.txt) varies one setting at a time on v62 `perturb75`, seeds 0–99. Relative to 100 nominal successes, a +0.05 row offset left 10 successes on each platform. False-free columns (`mask`, 20%) and tripled observation noise each left zero. Other controls include 20% column dropout, steering bias +8 or −8 PWM (`steer` or `other`), speed ×0.8 and initial IMU bias scale ×5. `combined` changes multiple settings together.

Each CSV row pairs one case. `legs` counts successful legs, `distance_cm` measures the last leg's final goal distance and `clear_cm` gives the minimum recorded centre clearance to static geometry. Rotation, reverse and wait counts use frames. First-event indices start at zero and −1 means absent. Chrome also reports the first close-obstacle speed cap, peak position-estimation error and logged operation count (`observations`). Hashes cover the full result JSON excluding the trace.

## Reproduce

From the repository root, use Node.js 26, Python 3.11+, Go 1.27.5 and Chrome. Keep the upstream checkout and generated applications in private scratch space. The assembler checks [source and build fingerprints](../../docs/lab/rover/pins.json).

```sh
work=$(mktemp -d)
rev=926487d835343f091473aa0fb015751df260526f
git clone https://github.com/nanodo2026/muse-rover-heuristic-learning.git "$work/source"
git -C "$work/source" checkout --detach "$rev"
npm install --prefix "$work" playwright
export NODE_PATH="$work/node_modules" GOMAXPROCS=1 CGO_ENABLED=0
node tools/rover/assemble.mjs "$work/source" "$work"
(cd "$work/plain" && go build -trimpath -o app ./main)
node tools/rover/native.mjs "$work"
python3 -m http.server 8765 --bind 127.0.0.1 --directory docs &
server=$!
node tools/rover/browser.mjs http://127.0.0.1:8765/ "$work"
kill "$server"
python3 tools/rover/audit.py "$work" "$work/results"
diff -u tools/rover/results/summary.md "$work/results/summary.md"
```

Both runners resume existing JSONL files. Append a case limit to either runner for a smoke test. The audit requires both complete files and rejects duplicate, unknown or missing cases.

To regenerate the Go assets independently, run `python3 tools/rover/toolchain.py "$work/go-assets"` with a fresh destination. It verifies the three compressed fingerprints and copies Go's Wasm runtime and license. Different gzip implementations may produce different compressed bytes. The script reports whether unpacked bytes still agree on a fingerprint failure.
