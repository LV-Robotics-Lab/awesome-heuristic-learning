# PenLogic

[Run the puzzle](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#penlogic) · [Change two names](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?penChange=1#penlogic) · [Use the follow-up parser](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?penChange=1&penVersion=transfer#penlogic) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#penlogic)

[Trevor’s experiment](https://github.com/tcmartin/penlogic/blob/e2538389df1c82cf58e9859e88e5a4e9eb5ab749/BLOG.md) uses a coding agent to revise a Python solver after inspecting development mistakes. The agent had already seen an earlier router, grader and aggregate scores. The resulting program chooses a routine from the wording of an English question, then applies that routine without model inference.

## What to try

* **Swap toys.** Follow the objects as the ownership table changes. Click a name to ask about that person. Select Zora and Niko and the frozen solver never enters its swap routine. The names are part of the dispatch test. Keep the changed names and choose Follow-up to run the author's separate parser.
* **Order badges.** Reverse one clue and watch which permutations satisfy both constraints.
* **Trace a route.** Change the last movement by one step. The cursor turns and moves with the program's complex-valued heading and position.
* **Close brackets.** Change the first symbol. Read the stack from right to left to see which closing characters remain.
* **Order adjectives.** Compare the 101 manual word labels with the expanded vocabulary. The word “teal” supplies a color tag only in the latter. When both phrases tie, the strict solver abstains.

The first puzzle comes from [puzzle.txt](https://github.com/tcmartin/penlogic/blob/e2538389df1c82cf58e9859e88e5a4e9eb5ab749/puzzle.txt). The name and subject controls edit this puzzle. The other four examples were written for this page. None contributes to the reported score. **Input** displays the exact English text passed to the function.

## Results and limits

| Comparison | Correct | Accuracy |
| --- | ---: | ---: |
| Frozen Python solver | 698 / 1,080 | 64.6% |
| Manual labels only | 692 / 1,080 | 64.1% |
| Saved Qwen3.5-0.8B direct answers | 408 / 1,080 | 37.8% |

On [the author's custom split](https://github.com/tcmartin/penlogic/blob/e2538389df1c82cf58e9859e88e5a4e9eb5ab749/replay.py), the script deduplicates inputs within each of the 27 [BIG-Bench Hard files](https://github.com/suzgunmirac/BIG-Bench-Hard/tree/9ee07bd481feebf959a6b59d61ea57bdcf30964d/bbh). It shuffles with a task-specific seed, leaves ten examples for development, and selects the next forty for evaluation. The question formats were familiar, and the earlier project used this split. These results apply to that comparison only.

The frozen program gave 731 answers, including 33 wrong answers. All 349 abstentions count as misses. Against the saved model grades, PenLogic won 464, lost 174 and tied 442. The **72.7%** figure is 464 / 638 among questions where exactly one method was right. The stored Qwen comparison used direct generation with thinking off and a 96-token limit. It hit that limit 280 times, including 170 misses. Neither the weights nor inference are needed to use those grades. The site does not regrade the absent raw completions.

| Swap input | Frozen | Separate follow-up |
| --- | ---: | ---: |
| Original | 120 / 120 | 120 / 120 |
| Renamed | 0 / 120 | 120 / 120 |
| Synthetic | 0 / 1,000 | 1,000 / 1,000 |

The [follow-up parser](https://github.com/tcmartin/penlogic/blob/e2538389df1c82cf58e9859e88e5a4e9eb5ab749/transfer.py) handles swaps only. The extra 1,000 cases come from a single seeded template and remain outside the main score. The [author's log](https://github.com/tcmartin/penlogic/blob/e2538389df1c82cf58e9859e88e5a4e9eb5ab749/final.log) also contains guessing variants. This check uses the strict columns.

## Execution and checks

Choose **All scores** to see the native reference and the 27 per-file counts. **Run 1,080** retrieves the pinned data and runs the author's scripts in a separate browser worker. It checks each selected input and target digest, compares all counts, and verifies SHA-256 over each ordered sequence of 1,080 Python answers. Only aggregates and digests appear in [results.json](results.json). Each sequence hashes one compact JSON array per line containing the file stem, ordinal and exact returned string. The encoding is UTF-8 with a final newline.

The [line observer](../../docs/lab/penlogic/observe.py) records actual frame entries, selected statements and return values. The browser snapshots assignments after execution and only exposes an answer on return. With WebAssembly JSPI, the browser suspends the CPython frame until the next step. Other engines recompute the deterministic prefix up to the requested stop. Jumping ahead requests all remaining steps. Seeking backward revisits previously computed steps.

Native CPython 3.13.18 and Chrome's Pyodide CPython 3.14.2 matched on all 22 example configurations, including 277 observed steps. [Trace digests](traces.json) cover line numbers, call paths, local values, decisions and exact return values. Python 3.13 is recommended for the native trace check because line events can vary across interpreter versions.

No upstream license file appears at the [pinned PenLogic revision](https://github.com/tcmartin/penlogic/tree/e2538389df1c82cf58e9859e88e5a4e9eb5ab749). This directory contains the site's instrumentation, checks and aggregate results. The viewer loads upstream Python, the vocabulary, puzzle and evaluation files by their [pinned digests](../../docs/lab/penlogic/pins.json) at runtime. A connection to the original sources is required unless an authorized local copy is supplied. No question or input is sent to a model.

From the repository root, use Python with local source checkouts or request the pinned files in a temporary directory.

```sh
python3.13 -I -B tools/penlogic/reproduce.py --source /path/to/penlogic --bbh /path/to/BIG-Bench-Hard/bbh
python3.13 -I -B tools/penlogic/reproduce.py --fetch
```

With Chrome and Playwright installed, serve the docs directory and run the browser check in a second terminal. Add `--examples-only` to skip the benchmark fetch.

```sh
python3 -m http.server --directory docs --bind 127.0.0.1 4306
node tools/penlogic/browser.mjs http://127.0.0.1:4306/
```

## 中文核对说明

在“交换玩具”里选择 Zora 和 Niko，冻结版因开头的人名变化而放弃作答。保持同一输入，改用作者的后续解析器，程序就能从句子里读出名字并继续交换。点击人名可以改变提问对象。图中五类短例用于观察执行过程，不计入评测。

“完整成绩”展示 27 个文件的统计，点“重算 1,080 题”会读取固定版本的公开文件，在浏览器中核对题目和标准答案，再运行作者的原始脚本。冻结版答对 698 题，手工词表版答对 692 题，增加的 6 题均来自形容词排序。Qwen 一列为作者保存的判分。两方只有一方答对的 638 题中，PenLogic 赢了 464 题，因此这里的 72.7% 是条件胜率，整体准确率为 64.6%。
