# 19×19 Go

[Play the 6.3 final player](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go63) · [Watch 6.2 play a full game](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go)

Select a version on the board and switch between **Play**, **Self-play** and **Verify**. Each release includes the initial program and the one selected after training. All three modes use deterministic GTP move selection. Self-play uses a single player for both sides and a default seed of 1. Training used sampled moves.

| Player | How it chooses a move | Weights | Wins vs Pachi 500 | Wins vs GNU Go 10 | Wins vs KataGo S65M |
| --- | --- | ---: | ---: | ---: | ---: |
| [6.2 starter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=62-start#go63) | Rank legal points with tactical rules and a seeded perturbation | None | 0 | 0 | 0 |
| [6.2 final](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=62-selected#go63) | Pattern tables, ladder reading, rollouts and a reusable search tree | 44,283,920 B | 80 | 81 | 3 |
| [6.3 starter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-start#go63) | Up to 96 candidates in a fresh tree with up to 1,650 simulations per turn | None | 1 | 3 | 1 |
| [6.3 final](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go63) | Learned tables, a tree ensemble and reusable Monte Carlo tree search | 36,548,684 B | 384 | 279 | 64 |

Win counts are from the [author’s 512 games per pairing](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/go.csv). The browser downloads the parameters for the selected player on demand and checks both the WASM program and any parameters by SHA-256. It keeps each opponent’s game separately for the current tab.

[Four complete seed-1 games](selfplay.csv) were exported as SGF from the page. A separate native player received only the seed, color to move and genmove requests. All 1,513 moves and all four final scores matched. In self-play the 6.2 starter has a JavaScript trace so you can inspect a move one line at a time. All other games execute the compiled C++ player.

## Verify a published game

Open [6.3 final against Pachi, game 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-selected&rival=pachi&game=1#go-check). Select an opponent and a game from 1 to 512. Game 1 corresponds to ID 0 in the comparison tables. Changing the version, opponent or game starts from an empty board. Playing a game of your own uses separate state.

The [viewer](../../docs/lab/go63/archive.js) checks the original compressed file by SHA-256. The engine worker receives the seed and the opposing moves one by one. On the selected side’s turn it gets a request to compute a move. Only after that move is committed does the viewer compare it to the record. The trace shows the current position, the last calculated candidate counts and how many of the program’s decisions matched. The first discrepancy stops the run.

**Play to end** also checks the final margin and total new simulations. In the first example the program makes 238 of 476 moves and runs 224,112 simulations. Black wins by 3.5 points. The [last recorded move](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=62-start&rival=gnu&game=12#go-check) in an interrupted game ends the check without awarding a win. A disagreement between the opponent’s score and the arena score is shown separately. An empty record has no decisions to check. The SGF export identifies the recorded side and omits a final result for incomplete or unresolved games.

Run `HP_BROWSER=chrome node tools/go/records.mjs http://127.0.0.1:4198/` to exercise the published-game controls, inspect exactly what the page sends to the engine and check SGF exports. For offline use, copy each compressed game file into `docs/media/sources/` as `go62-start-games.csv.gz` or `go63-start-games.csv.gz` for `cold.csv.gz` and `go62-games.csv.gz` or `go63-games.csv.gz` for `endpoint.csv.gz`.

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

For each game the browser receives the seed, the player’s color and **only Pachi’s moves**. A separate process checks the generated moves, number of simulations and final margin against the published record. This tests the port with recorded responses. It does not re-run Pachi or measure a new win rate.

The [per-game check](verification.csv) covers 512 games in Chrome 159.0.8154.113. All 105,412 generated decisions matched, including passes. Each game matched its original margin and new simulation count, with 118,557,638 new simulations in total. The original player won 190 of 256 games as Black and 194 of 256 as White. The margin column always gives Black’s score minus White’s after komi. The last column fingerprints the ordered array of the selected player’s move indices, serialized as compact JSON.

All four browser players made the same 433,569 decisions as the archived Pachi games. Each run started on an empty board with the published seed and color. The 6.2 starter uses the compiled C++ program for this test.

| Player | Complete games | Matching decisions | New simulations | Published wins |
| --- | ---: | ---: | ---: | ---: |
| [6.2 starter](verification-62-start.csv) | 512 | 120,951 | 0 | 0 |
| [6.2 final](verification-62-selected.csv) | 512 | 106,219 | 183,075,152 | 80 |
| [6.3 starter](verification-63-start.csv) | 512 | 100,987 | 166,503,150 | 1 |
| [6.3 final](verification.csv) | 512 | 105,412 | 118,557,638 | 384 |

For another version, set `GO_PLAYER=62-start` for the Node command and add `--player 62-start` to the Python command. Set `GO_RIVAL=kata` or `GO_RIVAL=gnu` and use the corresponding `--rival` argument for the other pairings. Use a separate results file per pairing. The [6.2 starter against KataGo](verification-62-start-kata.csv) matched 131,719 decisions. The [GNU Go records](verification-62-start-gnu.csv) have 494 complete games and 18 interrupted games. Of 131,814 matching decisions, 789 belong to interrupted games. Those checks stop at the last recorded move. The reports preserve any disagreement over scoring and do not infer missing results.

Use an empty results file for a fresh run. The script resumes from completed rows if interrupted. The report checks the WebAssembly fingerprint and compares every row against the pinned upstream record and the table in this repository.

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
