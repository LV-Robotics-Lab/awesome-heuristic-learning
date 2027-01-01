# Same pen release, two policies · 同一开局的两种转笔程序

[bingj1e’s PR #22](https://github.com/Trinkle23897/beating-neural-nets/pull/22) adds a [1,000-byte policy](https://github.com/Trinkle23897/beating-neural-nets/blob/534a76f5f96d96003623579c8688f964e093af1e/unitree/1000b.py) alongside [Jiayi Weng’s 365-byte program](https://github.com/Trinkle23897/beating-neural-nets/blob/534a76f5f96d96003623579c8688f964e093af1e/unitree/365b.py). Both read six noisy numbers once at release. The original chooses the starting pose from height and heading. The new policy uses lateral position as well. A short reach fades during the opening. Both then repeat eight poses on a 48-tick cycle. A predictor helped search for parameters and is absent at execution.

在转笔页选择「伸指接笔」，切换 365 B 和 1,000 B 会保留笔径、开局和松笔时的带噪读数。原版用高度与方向决定起拍。新版同时考虑落点，接笔前逐渐收回伸指补偿，再循环八个手势。作者搜索参数时借助了预测器。实际运行只执行短程序，每局观测一次。

The [merged release](https://github.com/Trinkle23897/beating-neural-nets/tree/534a76f5f96d96003623579c8688f964e093af1e/unitree) and [bingj1e’s submission](https://github.com/bingj1e/beating-neural-nets-fork/tree/471f12247e3c43930d56d27bc1a8316595e73304/unitree) share the same two programs, paired results, evaluator and scene. [Source checks](../../coverage.py) verify the four files and the Git LFS object ID against the original measurement record.

## Examples · 配对实例

| Diameter | Release where 1,000 B succeeds and 365 B drops | Reverse outcome | Both pass | Both drop |
| --- | --- | --- | --- | --- |
| 16 mm | [?grip=reach&seed=88000000#pen](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=reach&seed=88000000#pen) | [88000021](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=reach&seed=88000021#pen) | 88000001 | 88000113 |
| 17.6 mm | [?grip=reach-wide&seed=88100001#pen](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=reach-wide&seed=88100001#pen) | [88100009](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=reach-wide&seed=88100009#pen) | 88100000 | 88100002 |

Add `-base` to the grip value to start with 365 B. First touch recalculates from release to the first pen contact, or the floor if it arrives first. For 88000000 the new program first contacts at 0.225 s with a peak joint correction of 0.00386 rad. Stepping to the next write at 0.240 s shows zero. This timing is a prediction based on the initial reading. Contact does not trigger the change.

点「首次接触」会从同一起点重新算到接触笔或落地。以 88000000 为例，新版首次接触时最大补偿仍有 0.00386 弧度，下一拍才归零。接触发生的时间由物理仿真决定，补偿何时结束则在松笔时已算好。原版同局 0.725 秒落地，新版有效转动 30.74 圈。88000021 是相反例子，新版 0.960 秒落地。

## Published evaluation · 作者逐局数据

Counts come from all 2,560 rows of the [paired CSV](https://github.com/Trinkle23897/beating-neural-nets/blob/534a76f5f96d96003623579c8688f964e093af1e/unitree/1000b.csv). The [author’s notes](https://github.com/Trinkle23897/beating-neural-nets/blob/534a76f5f96d96003623579c8688f964e093af1e/unitree/README.md) describe the selection protocol.

| Diameter | Release seeds | 365 B | 1,000 B | Only 365 B passed | Only 1,000 B passed | Scope |
| --- | --- | --- | --- | --- | --- | --- |
| 16 mm | 88000000–88001023 | 899/1,024 | 963/1,024 | 35 | 99 | Tuning diameter |
| 17.6 mm | 88100000–88100511 | 434/512 | 489/512 | 15 | 70 | Candidate selection |
| 14.4 mm | 88200000–88200511 | 377/512 | 372/512 | 92 | 87 | Unseen diameter |
| 19.2 mm | 88300000–88300511 | 290/512 | 427/512 | 40 | 177 | Unseen diameter |

The separately published 923/1,024 at 17.6 mm used `365b-thick.py` and different drops. The paired table above always uses `365b.py`. The original scene archive supplies two exact models. Only those two run here. The last two rows come from the author’s MuJoCo 3.15.0 WASM tests.

以上为作者 2,560 组配对记录。16 毫米用于调优，17.6 毫米参与候选筛选。常见的 923/1,024 来自粗笔调整版和另一批开局。这里沿用 CSV 的原始 365 B 程序作同开局比较。14.4 和 19.2 毫米在调优和筛选时均未使用。公开的场景包只提供前两种模型，后两种仅列作者成绩。

## What the page runs · 运行与核对

The gallery worker fetches the chosen Python file at commit `534a76f5f96d96003623579c8688f964e093af1e`, checks SHA-256 and byte count, then runs its unmodified `play` in Pyodide. The pages do not package either upstream program in this extension. Network or integrity failures stop the run. [Unitree’s scene notice](../../../docs/lab/pen/LICENSE.txt) covers the shared Dex5-S assets.

- `drops.bin` stores just seven initial pose values and six noisy observation values per seed from [the upstream evaluator](https://github.com/Trinkle23897/beating-neural-nets/blob/534a76f5f96d96003623579c8688f964e093af1e/unitree/eval.py). No commands, trajectories, verdicts or candidate predictions are saved in this input.
- CPython monitoring captures real function arguments, generator terms and return-frame locals during one call. The trace groups these by expression. L numbers refer to the original Python lines. The remaining operations show the browser evaluator. Explain decodes the two packed blocks at run time, including all 24 columns of the 15-feature readout and 22 joints × 8 poses.
- Each target drives four 5 ms MuJoCo steps with velocity-dependent joint friction. Turn credit stops just before the first floor hit. The simulation still integrates all 60 seconds. Passing requires contact, at least ten net effective turns, no drop and no warning.
- [Results](results.json) compare 3,072 calls across 1,536 paired releases. On Apple arm64 with Python 3.12.15, NumPy 2.2.6 and MuJoCo 3.15.0 versus Chrome 159 and Pyodide Python 3.14.2, 212,638 of 221,184 rows matched exactly across all 22 joints. The largest difference was 4.44 × 10⁻¹⁶ rad. The original 365 B outputs matched exactly throughout.
- Eight paired examples above also ran through the complete physics evaluator, for 192,000 solver steps and 48,000 writes. All 16 verdicts, floor or end times and turns to six decimals agree with the CSV. The greatest native versus Chrome difference was 8.99 × 10⁻¹⁰ turns. These examples were chosen for outcome diversity. They do not estimate a success rate. Other arithmetic backends may diverge in contact.

每个种子只保存初始位姿和一次带噪观测。网页按需获取原始程序并核对哈希与字节数，执行一次 Python 调用。逐行视图按表达式呈现实测中间量，L 对应原文件行号，后续由评测器每拍写入 22 个目标并推进四个物理步。全部 1,536 组配对开局都核过指令。另选八组开局的两版程序分别跑满一分钟，16 局的判定、触地或结束时刻，以及保留六位小数的圈数与作者数据相符。这些案例用于观察成败差异，不能推算总体成功率。不同浮点环境下接触轨迹可能发生分歧。

## Repeat the checks · 复核方法

Use the pinned upstream `unitree` directory, including the actual `scene.npz` from Git LFS. The Python script checks five hashes before loading anything from the upstream directory. Use the versions above, Chrome, Playwright for Node and a local server with `docs/` as its root. Replace the first two variables. The tests serve only the user’s local copies of both reviewed source files and block external requests.

```sh
UNITREE=/path/to/pinned/unitree
SITE=http://127.0.0.1:8000/
OUT=$(mktemp -d)
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
nice -n 12 python3 -I -B tools/pen/reach/reference.py "$UNITREE" "$OUT"
nice -n 12 node tools/pen/reach/commands.mjs "$SITE" "$UNITREE" "$OUT"
nice -n 12 node tools/pen/reach/browser.mjs "$SITE" "$UNITREE" "$OUT" "$OUT/results.json"
for mode in main classic bad
do
  nice -n 12 node tools/pen/reach/screen.mjs "$SITE" "$UNITREE" "$mode"
done
```

The temporary command array stays outside the site. `--prepare` on the first command also creates a fresh compressed release file in the output folder. The default compares the installed release file with native draws. The screen checks cover Chinese and English, desktop and phone widths, the original grip and mass menus, source highlighting, pause and reset, the first-contact stop, both directions of improvement and rejection of a corrupted source.
