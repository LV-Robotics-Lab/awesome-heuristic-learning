# English to Chinese with SaladDay’s Heuristic NLP

[Translate a sentence](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#nlp-rules) · [切换语序](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&side=1#nlp-rules) · [Comparison](results.json)

Switch A and B to see which noun did the stealing. Follow the lines between English and Chinese phrase slots. Select a rule to inspect its grammar entry. **Test 21 pairs** compares the original three revisions and opens a changed translation in the stepper.

The [JavaScript engine](https://github.com/SaladDay/heuristic-nlp/blob/ce4ed4a58464660b6f69a0a493d23137207ed401/src/engine.js) is 7,836 bytes. The release also requires a 44,752-byte lexicon and 42,794-byte grammar. All three revisions have the same engine, lexicon and public tests. The control and minute rule use the exact grammar files from their own commits.

| Grammar | Complete pairs | Sentences | Consistent substitutions |
| --- | ---: | ---: | ---: |
| [Control](https://github.com/SaladDay/heuristic-nlp/tree/7c99acac7ca13835b976bbdf03f069a537f4d54f) | 14/21 | 34/42 | 9/9 |
| [Minute rule](https://github.com/SaladDay/heuristic-nlp/tree/168f4f8edfd5b52c81f7b3ee2637bfbe9f8e221a) | 15/21 | 35/42 | 8/9 |
| [Release](https://github.com/SaladDay/heuristic-nlp/tree/ce4ed4a58464660b6f69a0a493d23137207ed401) | 16/21 | 36/42 | 8/9 |

A pair scores when both translations satisfy the [public patterns](https://github.com/SaladDay/heuristic-nlp/blob/ce4ed4a58464660b6f69a0a493d23137207ed401/bench/public.json). At seed zero the public [substitution check](https://github.com/SaladDay/heuristic-nlp/blob/ce4ed4a58464660b6f69a0a493d23137207ed401/bench/gate.py#L261-L304) generates nine probes. Changing seconds to minutes breaks the time phrase in one of them. Scoring the public inputs alone cannot establish a passing verdict in the [author’s full evaluation](https://github.com/SaladDay/heuristic-nlp/blob/ce4ed4a58464660b6f69a0a493d23137207ed401/BENCHMARK.md). Its two reserved tests and 9,003-sentence corpus are unavailable.

## What each step shows

The worker verifies the [source digests](../../docs/lab/nlp-rules/manifest.js) and adds suspension points in memory. The live trace uses original source line numbers. It groups dictionary expansion and repeated matches into stops, including the first retained nontrivial phrase for each span and its first reordering. Calls count entries per path between stops. Selecting a previous visit restores its diagram. The final diagram highlights the strongest local reordering in the last clause. The output covers every clause. User input stays on the device and stops at 240 characters.

## Reproduce the checks

Serve the repository’s docs directory on localhost with Node, Python 3, Playwright and Chrome available. In another terminal run the check from the repository root. Set SITE to a different local server URL ending in a slash if needed.

~~~sh
python3 -m http.server 4306 --bind 127.0.0.1 --directory docs
~~~

~~~sh
node tools/nlp-rules/check.mjs
~~~

The check compares each complete Chrome parse with the unmodified engine under Node. It uses 52 distinct public inputs including substitutions and ten additional strings covering punctuation, unknown tokens, multiple clauses and the 32-token split. All 186 results matched, including nested trees. A separate check applies the original Python scoring functions and compares counts with the browser. The interactive check also exercises pause, step, history, custom input and run to end.

## Source and use

SaladDay retains authorship of the translator, its tables, tests and scoring code. The demo fetches public files by pinned commit at runtime, checks their SHA-256 values and does not distribute copies. A missing or changed source stops the run. The same limits apply to the verification script.

三个版本都运行作者的 JavaScript 引擎。每次修改输入都会重新分词和解析。可在「原始代码」中查阅原版、语法和词典。公开题的结果只覆盖表中范围，无法替代作者未公开的完整验收。
