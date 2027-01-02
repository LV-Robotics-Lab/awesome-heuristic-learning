# When a correct pair has to come apart

[Build tower 22](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?towerCase=22&towerMethod=order#kori-blocks) · [Try the baseline on 59](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?towerCase=59&towerMethod=anchored#kori-blocks) · [Study](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/blocks/USAGE.md) · [Verified results](verified.json)

A block can rest on the right neighbor while the whole stack stands on the wrong foundation. In IPC instance 22 the goal tower must start with C, G, E, F and I, followed by K and H. H is already on K. But K is on A and must eventually go on I. To reach K, the planner first has to lift H away.

Select **Lock pairs** and **See stop**. This policy preserves H on K and stops after four moves. **Clear blockers** temporarily puts H on the table. **Build** follows the chosen plan one pickup and one placement at a time. The goal strip reads from the bottom of the tower to the top. Green labels mark blocks already in their final positions. Hover or tap a block to inspect its support.

## What changed in the planner?

Both A* searches use the same successor rules and a limit of 2,500 expansions per problem. The original estimate counts blocks outside the stable base of the goal tower. It misses an extra trip for any block that stands above another block needed sooner. The revised rule follows the support chain and counts these forced detours. The authors [describe this failure and correction](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/EXPERIMENTS.md#what-search-can-see-in-advance). The release contains the six procedures and their scores. It does not document each development conversation or iteration.

In instance 59 the baseline reaches its cap without a plan. Switching to **A* + blockers** yields a shortest plan in 44 expansions. **Clear blockers** reaches the same length by directly freeing the next block or its intended support.

| Method | Solved | Shortest | Work over 88 problems |
| --- | ---: | ---: | ---: |
| A* + blockers | 88 | 88 | 3,893 expansions |
| A* baseline | 73 | 73 | 59,358 expansions |
| Clear blockers | 88 | 88 | 3,893 moves |
| Lock pairs | 41 | 41 | 2,175 moves |
| GN1 | 88 | 37 | 4,026 moves |
| GN4 | 88 | 43 | 16,109 moves |

One move combines a pickup with a placement. Expanding a search state may generate multiple candidate moves. GN4 counts the work of all four attempts and returns the shortest of them. Each reported shortest plan reaches the support-chain lower bound. The unrestricted small-state test checks that bound exhaustively for two to six blocks. The 88 held-out tasks each require one complete tower with unrestricted table space.

## What the browser executes

A dedicated worker runs the original [tower.py](../../docs/lab/kori-blocks/tower.py.txt) through the gallery's local Python WebAssembly runtime. Each instance change recomputes all six plans. The comparison buttons show those results. Selecting one displays its recorded operations. **Rerun** computes the six plans again. The original [scores](../../docs/lab/kori-blocks/scores.csv) are used only for checking results.

[observe.py](../../docs/lab/kori-blocks/observe.py) inserts observation calls into an in-memory copy of the benchmark. It records actual Python call frames, source lines, operands and support arrays. A* shows the first few expansions in detail and samples every hundredth expansion on longer runs. GN4 shows the first greedy trial and all four trial lengths. The left panel displays the candidate state during planning. A search can jump between alternative states. The selected solution then starts from the initial stacks.

Three original lines drive each move. Line 91 emits a pickup or unstack. Line 92 emits a placement on the table or another block. Line 93 commits the new support. The gallery follows all three events. The gripper interpolates between the discrete actions for viewing. IPC specifies legal moves and stack relations, without a physical trajectory or collision model.

## Verification

The [native check](native.py) runs the unmodified Python script on the original typed IPC 2000 files. It compares all scores except CPU time and independently applies the successful plans to the initial relations. [compare.mjs](compare.mjs) runs a browser worker over the same 88 instances and compares every resulting primitive action with that oracle.

- All 528 outcomes, work counts, move counts and lower bounds matched the original records.
- The 466 successful plans matched the native action order, names and operands across 40,864 primitive actions. Each pickup required a clear block. Each placement required the selected block in hand and a clear destination or the table. Every completed plan ended in the required single tower.
- The comparison examined 83,880 recorded states. [verified.json](verified.json) contains per-run scores and trace lengths, method totals, a digest of the full action sequences and the input hashes.
- [ui.cjs](ui.cjs) checks English and Chinese, six methods, nested visits, both failure modes, the source view, manual steps, playback and 320, 375 and 1,390 pixel layouts.

## Reproduce

Use Python 3.12, Node.js, Playwright and Chrome. Serve the gallery from the repository root in one terminal.

```sh
node tools/preview.mjs 4325
```

Run the following from the same root in another terminal. Only the selected instances are extracted from the benchmark archive. The browser data file stores the ordered object names and two sets of support facts. Table, clear and empty-hand facts follow from these relations. The native check confirms the equivalence before packaging them.

```sh
work=$(mktemp -d)
revision=cf19edf7c53d1540ddbb396c642595e0926ee552
curl -fLsS "https://codeload.github.com/potassco/pddl-instances/tar.gz/$revision" -o "$work/pddl.tar.gz"
python3 -B tools/kori-blocks/native.py "$work"
export HP_BROWSER=chrome
node tools/kori-blocks/compare.mjs "$work" http://127.0.0.1:4325/
node tools/kori-blocks/ui.cjs http://127.0.0.1:4325/ "$work"
```

The [original program and scores](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/extensions/blocks) are distributed with their [MIT license](../../docs/lab/kori-blocks/LICENSE.txt). The task facts come from the [IPP typed Blocks domain, IPC 2000](https://github.com/potassco/pddl-instances/tree/cf19edf7c53d1540ddbb396c642595e0926ee552/ipc-2000/domains/blocks-strips-typed).
