# When does a chess program change its mind?

[Try the king study](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=king&chessAt=last#morue) · [Keep both bishops?](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=pair&chessAt=last#morue) · [Play White](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=start&chessSide=w#morue) · [ChessSense](sense/README.md)

In the king study, E0 and H1 each value White’s position at +30 centipawns. Search three plies ahead. E0 keeps the white king on the back rank with **f1–g1**. H1 prefers **f1–f2**. The difference comes from the squares the king could reach next. Select a candidate below the final code lines to see the first position the engine actually evaluated under that move. **Tables** highlights the squares it reads.

In the bishop study, H1 trades a bishop for a knight on d6. E2a plays **a3–c5**, keeping both bishops. Select H1 or E2a to search with a different rule. The arrow in orange points to that version’s choice. A second arrow in blue appears when the comparison version chooses a different move. A bound such as ≤55 tells you what the search could rule out. The exact value can be lower.

## What the agents changed

[Thibaut Vercueil’s experiments](https://github.com/thibthibaut/morue/blob/e02ab9e170bdb537de63a43836293e1926ab5b24/EXPERIMENTS.md) use errors against deeper Lichess evaluations to guide changes to the program. Three proposals fell short of the initial acceptance criterion. The author later retained H1 under a revised criterion and subsequently tested a separate bishop bonus. H1 reduced the reported mean absolute error from 140.3 to 139.2 centipawns on 11,694 positions. That result measures agreement with labels.

| Evaluator | Rule |
| --- | --- |
| [E0](https://github.com/thibthibaut/morue/blob/8f609a2c63f020c16095bbc382f37342d64406d4/src/eval.rs) | Reward a sheltered king with one fixed table. |
| [H1](https://github.com/thibthibaut/morue/blob/f60645030fc2de919411293ace2fe22cad4b6195/src/eval.rs) | Blend the two king tables in proportion to the remaining non-pawn, non-king material. |
| [E2a](upstream/src/eval.rs) | Keep H1 and give each side with at least two bishops an extra 40 centipawns. |

The middlegame weight is the smaller of 1 and the combined value of knights, bishops, rooks and queens divided by 2,400. The weighted sum is truncated toward zero. One pawn is 100 centipawns. White’s pieces add to the static score. Black’s pieces subtract. The search converts values to the player’s perspective at each node.

## How often does this change a decision?

We ran [the same search implementation](upstream/src/search.rs) with each historical evaluator. Every decision starts with an empty 65,536-entry transposition table, a fixed depth limit and no timer. At depth three the counts below measure how often the final move changes. Each study uses every legal continuation after two half-moves from the starting position. The two studies were chosen to illustrate a change in the king and bishop rules. The openings are the public ChessSense development set.

| Positions | Count | E0 → H1 | H1 → E2a |
| --- | ---: | ---: | ---: |
| [King study](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=king&chessN=3&chessAt=last#morue) | 113 | 59 | 0 |
| [Bishop study](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=pair&chessN=1&chessAt=last#morue) | 469 | 17 | 128 |
| [Development openings](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chess=dev&chessN=53&chessAt=last#morue) | 2,000 | 0 | 49 |

In **all 49** openings where the bishop bonus changed the move, H1 and E2a assigned identical static scores to the starting position. For example, at opening 53 they both score the current board at −75 and the best continuation at −60, but H1 plays c1–e3 and E2a plays e2–e3. Select **Next difference** to visit the next such position at depth three. These counts say nothing about which engine wins more games.

## Execution and verification

A browser worker compiles the Rust WebAssembly module locally. [The adapter](bridge.rs) receives a position in Forsyth–Edwards Notation (FEN), runs the evaluator and searches with the requested version. The search and legal moves run again after each move. The index in [study.json](../../docs/lab/morue/study.json) only supplies positions and shortcuts for the comparison controls.

The trace starts with one separate static evaluation of the current board. [Instrumentation](sample.rs) records every root candidate, its node count, its return value, and the first actual static evaluation beneath it, including the recursive path and piece contributions. Some branches return without evaluating a position. The first leaf may be on a line that the engine ultimately rejects. Playback samples operations from this log for readability. Use the slider for a candidate, then click a row or **Step line** to inspect individual recorded operations. **Original** follows the matching file and line. **Calls** shows the selected path. **Tables** reads the integers in that version’s Rust source.

The game uses Morue’s legal move generator, including castling, en passant and all four promotions. The interface stops at checkmate, stalemate, insufficient material, three repetitions, 100 half-moves without a capture or pawn move, or a 400-ply interface limit. Repetition and the move clock are automatic in this demo. Each engine starts a fresh search from the current FEN. Game history outside that FEN is used for interface adjudication. ChessSense uses its own Stockfish move generator within the search.

[Results](results.csv) cover all 2,582 positions in the table, nine presets at depths one to four and four terminal positions. Each of those 2,622 requests ran under three evaluators. Chrome 159 and native Rust without tracing agreed on all 7,866 requests, including all legal moves and resulting positions, the selected move, score, depth and node count. [The verifier](verify.mjs) checked the trace against the search invariants, with 21,313,242 nodes, 596,253 root candidates, 12,530,624 search evaluations and 595,590 sampled leaves. The 17,092,047 piece contributions include the extra static reads on the starting boards.

## Rebuild and test

Use Rust 1.91.1 with the target `wasm32-unknown-unknown`, Python 3, `patch`, Node.js and Playwright with Chrome. Run from the repository root. The build checks the three original evaluator hashes, applies the instrumentation to temporary files, and refreshes the WebAssembly hash in the browser loader.

```sh
T=tools/morue
W=$(mktemp -d)
python3 "$T/build.py" --native "$W/reference" --test
python3 -m http.server 4322 --directory docs
```

Keep the server running. In a second terminal set `W` to the same directory.

```sh
T=tools/morue
D=docs/lab/morue
node "$T/verify.mjs" http://127.0.0.1:4322/ "$W/reference" "$D/openings.txt" "$W/results.csv"
cmp "$W/results.csv" "$T/results.csv"
python3 "$T/study.py"
node "$T/ui.mjs" http://127.0.0.1:4322/
```

See [the ChessSense build and verification notes](sense/README.md) for the separate C++ engine and fitted tables.

## Sources and licenses

[Morue](https://github.com/thibthibaut/morue/tree/e02ab9e170bdb537de63a43836293e1926ab5b24) by Thibaut Vercueil is licensed under [AGPL-3.0-only](upstream/LICENSE). The [unmodified source](upstream), [E0 patch](base.patch) and [H1 patch](king.patch) reproduce the three evaluator files. LV Robotics Lab added the WebAssembly bridge, adapters, instrumentation, verification scripts and [interactive viewer](../../docs/lab/morue) on 2027-01-01 under the same license. The [programmatic changes](build.py) are applied at build time. The site links back to this source.

The [development positions](https://github.com/muse0123/ChessSense/blob/eecf819d4433eabb52beb4c183c8f017dcf58e60/research/referee/openings/dev.fen) come from ChessSense by muse0123, distributed here unchanged under [GPLv3](OPENINGS-LICENSE). The [separate engine notices](sense/NOTICE.md) cover Stockfish and the ChessSense evaluator.
