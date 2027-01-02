# Which room next?

[Try the paired drafts](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frontierPair=19&frontierVersion=blind&frontierMap=rooms-7300#frontier-program) · [Original study](https://github.com/InfronAI/FlightBench/blob/878f6039632aff3119e98c9f0a93954716e17e56/docs/v13.md) · [Task](https://github.com/InfronAI/FlightBench/blob/878f6039632aff3119e98c9f0a93954716e17e56/tasks/frontier-program/instruction.md)

An explorer has 115 moves to map a building. Which edge of the known floor should it visit next? InfronAI's FlightCode-Bench gives a model two attempts to write a scoring function. In one arm the model sees its first draft and the public evaluation. In the other it sees its first draft with the result withheld. Both arms pick the highest public reward among valid drafts, keeping the first on a tie. The 60 held-out maps never enter that choice.

## Follow the revision

- [Pair 19, Qwen3, seeds 53103 then 54103](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frontierPair=19&frontierVersion=first#frontier-program). Both arms start with a comparison used as a numeric factor. The validator rejects it. The [revision without feedback](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frontierPair=19&frontierVersion=blind#frontier-program) uses conditional expressions and earns **0.4281** on the held-out maps. The [revision with feedback](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frontierPair=19&frontierVersion=feedback#frontier-program) contains an unsupported `if` statement. The study assigns zero for rejection. No route exists for this source.
- [Pair 18, Qwen3, seeds 53102 then 54102](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frontierPair=18&frontierVersion=blind&frontierCompare=first&frontierMap=rooms-7300#frontier-program). The revision without feedback would have raised the held-out mean from **0.4946 to 0.5057**. On the 12 public maps its mean dropped from **0.5039 to 0.4943**, so the first draft was submitted.

Across the [24 paired trials](https://github.com/InfronAI/FlightBench/blob/878f6039632aff3119e98c9f0a93954716e17e56/results/v13/analysis.json) in three tasks, the second replies differed in 22 pairs, the assembled second programs differed in 17, and the selected programs differed in six. Only pair 19 changed the selected held-out reward. This single contrast cannot establish a general effect of feedback. The interactive map covers the eight frontier pairs.

## How the map and code stay in sync

The [original Python environment](../../docs/lab/frontier-program/program.py) runs in a Pyodide Web Worker on each selection. It builds a deterministic 35 × 25 grid, scans along rays and searches known floor cells for paths to frontiers. The candidate with the largest score wins. The explorer follows that path, scans after each move, then replans at its destination. The drone marks a cell in this planar navigation task. The benchmark has no rotor dynamics or altitude control.

The scorer gets nine numbers per candidate. Click a numbered frontier to jump to the corresponding return, then open **Calls → Operands** to inspect the evaluated branch. [See the first live calculation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frontierStep=8#frontier-program) or [compare the final routes on Rooms 7300](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frontierPair=18&frontierStep=1627#frontier-program).

The overview reveals the building to the reader. The sensor view shows what scanning has revealed. The comparison runs independently from the same start. A move number refers to distance traveled in cells, so the two programs may make different numbers of decisions by that move.

The initial browser run uses the gallery’s [Pyodide 0.26.4 runtime](../../docs/lab/py312.js), a 24.5 MiB download including the shared NumPy package. The worker loads source and map seeds from [programs.json](../../docs/lab/frontier-program/programs.json). The original parser lowers permitted arithmetic into functions. [observe.py](../../docs/lab/frontier-program/observe.py) records actual operands and conditional branches as those functions return, checks the target and features against the authors' trace, and collects the cells uncovered at each scan. The page lets you step through the resulting events. Its score table and prompts are separate from the worker. The model that wrote each draft does not run in the browser.

Reward is **0.7 × final coverage + 0.3 × mean coverage**. Coverage counts reachable floor cells seen, including cells seen at a distance. The mean uses all 115 move slots and fills unused slots with final coverage. The map reports one episode’s reward. The draft tabs report the mean across 60 held-out maps.

## Reproduce the checks

[inputs.json](inputs.json) pins the hashes of the [upstream files](https://github.com/InfronAI/FlightBench/tree/878f6039632aff3119e98c9f0a93954716e17e56). [build.py](build.py) reconstructs both prompts in each arm, checks the response and assembled source hashes against the generation records, and checks the selected submission. The original `arena.py`, `program.py` and [MIT license and notices](../../docs/lab/frontier-program/LICENSE.txt) are copied unchanged. The generated data come from the same revision, copyright 2026 InfronAI and FlightBench Contributors.

From the gallery repository root, use CPython 3.12 with assertions enabled. A temporary output directory lets you compare the generated files without modifying the gallery.

```sh
work=$(mktemp -d)
git clone --filter=blob:none https://github.com/InfronAI/FlightBench.git "$work/upstream"
git -C "$work/upstream" checkout --detach 878f6039632aff3119e98c9f0a93954716e17e56
python3.12 tools/frontier-program/build.py "$work/upstream" --output "$work/derived"
for file in "$work/derived/"*; do
  cmp "$file" "docs/lab/frontier-program/$(basename "$file")" || exit 1
done
python3.12 tools/frontier-program/native.py "$work/upstream" --output "$work/native.json"
python3.12 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

In another shell, point `CHROME` to a local Chromium or Chrome executable. The browser check uses the gallery's own module worker and the committed [native reference](native.json).

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" playwright-core@1.56.1
CHROME=/path/to/chrome NODE_PATH="$deps/node_modules" \
  node tools/frontier-program/browser.cjs http://127.0.0.1:8080/ "$deps/browser.json"
CHROME=/path/to/chrome NODE_PATH="$deps/node_modules" \
  node tools/frontier-program/ui.cjs http://127.0.0.1:8080/
```

[ui.cjs](ui.cjs) tests each of the 32 pair and draft selections, visits all seven map groups, checks a target against its call trace, and runs the full 115 moves in the Chinese mobile layout. Set `FLAT=1` for the Canvas fallback.

The 24 unique frontier sources include the starter. The parser rejected eight. For the remaining 16, [native.py](native.py) compared observed and plain runs across 12 public maps, 60 held-out maps and five additional panels of 60 maps each. It matched the released public aggregate, every held-out record and every additional panel reward. [browser.cjs](browser.cjs) compared 112 group digests of full traces, including map cells, scan deltas, every candidate, arithmetic operands and the final result. [Chrome 159 with CPython 3.12.1](browser.json) matched [CPython 3.12.15](native.json) on all 5,952 episodes and the eight rejection records.
