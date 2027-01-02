# Star Ferry · A five-row decision audit

[Project by ai2x](https://rust.ai2x.net/star-ferry-learning) · [Rust study and weights](https://rust.ai2x.net/star-ferry/pilots/study.zip) · [Published moves](https://rust.ai2x.net/star-ferry/pilots/routes.csv) · [Published totals](https://rust.ai2x.net/star-ferry/pilots/scores.csv) · [Local results](results.json)

[Inspect route 997, turn 25](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sfRoute=997&sfTurn=25#star-ferry). From lane 5 the pilot values lanes 4, 5 and 6 at −60, −70 and −70. Its proposal would hit a rock immediately. Lane 6 is the only clear move. Even that route faces a forced hit on the next row. The shared two-step check prefers 6. Select a lane to compare a maximizing continuation. Dashes illustrate how the value arises. Only the first action is committed.

## What runs

The browser executes an independently written [JavaScript pilot](../../docs/lab/star-ferry/pilot.js) on native observations. Its input contains the lane and up to five pairs of star index and rock bitmask. Each turn uses a fresh observation from a Rust run. Proposals and guarded choices are checked against the recording. The network path, score totals and historical inputs are reference data. The diagram is an analysis of the decisions. The site includes no original game software, visual assets or neural weights.

The eight settings are 5 rows of lookahead, rewards of 11, 10, 10, 11 and 10, a collision cost of 80 and terminal rule 3. This rule subtracts squared distance from lane 3. A collected star always scores 10 real points. The [author's search](https://rust.ai2x.net/star-ferry/pilots/training.csv) tested 181 programs and selected the round-five candidate on validation. The eight bytes measure the settings alone. The comparison uses the frozen policies and does not retrain them.

The eight examples cover the first four test routes and four routes with rare safety overrides. They illustrate decisions and cannot estimate frequency. Use the full split below for that. The route picker uses the one-based IDs in the CSV. The query parameters sfTurn and sfOp select a one-based turn and a zero-based operation within it.

## Validation

On macOS arm64 with Rust 1.91.1 and Node 26.15.0, [the adapter](oracle.rs) used the unmodified upstream library and both supplied weights. All guarded moves, final lanes, hull counts and scores for both pilots matched the 20,000 published routes. The JavaScript pilot in Node matched all 600,000 Rust proposals, all 600,000 guarded decisions and all 4,200,000 first-row lane values. The guard changed 77 proposals. Rule and neural mean scores were 156.893 and 156.329 respectively.

To repeat, install rustc with the Rust 2024 edition, Node 26, curl, shasum and unzip. From the repository root run the commands below. The shell script checks the two SHA-256 digests before unpacking. All downloaded files and compiled code stay in the scratch directory.

```sh
scratch=$(mktemp -d)
for file in study.zip routes.csv; do
  curl -fsSL "https://rust.ai2x.net/star-ferry/pilots/$file" -o "$scratch/$file"
done
sh tools/star-ferry/native.sh "$scratch"
node tools/star-ferry/verify.mjs "$scratch"
```

Add `--write` to the final command to regenerate the observations and summary. The binary oracle file holds eight bytes of settings followed by 20,000 records. Each record contains the seed as a little-endian u32 and 30 outputs of 26 bytes each, in the order specified in the adapter.

For a separate Chrome check, serve `docs/` over HTTP, install Playwright and run `node tools/star-ferry/ui.mjs http://127.0.0.1:4198/`. It checks the eight route examples, the shortened final horizon, the override, and the two language layouts. The full split comparison above runs in Node.
