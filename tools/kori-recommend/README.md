# Kori recommendations

[Try the first test of A](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?recCue=probe#kori-recommend) · [C++ source](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/methods/recommend) · [Synthetic streams](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/data/V) · [Verification](verified.json)

## What the feed shows

Kori asks how a recommender could discover that an unpopular option has improved when its current favorite still draws just as many clicks. The three illustrated topics stand for the simulator’s three IDs. The policy gets a single click or skip on its choice. It never sees the cards, the true rates, the change time or what would have happened to a different choice. Each ordinary run starts with 512 observations per topic, followed by 3,072 recommendations.

In the default stream (seed 61000), C draws clicks 50% of the time. A and B start at 30%. At turn 798, A rises to 70%. Follow first shows A after the change on turn 816. The click raises A’s estimated rate from 34.64% to 37.40%. Follow makes A its default after turn 818. Over the full run Follow receives 1,963 clicks and Work receives 1,550. Work continues showing C. The comparison row reports the other policy’s click total and the card it shows on the same turn.

- **Stable** keeps the initial rates. **Favorite fades** lowers the old favorite from 50% to 10%. **New favorite** raises one alternative from 30% to 70%. The last two correspond to the published visible and hidden shifts.
- **First exposure** seeks the first time the changed option appears at or after the change. **New default** seeks the first post-update default at the better rate after the change. A single switch can be temporary. If an event never occurs, the run ends.
- **Flip response** inverts the selected bit before the update, reruns from the beginning with the same draws and compares against the same policy without the inversion. Try turn 816 on the default stream. The two runs differ on 53 later choices. The altered run gets 1,978 clicks. This single example cannot estimate an average effect.
- **Cold start** omits the 1,536 warm-up observations. All rates initially tie at 50%, so the first ID wins the tie in the initialization rule. The model also treats that ID as the original favorite in its change assumptions. Cold start and user-selected flips are extra interventions outside the verified panel.
- **By line** pauses on groups of actual C++ operations. Click a visited line to inspect its values. The call panel shows the active recommendation. The source tab preserves the original C++ files.

## Implementation and scope

The browser runs the 17 methods registered in the upstream `checks` vector, including the four fixed-budget follow-up designs. The six optional `Archive` comparison methods and the milder synthetic shifts are outside this demonstration. The source and data are from the [MIT-licensed repository](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/LICENSE). The [notice](../../docs/lab/kori-recommend/LICENSE.txt) ships with the viewer.

The adapter runs the original C++ chooser, response function and update. It substitutes a per-step interface for the file writer. `build.py` adds branch markers and uses explicit fused multiply-adds for the two score and value accumulations to reproduce native rounding. The warm-up bits and independent random response digits from `worlds.csv` are packed losslessly in seed order, with 4,804 bytes per seed. They replace platform-dependent world generation. A second execution supplies comparison responses. Published action paths are used only by the verifier.

## Rebuild and check

Use a Git checkout containing commit `1eee18e784b768a96a762386da5f245502f4fa72`, Python 3, WASI SDK 35, Node, Playwright Core and Chrome. Run from the gallery repository root. Serve the docs directory on localhost and set BASE to that URL with a trailing slash. Set UPSTREAM and WASI_SDK to the checkout and SDK paths.

```sh
python3 tools/kori-recommend/build.py "$UPSTREAM" "$WASI_SDK/bin/clang++"
cd tools/kori-recommend
node compare.mjs "$UPSTREAM"
node ui.mjs
```

The verifier compares the initial favorite and every encoded choice, response and updated favorite against `paths.csv.gz`. Digests matched across 17 methods, 512 seeds and three conditions (80,216,064 decisions). For seed 61000, the step interface also matched 156,672 published rows. The largest absolute difference across the four belief weights, three score estimates and three upside estimates was below 5.01 × 10⁻¹³ against the 12-significant-digit trace.

Direct links accept `recSeed=61000` through `61511`, `recPolicy=Follow` or any verified method name, `recWorld=hidden|visible|stable`, `recCue=change|probe|switch|end`, `recCold=1`, and one-based `recStep` and `recFlip`. The default comparator is Work. When Work is selected the comparator is Follow.
