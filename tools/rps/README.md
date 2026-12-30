# Rock paper scissors in 19 bytes

[Play 30 rounds](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#rps) against [muto404’s Two-Throw Rule](https://github.com/muto404/1-byte-rock-paper-scissors/tree/8c147a564befdd72fac26aa94c41db32c96ee10b). Pick a hand or press **1**, **2** or **3**. Try paper, then scissors, then rock. For a contrast, set the player menu to **Rock ↔ paper**. The same rule gets 29 of 29 guesses right on the first repeating sequence and 0 of 29 on the second.

## Two scores

Every round counts toward wins, losses and draws. The model locks in a uniformly random opening throw. After each of the first 29 rounds, it predicts the next player move and locks in its counter. The next click reveals them together. **Correct guesses** counts only those 29 predictions. For example, suppose the model opens with paper against your rock. It wins that round without a prediction.

The model reads only your throws. It treats the move before your opener as rock. If your two latest moves match, it expects another repeat. Otherwise it predicts the third move. You can calculate the next guess yourself because the rule is public. The controls withhold the saved guess and counter until you choose.

## What the trace measures

[The browser game](../../docs/lab/rps/core.js) follows [the original session](https://github.com/muto404/1-byte-rock-paper-scissors/blob/8c147a564befdd72fac26aa94c41db32c96ee10b/play/session.mjs) with the single `cycle` player. **Original** shows the exact JavaScript expressions from the executing functions. The 19 bytes cover [the factory](https://github.com/muto404/1-byte-rock-paper-scissors/blob/8c147a564befdd72fac26aa94c41db32c96ee10b/models/cycle.js). The game, checks and interface are separate.

```js
p=>a=>(p=8/a|p/4)%3
```

Pause before selecting a throw, then press **Step line**. Each stop follows an executed operation. **Calls** shows the actual nested calls for that round. Select a visit to see its value. The displayed lines expand the surrounding game code. The predictor call itself is atomic.

- `opening` constructs the two closures and chooses the first counter. `take` consumes one player input. `reveal` exposes the model’s already chosen throw and its previous guess.
- `audit` reconstructs the private register `p` one turn later from the previous input `a`. The bitwise OR converts `8 / 0` (infinity) and the initial `undefined / 4` (NaN) to zero. Opening with paper gives `8 | 0 = 8`. Its remainder of 2 predicts scissors for round two.
- The same check runs [the 34-byte decoder](https://github.com/muto404/1-byte-rock-paper-scissors/blob/8c147a564befdd72fac26aa94c41db32c96ee10b/labs/dollar/decoder.js) on [the one-byte model](../../docs/lab/rps/rps.bin). The initial byte `$` is `00 100100`. Its high two bits store the older throw. Add that throw to `a` and count from the right to the highlighted two-bit window of the **old** byte. For paper, offset 1 selects `10`. The decoder then stores paper in the high bits, giving `0x64`. The check requires the saved guess, the register remainder, the decoder and the highlighted bits to agree.
- `score` updates the two tallies. `seal → predict` calls the 19-byte program exactly once. `seal → counter` chooses `(guess + 1) % 3`. The next round can now accept an input. Round 30 ends with `finish` instead.

## Evidence

[Verification results](verification.json) include exact program digests, source-level session comparisons and browser checks. The benchmark measures **next-throw accuracy on recorded games**. In a live match a player can adapt.

| Evaluation | Scored predictions | Accuracy |
| --- | ---: | ---: |
| Five primary datasets, equal weight | 132,281 | 47.85% |
| Three transfer datasets, equal weight | 175,650 | 48.52% |
| Historical comparison on v1 | 13,109 | 42.60% |

Chrome replayed 1,772 records. Missing throws on either side reset the predictor. A missing next player throw skips the score. The two compact programs agreed on all 321,308 calls, including 268 guesses for missing targets. The resulting 321,040 scored predictions and skip positions reproduced [the published `cycle` digest](https://github.com/muto404/1-byte-rock-paper-scissors/blob/8c147a564befdd72fac26aa94c41db32c96ee10b/results/checks.json). Chrome also reran the separate six-bit fit on 52,644 training positions. Of 64 patterns, 21 had legal two-bit windows at every offset. All 21 scores and their ranking matched [the author’s fit](https://github.com/muto404/1-byte-rock-paper-scissors/blob/8c147a564befdd72fac26aa94c41db32c96ee10b/labs/dollar/fit.json). The unique winner was `100100`. The author developed this encoding after the standalone program’s evaluation. This check covers the byte fit and inference. The earlier formula and state-machine searches are documented [by the author](https://github.com/muto404/1-byte-rock-paper-scissors/blob/8c147a564befdd72fac26aa94c41db32c96ee10b/docs/discovery.md).

The session checks compared 18 full matches and 729 five-round prefixes with the original, covering all three openings and every reachable transition. The browser checks exercised 296 stops over a full manual match in each language, switched through three scripted players, tested pause, reset and navigation, and checked six viewport widths from 320 to 1,366 pixels.

## Reproduce

Use a recent Node.js with Playwright and Chrome available. From the collection root, supply the original Git checkout at the pinned revision.

```sh
source_dir=../1-byte-rock-paper-scissors
git -C "$source_dir" rev-parse HEAD
# 8c147a564befdd72fac26aa94c41db32c96ee10b
node tools/rps/check.mjs "$source_dir"
python3 -m http.server 4198 --bind 127.0.0.1 --directory docs
```

Run these checks from a second terminal. The first works without any human game logs. The second uses the [author’s preparation scripts](https://github.com/muto404/1-byte-rock-paper-scissors/blob/8c147a564befdd72fac26aa94c41db32c96ee10b/docs/reproduction.md) with their public sources and dependencies installed. Keep the data outside the website. Set `CHROME_CHANNEL` to change the Playwright channel.

```sh
source_dir=../1-byte-rock-paper-scissors
node tools/rps/browser.mjs http://127.0.0.1:4198/
(
  cd "$source_dir" || exit 1
  python3 bench/prepare.py --test
  python3 bench/transfer.py
  cd data && shasum -a 256 -c SHA256SUMS
)
node tools/rps/replay.mjs "$source_dir" "$source_dir/data" http://127.0.0.1:4198/
```

[check.mjs](check.mjs) verifies the exact model files and checks the unmodified session module’s digest before importing it. [browser.mjs](browser.mjs) drives the visible controls. [replay.mjs](replay.mjs) verifies the four prepared file digests, checks that training and evaluation groups are disjoint and passes only dataset names and paired move strings to a local browser. No raw game logs ship with the site.

The original expressions and one-byte file are © 2026 muto404, [MIT license](../../docs/lab/rps/LICENSE). [Original game](https://onebyte.muto404.com/?lang=en) · [Evaluation protocol](https://github.com/muto404/1-byte-rock-paper-scissors/blob/8c147a564befdd72fac26aa94c41db32c96ee10b/docs/benchmarks.md) · [Post](https://x.com/muto404/status/2137857333221003636) · [Follow-up](https://x.com/muto404/status/2137868336838889802)
