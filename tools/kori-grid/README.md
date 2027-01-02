# Finding a path with one free hand

[Compare V1 and V3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gridTask=blocked&gridSeed=1033976940&gridV=3&gridCue=plan#kori-grid) · [MiniGrid key and door](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gridTask=box&gridSeed=413106491&gridCue=unlock#kori-grid) · [Check the instruction queue](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?gridTask=boss&gridSeed=1033976940&gridView=map#kori-grid)

The first room needs a small detour. Move the ball, find a place to leave it, pick up the key, open the lock, then free the hand again to collect the box. In the BabyAI task with a blocked door the three versions solved 0, 99 and 100 of the same 100 starts. The complete results in [verified.json](verified.json) cover three MiniGrid tasks and six BabyAI tasks in the author's test tables. This comparison does not establish performance on new room distributions.

## What runs

[Explorer](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/minigrid/explore.py) updates a map relative to the starting square. [Reader](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/babyai/baby.py) parses instructions into a sequence of clauses. Both receive the unchanged default observation, including the English mission, heading and an array of 7 × 7 object, colour and state codes. The Chinese mission text is a display translation.

The worker runs the original task generator, observation, dynamics, verifier, policies and evaluation loops in Python. The bundle contains the Python modules imported for these environments. Empty desktop display imports and a disabled async vector class allow single-environment execution without SDL or multiprocessing. The viewer renders the actual room and observed tiles with its own artwork. Room shows the whole scene to the reader, Input shows the current observation in egocentric coordinates, and Memory changes on the policy's observation calls. The policy has no access to the room drawing, the spectator's grid or recorded outcomes.

Each trace stop is inserted after a checked statement in the source. The viewer groups visible-set writes per observation. Function wrappers count policy calls, including local score and placement functions. The simulator's reset and step each count as one interface call. Smooth motion interpolates between successive returned poses for display only. Disable motion in the browser or step through the trace to see each pose directly.

## Reproduce

Use CPython 3.12, a checkout of [the upstream release](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72), Node with Playwright and Chrome. Run a static server over `docs` at port 4325. Execute from the repository root and set `KORI` to the upstream checkout. Use a fresh browser output path to repeat the complete check.

```sh
python -m pip install gymnasium==1.4.0 minigrid==3.3.0 numpy==2.6.0 typing-extensions==4.16.0
python tools/kori-grid/bundle.py "$KORI"
python tools/kori-grid/native.py "$KORI" /tmp/grid-native.jsonl
node tools/kori-grid/browser.cjs http://127.0.0.1:4325/ /tmp/grid-native.jsonl /tmp/grid-chrome.jsonl
python tools/kori-grid/report.py /tmp/grid-native.jsonl /tmp/grid-chrome.jsonl
```

The unmodified play functions run under native Python. A monitor records their full actions and hashes the English mission, initial direction, local view, full board and subsequent actions, directions, local views and boards in order. The browser receives only the task, seed and version. All 158,533 actions and all 2,400 episode digests matched. All win flags, move counts and rounded rewards agree with [MiniGrid](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/supplement/minigrid.csv) and [BabyAI](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/supplement/babyai.csv). Each group digest covers its ordered rows of seed, win, move count, reward and episode digest.

The policy and evaluation files are MIT licensed by Heuristic Learning Experiments contributors. The [source directory](../../docs/lab/kori-grid/source/) contains those notices and the licences for MiniGrid, Gymnasium and typing-extensions. The browser distribution omits unneeded modules and includes the library notices in the bundle.
