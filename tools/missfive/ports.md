# Can the robot still find the earbuds?

[Dark ports · V2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=earbuds&revision=next&cue=black#make-it-miss) · [White ports · V2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=earbuds&revision=next&cue=white#make-it-miss) · [White ports · V3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=earbuds&revision=frontier&cue=white#make-it-miss) · [Measurements](ports.csv)

Keep one start. Change the two speaker disks to the color of the plastic around them. Their geometry, mass and contacts stay the same. The dark wells in the case stay dark. Open **Result** after each trial to compare the number of images and moves.

[Misakago’s V2](https://github.com/Misakago/make-it-miss/blob/3847407f3a8199e8aa05716479c5d1f77369afb2/five/next/policy.py#L40-L51) locates an earbud by its outline and uses the nearest dark contour to estimate the speaker center. It expects to see the stem in a narrow band near that point. Without a dark port, a distant contour can take its place. The band contains no white pixels, its mean is undefined, and the host rejects the first requested pose. In the live trace, follow `b`, `d` and `a` through the call to `go`.

[V3](https://github.com/Misakago/make-it-miss/blob/3847407f3a8199e8aa05716479c5d1f77369afb2/five/frontier/policy.py#L40-L51) fills the outer contour. It orients this shape with the wide end up and reads the side the stem leans toward to choose a well. The two enlargements show actual pixels from the first RGB observation. The viewer uses simulator coordinates to aim the magnifier. The policy sees only the complete RGB image. Turning the spectator camera has no effect on the measurements.

## Matched starts

Each row uses all 128 seeds of the [paired experiment](https://github.com/Misakago/make-it-miss/tree/3847407f3a8199e8aa05716479c5d1f77369afb2/five/analysis/cue). Pairs 1–64 use standard starts, 65–128 use shifted starts. V3 revisits the same examples. The authors used archived first frames for that revisit. Both of our engines render every observation afresh. The native evaluator accepts a valid grab, seating and lid closure only when all contact and stability checks also pass.

| Python program | Port color | Author | Native MuJoCo | Chrome |
|---|---|---:|---:|---:|
| V2 · 4,405 B | Dark | 128 | 128 | 128 |
| V2 · 4,405 B | Shell | 0 | 0 | 0 |
| V3 · 4,740 B | Dark | 128 | 128 | 128 |
| V3 · 4,740 B | Shell | 128 | 128 | 128 |

- The color change affected 114–126 of 798,720 first-frame pixels under native OpenGL and 126–134 under WebGL. Each changed pixel in Chrome was within nine pixels of a disk center.
- V2 made zero accepted moves on every shell-colored start. V3 sent the same commands for both colors on all 128 pairs in Chrome. Native commands differed on [pair 122](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=earbuds&revision=frontier&shift=1&layout=165354346514627&cue=white#make-it-miss) by up to 0.046 mm in X.
- We also tested both versions in the five tasks on standard and shifted starts, using each version's first official seed per condition and seed 1. Four additional runs used both versions on the archived V1 letter and V2 pen misses. All 64 passed on each engine. The V2 pen case passed in both fresh runs even though it failed the author's stability test.
- Across these 576 trials the verdicts matched on 576, the image and move counts on 574. [One standard start with two pushes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shoves&layout=8735362107421987&revision=frontier#make-it-miss) took 56 moves and eight camera requests on native MuJoCo, 55 moves and seven requests in Chrome, for both versions. Cross-engine command hashes matched only on the 128 rejected starts. Colors, contour estimates and physical contacts can vary between renderers.

## Other evidence

The [V2](https://github.com/Misakago/make-it-miss/tree/3847407f3a8199e8aa05716479c5d1f77369afb2/five/next) and [V3](https://github.com/Misakago/make-it-miss/tree/3847407f3a8199e8aa05716479c5d1f77369afb2/five/frontier) primary archives contain 49,999 and 50,000 passes on **different** sets of 50,000 starts. The programs were frozen before each draw. The two counts alone cannot isolate the effect of the rewrite. In the separate camera calibration stress logs V2 passed 272/320 and V3 passed 313/320. Both passed only 64/320 with the first picture held fixed. We verified the records and their checksums. The independent simulations above cover a smaller set.

## Run it

Use a clean checkout of [make-it-miss](https://github.com/Misakago/make-it-miss/tree/3847407f3a8199e8aa05716479c5d1f77369afb2) at `3847407f3a8199e8aa05716479c5d1f77369afb2` as `$UPSTREAM`. Use Python 3.12 with `five/requirements.txt` and an OpenGL context. Start `node tools/preview.mjs 4292` in this repository and make Playwright and Chrome available to Node. Keep the output directory outside the website.

```sh
OUT=$(mktemp -d)
python -IB tools/missfive/port.py "$UPSTREAM" --cases "$OUT/cases.json" --output "$OUT/native.jsonl"
HP_BROWSER=chrome node tools/missfive/disks.mjs http://127.0.0.1:4292/ "$OUT/cases.json" "$OUT/browser.jsonl"
python -IB tools/missfive/report_ports.py "$OUT/cases.json" "$OUT/native.jsonl" "$OUT/browser.jsonl" "$OUT/ports.csv"
HP_BROWSER=chrome SITE=http://127.0.0.1:4292/ node tools/missfive/ui.mjs
```

[Source hashes](revisions.json) cover both policy files, the host, judges and logs. The native script calls the author's `Experiment.run` and restricted `Worker` in process. The browser executes the unmodified policy expressions under Pyodide with stops at actual statements and calls. The harness checks camera calls and physics steps, and records motion targets as one unsigned arm byte and seven little-endian doubles per command. For V1 and the earlier prototypes, see the [first experiment](README.md).

## 中文

固定同一开局，把耳机上的两个黑色声孔换成外壳颜色。第二版需要靠声孔定位耳柄，找错位置后像素带为空，角度无效，第一条指令就被拒绝。第三版先填满耳机轮廓，再根据宽端和耳柄朝向决定放进哪个槽。右上两张局部图截自策略看到的首帧，放大区域的定位信息只给观众看。

前 64 对为常规开局，后 64 对为偏移开局。两版、两种颜色共 512 次仿真，另有五项任务的 64 次检查。Chrome 和原生仿真的 576 个成败判定全部一致，574 个开局的拍照和动作次数一致。不同渲染器下的夹取位置存在差异。作者的两组五万次主测使用不同开局，不能用总分之差来衡量改写的效果。
