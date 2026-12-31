# Acrobot with six RGB gauges

[The experiment](https://github.com/baryon/heuristic-learning-lab/tree/9ae18a8eebc8bdd60ec41d7883fb6c76f64fe474/experiments/feedback) asks what feedback buys when both groups get two revisions. All seven final programs read the same six colored lines and choose a torque at the elbow. A is the starting rule. The three B programs could read the rules. The three C programs could also read training episodes.

| Starts | Initial | Two revisions using rules | Two revisions with feedback |
| --- | ---: | ---: | ---: |
| 300 standard | 91.90 | 70.42 | 64.53 |
| 100 wider | 95.11 | 68.16 | 65.50 |

Values are mean control steps, with equal weight for each of the three branches in B and C. All 2,800 runs succeeded. [The paired rows](paired.csv) use a SHA-256 digest of each initial float32 observation. Only A differed from the original step counts, on seeds 3088134597945439696, 8288083644044454022 and 1964250563522369224. Both B and C reproduced every count. The values measure these particular revisions and start distributions.

Run `python compare.py "$SRC" paired.csv` here against the pinned checkout with Python 3.12, Gymnasium 1.2.3 and NumPy 2.4.1. Each episode creates a new program namespace and calls the original judge. Timing and host sandbox checks fall outside this comparison.
