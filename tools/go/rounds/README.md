# 19×19 Go across development rounds

[Compare 6.3 R9 with R8](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?goRound=9&goCompare=8&goPly=8#go63) · [Isolate a weight change](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=62-selected&goRound=149&goCompare=148&goPly=8&goSpot=102#go63) · [Play Black against R9](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?goRound=9&goSide=1&goPly=0#go63) · [Decisions](decisions.csv)

Select **Rounds** on the Go board. A and B each accept a round from 0 through 300. Choose **Compare** to run both players from the same position, or play a game against A. Each player uses Jiayi Weng’s C++ code and any saved weights that go with it. The comparison starts a new search on each side. A game preserves tree reuse, passes, captures and the player’s own random state across moves.

## What changes the move?

- **First weights** compares [6.3 R9](https://github.com/Trinkle23897/beating-neural-nets/blob/fec97ae6f94a085f1cb5a778f6124891bc632cba/go/6.3/rounds/009.h#L551-L690) with R8. R9 computes 13 indices from the board and sums learned log scores. Its fitting code uses self-play. Its search code also differs from R8. On the eight-move prefix, R8 plays R5 and R9 plays R14.
- **Weights only** uses [6.2 R149 and R148](https://github.com/Trinkle23897/beating-neural-nets/blob/fec97ae6f94a085f1cb5a778f6124891bc632cba/go/6.2/lineage.csv#L150-L151). Both use the exact R89 source with different 44,283,920-byte tables. From the same eight moves, both perform 1,010 simulations. Their leading points first diverge on simulation 101. R149 favors D16 and R148 favors D17. They ultimately play C12 and F4 respectively.
- **Code only** uses a single set of weights. [6.3 R10 and R9](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?goRound=10&goCompare=9&goPly=8#go63) pick C17 and R14. The 6.2 pair is R300 and R127.
- **Repeat test** uses identical code and decoded weights. The 6.3 player entered as R300 first appeared at R227. In 6.2, R300 first appeared at R129. The development scores can differ across batches of games. The same board and seed give the same decision in this comparison.
- **Match player** compares the selected player with the starter. The selections were [R127 in 6.2](https://github.com/Trinkle23897/beating-neural-nets/tree/fec97ae6f94a085f1cb5a778f6124891bc632cba/go/6.2) and [R300 in 6.3](https://github.com/Trinkle23897/beating-neural-nets/tree/fec97ae6f94a085f1cb5a778f6124891bc632cba/go/6.3). The [separate match tests](../README.md) use 512 games per pairing. Scores shown under the trace come from 32 development games per round and opponent.

## Read the board

The dots rank the selected player’s current candidates. The ring follows the other player’s leading point at the same operation and ordinal within that operation. Candidate updates also have to refer to the same point. Where the two players have different schedules there may be no match. **First split** finds the first shared event that produces two different leaders. The two bars at a point use the same scale. A pass appears in the list.

The browser runs the actual player inside a worker. It stores snapshots of 362 entries at selected operations and then lets you review them at a readable pace. The slider, highlighted line and markers all use the same snapshot. The program tab can also show the corresponding source line in the original file.

- A prior is a preference before visits accumulate. For tree players the observer then records root visits on each return from `simulate` in 6.2 or on each search loop exit in 6.3. Some 6.2 players augment a base search with additional scoring. Those assessments can count towards the search budget without a separate root visit event.
- The 6.2 starter builds a score for each candidate without running simulations. The trace exposes actual assignments. The driver receives integer move weights, which can differ from the visits, and selects the first maximum in padded board order. The [driver](https://github.com/Trinkle23897/beating-neural-nets/blob/fec97ae6f94a085f1cb5a778f6124891bc632cba/go/main.cc#L62-L80) scans pass first.
- **Original** opens the selected round’s C++ file. The player and weights load separately. The browser verifies the module, the archive and the decoded parameter bytes. If a remote file is unavailable, the file picker accepts the matching archive or decoded binary. Only the three most recent archives are kept in the optional browser cache.

## Reproduction

The [6.2 index](https://github.com/Trinkle23897/beating-neural-nets/blob/fec97ae6f94a085f1cb5a778f6124891bc632cba/go/6.2/rounds/README.md) contains 77 source files by unique digest, 39 distinct weight files and 146 players. The [6.3 index](https://github.com/Trinkle23897/beating-neural-nets/blob/fec97ae6f94a085f1cb5a778f6124891bc632cba/go/6.3/rounds/README.md) has 221, 17 and 226. A player is the combination of a source digest and a decoded weight digest within one series. A player without weights has an empty second digest.

Each of the 372 players faced three positions with seed `789692860` and a budget of 3,072. They were the empty board and the first eight and 42 moves of game 1 of the 6.3 endpoint series against Pachi. Before each search a fresh instance applies the prefix without searching. This tests isolated decisions. It gives no estimate of full-game win rate on new starts.

All 1,116 choices, counts of newly used simulations and 362-entry output vectors agreed between native C++ and Chrome 159 on Apple Silicon. The player-reported counts sum to 1,341,662 simulations. The probe builds produced 1,291,853 events. The unmodified headers built for WASM gave the same choices, counts and vectors as the instrumented headers. Each CSV digest covers 362 signed 32-bit little-endian integers, in board order with pass last. The native reference asks `genmove` and a separate fresh `sample` process for its pre-draw vector. The move sampled by the second process is ignored.

### Repeat the checks

Use Python 3.11+, a C++17 compiler, Git LFS, WASI SDK 35, Node.js and Playwright with Chrome or Chromium. Run from this repository’s root. The upstream archives and decoded weights take several gigabytes. Avoid Git configurations that turn symlinks into text.

```sh
work=$(mktemp -d)
GIT_LFS_SKIP_SMUDGE=1 git clone --filter=blob:none --no-checkout https://github.com/Trinkle23897/beating-neural-nets.git "$work/upstream"
git -C "$work/upstream" sparse-checkout set go
GIT_LFS_SKIP_SMUDGE=1 git -C "$work/upstream" checkout --detach fec97ae6f94a085f1cb5a778f6124891bc632cba
git -C "$work/upstream" lfs pull --include="go/**"
src="$work/upstream/go"
tools=tools/go/rounds
python3 "$tools/native.py" "$src" "$work"
python3 "$tools/make_players.py" "$src" "$WASI_SDK_PATH"
python3 "$tools/make_players.py" "$src" "$WASI_SDK_PATH" --plain --output "$work/plain"
python3 "$tools/catalog.py" "$src" "$work/input"
node "$tools/verify.mjs" "$work" "$src" --plain
python3 "$tools/report.py" "$work" --csv "$work/results.csv"
```

The two build commands differ only in the observation hooks. Both use the [same browser adapter](../bridge.cc), including the 6.2 logarithm wrappers. Set `CHROME` to a local browser executable if needed. To run the UI tests, serve `docs` on a local web server, then run `node tools/go/rounds/ui.mjs http://127.0.0.1:8000/`. Set both `GO_ARTIFACTS` and `GO_SOURCE` to the upstream Go directory to use local copies of the weights and C++ headers.

The players, fitting procedures, game logs and rules are Jiayi Weng’s work. See the [upstream reproduction guide](https://github.com/Trinkle23897/beating-neural-nets/blob/fec97ae6f94a085f1cb5a778f6124891bc632cba/REPRODUCE.md), [WASI notices](../notices/) and [XZ decoder notices](../../../docs/lab/go63/rounds/vendor/LICENSE.txt).
