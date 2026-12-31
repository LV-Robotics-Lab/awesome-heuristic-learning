# λ-Star command checker

[Inspect input 570](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#lambda-star) · [Compare Mid](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lambdaPolicy=mid&lambdaStep=570#lambda-star) · [首次不同的指令](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&lambdaStep=206&lambdaPolicy=mid#lambda-star) · [Results](results.json)

Weiyu Ma, Xuanzhi Yang and Jian Zhao released two [policy versions](https://github.com/sc2musa/lambda-star/tree/76862b5c3aee432f8220db3477e8d442ecae2011/policies) used here. Each one produces ordered command lists from the same 1,460 numerical observations of training seed 700900009. The policy keeps its own internal state across the sequence. The next input always comes from the public record. No game engine runs.

## What to inspect

* **570** gives both policies the same acting object. Final requests a move to a coordinate. Mid requests an ability targeting a tag. Select a command row for the full-precision values. The solid mint arrow shows the new request. The dashed amber arrow shows the recorded request when it differs.
* **206** is the first input where Mid disagrees with the recorded Final list. Mid requests construction. The saved list is empty.
* **1,079** produces 21 commands from Final. Select one to inspect the acting point and its destination. A target tag must resolve to an object in the current input to have a plotted position.

The scatterplot shows only observed objects at their recorded coordinates, with an optional close view of a command. Select a dot for its tag, type, position and health. A cross shows the calculated meeting point during planning. An arrow describes a requested direction. It provides no evidence that the object moved or that the request succeeded.

Use **Check all** to reset the policy state and check the full sequence. Selecting one observation reuses only checkpoints computed earlier in the current browser session. To reach a later observation the worker runs all intervening inputs and shows the last actual return in each batch of up to 40. At the chosen observation, use **Step** and **Calls** to inspect 22 stops across seven functions. **Run to end** finishes the chosen observation.

## Results and limits

| Policy | Commands issued | Identical non-empty lists | Both lists empty | Identical steps |
| --- | ---: | ---: | ---: | ---: |
| Final | 1,208 | 427 | 1,033 | 1,460 / 1,460 |
| Mid | 1,630 | 144 | 791 | 935 / 1,460 |

The reference is always the saved Final list. A match requires all fields, list order and values to agree under the [official checker](https://github.com/sc2musa/lambda-star/blob/76862b5c3aee432f8220db3477e8d442ecae2011/run_policy_offline.py). An empty list matches another empty list. A command mismatch tells us nothing about how a different action would have affected the outcome.

The separate [result checker](https://github.com/sc2musa/lambda-star/blob/76862b5c3aee432f8220db3477e8d442ecae2011/check_results.py) agreed with all 53 checked aggregates and comparisons from the paper and README. These include the authors’ 59 wins in 60 held-out games and 136 wins in 159 games on previously unused maps. This checks the published result files without playing any matches.

## How the trace works

The [adapter](../../docs/lab/lambda-star/inspect_policy.py) loads the original policy files and [interpreter](https://github.com/sc2musa/lambda-star/blob/76862b5c3aee432f8220db3477e8d442ecae2011/prompts/tools/code_policy.py). It uses Python monitoring callbacks on the seven leaf functions. The trace reports the interpreter stack and direct policy helpers actually called between selected statements. It groups repeated calls and omits helper internals. At a suspension, the adapter inspects local variables before the next statement or at the actual return. The next step re-enters this observation from the preceding completed state. Partial evaluations cannot feed future steps. A verdict appears only after the unmodified interpreter returns and validates the entire list.

[Native Python](native.py) checks the authors’ scripts and independently computes a cumulative SHA-256 digest at each observation. Each ordered list uses compact, key-sorted JSON and a trailing newline. [The Chrome check](check.mjs) traverses both complete sequences with all stops enabled, checks every prefix against native Python, then verifies the full-check controls in the mounted page. Across the two versions, all 2,920 cumulative digests matched. The worker reached all 22 designated stops in every decision. The page received no comparison digests from the test. The official record is compared with the computed output after each decision.

## Reproduce

With Python 3.10+, Node, Playwright and Chrome installed, serve the docs directory from the repository root. In another terminal run the test.

~~~sh
python3 -m http.server 4306 --bind 127.0.0.1 --directory docs
~~~

~~~sh
node tools/lambda-star/check.mjs
~~~

Set SITE to another local server URL ending in a slash or PYTHON to the preferred Python executable. LAMBDA_CACHE may point at a local copy of the pinned upstream files for the native check. The browser fetches the original files at runtime. SHA-256 values in [the manifest](../../docs/lab/lambda-star/manifest.js) and [reference file list](reference.json) pin the source, numeric record and result files.

The [upstream project](https://github.com/sc2musa/lambda-star/tree/76862b5c3aee432f8220db3477e8d442ecae2011) releases its programs and result files under the [MIT license](../../docs/lab/lambda-star/LICENSE.txt). The checker uses no artwork, game maps, proprietary replay files, sound or game software.

两版程序各自保留策略状态，读取同一批固定观测。第 570 步可比较同一执行者的两种指令，第 206 步是 Mid 首次与记录不同的位置。「核对全部」从头计算 1,460 次决策。结果只表示与记录逐条相符的次数，含双方都没有指令的步骤。没有运行游戏引擎，指令不会影响后续输入，不能据此推断胜率。
