# 19×19 Go

[Play the 6.3 final player](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go63) · [Watch 6.2 play a full game](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go)

Open [Rounds](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?goRound=9&goCompare=8&goPly=8#go63) to run any two development rounds on one position or play either color against one of them. [The comparison guide](rounds/README.md) explains the numbered points, the ring, and the difference between search visits and final move weights.

For the four match players, switch between **Play**, **Self-play** and **Verify**. Each release includes the initial program and the one selected after training. All three modes use deterministic GTP move selection. Self-play uses a single player for both sides and a default seed of 1. Training used sampled moves.

| Player | How it chooses a move | Weights | Wins vs Pachi 500 | Wins vs GNU Go 10 | Wins vs KataGo S65M |
| --- | --- | ---: | ---: | ---: | ---: |
| [6.2 starter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=62-start#go63) | Rank legal points with tactical rules and a seeded perturbation | None | 0 | 0 | 0 |
| [6.2 final](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=62-selected#go63) | Pattern tables, ladder reading, rollouts and a reusable search tree | 44,283,920 B | 80 | 81 | 3 |
| [6.3 starter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-start#go63) | Up to 96 candidates in a fresh tree with up to 1,650 simulations per turn | None | 1 | 3 | 1 |
| [6.3 final](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go63) | Learned tables, a tree ensemble and reusable Monte Carlo tree search | 36,548,684 B | 384 | 279 | 64 |

Win counts are from the [author’s 512 games per pairing](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/go.csv). The browser downloads the parameters for the selected player on demand and checks both the WASM program and any parameters by SHA-256. It keeps each opponent’s game separately for the current tab.

[Four complete seed-1 games](selfplay.csv) were exported as SGF from the page. A separate native player received only the seed, color to move and genmove requests. All 1,513 moves and all four final scores matched. In self-play the 6.2 starter has a JavaScript trace so you can inspect a move one line at a time. All other games execute the compiled C++ player.

## Inspect a decision

[Start with an empty board](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-start&move=0&calls=1#go) and choose **Search only**. The outlined stone shows the chosen point on the position that was searched. Click **Play** with the proposed coordinate to commit that same result. In a live match, enable **Pause before the reply**. With the 6.2 starter in self-play, step through the JavaScript calculation instead.

**Engine calls** lists the actual calls made by the worker for that move. A C++ search runs as one WebAssembly call. The verifier also shows its requests and comparisons. A recorded reply or a human move clears the previous candidate ranking. **One move** and **Play to end** apply complete moves without pausing for each proposal.

Run `HP_BROWSER=chrome node tools/go/trace.mjs http://127.0.0.1:4198/` to check board positions, decision colors, calls and search results through the page.

## Verify a published game

Open [6.3 final against Pachi, game 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-selected&rival=pachi&game=1#go-check). Select an opponent and a game from 1 to 512. Game 1 corresponds to ID 0 in the comparison tables. Changing the version, opponent or game starts from an empty board. Playing a game of your own uses separate state.

The [viewer](../../docs/lab/go63/archive.js) checks the original compressed file by SHA-256. The engine worker receives the seed and the opposing moves one by one. On the selected side’s turn it gets a request to compute a move. Only after that move is committed does the viewer compare it to the record. The trace shows the current position, the last calculated candidate counts and how many of the program’s decisions matched. The first discrepancy stops the run.

**Play to end** also checks the final margin and total new simulations. In the first example the program makes 238 of 476 moves and runs 224,112 simulations. Black wins by 3.5 points. The [last recorded move](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=62-start&rival=gnu&game=12#go-check) in an interrupted game ends the check without awarding a win. A disagreement between the opponent’s score and the arena score is shown separately. An empty record has no decisions to check. The SGF export identifies the recorded side and omits a final result for incomplete or unresolved games.

Run `HP_BROWSER=chrome node tools/go/records.mjs http://127.0.0.1:4198/` to exercise the published-game controls, inspect exactly what the page sends to the engine and check SGF exports. For offline use, copy each compressed game file into `docs/media/sources/` as `go62-start-games.csv.gz` or `go63-start-games.csv.gz` for `cold.csv.gz` and `go62-games.csv.gz` or `go63-games.csv.gz` for `endpoint.csv.gz`.

## How much does search change the comparison?

[Recompute R7 in game 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-selected&rival=pachi&game=1&move=147#go-check) · [Edward’s experiment](https://x.com/edward40e/status/2138648540486455555) · [Positions](https://edward40.com/astra-go-ablation/) · [Matched games](edward.csv)

Edward reports 22 wins in 32 games for 6.3 with search. All 32 come from the same archive as Weng’s 384 wins in 512 games. We matched each displayed middle and final board, the highlighted move, game length, side and margin against the 512 Pachi games. Each pair of positions uniquely identifies one game. In order they match games 1–32, covering 16 seeds with both colors. The seeds in our table come from the identified archive games. In [our rematch](rematch.csv), 6.3 won 20 of those first 32 and 358 of 512 overall.

Edward’s other conditions used separate runs. Against Pachi 500, a standalone Pachi search won 31/32 and Astra with search won 23/32. Direct play and his policy with search disabled each scored 0/32. Edward resumed six interrupted standalone games and three assisted games. He could not reproduce the reported 18.75% direct-play result. Different implementations, tools and search budgets leave the source of the gain open. The 3,072-visit limit is a ceiling. The complete archive records 118,557,638 new simulations in 105,412 program decisions, about 1,125 per decision.

To check the mapping, download the pinned [comparison page](https://raw.githubusercontent.com/SASUKE40/astra-go-ablation/2a3950c81d7cb65a54e476893dd22e203d120a50/site/index.html) and run `python3 tools/go/edward.py /path/to/index.html`. The script verifies both file hashes and checks the 64 board diagrams. It does not run Edward’s other players.

## A new match against Pachi 500

[Check our first game](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-selected&rival=rerun&game=1#go-check) · [Check the author’s first game](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-selected&rival=pachi&game=1#go-check)

We ran the browser’s 6.3 final player against Pachi 12.90. The [author’s 384/512](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/go.csv) and [our 358/512 (69.92%)](rematch.csv) come from separate matches. Both use 256 seeds with one game per color. Our Pachi binary differs from the author’s. All four data files match [the reference hashes](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/opponents.sha256). See [the build fingerprints](rematch.json).

| 6.3 final | Black | White | Combined |
| --- | ---: | ---: | ---: |
| Author’s games | 190 / 256 | 194 / 256 | 384 / 512 |
| Browser against Pachi | 170 / 256 | 188 / 256 | 358 / 512 |

For the same seed and color, 6.3 won both games in 275 cases and lost both in 45. In 109 cases it won only the original game. In 83 it won only the rematch. All 512 move sequences differed. In every game, Pachi was the first to choose a different move.

In game 1, the player opened at the same point in both matches. Pachi changed its very first reply. The published game ended with Black ahead by 3.5 points. In our game White won by 10.5. Switching between the two series keeps the game number, seed and player color fixed.

**During the match**, [the runner](rematch.py) uses the author’s [paired match protocol](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/match.py) and unmodified [referee](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/arena.py). The [GTP adapter](live.mjs) gives Chrome the seed and the incoming commands. Only the engine module, WebAssembly player and policy file are available to that page. Pachi runs as a separate native process. Neither player gets the recorded game. Each side generates new moves from an empty board. The player may add up to 3,072 simulations per move. Pachi uses 500 playouts, one search thread, no DCNN and no resignation. Both engines and the independent referee use 7.5 komi and area scoring. An unfinished game or disagreement over the winner contributes zero wins and stays in the denominator.

**After the match**, the [native check](rematch_check.py) runs Weng’s C++ player with the same single-precision math functions as the browser. It receives the seed, player color and Pachi’s moves. It reproduced all 108,599 decisions. Both implementations agreed on the final margins and 123,496,524 new simulations across the 512 finished games. The report uses zero-based game IDs and one-based move numbers. An empty `first_changed_ply` means no move changed against the original within the available record. The gallery’s Verify mode repeats the check in the browser from [our compressed records](../../docs/lab/go63/rematch.csv.gz). It runs the selected player again with the responses from that series.

### Why game 20 can change

[Check the 20th game in the browser](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-selected&rival=rerun&game=20&move=172#go-check) · [Builds](match_math.sh) · [Comparison](check_math.py)

White played J13 on move 172. When we replayed only Black’s moves into a native build on Apple silicon, White chose E13. The [player](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/6.3/selected/solution.h#L1467-L1481) uses exponentials to turn differences between candidate scores into priorities. A small rounding difference can change which branch gets the next simulation.

We compiled the player once, then linked the same object file against four combinations of the system math library and the [math functions from WASI SDK 35](https://github.com/WebAssembly/wasi-libc/tree/1b72a152edb329d7b8400d03d5db85ede3dd13ac/libc-top-half/musl/src/math). All checks use seed 1452522833 and the same Pachi replies. The checker stops on the first disagreement.

| Native math | E13 visits | J13 visits | New simulations | Move 172 | Result of the comparison |
|---|---:|---:|---:|---|---|
| System | 801 | 729 | 1,984 | E13 | First difference |
| WASI `logf` | 801 | 729 | 1,984 | E13 | First difference |
| WASI `expf` | 615 | 857 | 1,792 | J13 | Full game matched |
| WASI `expf` and `logf` | 615 | 857 | 1,792 | J13 | Full game matched |

The visit counts include reused search branches. The last column shows whether the native player matched the browser through the end of the game. In both matching builds, all 202 choices, the total of 244,166 new simulations and the final margin of B+7.5 agreed. Changing just the single-precision exponential was sufficient on this game. The full comparison uses **both** WASI functions. The standard macOS executable can disagree. These checks ran after the match. Neither Pachi’s responses nor the browser’s decisions were changed.

### Check or repeat the match

Use the pinned Go checkout from the build instructions below, including `6.3/endpoint.csv.gz` and `6.3/selected/policy.bin`. The checker reads our game file and does not need Pachi to verify the recorded match. The native build script targets Apple silicon and checks the pinned library sources. Use a new output file when changing native executables.

~~~sh
git clone https://github.com/WebAssembly/wasi-libc.git /tmp/go-libc
git -C /tmp/go-libc checkout --detach 1b72a152edb329d7b8400d03d5db85ede3dd13ac
sh tools/go/match_math.sh /tmp/go-source/go /tmp/go-libc /tmp/go-math
python3 -B tools/go/check_math.py /tmp/go-source/go /tmp/go-math --game 20
python3 -B tools/go/check_math.py /tmp/go-source/go /tmp/go-math --game 20 --ply 172
python3 -B tools/go/rematch_check.py /tmp/go-source/go --engine /tmp/go-math/both --native /tmp/go-native.jsonl
~~~

The browser computes every preceding move on the program’s side before pausing at the linked position. The native inspection uses `genmove` on those earlier turns and `sample` only at turn 172 to read the counts. In [the original player](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/main.cc#L63-L91) both commands search before selecting a point. The inspection discards the sample. The full-game checks use `genmove` throughout.

For a fresh match, install Playwright and Chrome. The commands below reproduce our macOS arm64 build with Apple Clang 21. The TLS flag enables compiler thread-local storage. Binary hashes include build-specific information. New matches can differ even with the same seeds.

~~~sh
git clone https://github.com/pasky/pachi.git /tmp/pachi-source
git -C /tmp/pachi-source checkout --detach f86fc61f6bf10d8ce91ab97e22f3a8bba3098622
make -C /tmp/pachi-source -j1 MAC=1 DCNN=0 JOSEKIFIX=0 XCFLAGS="-ffp-contract=off -UNO_THREAD_LOCAL" all
HP_BROWSER=chrome python3 -B tools/go/rematch.py /tmp/go-source/go /tmp/pachi-source /tmp/new-games.jsonl
python3 -B tools/go/rematch_check.py /tmp/go-source/go --engine /tmp/go-math/both --input /tmp/new-games.jsonl --native /tmp/new-native.jsonl
~~~

Use `--begin 0 --end 1` on the match command for just the first pair of games. Both commands resume from their own files. Use a fresh path for a different build. To publish a new series, supply all disjoint logs after `--input` and add `--export`. The checker requires all 512 games and rewrites the compressed records, fingerprints and results. The viewer pins the published archive hash and win count in [archive.js](../../docs/lab/go63/archive.js).

## 6.3 final player

Choose a color and play on the board. Black starts. Click once with a mouse or tap twice on a touch screen. The arrow keys and Enter work on a focused board. Two passes end a game, with 7.5 points for White. Capture dead stones before passing. The [original rules](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/board.h) count stones and enclosed regions on the board as it stands. The game also supports resignation, undo and SGF export. Undo and restoring a tab replay the board history and recompute earlier engine decisions to restore the search state from seed `789692860`.

Jiayi Weng’s [selected 6.3 Astra player](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/6.3/selected) uses pattern tables, tactical rules, a fitted evaluation forest and Monte Carlo tree search. The initial weights suggest where to look. The final count decides where to play. Reused visits and endgame rules can affect that count. The model and board run entirely in a Web Worker. The engine receives only the current game. A human opponent never needs to send a move to a server.

In the [original held-out matches](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/go.csv), the program won 384/512 against Pachi 500, 279/512 against GNU Go 10 and 64/512 against KataGo S65M. The 75% figure describes the first pairing.

The [WebAssembly adapter](bridge.cc) uses the unmodified upstream `solution.h`, `board.h` and `api.h`. It follows the deterministic move selection in `go/main.cc`. At most 3,072 new simulations are available for a move. The released 36,548,684-byte `policy.bin` stays on the author's GitHub LFS endpoint. The browser fetches it on demand, checks its SHA-256 digest before loading it and caches it when permitted. For a local copy, put that same binary in `docs/media/sources/go63-policy.bin` and the header in `docs/media/sources/go63-solution.h.txt`. A failed download also offers a file picker. No remote source text is executed.

### Build and check

Use [WASI SDK 35.0](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), Node 22 or later, Git LFS, Python 3 and a native C++17 compiler. The following commands use a separate checkout and the SDK directory in `WASI_SDK_PATH`.

~~~sh
GIT_LFS_SKIP_SMUDGE=1 git clone --filter=blob:none --no-checkout https://github.com/Trinkle23897/beating-neural-nets.git /tmp/go-source
git -C /tmp/go-source sparse-checkout set go
GIT_LFS_SKIP_SMUDGE=1 git -C /tmp/go-source checkout --detach e474aa969ba603e232554e2f2ac97b1f5824fb5d
git -C /tmp/go-source lfs pull -I go/6.3/selected/policy.bin,go/6.3/endpoint.csv.gz
python3 tools/go/build.py /tmp/go-source/go "$WASI_SDK_PATH"
make -C /tmp/go-source/go 6.3/selected/player
node tools/go/check63.mjs /tmp/go-source/go --full
~~~

The build compares the result byte for byte with the deployed module. Use `--write` to replace the module after checking the three input hashes. The verification script checks captures, suicide, passes and model integrity, replays 1,532 complete held-out records (546,314 plies) and checks the final score of each. Four unfinished records have no moves. It also recomputes the selected player’s 403 moves in the first pair of Pachi games and compares them with both native C++ and the published moves.

To build and verify all four players, use the pinned checkout above. The 6.2 final player needs room for recursive ladder reading. Its WASM build uses a 16 MiB stack. Two precomputed tables affect search in the 6.2 final player. The WASI `log1pf` implementation rounds differently at 6, 46 and 48 in the 65-entry table. The 1,025-entry forest odds table also depends on how `logf` rounds. A small difference can change a later move. For both constant tables the [adapter](bridge.cc) computes logarithms in double precision and rounds once to float. The fitted bins still use single precision at model load time. The same rule applies to every position and seed. The upstream source and parameter files are unchanged.

~~~sh
git -C /tmp/go-source lfs pull -I 'go/*/selected/policy.bin,go/*/endpoint.csv.gz,go/*/cold.csv.gz'
make -C /tmp/go-source/go players
for p in 62-start 62-selected 63-start 63-selected
do
  python3 tools/go/build.py /tmp/go-source/go "$WASI_SDK_PATH" --player "$p"
done
# With node tools/preview.mjs 4198 running in another terminal
HP_BROWSER=chrome node tools/go/selfplay.mjs /tmp/go-source/go http://127.0.0.1:4198/
~~~

For local playback without a network connection, use go62-policy.bin and go63-policy.bin under `docs/media/sources/`. Source files there use the same prefixes followed by `-solution.h.txt` for final versions or `-start-solution.h.txt` for starters.

Run the browser comparison with Playwright and Chromium installed. `HP_BROWSER=chrome` selects a local Chrome installation. The optional last argument sets the number of simultaneous workers.

~~~sh
node tools/go/panel.mjs /tmp/go-source/go /tmp/pachi-comparison.jsonl 2
python3 tools/go/report.py /tmp/go-source/go /tmp/pachi-comparison.jsonl
~~~

For the Pachi check the browser receives the seed, the player’s color and **only Pachi’s moves**. A separate process checks the generated moves, number of simulations and final margin against the published record. This tests the port with recorded responses. It does not re-run Pachi or measure a new win rate.

The [per-game check](verification.csv) covers 512 games in Chrome 159.0.8154.113. All 105,412 generated decisions matched, including passes. Each game matched its original margin and new simulation count, with 118,557,638 new simulations in total. The original player won 190 of 256 games as Black and 194 of 256 as White. The margin column always gives Black’s score minus White’s after komi. The last column fingerprints the ordered array of the selected player’s move indices, serialized as compact JSON.

### All three opponents

Each cell links to a per-game report and gives the number of decisions that Chrome reproduced, including passes. Each column uses 512 records per player. Only the opponent’s moves come from the record.

| Browser player | Pachi 500 | GNU Go 10 | KataGo S65M |
|---|---:|---:|---:|
| 6.2 starter | [120,951](verification-62-start.csv) | [131,814](verification-62-start-gnu.csv) | [131,719](verification-62-start-kata.csv) |
| 6.2 final | [106,219](verification-62-selected.csv) | [95,537](verification-62-selected-gnu.csv) | [102,448](verification-62-selected-kata.csv) |
| 6.3 starter | [100,987](verification-63-start.csv) | [104,497](verification-63-start-gnu.csv) | [115,471](verification-63-start-kata.csv) |
| 6.3 final | [105,412](verification.csv) | [83,383](verification-63-selected-gnu.csv) | [84,416](verification-63-selected-kata.csv) |

Across 6,144 records, the browser reproduced all 1,282,854 available decisions. In the 6,044 completed games, the final margins and the counts of new simulations matched the arena records for every game. These games used 1,360,464,755 new simulations in total.

- **Incomplete records.** GNU Go stopped early in 100 games. We checked the 4,198 decisions available across 96 of those games. Four empty records have no moves to verify. In both cases the result remains unresolved.
- **Scoring differences.** In 263 completed games the opponent reported a different margin but the same winner. In seven more the engines disagreed on the winner. The original evaluation treats these seven as unresolved. A match with the arena’s recorded margin does not settle a scoring dispute.

To check the published CSVs against the four upstream game files without starting an engine, run `python3 -B tools/go/summary.py /tmp/go-source/go`. This compares the SHA-256 digest of each ordered move list, the seed, side, result, search count and final margin. It requires both `cold.csv.gz` and `endpoint.csv.gz` for each release.

For a new run select `GO_PLAYER` from `62-start`, `62-selected`, `63-start` or `63-selected`. Set `GO_RIVAL` to `pachi`, `gnu` or `kata`. Give each pairing a separate output path. To test a short prefix, set `GO_GAMES=2` on the Node command. Omit that limit when resuming the same file to run the full panel. The Python report requires all 512 rows and checks the WebAssembly fingerprint.

~~~sh
GO_PLAYER=63-selected GO_RIVAL=gnu node tools/go/panel.mjs /tmp/go-source/go /tmp/63-selected-gnu.jsonl 1
python3 -B tools/go/report.py /tmp/go-source/go /tmp/63-selected-gnu.jsonl --player 63-selected --rival gnu
~~~

### Sources and notices

The player and rules are Jiayi Weng’s research release. See the [upstream source and evaluation instructions](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/REPRODUCE.md). Upstream rights remain with the respective authors. The module links WASI libc and LLVM runtime components. Their notices are in [notices](notices/).

## 6.2 starter

This example implements the [6.2 starter policy](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/6.2/start/solution.h) in JavaScript. It uses the [board rules](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/board.h) and [genmove driver](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/go/main.cc). One starter chooses moves for both sides in deterministic GTP mode. The source also has a separate training mode that samples moves. Use **Play to end** to run the whole game and **SGF** to save it.

For each turn the browser constructs chains, liberties and legal intersections, including captures and positional repetition checks. It applies the starter's position and tactical preferences, consumes a seeded perturbation at each legal intersection, and converts the resulting scores to integer root counts. The interface displays the surviving candidates. The move with the largest count wins, with ties broken in row-major order.

### Reading a move

[Inspect move 24 with seed 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?move=24&line=8#go). White has 340 legal points. F17 and D11 start at 3.059. F17 earns 0.5 for diagonal support from E16 with open space and about 0.708 for reducing the liberties of a three-stone black chain. A seeded draw adds about 0.012. The final score of 4.279014 becomes an integer weight of 3,066. The starter computes these weights directly without playing out future games.

The threshold is half the largest weight rounded down, or 1,533. F17, D11, H17 and D9 survive. The engine plays F17. Choosing the same seed repeats the random draws, while every move is computed from the position at that turn.

### When the game ends

The starter passes when the best score is below −2.8. After an opponent passes, it also passes if there are more than 160 stones and its side leads after komi. Two consecutive passes end the game. Each side gets its stones plus empty regions bordered by that color alone. White gets 7.5 extra points. The small squares on the final board mark the counted empty points.

| Seed | Moves | Result |
| --- | ---: | --- |
| [1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?goSeed=1&move=end#go) | 368 | W+32.5 |
| [2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?goSeed=2&move=end#go) | 377 | B+40.5 |
| [3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?goSeed=3&move=end#go) | 365 | B+29.5 |
| [4](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?goSeed=4&move=end#go) | 397 | W+32.5 |

### Verify

Run `node tools/go/check.mjs` with Node 22 or later. The checksums cover the chosen move, score margin, consecutive passes and all 362 root weights at each of 1,507 decisions across the four seeds. The opening check still covers the first 24 moves in each game independently.

To compare every value with native C++, set `BNN` to a checkout of the linked revision and run the following from this repository.

~~~sh
clang++ -O2 -ffp-contract=off -std=c++17 -I"$BNN/go" -I"$BNN/go/6.2/start" tools/go/reference62.cc -o /tmp/ahl-62
/tmp/ahl-62 > /tmp/ahl-62.txt
node tools/go/check.mjs /tmp/ahl-62.txt
~~~

The reference uses separate single-precision multiplications and additions. Fused operations can change individual weights.
