# PromptPO paired resets

[Run the two policies](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=reach&round=5&seed=0#promptpo) · [Compare browser and native results](BROWSER.md)

We ran the [released Python policies](https://github.com/Stephanehk/PromptPO/tree/d025b783dd6d20cd31f84d42ce19b65388e855a6/representitive_policies) from rounds 1 and 5, variant 1, ng10. For each task, both programs start from each of 64 fresh Gymnasium resets. We instantiate a new policy, use the project's observation and reward classes and keep the environment's own stopping rule and time limit. The [paper](https://arxiv.org/abs/2605.30719) studies a larger optimization process. These [768 local evaluations](paired.csv) compare released snapshots only.

| Gymnasium v5 | Round 1 return | Round 5 return | Higher in round 5 |
| --- | ---: | ---: | ---: |
| Hopper | 997.558 | 997.605 | 64/64 |
| Ant | 735.038 | 635.887 | 25/64 |
| HalfCheetah | 84.479 | −197.188 | 0/64 |
| Swimmer | 302.890 | 314.087 | 59/64 |
| InvertedDoublePendulum | 53.447 | 88.734 | 61/64 |
| Reacher | −4.969 | −3.881 | 63/64 |

Install Gymnasium 1.2.3, MuJoCo 3.6.0 and NumPy 2.2.6 on Python 3.12. From this directory, set `SRC` to a checkout of the pinned project and run

```sh
python bench.py "$SRC" 64 > trial.csv
python report.py trial.csv
```

The script checks [input hashes](sources.json) and pairs by reset observations. Each CSV row contains both returns, their largest single-step disagreement and the digest of the action sequence. Running the test twice produced identical CSV files on the same host.
