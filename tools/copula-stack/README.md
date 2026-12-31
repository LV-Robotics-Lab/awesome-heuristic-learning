# PiPER letter recovery from RGB

Open [**Tabletop → Copula Lab → Stack · RGB**](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=stack#jepa-copula). The two arms run [Copula Lab’s letters program](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters) with MuJoCo 3.3.8 at 500 Hz. The three-camera controller belongs to the unscored Playground. The [five-task tabletop benchmark](../copula/README.md) uses a separate program, engine and test plan.

## Try the failure and the fix

- `?task=stack#jepa-copula` starts with J in place and A on P. Click **Next decision**, then **RGB**. The three crops share a center, so you can compare how far the two sticker dots shift horizontally. A 6 mm shift corresponds to a 10 mm rise. Inspect the estimated elevation, the loaded fingers and the next camera call.
- `?task=stack&layout=28&revision=single#jepa-copula` slides the second E under the first during transfer. Switch to **3 views** to repeat the same disturbance. The original controller retains an older measurement. The revision clears stale coordinates when both arms are clear, measures the top piece, moves it aside and observes again.
- `?task=stack&layout=58#jepa-copula` applies the Shift-drag inputs of the author’s [mouse test](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters/test-letter-drag.mjs) during an ordinary JEPA run. Run to 19.010 s or 32.798 s to inspect the current operation. Layout 59 uses the diagonal collision input. Moving a piece yourself stops the remaining scripted pushes.
- Drag a loose letter during motion, while paused or after completion. Release when **A on P** appears. A bounded force carries the letter. Gravity and contact determine its resting pose. Hold **Shift** during motion for a horizontal push. After a successful JEPA run, **Stack A → P** also tries the short release from the author’s hand test. A manual intervention is labeled separately. A completed run restarts its 50 s allowance on the same table when a letter is lifted again.
- Layout 46 blanks the two side images for the first 1.8 s. Layout 47 blanks every initial exposure. A rejected frame can end the trial before any actuator command.

The [reported overlap](https://x.com/_ChangYo_/status/2138182415785021835) and [Jiaren Cai’s response](https://x.com/JiarenCai/status/2138224895549194480) led to these public tests. The report did not include the original seed or mouse path. The [author’s preset](https://intact-zero-hl.public-pages.copulaai.com/#lab?task=jepa_arrange&word=JEPA&seed=3632321&mode=rgb&stack=1) reconstructs the visible arrangement. Its time excludes the earlier movements in the mouse test.

## Evidence

All times below are simulated seconds. The original time limit is 50 s. Moving a letter after a trial has ended can start a fresh allowance on the same table. The test fixtures use seed 3632321. [Published fixture results](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters/results.json) and [historical mouse observations](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters/pointer.json) are separate records.

| Input | Published | Local Chrome |
|---|---|---|
| A over P at reset | 19.370 | 19.370 |
| EE slide, one view | 50 s timeout, 17 retries | 50 s timeout, 17 retries |
| EE slide, recovery | 19.370 | 19.370 |
| EE missing side images for 1.8 s | 16.040 | 16.040 |
| Blank initial exposures | Rejected at 0 s | Rejected at 0 s |
| JEPA Shift drags, earlier controller | 50 s timeout, 2/4 | 50 s timeout, 2/4 |
| JEPA Shift drags, recovery | 37.890 | 37.890 |
| JEPA diagonal collision, recovery | 42.520 | 42.520 |

### Fixture tests

[All 54 cases](fixtures.csv) cover 24 stacked pairs, ten slides, twelve P offsets and rotations, the prepared JEPA layout, a side-camera outage, four clear starts and two expected failures. Chrome satisfied all 54 published checks. The arms released and settled in 52 runs. The other two reproduced the intended initial rejection and timeout. All release times and outcomes matched the author’s [record](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters/results.json). Estimated rises differed in 34 fixtures by at most 0.038 mm. In the prepared A-on-P trial the local estimate was 10.208 mm and the published value was 10.246 mm. In layout 48 the author uses the same initial state as layout 28 and switches to a single camera. The menu exposes that comparison through the camera selector. The four additional short-drag starts and layouts 58–59 stay outside the 54-case total.

### Independent local comparison

[browser.mjs](browser.mjs) serves the SHA-checked [upstream harness](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters/test-stack.mjs) through [reference.mjs](reference.mjs). Two separate WebGL scenes and two independent instances of the same WASM engine run sequentially in ten-step batches. The reference uses the author’s reset, camera rig, unmodified control and `Simulation.advance(10)`. It pauses between batches to bound memory. The gallery uses its own fresh reset and pausable workcell. Both follow the author’s headless test, which renders the sensor images without drawing the optional spectator view. [Measured comparisons](results.json) cover 2,824,704,000 pixels including alpha, 496,860 commands (6,956,040 actuator values), and 36,810,903 joint position and velocity values including terminal states. All these comparisons matched exactly. No original per-pixel or per-step archive is available from the author. Equality refers to the two local executions.

### Pointer inputs

[pointer.mjs](pointer.mjs) drives the released mouse handlers with real Chrome pointer events on an 820 × 480 canvas. The gallery independently projects the published coordinates through the same top view and applies the same horizontal drag forces. [Input and step comparisons](pointer.json) include the times, target coordinates, active phase and slot count. For all three tests the real mouse events and the scheduled gestures agreed on every target. The two local runs agreed exactly on the applied forces, 14 actuator targets, positions and velocities for all 65,205 physics steps. The historical record contains 36 observations. We compared time, phase, placement, visibility and status. All five fields agreed at 35 observations. The final one-view phase differed as shown below. Both one-view runs timed out with two letters in place.

| Simulated time | Earlier build | Local one view | Local three views |
|---|---|---|---|
| 19.010 s | 1/4 · Return | 1/4 · Return | 1/4 · Return |
| 32.798 s | 2/4 · Grasp | 2/4 · Grasp | 3/4 · Return |
| Final | 2/4 · Retry | 2/4 · Approach | 4/4 · Done |

The historical baseline was build `1486e01`. The local check runs the compact single-view program shipped in `220c9d7`. No claim is made about source identity with the earlier website.

### Manual release

[hand.mjs](hand.mjs) repeats the four JEPA-to-table drops, twelve ordered JEPA pairs and four same-letter pairs in [test-hand.mjs](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters/test-hand.mjs). Every gesture releases before the first integration step. [Measurements](hand.json) include peak height, final height, offset, support force, a new observation after settling and the subsequent placement. All 20 had the intended support and reached the final alignment. The smallest measured normal load was 0.069 N. Only one field differed from the [published measurements](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters/drops.json). For PP the horizontal landing error was 0.341 mm here and 0.339 mm in the release. [Page checks](screen.json) exercise actual buttons, mouse, touch and source switching separately.

## What the program uses

The [controller](../../docs/lab/copula/stack/original/letter-recovery.js) reads 1440 × 800 RGB images, the known task and calibration, and 16 positions and 16 velocities from the two robots. It receives no depth, segmentation IDs, object poses, drag path, seed, support identity or evaluator flags. Side cameras expose only at home. Each recheck refreshes the visible sticker pairs. While ambiguous, the controller holds the grippers open and checks every 75 ticks. Each control vector contains 14 actuator targets. MuJoCo applies them for 2 ms with free bodies, gravity and contact.

The trace shows statements at measured suspension points. **Calls** records synchronous helper entries and the active generator stack. **Original** opens the byte-checked author files. Each highlighted row represents an executed statement or group of operations such as a loop or helper. Individual expressions inside a group run together. The inspector timestamps the current overhead view and the most recent side exposures separately. The matched crops preserve the exposure that yielded the last height estimate.

The evaluator checks a settled pose after 175 completion ticks, position error below 6 mm, orientation entries M[0] and M[8] each above 0.998, no finger contact and gripper readings above 30 mm. Every ten ticks it also checks whether both fingers of the same gripper carried the expected top letter above 65 mm with each normal constraint over 0.002. These lift checks belong to the fixture tests. The interface shows them separately from final alignment. Camera calibration, visible tags, reachable slots and the chosen overlap patterns limit the result. Hard occlusions or continued interference can exhaust the time limit.

## Repeat the checks

Use the [pinned checkout](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45), [Three.js 0.174.0 package](https://registry.npmjs.org/three/-/three-0.174.0.tgz), Node.js, `playwright-core` and an installed Google Chrome. The measured runs used Node 26.15.0, Playwright 1.62.1 and Chrome 159.0.8154.113 with SwiftShader. Browser tests serve only loopback files and block external requests. The browser loads local assets from the gallery host. There is no build step or external CDN. To optionally rebuild them, run `prepare.py` with the repository root of the pinned upstream and the tarball path. [Notices, modification notes and licenses](../../docs/lab/copula/stack/NOTICE.md) accompany the module.

Run these commands from the gallery repository root. The checks replace the four measurement files and the fixture table in this directory. To inspect the stored files alone, use the last command without `--letters` or `--csv`.

```sh
T=tools/copula-stack
L=/path/to/intact-zero-hl/experiments/letters
# Optional module rebuild
# python3 "$T/prepare.py" "$L/../.." /path/to/three-0.174.0.tgz
node "$T/browser.mjs" docs "$L" "$T/results.json"
node "$T/hand.mjs" docs "$L" "$T/hand.json"
node "$T/pointer.mjs" docs "$L" "$T/pointer.json"
node "$T/screen.mjs" docs "$T/screen.json"
python3 "$T/check.py" --letters "$L" --csv "$T/fixtures.csv"
```

For a smaller paired check, pass one final argument such as `49,28,48,46,47` to `browser.mjs` and choose another output path. The gallery consumes none of these result files.

## 中文

进入[「桌面操作 → Copula Lab → 堆叠 · RGB」](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=stack#jepa-copula)。默认开局把黄色 A 放在红色 P 上。点「下一决策」，再点 RGB，可查看顶视和左右斜视中同一对彩色标记的偏移，以及根据偏移估计的高度。程序先判断顶层字母，再选择直接归位或暂放。每次重新规划都要再拍照。

要复现空抓，选择「EE · 移入下层」，切换单视图与三视图。要重做作者的鼠标试验，选择「JEPA · Shift 拖动」，可直接算到 19.010 或 32.798 秒。作者根据反馈重建的开局省去了前半段搬运，和鼠标扰动的计时起点不同。拖动任意松散字母即可自行制造遮挡。松开后由物理接触决定落点，画面上会标出「手动」。

原作者 54 组条件中，本机 52 组松爪归位，另两组按预期首帧拒绝或反复空抓后超时。时间和终态逐例一致，34 组高度估计有细小差异，最大为 0.038 毫米。独立运行原版与网页逐行版共核对 2,824,704,000 个相机像素及 496,860 步控制，逐项相同。作者未提供逐帧像素和动作档案，逐项一致指的是同台 Chrome 下这两次本地执行。另做的 20 次短拖拽在松手后均测得 0.069 N 支撑力并最终归位。唯一变化是 PP 落点误差，由作者的 0.339 毫米变为本次 0.341 毫米。三条 Shift 拖动路线中，本地鼠标与预设输入的目标、外力、指令、位置及速度在 65,205 个物理步逐项相同。历史记录的 36 个时点中，时间、阶段、归位数、标记对和状态有 35 处完全一致。唯一差异是单视图超时那一拍，旧站为 Retry，现有单视图源码为 Approach，均在 50 秒停在 2/4。三视图在 37.890 秒归位，斜向碰撞例在 42.520 秒归位。

单视图程序沿用发布包里的 `agent.min.js`。三视图程序单独评估，没有 5 KB 限制。这些测试不计入五项桌面基准，也不能据此推断真实机械臂或未测试布置的成功率。查看上方[完整逐例对照](fixtures.csv)、[施力输入](pointer.json)与[短拖拽](hand.json)可区分作者报告和本次实跑。
