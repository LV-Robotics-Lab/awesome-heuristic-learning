# Copula Lab · Six-face cube / 六面魔方

[Mix and solve](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shuffle&layout=27#jepa-copula) · [Start scrambled](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shuffle&layout=28#jepa-copula) · [One turn](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shuffle&layout=1#jepa-copula) · [Failed wrist control](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shuffle&layout=52#jepa-copula) · [中文说明](#六面复原)

**Both arms have to let go.** In trial 27 the robot starts with a solved cube. It makes five turns, places the cube on the table and searches the resulting sticker pattern. It then performs five more turns. The last accepted twist restores the stickers, but the trial can still fail if a layer slips or the cube does not settle. Total simulated time is 69.090 s.

[Jiaren Cai’s update](https://x.com/JiarenCai/status/2138191007573536931) corresponds to [Copula Lab’s separate six-face experiment](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/cube). Its controller and search fall outside the 5,081-byte policy and the single-layer benchmark. The solver reads the exact simulated stickers. The arm controller uses simulated joint and object state. There is no camera inference or hardware result.

## Read a turn

1. **Search.** [facelets.js](../../docs/lab/solve/original/facelets.js) runs bidirectional breadth-first search from 54 stickers and the solved pattern. Moves are U, R, F, D, L and B in the original cube frame. A prime reverses the direction. A half-turn counts once. The search is bounded at eight moves. Only the initial sticker permutation is applied before time zero in direct-solve mode. Physical scramble mode starts solved and waits for release and 100 ms of quiet table support before searching.
2. **Pick up.** [solve-cell.js](../../docs/lab/solve/original/solve-cell.js) measures the free body before each pickup. One arm holds the core and the other reaches the layer. A face pointing away can require a whole-cube roll, set-down and another grasp. At 500 Hz, joint feedback produces 14 position commands. None actuates a layer.
3. **Test contact.** The evaluator samples every 10 ms. All four fingertips must load the intended surfaces above 2 mN, the cube must be above 70 mm and table support must be absent. Only consecutive valid samples contribute to signed travel. A turn needs at least 500 ms of these intervals, less than 5% signed travel error and final error below 0.022 rad.
4. **Update and release.** The active layer follows the measured hinge angle. Only an accepted turn permutes the 54 stickers. Success requires the exact solved arrangement, six uniform faces, all turns complete, grippers open, no loaded fingers, less than 2° residual hinge error, table height within 1 mm of 30 mm and at least 300 ms of quiet rest. The original collision, slip, warnings and time-limit checks remain active.

The **99 g** workcell object has a free 63 g core and six passive 6 g layers. Center and edge contact patches transmit fingertip forces. A box envelope supports the cube on the table. Corner permutation is discrete. Mechanical interlocks, corner jams and full finger-shank collision geometry are omitted. Results concern this reduced model.

## Published cases

[Per-case results](results.csv) · [Exact-output checks](verification.json) · [Default browser math comparison](native-math.csv) · [Author’s trials](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/cube/trials.json)

| Layout | Initial condition | Runs | Accepted turns | Passed |
| --- | --- | ---: | ---: | ---: |
| 1–18 | One legal turn per start | 18 | 18 | 18 |
| 19–26 | Eight combinations of ±25 mm and ±6° | 8 | 24 | 8 |
| 28, 30, …, 50 | Seeded, already scrambled | 12 | 64 | 12 |
| 27, 29, …, 49 | Seeded, arms scramble first | 12 | 128 | 12 |
| 51–53 | Fixed position, blocked right wrist, open right fingers | 3 | 0 | 0 |

All **50 development cases** completed 234 physical turns. The three injected faults failed as expected. The largest release deviation was 0.8819828509664355° in trial 29. These are published regression inputs. They provide no estimate of success on unseen puzzles or hardware.

The author’s separate [alignment test](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/cube/test-alignment.mjs) samples the first side grasp at 2 ms intervals from 0.66 to 0.78 s. Its [report](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/cube/alignment.json) covers 27 grid points, two longer solves and two masked orientation controls. The 29 positive runs completed 74 turns. Peak jaw error was 0.04066°, maximum tangential pad offset was 0.20917 mm and minimum pad load was 2.58326 N during those samples. The two masked runs exceeded 5°. [Try the angled start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shuffle&seed=2429992&depth=5&mix=1&pose=-0.025%2C-0.025%2C0.10471975511965977#jepa-copula) where the measured jaw error was 0.03424° at 720 ms.

## How the trace works

[The inputs](../../docs/lab/solve/cases.js) contain seeds, start choices and fault settings. Every restart recompiles the model before stepping. A numbered layout fixes all its inputs. Custom seeds span unsigned 32-bit integers. Choose depth 3, 5 or 8 and use `mix=1` for robot scrambling. An optional `pose=x,y,yaw` in the URL uses metres and radians. Editor limits are ±25 mm and ±6°. Default random starts span ±18 mm and ±0.04 rad.

The [generator](instrument.mjs) inserts suspension points into the pinned workcell and search. For initially scrambled starts it delays the search until the first trace step, before the controller or physics advances. The call log follows actual suspended generators and synchronous function calls. Single-step can pause between measurement, motion planning, a motor command and `mj_step`. Only the physics call advances time. A separate render state reads the same positions for display. If allocating it grows WebAssembly memory, the task refreshes the detached views of those buffers.

The [gallery test](exercise.mjs) uses the same [Runner](../../docs/lab/runner.js) in Node and a Chrome module worker. It checks reset, checkpoint, pause, single-step, both pickup branches, each actuator write and physics event, sampled loads, every sticker update and 17,842 render-state samples. Across the 53 trials each runtime executed 839,689 physics steps and 167,961 contact checks. The independent [alignment test](alignment.mjs) steps the instrumented workcell directly. No trajectory, expected commands, target solution or result files enter either worker.

## Numerical agreement

The author’s unmodified scripts under Node 26.15.0 and the gallery implementation under Node 26.15.0 and Chrome 159.0.8154.113 reproduced both published JSON files **byte for byte**. The checker compares every start, scramble, solution, accepted angle, loaded travel, contact duration, timestamp, release statistic and verdict. The SHA-256 values in [verification.json](verification.json) cover entire files with the original number formatting and trailing newline.

The [locked package](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/cube/package-lock.json) is `mujoco-js` 0.0.7. This task loads its original MuJoCo 3.3.8 WebAssembly separately. The uncompressed binary has SHA-256 `a6036fb18586ae3173f4cb4daf4abc6c6866942c826f5b89bffc0e8f48c0f691`.

The controller’s JavaScript inverse kinematics use five transcendental functions that can round differently across runtimes. [A 14,920-byte module](../../docs/lab/solve/trig.js) supplies the tested Node build’s V8 functions and fused rounding locally. It leaves global Math, the physics binary, the controller equations and all thresholds unchanged. The module agreed with the arm64 Node build on 100,000 generated inputs per function. Other devices need WebAssembly for MuJoCo. If the optional math module cannot compile, the guide flags the native Math fallback.

In [trial 27](native-math.csv) the maximum release deviation was 0.6821304704557392° with the reference functions and 0.6821425260350047° with Chrome’s native Math. Both runs solved and released the cube. With native Math, all 53 cases retained their discrete outcomes, move order, contact counts and timing. Only three records were byte-identical. The largest absolute release deviation difference was 0.06554881° in trial 43. The largest accepted-angle and loaded-travel differences were 0.000114925 rad and 0.000928381 rad in trial 36. The alignment file still matched exactly.

## Repeat the comparison

Use Node 26.15.0 or a compatible release, Playwright and a local Chromium or Chrome installation. `UPSTREAM` points to a Git checkout of [Copula Lab’s repository](https://github.com/copula-lab/intact-zero-hl). The commands read the exact commit even if the working copy has been formatted. Run them from this gallery’s root.

```sh
REV=220c9d79ebeed0d71e7586128f36a83a58465a45
TMP_CASES=$(mktemp -d)
git -C "$UPSTREAM" archive "$REV" experiments/cube | tar -x -C "$TMP_CASES"
CUBE="$TMP_CASES/experiments/cube"
npm ci --prefix "$CUBE" --ignore-scripts --no-audit --no-fund
node tools/solve/sources.mjs "$UPSTREAM"
node tools/solve/instrument.mjs
node tools/solve/engine.mjs "$CUBE/node_modules/mujoco-js"
node "$CUBE/test-solve.mjs" "$TMP_CASES/trials.json"
node "$CUBE/test-alignment.mjs" "$TMP_CASES/alignment.json"
cmp "$CUBE/trials.json" "$TMP_CASES/trials.json"
cmp "$CUBE/alignment.json" "$TMP_CASES/alignment.json"
HP_BROWSER=chrome node tools/solve/check.mjs "$CUBE"
```

Omit `HP_BROWSER` to use Playwright’s Chromium. `--node-only`, `--browser-only` and `--fallback-only` select individual checks. `--write` runs all checks and regenerates the two CSV files and the verification summary. Run [trig.mjs](trig.mjs) separately to rebuild and compare the math module with [WASI SDK 35.0](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), [V8 source](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/base/ieee754.cc) and the corresponding [license](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/LICENSE).

```sh
node tools/solve/trig.mjs "$V8/src/base/ieee754.cc" "$WASI_SDK" "$V8/LICENSE"
```

[Original files and licenses](../../docs/lab/solve/NOTICE.md) · [Source hashes](../../docs/lab/solve/manifest.js)

## 六面复原

[机械臂先打乱再复原](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=shuffle&layout=27#jepa-copula) · [从已打乱的贴面开始](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=shuffle&layout=28#jepa-copula) · [错误抓取点对照](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=shuffle&layout=51#jepa-copula)

第 27 局先由双臂完成五次打乱，放下魔方并松爪。求解器读取此时的 54 个贴面，用双向广度优先搜索找出五步解法。末次转面后仍要检查是否滑移、双爪是否松开，以及魔方是否在桌上静置至少 300 毫秒。全程仿真时间为 69.090 秒。

双臂每 2 毫秒读取仿真状态，写入 14 路位置指令。魔方六个铰链都没有电机。每 10 毫秒检查一次四个指尖在指定表面的接触载荷。每指须超过 2 毫牛，魔方高于 70 毫米且离桌。连续达标区间累计至少 500 毫秒、受力转角误差小于 5%、最终角误差小于 0.022 弧度，才更新贴面。整块翻转不改变贴面排列。单步可以停在测量、规划、写指令或物理推进之间。

**50 个公开开发案例共通过 234 次转面**。固定抓取点、锁定右腕、保持右爪张开的 3 个负对照全部按预期失败。另测 27 组网格位置和 2 组长流程，夹持角误差峰值 0.04066°。隐藏朝向的 2 个对照均超过 5°。夹持测试与复原案例单独统计。

原始程序和网页都使用作者锁定的 MuJoCo 3.3.8。网页为本任务的三角函数单独使用与受测 Node 版本一致的 V8 实现。Node 与 Chrome 都完整重算并逐字节匹配作者两份结果。另用 Chrome 内置数学函数重跑，53 局的判定、动作序列、受力时长和时间戳均一致，仅 3 局的完整记录逐字节相同。释放偏差的最大绝对差为 0.06554881°，出现在第 43 局。详见[原生计算对照表](native-math.csv)。[逐局结果](results.csv)和[校验记录](verification.json)可独立检查。

本实验有独立控制器，不计入 5,081 字节桌面程序的成绩。它使用精确仿真位姿与贴面状态，未测试视觉识别或真机。99 克简化模型由自由主体、六个带摩擦的被动铰链、接触面和桌面支撑包络组成。角块排列离散更新，模型省略机械互锁、角块卡滞和完整指杆碰撞几何。公开开发案例不能推断任意打乱或实物魔方的成功率。
