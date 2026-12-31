# Push-T · 2,032 bytes of Python

[Try seed 1000](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=2032&pushSeed=1000#pixel) · [Longest public run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=2032&pushSeed=1226#pixel) · [Near the 95% threshold](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pushPolicy=2032&pushSeed=707123806#pixel) · [Author video](https://x.com/Chorispto/status/2138340203630833729)

Chorispora’s [program](https://github.com/Chorispora/pusht-2kb/blob/9b5017e0ac0fa9cf8ccd01a7db40249783275dad/policy.py) sends one absolute XY target at a time to a blue disc. Each decision sees a single 96 × 96 RGB image. The program derives the T’s center and direction from color and image moments. It uses the disc measurement in the first frame to start a tracker, then predicts the disc position from past targets. It considers 21 contacts and can detour around the T using eight waypoints. The 2,032 bytes include whitespace and comments. NumPy, the environment and the evaluator are additional dependencies.

## Reading the demonstration

- **Step** reveals one selected Python operation. **Target** advances through the next command and ten physics steps. **Run** continues, **Review** returns to visits computed in this session and **Reset** restarts from the seed.
- **Mask** shows pixels that passed the controller’s T test. The large board uses simulator poses for display. The dashed outline uses the image estimate. Gold marks the chosen contact, and the orange cross shows the commanded target. At a physics return the board has advanced, while the inset still shows the image used to choose that target. The inset refreshes when the controller requests its next image.
- **Scores** lists the raw translation and torque scores in the estimated body frame. The selected row appears first. The choice also depends on leverage, proximity and whether the current approach window is still open.
- **Calls** lists selected statements, yields and returns within a decision. Source numbers belong to the active file. The Python frame chain gives the call path. Selecting a prior visit restores its state. **Original** follows the exact public policy or evaluator line, including repeated cost calls on line 61.
- **Pixel Code** remains the default at [#pixel](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pixel). That [separate experiment](../pixel/README.md) uses gym-pusht 0.1.5 and supplies the disc’s measured XY as well as RGB. Version 0.1.8 changes both the reset generator and the angle distribution. Matching seed numbers across the two programs can produce different starts.

## What was checked

The [published plan](https://github.com/Chorispora/pusht-2kb/blob/9b5017e0ac0fa9cf8ccd01a7db40249783275dad/results/plan.json) fixes both program digests, dependencies and seed selection. We checked the order, uniqueness and verdicts of all 5,500 records in the [public](https://github.com/Chorispora/pusht-2kb/blob/9b5017e0ac0fa9cf8ccd01a7db40249783275dad/results/public.csv) and [additional](https://github.com/Chorispora/pusht-2kb/blob/9b5017e0ac0fa9cf8ccd01a7db40249783275dad/results/fresh.csv) CSV files. The author’s logs contain 237,059 commands. **Our independent run covers 12 selected starts.**

| Split | Published successes | Rerun in native Python | Rerun in Chrome |
|---|---:|---:|---:|
| Public | 500/500 | 7/7 | 7/7 |
| Additional | 5,000/5,000 | 5/5 | 5/5 |

For each split the sample includes its first, last, shortest, longest and closest successful finish to the threshold. The other two public starts are 1001 and 1179. This is a diagnostic sample. Only seed numbers went to the browser. Each worker fetched the public source by pinned revision. Across these starts all 621 commands, 633 RGB frames including resets and terminal observations, 12 verdicts and 12 command counts matched native Python. Maximum absolute overlap error was 3.67 × 10⁻¹⁵ or less. The browser advanced 6,210 physics steps. [Per-seed results](results.csv) give zero-based first differences, with −1 for complete agreement. [Summary and versions](summary.json) include counts of observed operations.

The [native evaluation](native.py) executes the [upstream episode function](https://github.com/Chorispora/pusht-2kb/blob/9b5017e0ac0fa9cf8ccd01a7db40249783275dad/evaluate.py#L28-L51) using [gym-pusht 0.1.8](https://pypi.org/project/gym-pusht/0.1.8/) and the author’s package versions on CPython 3.12.15. The plan lists CPython 3.12.13. Chrome used CPython 3.14.2 and NumPy 2.4.6 under Pyodide. The [bridge](../../docs/lab/pusht/bridge.py) loads the controller unchanged. It extracts the evaluator’s episode function and adds three suspension sites after reset, after action validation and after reward accumulation. Monitoring reads actual frame locals. A decision is computed as a group and revealed one operation at a time. Physics waits for the command to be issued.

The [browser environment](../../docs/lab/pusht/runtime.js) adapts the default RGB mode of version 0.1.8. PCG64 resets the disc and T with a uniform initial angle. The [shared solver](../pixel/world.c) runs Chipmunk2D from Pymunk 6.11.1 at 100 Hz and clips the two rectangles of each T to measure overlap. The [camera](../pixel/camera.c) reproduces the required drawing and sampling operations. Stock Gym uses Shapely, Pygame and OpenCV. Success requires **strictly more than 95%** of the goal covered in at most 300 commands. The policy receives no seed, state, overlap or reward.

## Reproduction

Use a trusted checkout of the [pinned revision](https://github.com/Chorispora/pusht-2kb/tree/9b5017e0ac0fa9cf8ccd01a7db40249783275dad). Upstream program files are read at runtime. Network access to the fixed GitHub revision or its jsDelivr mirror is required. A size or digest mismatch stops execution. [Attribution and licenses](../../docs/lab/pusht/NOTICE.md)

From the gallery repository root, create a virtual environment outside the site. Node needs Playwright and an installed Chrome browser.

```sh
python3.12 -m venv /tmp/pusht-check
/tmp/pusht-check/bin/python -m pip install --no-deps -r tools/pusht/requirements.txt
/tmp/pusht-check/bin/python tools/pusht/native.py /path/to/pusht-2kb /tmp/pusht-reference.json
python3 -m http.server 4304 --bind 127.0.0.1 --directory docs
```

In another terminal, compare the real worker to the reference and check the interface.

```sh
node tools/pusht/compare.mjs /tmp/pusht-reference.json /tmp/pusht-results
node tools/pusht/ui.mjs /tmp/pusht-screens
```

Use `--seeds 1000 1226` with the Python script to select other starts. Set `SITE` for a different preview URL. The interface check covers English and Chinese, narrow and wide layouts, input and source alignment, stepping, pause, history, changed seeds, strategy switching, and recovery after a deliberately corrupted source response. The selector offers the 500 public cases and five additional examples. A link may pass another unsigned 32-bit `pushSeed`.

## 中文

[原策略](https://github.com/Chorispora/pusht-2kb/blob/9b5017e0ac0fa9cf8ccd01a7db40249783275dad/policy.py) 每次只收到 96 × 96 RGB 图。首帧用于估计推盘位置，此后用已发指令推算。每轮重新计算 T 块位姿，评估 21 个接触点，必要时借助 8 个中转点绕行。图中实心 T 块显示仿真状态，虚线显示视觉估计，金圈表示选中的接触点，橙色十字表示实际指令目标。执行指令后，小图保留决策所用的输入，直至下一次读图。

作者公开记录两组分别通过 500/500 和 5,000/5,000。本站核对了全部记录，独立抽取 12 个开局，在官方 gym-pusht 0.1.8 和 Chrome 各跑一遍。两端 621 条指令、633 帧 RGB、每局步数和判定全部相同。浏览器通过真实 Python 调用栈读取中间值，在每次决策内部逐项展示，发出指令后才推进物理。300 步内目标覆盖率须严格大于 95%。本站另一个 Pixel Code Policy 使用旧版随机开局和不同的观测输入。
