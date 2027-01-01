# ChessSense research engine

[Try the board](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=dev&chessN=1692&chessDepth=4#chess-sense) · [Original research](https://github.com/muse0123/ChessSense/tree/eecf819d4433eabb52beb4c183c8f017dcf58e60/research) · [Source and license](NOTICE.md) · [Verification](#verification)

Why can a knight move look unpromising, then win the search at the same depth? A search can ask for the exact value of a move, or just whether it beats the current choice. Try the two positions below and compare what Stockfish actually asked each time.

## dev1692

[Candidate 142 at depth 4](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=dev&chessN=1692&chessDepth=4&chessAt=142#chess-sense) · [Interrupted candidate 344](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=dev&chessN=1692&chessDepth=20000&chessAt=344#chess-sense) · [Results](dev/positions.csv#L1693)

White makes a different choice at each budget. The knight on h3 looks especially interesting at depth 4.

| Depth 1 | Depth 2 | Depth 3 | Depth 4 | 20,000 nodes |
| --- | --- | --- | --- | --- |
| a3c4 | e2e3 | g2g3 | h3f4 | a3c2 |

Candidate numbers count completed root searches from 1 across all depths and retries. The numbers below are in the engine's internal units. One endgame pawn is worth 208 units.

| Candidate | Move | Lower edge at entry | Reduced search | Full depth, narrow window | Principal variation search | Result |
| ---: | --- | ---: | ---: | ---: | ---: | --- |
| 121 | h3f4 | −120 | −110 | −118 | −120 | Upper bound. Keep g2g3. |
| 139 | a3c2 | −150 | −134 | −136 | −142 | New best move |
| 142 | h3f4 | −142 | −120 | −126 | −120 | New best move |

At [candidate 121](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=dev&chessN=1692&chessDepth=4&chessAt=121#chess-sense) the returned value just touches the lower edge of the search window. Stockfish requires a move to beat that edge strictly to replace its current choice. When the first pass falls short, Stockfish [widens the window](upstream/stockfish/src/search.cpp#L448-L466). At candidate 142 the same score clears the new threshold. The first position actually evaluated under that candidate came after h3f4 and d8c7. The whole candidate took 41 nodes and 21 static evaluations.

At 20,000 nodes, look at [candidate 261](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=dev&chessN=1692&chessDepth=20000&chessAt=261#chess-sense). Its first test scores −148 against a threshold of −149. Both display as −71 centipawns after truncation. The internal comparison still sends the move to the next test. Candidate 344, a3c2, is interrupted at node 20,009. Stockfish finishes depth 11, reports depth 12 in UCI, and chooses a3c2 at −34 centipawns. The interrupted candidate has no trustworthy return score.

## dev696

[Candidate 187 at depth 4](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=dev&chessN=696&chessDepth=4&chessAt=187#chess-sense) · [Search 20,000 nodes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=dev&chessN=696&chessDepth=20000#chess-sense) · [Results](dev/positions.csv#L697)

White briefly prefers d2d4. Candidate 185 puts that move ahead at −113 centipawns. Two candidates later f2f4 scores −110. Both moves went through three tests. The depth-4 search chooses f2f4 after 750 nodes. With more time to examine replies, the engine chooses d2d4 after 20,026 nodes. The five choices in order are f1g2, g1f3, a2a3, f2f4 and d2d4.

[Inspect these calls](focus.json) or check them locally with `node tools/morue/sense/focus.mjs`.

## What runs

The browser runs [ChessSense's research evaluator](upstream/chesssense/evaluation/eval.cpp#L150-L160) inside [Stockfish 12 search](upstream/stockfish/src/search.cpp#L564). The [author's interface](upstream/chesssense/engine/hook.cpp#L18-L40) disables NNUE. Search uses one worker, 16 MiB of transposition storage and an empty Syzygy path. Each request starts with a clean search history and a single legal FEN. Historical repetition before that position is outside the engine request.

The [668,152-byte table](../../../docs/lab/morue/sense/table.bin) contains an eight-byte header and 167,036 pairs of signed 16-bit opening and ending weights. The authors fitted the table using [weighted ridge regression](upstream/chesssense/evaluation/fit.cpp#L1-L7) on self-play examples. Coding agents iterated on the features and evaluation design. This demo uses the published table. It does not repeat self-play or fitting. The [separate extension](https://github.com/muse0123/ChessSense/tree/eecf819d4433eabb52beb4c183c8f017dcf58e60) also includes a later engine and a set of 40 explanatory rules. This page evaluates the research table directly.

- The first 384 cells score single pieces and their squares. The next 135,056 encode pairs with [color and orientation symmetry](upstream/chesssense/evaluation/pairs.h). The last 31,596 score [other features](upstream/chesssense/evaluation/terms.h). [weights.mjs](weights.mjs) can read the exact offsets and signed contributions of all active square and pair weights with `tableProbe(bytes)(fen, true)`.
- `base` is material from White's point of view. `square` includes single-piece and pair terms. `material`, `pawn` and `piece` are additional feature groups. Each group holds opening and ending totals in sixteenths of a point. `phase` ranges from 0 to 24. The engine adds `trunc((mg × phase + eg × (24 − phase)) / 384)` to base. An initial estimate beyond ±1,200 skips the detailed piece features.
- The evaluator signs this value for the side to move, doubles it and clips it at ±9,000. The interface adds 28 for the tempo, then scales by the halfmove clock. The [UCI conversion](upstream/stockfish/src/uci.cpp#L292-L303) truncates toward zero after multiplying by 100/208. Mate scores use a separate unit.

## Reading the trace

The [browser adapter](../../../docs/lab/morue/sense/engine.js) exports `prepare()`. It returns a synchronous function `search(fen, limit, collect = true)`. The gallery supplies legal positions. Valid limits are 1, 2, 3 or 4 plies, or a target of 20,000 nodes.

- `calls` lists completed root candidates. `d` gives the iterative depth, `depth` the depth used on that pass and `order` the candidate number within that pass. The window can change between passes. `better` identifies a move retained by the [root principal variation update](upstream/stockfish/src/search.cpp#L1301-L1328), which also retains the first move in a pass.
- The [root loop](upstream/stockfish/src/search.cpp#L990-L1001) tries a [move](upstream/stockfish/src/search.cpp#L1157) and enters one or more [child searches](upstream/stockfish/src/search.cpp#L1248-L1290). Each item in `tests` gives the original call site, child depth, return value from the root side, cumulative nodes and accumulated evaluations. Line 1248 tests late moves at a potentially reduced depth, 1264 uses a full-depth narrow window and 1286 searches the principal variation. `bound` records an upper bound, lower bound or exact result relative to that window.
- `leaf` identifies the first actual static evaluation inside a candidate. It can occur before the end of the line. It includes the exact position, the UCI path from the root and the line that called the evaluator. A null move, `0000`, is a search device. The browser leaves `leaf` empty when no new evaluation occurred. In check, even the root can omit this step.
- The [node budget](upstream/stockfish/src/search.cpp#L1816-L1842) is checked periodically. `interrupted` identifies a candidate that did not finish. `depth` and `score` on the outer result follow the final UCI report. `completedDepth` records the last completed depth.

## Verification

We compared the browser module with a native build of the authors' UCI engine on every [development opening](upstream/chesssense/referee/openings/dev.fen). In all 10,000 searches, the best move, reported depth, node count, score type and score matched the native engine. All 10,000 also matched with the trace disabled. These are implementation checks. They do not measure playing strength.

| Budget | Openings | Nodes | Completed candidates | Static evaluations | Candidates with multiple tests |
| --- | ---: | ---: | ---: | ---: | ---: |
| Depth 1 | 2,000 | 74,218 | 52,881 | 69,634 | 5,313 |
| Depth 2 | 2,000 | 150,859 | 105,762 | 87,283 | 5,762 |
| Depth 3 | 2,000 | 324,826 | 158,643 | 173,124 | 7,777 |
| Depth 4 | 2,000 | 705,714 | 275,454 | 333,076 | 9,071 |
| 20,000 nodes | 2,000 | 40,028,115 | 1,006,629 | 25,776,822 | 16,239 |

Across the five budgets, the trace sampled 574,031 first evaluations below root candidates. We replayed the 269,349 distinct paths within their respective openings, including 61,405 null moves. Every path reached its recorded FEN. Native re-evaluation of those positions matched the raw score. An independent reader also recovered the exact material, phase and square-plus-pair contribution in each distinct sample. The 17 control positions include the gallery positions and extra checks for castling, check, promotion, the halfmove clock and mate.

- Development openings · [Per-position results](dev/positions.csv) · [Search counts and hashes](dev/summary.json) · [Path checks](dev/paths.json) · [Examples](dev/examples.json)
- Controls · [Per-position results](controls/positions.csv) · [Search counts and hashes](controls/summary.json) · [Path checks](controls/paths.json) · [Examples](controls/examples.json)

## Rebuild and verify

These commands run from the repository root. We used WASI SDK 35, Chrome 159, Node.js 26, Python 3.15 and the `chess` Python package at 1.11.2. The browser test scripts require `playwright-core` and a locally installed Chrome. The WASI build reads the unmodified sources in [upstream](upstream), writes adapted sources into the temporary directory and rebuilds the gallery assets. The build and evidence scripts check that the [gallery weight reader](../../../docs/lab/morue/table-probe.js) matches [weights.mjs](weights.mjs) by SHA-256. The [license and modifications](NOTICE.md) describe what changed.

```sh
T=tools/morue/sense
W=$(mktemp -d)
export WASI_SDK_PATH=/path/to/wasi-sdk
nice -n 12 python3 "$T/build.py" wasm "$W"
node "$T/focus.mjs"
```

On an x86-64 CPU with AVX2, BMI2 and POPCNT, build the native reference with `nice -n 12 python3 "$T/build.py" native "$W"`. On Apple Silicon we kept the authors' C++ source unchanged and used [SIMDe](https://github.com/simd-everywhere/simde/tree/v0.8.2) for the AVX2 intrinsics. The build supplies portable bit deposit and extract operations and uses Stockfish's portable bitboards.

```sh
curl -fsSL https://codeload.github.com/simd-everywhere/simde/tar.gz/refs/tags/v0.8.2 -o "$W/simde.tgz"
echo "ed2a3268658f2f2a9b5367628a85ccd4cf9516460ed8604eed369653d49b25fb  $W/simde.tgz" | shasum -a 256 -c -
tar -xzf "$W/simde.tgz" -C "$W"
nice -n 12 python3 "$T/build.py" native "$W" --simde "$W/simde-0.8.2"
```

The final two commands regenerate the evidence in `dev` and `controls`.

```sh
export PYTHONDONTWRITEBYTECODE=1
nice -n 12 python3 "$T/native.py" "$W/sense-native" "$W/dev2000.json"
nice -n 12 python3 "$T/native.py" "$W/sense-native" "$W/extra-native.json" --extra
nice -n 12 node "$T/verify.mjs" "$W/dev2000.json" "$W/chrome-all.json" --chrome
nice -n 12 node "$T/verify.mjs" "$W/dev2000.json" "$W/chrome-off.json" --chrome --off
nice -n 12 node "$T/verify.mjs" "$W/extra-native.json" "$W/extra-chrome.json" --chrome
nice -n 12 node "$T/verify.mjs" "$W/extra-native.json" "$W/extra-off.json" --chrome --off
nice -n 12 node "$T/paths.mjs" "$W/dev2000.json" "$W/dev-paths.gz"
nice -n 12 node "$T/paths.mjs" "$W/extra-native.json" "$W/extra-paths.gz"
nice -n 12 python3 "$T/package.py" "$W"
nice -n 12 python3 "$T/paths.py" "$W"
```
