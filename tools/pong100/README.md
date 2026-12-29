# How the Pong rule changed

[Original programs](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-pong100) · [Author's evaluation](https://github.com/zpjbtdjm/pong-heuristic-learning/blob/c81573d573b183f02d9437dadf9b63d886655d2d/docs/REPORT.md) · [Original logs](https://github.com/zpjbtdjm/pong-heuristic-learning/tree/c81573d573b183f02d9437dadf9b63d886655d2d/eval_traces)

The archive contains 100 snapshots. Only 19 have distinct source bytes. Snapshots 081 through 100 are identical to the final policy. The first rule extrapolates a straight line. Later rules account for reflections, adjust the target, allow the paddle to coast and reduce the tolerance at close range.

The point margin is the author's mean over 30 fixed games to 11. These same seeds informed selection. The first snapshot scored −6.40 and the final one +5.43.

[Jiayi Weng’s controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-pong) reads game memory. The separate [EnvPool controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-pong-pixels) has its own observations and rules.

## Independent runs

[Per-game scores](scores.csv) cover 570 runs, one for each distinct source and seed combination, totaling 2,598,768 actions. The first rule won 1 of 30 games and the last won 30 of 30. The two mean scores and mean margin agree with all 100 rows of the [upstream summary](https://github.com/zpjbtdjm/pong-heuristic-learning/blob/c81573d573b183f02d9437dadf9b63d886655d2d/results/policy_archive_eval.csv) at its reporting precision. For the last rule, every generated game log matched the author’s corresponding log byte for byte. The test set was used during development.

[evaluate.py](evaluate.py) runs the original Python evaluator in a fresh temporary directory for each distinct source. It requests RAM observations without rendering, stops at 11 points and checks seeds 0 through 29. The game and any required assets must already be available to ALE. The site contains only research data and references for Pong.

```sh
python3.12 -m pip install gymnasium==1.3.0 ale-py==0.12.0 numpy==2.4.6
python3.12 tools/pong100/evaluate.py ../pong-heuristic-learning /tmp/rounds.csv
diff tools/pong100/scores.csv /tmp/rounds.csv
```

## Action verification

```sh
git clone https://github.com/zpjbtdjm/pong-heuristic-learning ../pong-heuristic-learning
git -C ../pong-heuristic-learning checkout c81573d573b183f02d9437dadf9b63d886655d2d
python3 tools/pong100/prepare.py ../pong-heuristic-learning --local-originals
node tools/pong100/check.mjs
```

The preparation script checks the pinned files, deduplicates snapshots, verifies each function's syntax against a small whitelist, and calls the original Python policies. The offline option keeps a private source copy. The public source view verifies the selected version against its SHA-256 digest. Repeated versions use the earliest identical copy and link to the selected archive number.

The [JavaScript policy](../../docs/lab/pong100/policy.js) accepts six state values plus ball visibility. The seventh byte of each observation row is the logged action and is withheld from the policy. On 171,386 observations the 19 action streams match their [Python digests](reference.json), covering 3,256,334 decisions. The final stream also agrees with every logged action. The first and final rules differ on 88,100 steps. Version 078 differs on only seven.
