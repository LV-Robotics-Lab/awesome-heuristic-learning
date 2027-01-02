# Rust v5.0-HL chess

[Play White](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chessAt=start&chessSide=white#rust-hl-chess) · [Stop a passed pawn](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chessAt=blockade#rust-hl-chess) · [Watch a promotion race](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?chessAt=race#rust-hl-chess) · [Source release](https://github.com/realwaynesun/chess-heuristic-bot/tree/e369ce772e96e4660c85fe4e06884b119f4f8ee4) · [Verification data](verified.json)

The player runs realwaynesun’s Rust chess engine in a local WebAssembly worker. Choose a position and a depth from 1 to 5. Select **Watch** to see the engine play both sides, or **Play white** or **Play black** to take a side. Tap the source and destination squares. A pawn reaching the back rank offers four promotion choices. Undo backs up one turn in play mode or one ply in watch mode.

## Why these rules matter

In **Promotion race**, the white pawn on a5 can reach a8 before the black king on h8. The [rule of the square](https://github.com/realwaynesun/chess-heuristic-bot/blob/e369ce772e96e4660c85fe4e06884b119f4f8ee4/src/eval.rs#L615-L623) adds 460 centipawns. Select **Inspect move** and compare the push a6 with moving the king. The classical terms, path bonus and king-distance term change independently. A positive score favors White. A pawn is worth roughly 100 centipawns.

Try **Active king** and **Distant king** with the same black pawn on c4. Then switch to **Two rooks each** and **After the trade** to compare how an exchange changes the cost of a missing pawn. These pairs and the promotion race come from the [original endgame tests](https://github.com/realwaynesun/chess-heuristic-bot/blob/e369ce772e96e4660c85fe4e06884b119f4f8ee4/src/search.rs#L1281-L1301). **Stop the pawn**, **Distant knight**, **Split passers** and **Promote now** provide additional positions for inspection. **New game** uses the standard opening board.

The [author’s research log](https://github.com/realwaynesun/chess-heuristic-bot/blob/e369ce772e96e4660c85fe4e06884b119f4f8ee4/RESEARCH_LOG.md) describes how a lost Berlin endgame led to new rules and search changes. Games with reversed colors tested the edits. The revision kept the existing fitted classical coefficients. The local build selects the same v5.0-HL settings for NNUE and the experience prior as the upstream launcher. Both are disabled.

## Read the trace

* [The bridge](bridge.rs) inspects the current position and each legal successor using the engine’s evaluation functions. The move menu opens the temporary board for a single successor. Returning to search leaves the game intact. **Weights** shows each nonzero feature and the corresponding coefficient. Toggle **All 824** to include inactive terms. The full precision values are in **Original → weights/learned_weights.json**.
* The trace records each change to the signed endgame bonus. Orange borders identify the relevant pawn and target square when the rule singles out a pawn. **Calls** shows the current path. **Original** opens the corresponding unmodified source line. Inspection calls are separate from recursive search.
* During search, the board stays at the root and an arrow marks each move as the engine returns from that branch. The first two readouts show the candidate’s immediate evaluation. The third shows the search result, including possible replies. A ≤ or ≥ sign marks a bound. A narrow probe can lead to a second search at full depth or with a wider window. Green arrows mark the best move at each completed depth. **PV** gives the principal variation in coordinate notation.
* The player displays selected events from each completed worker response at a readable speed. It records root returns, completed iterations, node counts and evaluator calls. Recursive descendants contribute to the counters. The display omits their individual events. A new worker calculation starts after each move.
* Games use the engine’s legal moves, game status and repetition check. A third occurrence ends the local game automatically. The worker accepts the ten built-in starting positions and moves made on this board. It has no external game connection.

## Verification

[The comparison](verify.mjs) runs a native binary with unchanged engine files and a separately built browser worker with probes. It tests every preset at depths 1–5, castling, en passant, mate, repetition and all four promotions. It also compares every position in ten depth-three self-play games through the end of each game. The longest was 191 plies from the initial position.

Across 655 distinct inputs the builds agreed on legal moves, resulting boards, classical features, heuristic scores, search results, principal variations, node counts and terminal status. The check covered 11,088 static evaluations and captured 33,576 root returns. All ten signed rule updates ran. The largest difference between the linear dot product and the optimized classical evaluator was below 2.3 × 10⁻¹² centipawns.

The comparison fixes depth, clears the transposition table at the start of each search and uses one thread. It keeps the full search flags and disables the opening book, clock limit, pondering and adaptive timing. The upstream timed, multithreaded match scores remain the author’s results. These checks test execution agreement and do not estimate playing strength.

[The UI checks](ui.mjs) exercise both languages at nine widths from 320 to 1,370 pixels, source line navigation, rule highlights, weight inspection, a complete endgame, both colors, undo, underpromotion, fullscreen and switching programs.

## Build and check

Use Rust 1.91.1 with the `wasm32-unknown-unknown` target, Python 3, Git and Node.js with Playwright Core available. The browser test uses Chrome by default. From the gallery root run the following commands.

```sh
git clone https://github.com/realwaynesun/chess-heuristic-bot.git /tmp/rust-hl-source
git -C /tmp/rust-hl-source checkout --detach e369ce772e96e4660c85fe4e06884b119f4f8ee4
nice -n 12 python3 tools/rust-hl-chess/build.py /tmp/rust-hl-source /tmp/rust-hl-build
python3 -m http.server 4325 --directory docs
```

In another terminal, run the checks sequentially.

```sh
export BASE=http://127.0.0.1:4325/
nice -n 12 node tools/rust-hl-chess/verify.mjs /tmp/rust-hl-build /tmp/rust-hl-check.json
nice -n 12 node tools/rust-hl-chess/ui.mjs
```

[The builder](build.py) reads the pinned Git objects directly. It invokes `rustc` on the position, attack tables, evaluation and search modules and the NNUE types referenced by search. It requires no third-party Rust crates and skips the upstream application, build script, automation, FFI and training tools. No NNUE weight file is bundled. The WebAssembly build embeds the original classical JSON, dispatches the single worker directly, supplies a zero elapsed time with timing disabled and adds read-only event probes.

## Credits

The engine files, coefficients and license are in the [source archive](../../docs/lab/rust-hl-chess/source.gz) under the [upstream MIT license](../../docs/lab/rust-hl-chess/LICENSE.txt), © 2027 realwaynesun. The archive also contains the gallery’s bridge. The player reuses [LV Robotics Lab’s chessboard](../../docs/lab/morue/board.js) and [layout](../../docs/lab/morue/layout.js) under AGPL-3.0-only.
