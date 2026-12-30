# DexCuber in the browser

[Run the two-finger turn](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#dexcuber) · [Solve a full scramble](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?scramble=full#dexcuber) · [Author’s release](https://github.com/8august8/dexcuber/tree/85e30ef9ea4cb16255b27fcfc05bee8c66182ec8)

Choose **In-hand skills → Cube**. Try **First turn** to stop at the first landing. Open **Calls** to see the observer read the pieces, then **Step line** to follow the handoff. **Close-up** changes the camera without changing the controller. The two orange meters show the current pad loads from thumb to little finger, capped visually at 10 N. *Max pad* reports the actual maximum across the ten pads. *Verified* counts successful quarter turns. A whole-cube reorientation changes the expected frame, without increasing that count.

**My scramble** accepts one to forty space-separated face turns, such as `R U2 R'`. All 160 published scrambles are also selectable. Only the scramble goes to the planner. Changing between staged CFOP and Lookahead changes the search. No result file enters the solver.

## What runs

1. The 54 sticker colors determine the pickup and solution. CFOP covers the cross, the first two layers, then orientation and permutation of the last layer. The scheduler chooses reusable gestures and wrist rotations.
2. The two simulated Wuji hands have idealized wrists. Every millisecond, a row of 160 motion values is adjusted using the current anchors. The servo uses joint state and recent contact forces to send 52 bounded commands. Only contact turns the cube after initialization.
3. The gallery steps the published MuJoCo 3.17.0 WebAssembly engine. A second data object computes render poses from live joint positions. Three.js draws all pieces and stickers from the actual body matrices. Orbiting, zooming, highlighting a line and opening the source do not advance the controller.
4. The observer reads the simulated pieces at landings and handoffs. It compares the stickers, piece orientations, hinges and moving frame with the planned state. The final test checks every landing, 100 ms or more of stability, contact loss, actuator limits, penetration, drift and the other physical criteria in [audit.js](https://github.com/8august8/dexcuber/blob/85e30ef9ea4cb16255b27fcfc05bee8c66182ec8/src/audit.js). The simulated clock starts after the initial 200 ms grip.

**Original** shows the author's `src/worker.js`. **Live trace** presents the same loop as short operation names. The code can pause at the current operation, including the checks that only run on landings and handoffs. Pauses for legibility add wall time without adding physics steps. The initial setup groups calls from planning through initialization. **Calls** lists instrumented functions that ran during each resume, including repeated planner turns. It does not trace the internals of compiled MuJoCo.

A separate [339-byte example](https://github.com/8august8/dexcuber/tree/85e30ef9ea4cb16255b27fcfc05bee8c66182ec8/src/one-line) performs an R2 and return. The browser uses the full solver, gesture library, correction coefficients, search tables, hand model and simulator.

## What the comparisons establish

| Scramble | Verified turns | Physics steps including grip |
| --- | ---: | ---: |
| R U2 R′ | 4 | 1,944 |
| Ua | 12 | 3,302 |
| Ub | 12 | 3,463 |
| Full solve from the author’s video description | 65 | 31,651 |
| #24 · 1630419923 | 61 | 32,543 |
| #159 · 1630420058 | 68 | 38,086 |
| R U2 R′ with Lookahead | 4 | 1,944 |
| #18 · 1630419917 | 62 / 77 | 34,219 |
| #134 · 1630420033 | 57 / 59 | 29,103 |

[Nine comparisons](examples.jsonl) run the gallery and an independent copy of the author's solve loop with shared inputs. The reference replaces resource loading, disables wall-clock sleeps and captures the final state before disposal. The final 147 position components were identical in every pair, as were all audit fields. Each physics step had exactly one trace event on the step line. Stepping other lines never advanced the simulation.

The [author’s CSV](https://github.com/8august8/dexcuber/blob/85e30ef9ea4cb16255b27fcfc05bee8c66182ec8/trials.csv) records 158 of 160 successes. The [full browser test](held-out.csv) also solved 158, with 156 matching outcomes. All 160 plan lengths agreed. The trace followed 6,354,759 physics steps, including the initial grip.

Two starts the CSV marks as failures, [#24](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?scramble=1630419923#dexcuber) and [#159](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?scramble=1630420058#dexcuber), passed in this checkout. In the opposite direction, [#18](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?scramble=1630419917#dexcuber) failed to land turn 63, and [#134](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?scramble=1630420033#dexcuber) failed on turn 58. The [unmodified worker in the author’s release](release.jsonl) reproduced all four current outcomes, including the two misses. Each of its five reports, including the short turn, matched the instrumented solver and its metrics. These checks do not establish why the archive differs.

## Repeat the tests

Check out `8august8/dexcuber` at `85e30ef9ea4cb16255b27fcfc05bee8c66182ec8` and set `DEX` to that directory. Use the gallery preview at `http://127.0.0.1:4216/` and a local installation of Playwright and Chrome. The public worker needs no external packages or network services after loading its assets.

```sh
export HP_BROWSER=chrome
URL=http://127.0.0.1:4216/
OUT=$(mktemp -d)
python3 tools/dexcuber/prepare.py "$DEX" --check
node tools/dexcuber/screen.mjs "$URL" "$OUT/views"
node tools/dexcuber/release.mjs "$DEX" "$URL" > "$OUT/upstream.log"
node tools/dexcuber/batch.mjs "$URL" "flick ua ub full 1630419923 1630420058 flick@lookahead 1630419917 1630420033" compare > "$OUT/exact.jsonl"
node tools/dexcuber/batch.mjs "$URL" all > "$OUT/all.jsonl"
python3 tools/dexcuber/report.py "$DEX" "$OUT" --full
```

`prepare.py` reads the upstream model, gesture tables, loader and solver files. It only extracts the scene and planner tables from the release HTML. The mesh is stored separately. The original sensor and anchor imports point to a small local build of Three.js 0.182.0 math. To regenerate this file, install `three@0.182.0` and `esbuild@0.27.3` in a scratch directory and run these commands there.

```sh
for name in Vector3 Matrix4 Quaternion; do
  echo "export { $name } from 'three/src/math/$name.js';"
done > mathentry.mjs
node_modules/.bin/esbuild mathentry.mjs --bundle --minify --target=es2020 --legal-comments=none --format=esm --outfile=math182.js
```

See [file hashes](../../docs/lab/dexcuber/source.json), [MIT license](../../docs/lab/dexcuber/LICENSE), [third-party terms](../../docs/lab/dexcuber/THIRD_PARTY.md), [notices](../../docs/lab/dexcuber/NOTICES.txt) and the [Three.js license](../../docs/lab/dexcuber/THREE-LICENSE.txt). Adaptations include resumable execution, sensor displays, a new renderer, and the static-site asset packaging.
