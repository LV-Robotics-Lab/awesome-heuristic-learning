# Which words changed the decision?

[Run Chinese reviews](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#sentiment-zh) · [Blairly007’s release](https://github.com/Blairly007/heuristic-sentiment-zh/tree/ff18cba2ac385da68b6020f4844de269d6f954de) · [Equivalence checks](verified.json)

Change 不 to 很 in 这次我不满意。 The original program looks for character sequences in a table learned from labeled reviews. It checks four-character spans first, lets overlapping phrases contribute at reduced weight and can reverse short positive phrases under negation. All text stays in the browser.

In the first example the score starts at −1.50. 不满意 contributes −1.31 and 不满 adds −0.791. The table gives 满意 a positive weight of 0.88. Inside 不满意 it receives the overlap factor 0.7 and the negation multiplier −0.85. This adds −0.5236 and leaves the total at −4.1246. The label is negative. Replacing 不 with 很 changes several matches and raises the score to +6.439.

Select a contribution to revisit the addition. **Weights** shows all 9,997 entries with substring search. **Original** exposes the source and the packed table. The first call creates a map, subsequent calls use the cached map. The animation visits only code paths the classifier executed. The worker records each contribution in the actual scoring loop. Step and rewind move through those observations.

With **Allow abstention** enabled, the program withholds a decision if there are no hits or the absolute score is below 1. Try 还行, then turn off abstention. The scores are signed sums of weights. A large magnitude can still be wrong, as in the example about appearance and poor quality.

## Evidence

The [release](https://github.com/Blairly007/heuristic-sentiment-zh/blob/ff18cba2ac385da68b6020f4844de269d6f954de/experiments/duplicate_audit.json) reports 774 correct binary labels on the 863 test reviews remaining after exclusions for training overlap. Our check compares implementations and does not estimate accuracy.

The comparison covers all 9,997 individual entries, 500 generated combinations, 16 upstream parity inputs, six stress cases and six additional examples. Repeated strings are allowed. For these 10,525 inputs the observed JavaScript implementation produced the same scores and contributions as the original Python implementation. Both settings for abstention matched the original JavaScript result exactly across 21,050 calls. The browser check covers the eight example reviews in English and Chinese, a custom string, a forced decision, resetting a warmed cache, opening the table and seeking to a previous match.

## Reproduce

Use Python 3.11+ and Node.js 22+ from the gallery root. The UI check also needs Playwright and Chrome. The script verifies the two upstream JavaScript files before inserting observation hooks. The MIT notice accompanies the program.

```sh
git clone https://github.com/Blairly007/heuristic-sentiment-zh /tmp/review-sentiment
git -C /tmp/review-sentiment checkout ff18cba2ac385da68b6020f4844de269d6f954de
python3 tools/sentiment-zh/verify.py /tmp/review-sentiment
python3 -m http.server 4322 --directory docs
```

Run `node tools/sentiment-zh/ui.cjs` in another terminal. Set `BASE` to override the server URL.
