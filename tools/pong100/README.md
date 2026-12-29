# How the Pong rule changed

[Compare the first rule with the final one](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?game=0&round=1&frame=58#pong100) · [Author's evaluation](https://github.com/zpjbtdjm/pong-heuristic-learning/blob/c81573d573b183f02d9437dadf9b63d886655d2d/docs/REPORT.md) · [Original logs](https://github.com/zpjbtdjm/pong-heuristic-learning/tree/c81573d573b183f02d9437dadf9b63d886655d2d/eval_traces)

The archive contains 100 snapshots. Only 19 have distinct source bytes. Snapshots 081 through 100 are identical to the final policy. The first rule extrapolates a straight line. Later rules account for reflections, adjust the target, allow the paddle to coast and reduce the tolerance at close range.

Drag along the score chart to select a snapshot. The chevrons move between distinct versions. The point margin is the author's mean over 30 fixed games to 11. These same seeds informed selection. The first snapshot scored −6.40 and the final one +5.43.

The lower plot follows recorded ball and paddle heights. A positive vertical displacement points down. The active and final programs each receive the current observation. **Next difference** advances to the next disagreement across the 30 logs. Faded curves show subsequent observations in the original match. An alternative action leaves that recorded future untouched. A live emulator match would be a different experiment.

The chart uses the archive's memory-derived coordinates. The separate [EnvPool controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pong) has its own observations and rules.

## Verification

```sh
git clone https://github.com/zpjbtdjm/pong-heuristic-learning ../pong-heuristic-learning
git -C ../pong-heuristic-learning checkout c81573d573b183f02d9437dadf9b63d886655d2d
python3 tools/pong100/prepare.py ../pong-heuristic-learning --local-originals
node tools/pong100/check.mjs
```

The preparation script checks the pinned files, deduplicates snapshots, verifies each function's syntax against a small whitelist, and calls the original Python policies. The offline option keeps a private source copy. The public source view verifies the selected version against its SHA-256 digest. Repeated versions use the earliest identical copy and link to the selected archive number.

The [JavaScript policy](../../docs/lab/pong100/policy.js) accepts six state values plus ball visibility. The seventh byte of each observation row is the logged action and is withheld from the policy. On 171,386 observations the 19 action streams match their [Python digests](reference.json), covering 3,256,334 decisions. The final stream also agrees with every logged action. The first and final rules differ on 88,100 steps. Version 078 differs on only seven.
