# Crazyflie racing with in-flight replanning

[Inspect the first update](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lsySeed=4001&lsyCue=change#lsy-safe4) · [Disable in-flight search](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lsySeed=4001&lsyPlan=ablate&lsyCue=impact#lsy-safe4) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&lsySeed=4001&lsyCue=change#lsy-safe4) · [Source](https://github.com/travisergodic/isy-drone-heuristic-learning/tree/470fc24df6704c706eb5068b52ca87e7232d36d1) · [Checks](checks.json) · [Credits](../../docs/lab/lsy-safe4/NOTICE.md)

Start with **4001**. At **0.62 s**, the aircraft discovers that the first pole is 16.6 cm from its nominal position. Select **Next change** for the first gate measurement. A map change triggers up to six ticks of search. Each search evaluates four batches of 48 candidate paths, retaining eight per round. The planner can adjust when, where and how fast to pass the next three gates. The tracker reads position, velocity and attitude. It returns a 16-component state command every 20 ms.

The required order is **1 → 2 → 3 → 4 → 2**. The solid orange line previews the next three segments of the reference before pole avoidance. At an update, white dashes show the previous plan at the same instant. The mint trail follows the simulated airframe. The orange dashed square marks a gate’s nominal pose once its true position becomes known. **Course** shows a 70 cm horizontal sensing circle. **Onboard** attaches a virtual camera to the body. The controller receives numerical measurements. It never reads this image.

On this start, **safe4** finishes in **4.36 s** and **race6** in **4.24 s**. With in-flight search switched off after the usual warm-up, safe4 hits gate 2 at **1.88 s**. It still updates the gate geometry, plans pole detours and tracks the reference. Try **4005** to see both complete policies hit gate 3.

## 中文导览

选择种子 **4001**。在 **0.62 秒**，飞机发现 1 号柱与标称位置相差 16.6 厘米。点 **下次更新** 查看第一道门的实测位置。发现地图变化后，策略最多连续搜索六个控制周期，每次搜索评估四轮，每轮从 48 个候选中选出 8 个。算法调整未来三次穿门的时刻、位置、速度和加速度。输入为位姿、速度与局部测得的几何信息，输出为 16 维状态指令。机载画面仅供观看。

按 **1 → 2 → 3 → 4 → 2** 顺序穿门。橙线表示绕柱修正之前的计划，白色虚线表示地图更新前同一时刻的旧计划，薄荷绿为实飞仿真轨迹。赛道视角的圆圈表示 70 厘米的水平感知范围。逐条执行时，第 116 行切换新旧计划，第 73 行推进十个 2 毫秒物理步，第 75 行检测碰撞、穿门及新观测。

同一开局下，safe4 用时 **4.36 秒**，race6 用时 **4.24 秒**。保留首轮预热、门位更新、绕柱和反馈跟踪，只关闭飞行中的搜索，飞机在 **1.88 秒** 撞上 2 号门。种子 **4005** 保留了两个完整版本均撞 3 号门的例子。

## What runs

The worker fetches six files at revision [470fc24](https://github.com/travisergodic/isy-drone-heuristic-learning/tree/470fc24df6704c706eb5068b52ca87e7232d36d1/hl_race) and checks each SHA-256 digest before use. Pyodide executes the policy, geometry helpers and the runtime part of the planner with imports supplied by a local bridge. **Original** includes both JSON plans. The browser adapts the JAX cross-entropy search in `refine.py` to single-aircraft NumPy in [controller.py](../../docs/lab/lsy-safe4/controller.py). The original [controller](https://github.com/travisergodic/isy-drone-heuristic-learning/blob/470fc24df6704c706eb5068b52ca87e7232d36d1/hl_race/controller.py) performs one warm-up action and a second reset. That reset keeps the modified knots. All three variants retain this behavior.

[engine.js](../../docs/lab/lsy-safe4/engine.js) implements the noisy 50 Hz state loop and 500 Hz attitude and motor control. The [shared dynamics](../../docs/lab/drone/dynamics.js) advance the rigid body, enforce gate order and collisions, and update the visible map. A completed lap is timed at the fifth crossing, one step before the simulator disables the vehicle. The stage holds the last physical pose when the environment replaces a disabled aircraft’s coordinates with a sentinel.

Trace stops sample executed Python statements and the browser physics loop. Function-entry counters cover the instrumented policy and planner, along with calls from the physics step. NumPy internals and extra curve evaluations for rendering are excluded. Skipped branches stay blank. The route preview uses the planner’s states and knot timings. No reference flight record is loaded at runtime.

## Validation

The [author’s batched audit](https://github.com/travisergodic/isy-drone-heuristic-learning/blob/470fc24df6704c706eb5068b52ca87e7232d36d1/results/summary.csv#L47-L48) reported 378/400 for safe4 (4.53 s mean on finishes) and 355/400 for race6 (4.26 s). Our comparison uses one Level 2 environment reset independently for seeds 0–5 and 4000–4005. The first six are development seeds. The other six use the beginning of the audit split. Single-environment process noise differs from the batched audit. These 12 examples test implementation agreement and cannot establish population success rates.

| Variant | Native finishes | Browser finishes | Identical observation and crossing masks |
| --- | --- | --- | --- |
| safe4 | 11/12 | 11/12 | 9/12 |
| race6 | 11/12 | 11/12 | 9/12 |
| safe4 without in-flight search | 6/12 | 6/12 | 12/12 |

All 36 finish/failure outcomes and final gate counts agreed. For 30 flights each active position component differed by less than 11 µm. The search diverged numerically for safe4 on 1, 4 and 4005, and race6 on 1, 4000 and 4004. The largest component difference was 4.352 cm. Gate crossings differed by at most one tick (20 ms). Two race6 runs finished one tick later. Separately, feeding native commands to the browser physics produced identical per-tick visibility masks, gate counts and termination flags in all 36 flights, with a maximum active position component difference below 5 µm.

In [checks.json](checks.json), crossing steps are one-based. `maskDiff` counts steps with a different gate or pole visibility mask, pass count or termination flag. `position` is the largest per-axis error in metres on shared active steps. `action` and `knots` are maximum component differences over vectors containing mixed units. `changes` lists calls detecting map changes after initialization. The last two fields describe the separate native-command check.

## Run the checks

From this repository, use Python 3.12, Node.js, Chrome and playwright-core. The generator rewrites the browser reset file and the comparator rewrites the validation report. The two checkouts must be at the listed commits.

```sh
work=$(mktemp -d)
git clone https://github.com/travisergodic/isy-drone-heuristic-learning "$work/race"
git -C "$work/race" checkout 470fc24df6704c706eb5068b52ca87e7232d36d1
git clone https://github.com/learnsyslab/lsy_drone_racing "$work/lsy"
git -C "$work/lsy" checkout b68b703351f7c964197a1bf8e2d871dc7079674e
python3.12 -m venv "$work/env"
"$work/env/bin/python" -m pip install -r tools/drone/requirements.txt matplotlib==3.11.2
PYTHONPATH="$work/race:$work/lsy" JAX_PLATFORMS=cpu SCIPY_ARRAY_API=1 \
  "$work/env/bin/python" tools/lsy-safe4/native.py "$work/ref"
python3 -m http.server 4325 --bind 127.0.0.1 --directory docs &
preview=$!
export HL_RACE="$work/race/hl_race"
node tools/lsy-safe4/compare.mjs "$work/ref"
node tools/lsy-safe4/ui.mjs
kill "$preview"
```

Set `BASE` to another preview URL ending in a slash if needed. Omit `HL_RACE` to exercise the public source fallback. With `HL_RACE` set, the test browser routes the six local source requests to the pinned checkout and still verifies every digest.
