# HL-R6-RGB · Ben Liu

[Run in the browser](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#jepa4993) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa4993) · [Original program](https://github.com/Liu123215/HL-R6-RGB/blob/d3e2489bffaf289616c29b7260aa4a4a4428a871/source/camera.py) · [Full results](trials.csv) · [Summary](summary.json)

## When does the robot look again?

Start with [the push at 7.796 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-672&cue=push#jepa4993). An external force moves E by 35.44 mm. The two PiPER arms keep executing the current packet. Choose **Next RGB** to run to [the third exposure at 8.442 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-672&cue=photo-3#jepa4993).

At [line 267](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-672&cue=repair#jepa4993) the white cross marks the letter centre fitted from that exposure. The orange cross marks the prediction. The gap is 35.50 mm in our Chrome run. R6 corrects its internal model. The physical letter stays in place until an arm moves it. At [16.948 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-672&cue=repair-2#jepa4993), the 600.62 mm gap measures how far that prediction has drifted. The evaluator applied one push.

**Try the same seed twice.** In our run, live images give a pass in 38.544 s. [Holding the first image](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-672&sight=stale#jepa4993) gives a timeout at 38.800 s. You can also repeat just the previous exposure once. [Five paired comparisons](interventions.json) keep these variants separate from the benchmark. Both runtimes passed all five live starts and none with the first image frozen. With just the first image after the push withheld, three of five passed. The two misses both withheld the fifth and last exposure.

| Task | Images received by R6 | What to inspect |
| --- | --- | --- |
| [Letters](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-0&cue=event#jepa4993) | Five overhead frames across the trial | Assignment of four measured regions to J, E, P, A |
| [Recovery](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-2&cue=push#jepa4993) | Same image schedule policy | A letter already placed gets pushed |
| [Markers](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-4&cue=event#jepa4993) | Overhead and two close-ups at reset | Blue marker released before red |
| [Earbud](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-6&cue=event#jepa4993) | Overhead, stem and case at reset | Stem approaching the slot |
| [Cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-8&cue=event#jepa4993) | Overhead and one close-up at reset | Both hands in contact during the turn |

The disturbance can happen at two different points. In 701 of the 1,400 Chrome trials, the evaluator pushed [a letter already in place](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-2&cue=repair#jepa4993). In the other 699 it pushed [the letter under approach](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=1-3&cue=repair#jepa4993). R6 corrected its model in both groups. Only the latter group took the immediate approach retry at line 113.

The left view shows the evaluation arena. Its spectator camera can orbit freely. R6 only receives the requested 384 × 384 RGB images. It uses known geometry, calibrated cameras, a home pose and its own MuJoCo simulation. It identifies the task family from the first image. Both letter tasks use the same branch. Markers, earbud and cube receive all their images before physical motion begins. They continue simulating internally during planning.

The **Model** clock runs while R6 solves and rolls out actions. The **Arena** clock advances at line 272, 2 ms per row. Each row carries 14 actuator targets, a phase and an item index. Click the clocks to compare both sets of targets and positions. Once a run finishes, the same dialog can load the recorded verdicts. Only the page requests that comparison. The worker receives neither the reference scores nor recorded trajectories.

**Live trace** uses actual execution paths in the Python planner and browser evaluator. Each stop has an original line number, a value and its active caller. Every predicted step, command, arena step and camera request is exposed. Repetitive interpolation and controller arithmetic have selected stops. Repeated callbacks inside a synchronous optimizer are counted on the enclosing operation. The six evaluator rows after line 269 are separate from the policy. **Original** shows all 269 source lines.

## Two changes to compare

The [author’s development notes](https://github.com/Liu123215/HL-R6-RGB/blob/d3e2489bffaf289616c29b7260aa4a4a4428a871/dev/README.md) describe four earlier E failures and subsequent grip changes. Two source lines differ between [R6b](https://github.com/Liu123215/HL-R6-RGB/blob/d3e2489bffaf289616c29b7260aa4a4a4428a871/tests/r6b/source/camera.py) and the deployed R6. Switch **Dev · R6b** and **Dev · R6** on the same row to compare.

- **#41 · line 266.** Compare [R6b](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=b-41&cue=check-4-E#jepa4993) and [R6](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=p-41&cue=check-4-E#jepa4993) at 16.948 s. In Chrome, the fourth image put E 6.45 mm from the predicted centre. R6b kept the prediction at its 12 mm threshold. R6 corrected it at 3 mm. The published final position error falls from 6.021 mm to 0.807 mm against a 6 mm limit.
- **#205 · line 111.** [R6b](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=b-205&cue=regrasp#jepa4993) adds a 408-step camera approach during the final regrasp. [R6](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=p-205&cue=regrasp#jepa4993) uses the recovery branch. The published runs respectively time out at 19,400 steps and pass in 19,272.

These [216 development starts](pilot.csv) include earlier failures and targeted stress cases. The [paired results](pilot-summary.json) are separate from all 7,000 test seeds. Changing two lines together limits causal attribution.

## What was reproduced?

The [release](https://github.com/Liu123215/HL-R6-RGB/tree/d3e2489bffaf289616c29b7260aa4a4a4428a871) includes a 4,586 B ZIP and 123 B loader. The 284 B single-case entry brings the total to **4,993 B packed** or **9,658 B unpacked**. The simulator, assets, dependencies and judge are additional. These experiments are entirely in simulation.

| Public starts | Published | Native rerun | Chrome rerun |
| --- | ---: | ---: | ---: |
| Frozen sets 1–6 | 6,000 / 6,000 | 6,000 / 6,000 | 6,000 / 6,000 |
| Fresh set 7 | 1,000 / 1,000 | 1,000 / 1,000 | 1,000 / 1,000 |
| Development R6b | 214 / 216 | 214 / 216 | 214 / 216 |
| Development R6 | 216 / 216 | 216 / 216 | 216 / 216 |

Each task has 600 ordinary and 600 shifted starts in the frozen sets, then another 100 of each in the fresh set. A shift moves each loose object 5 mm in a sampled direction. The extra 1,000 were run by Dot in the author's setup, as described in the [attribution](https://github.com/Liu123215/HL-R6-RGB/blob/d3e2489bffaf289616c29b7260aa4a4a4428a871/NOTICE.md). These are reruns of disclosed starts under one evaluation protocol. They do not measure real hardware transfer or reliability under arbitrary disturbances.

The columns in [trials.csv](trials.csv) use `a` for the published record, `n` for the native rerun and `w` for Chrome. For example, `nw_schedule` compares the native and Chrome camera requests. `nw_score` compares the entire score record, including measurements beyond pass or fail. Row indices start at zero.

The native path uses the release evaluator and its subprocess. The browser checks the ZIP and decoded source, runs the original numerical logic in Pyodide, substitutes coroutines for process pipes and uses a separate MuJoCo 4.2.0 Wasm arena with a WebGL camera. The arena implements the evaluation rules in JavaScript. Renderer, solver and floating-point differences are visible in the records.

- [Resets](resets.json) compare initial generalized positions and task goals. [Trial records](trials.csv) compare verdicts, durations, exposure schedules, phases, control digests and score fields independently. All three agree on each pass, step count, camera schedule and phase sequence across 77,260,470 steps. Of 25,200 paired native and browser frames, 2 matched byte for byte. No complete RGB or command stream has the same digest across runtimes.
- [Diagnostic results](evidence.json) use 21 selected trials. Supplying identical recorded RGB replies to the native program and its instrumented adaptation checks the transport. Repeating that test in the browser keeps the planner's private physics and renders live. Enabling probes preserved the command digest on all 21 trials in each runtime. Across runtimes the largest absolute differences were 0.0008233 rad for an arm target and 0 mm for a gripper target.
- Rendering the same 77 camera poses tests the initial colour thresholds in all six views. Across the threshold masks, 0 pixels changed. The RGB mean absolute error was 0.001671 on a 0–255 scale. This tests the input masks. Subsequent fits also depend on intensities and floating-point arithmetic.
- [Live UI checks](ui.json) cover source bytes, controls, labels and layouts. [Deep links](focus.json) run from reset to real policy events. [Playback](playback.json) compares the selected line and clocks on visible updates. The 7,000-trial batch grouped repeated internal calls in the trace. In the gallery, line 260 lists the calls at each model step. We checked 1,862,737 execution events on 21 test and four development runs with this finer trace. The command and image digests, corrections and verdicts for each run matched its browser batch record. During real-time playback the highlighted statement and arena clock agreed with the simulation on all 2,410 observed changes.

## 看懂这次纠偏

[7.796 秒时](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=1-672&cue=push#jepa4993)，评测器给 E 施加外力，实测推移 35.44 毫米。双臂继续执行手头的指令包。点“下一张图”，就会到[第 3 次取图](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=1-672&cue=photo-3#jepa4993)，此时已经过去 0.646 秒。

[第 267 行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=1-672&cue=repair#jepa4993)把视觉拟合的白色中心与预演的橙色中心对齐。这次 Chrome 实测两者相差 35.50 毫米。代码修改的是预演状态，实际的字母仍然需要机械臂去抓。[第二次纠偏](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=1-672&cue=repair-2#jepa4993)显示的 600.62 毫米是预测偏差。评测器只推了一次。

保留实时 RGB 时，双臂用 38.544 秒通过。[冻结首帧](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=1-672&sight=stale#jepa4993)则在 38.800 秒超时。也可只让某一次请求重复使用上一张图。[五组配对对照](interventions.json)和原始评测分别统计。两个运行环境下，实时取图均为 5/5，冻结首帧均为 0/5，只跳过受推后的第一张图均为 3/5。两次失败跳过的都是第 5 张，也是最后一张。

Chrome 的 1,400 局扰动里，701 局推到[摆好的字母](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=1-2&cue=repair#jepa4993)，699 局推到[正要抓的字母](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=1-3&cue=repair#jepa4993)。两组都会修正预演。只有后者会立即触发第 113 行，重新靠近目标。

两台 PiPER 机械臂共用一份程序。规划器知道几何、相机标定、初始姿势和任务模板，通过第一张图判断任务类别。它只能按需获得 384 × 384 RGB 图像。拼字和推移恢复沿用同一分支，分次拍五张俯视图。插笔、耳机入盒、转方块在执行动作前就拍完，随后在内部仿真中推演。旋转左侧视角不会改变输入。

“预演”时钟表示私有模型已经算到哪一步。“执行”时钟每次在第 272 行前进 2 毫秒。每行指令含 14 个执行器目标、动作阶段和物体编号。点双时钟可对比预演和执行两边的实际位置与目标。只有本局结束后打开详情，页面才读取历史判定。规划器不读取历史分数或轨迹。

“逐行执行”显示实际调用路径、源程序行号和当前数值。每次取图、预演积分、输出指令和场景积分都有停点。重复的插值和关节控制计算只选部分停点，同步优化器内部的重复调用计入所在操作。原文共 269 行，后面的六行属于评测器。

### 哪两处修改值得比较

[作者的迭代记录](https://github.com/Liu123215/HL-R6-RGB/blob/d3e2489bffaf289616c29b7260aa4a4a4428a871/dev/README.md)说明了前版四次 E 推移失败和抓点调整。切换开发组 R6b 和 R6 可以保留同一个开局，对照两处修改。

- 第 41 局的第 266 行把视觉修正门限从 12 毫米降到 3 毫米。对照 16.948 秒第 4 张图的 [R6b](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=b-41&cue=check-4-E#jepa4993) 和 [R6](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=p-41&cue=check-4-E#jepa4993)，本次 Chrome 中 E 的视觉中心与预测相差 6.45 毫米。R6b 保持预测，R6 触发修正。作者记录的最大落位误差从 6.021 毫米降到 0.807 毫米，评测上限为 6 毫米。
- 第 205 局的第 111 行在末尾补抓时走不同分支。[R6b](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=b-205&cue=regrasp#jepa4993) 额外用 408 拍靠近拍照，作者记录在 19,400 拍时超时。[R6](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=p-205&cue=regrasp#jepa4993) 直接重抓，用 19,272 拍通过。

[216 个开发开局](pilot.csv)包含以往失败和刻意挑选的难例，全部与正式评测的 7,000 个种子分开。两处修改同时生效，配对结果不能单独证明每处修改的贡献。

### 怎么理解成绩

4,993 字节包括压缩包 4,586 B、加载器 123 B 和单局入口 284 B。全部展开后共 9,658 B，仿真器、素材、依赖和评测器另计。上表分别列出作者、原生复测和 Chrome 复测的通过数。每项任务的冻结组含 600 个普通开局和 600 个平移开局，再各加 100 个新开局。平移时，每个活动物体沿单独采样的方向移动 5 毫米。按[作者说明](https://github.com/Liu123215/HL-R6-RGB/blob/d3e2489bffaf289616c29b7260aa4a4a4428a871/NOTICE.md)，后 1,000 局由 Dot 在作者环境中执行。所有结果均限于公开的仿真条件。

逐局表格中的 `a` 表示作者发布的记录，`n` 表示原生复测，`w` 表示 Chrome。比如 `nw_schedule` 对比两次复测的取图时刻与视角，`nw_score` 对比完整评分字段，包含判定之外的测量值。组内行号从零开始。

原生复测使用作者的评测脚本和子进程。浏览器核对压缩包与源码后，在 Pyodide 执行原始计算逻辑，以协程替代进程管道，用 WebGL 生成相机图像，MuJoCo 4.2.0 Wasm 分别推进预演和评测，JavaScript 按原规则判分。渲染、求解器和浮点运算会带来差异。[逐局记录](trials.csv)将判定、时长、取图时序、动作阶段、指令摘要和评分字段分别比较。

[诊断结果](evidence.json)分开检查 21 局固定 RGB 输入、77 个相同视角的成像和网页实时逐行执行。固定输入时，规划器仍实时计算内部仿真和渲染。三份记录在 77,260,470 拍的逐局判定、总步数、取图时序和动作阶段上吻合。原生与 Chrome 的 25,200 帧中有 2 帧逐字节相同，没有一局的整条图像流或指令流摘要相同。固定输入的 21 局里，同一运行环境开启逐行记录前后指令摘要都一致。跨环境的最大关节目标差为 0.0008233 弧度，夹爪目标差为 0 毫米。77 帧同姿态重绘时，两端初始颜色掩码有 0 个像素不同。

浏览器全量评测时，预演阶段的重复调用合并记录。网页在第 260 行逐拍显示实际调用。我们逐步核查了 21 局评测和 4 局开发对照，共计 1,862,737 个事件。每局指令摘要、输入图像、纠偏和结果都与相应的浏览器记录吻合。实时播放时检查了 2,410 次可见变化，代码高亮和执行时钟均与仿真一致。

## Run the checks · 复测步骤

Use Chrome, Node 26 with Playwright Core 1.56.1 and Python 3.12.15 with the upstream dependencies. The native check uses GLFW on macOS. Linux uses the upstream EGL setting. Keep scratch data outside the website and start a local preview from the gallery root in a separate terminal.

在图库仓库根目录运行。原生复测需安装作者指定的依赖，macOS 使用 GLFW，Linux 按原版使用 EGL。临时数据放在网站目录外。在单独终端启动预览。

```sh
node tools/preview.mjs 4306
```

```sh
T=tools/hlr6
URL=http://127.0.0.1:4306/
D=$(mktemp -d)
SRC="$D/release"
git clone https://github.com/Liu123215/HL-R6-RGB.git "$SRC"
git -C "$SRC" checkout --detach d3e2489bffaf289616c29b7260aa4a4a4428a871
python3.12 -m venv "$D/py"
PY="$D/py/bin/python"
"$PY" -m pip install -r "$SRC/requirements.txt"
npm install --no-save --package-lock=false playwright-core@1.56.1
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
"$PY" "$T/audit.py" "$SRC"
"$PY" "$T/pilot.py" "$SRC" --history "$SRC/HL-R6-RGB-Public-Release.zip"
"$PY" "$T/native.py" "$SRC" "$D/native.jsonl" --all --witness "$D/witness"
node "$T/browser.mjs" "$URL" "$D/browser.jsonl" --all
"$PY" "$T/compare.py" "$SRC" "$D/native.jsonl" "$D/browser.jsonl" "$D" --panel "$D/outcomes.js"
node "$T/panel.mjs" "$D/trials.csv" "$D/outcomes.js"
"$PY" "$T/resets.py" "$SRC" "$D/reset.jsonl"
"$PY" "$T/resets.py" "$SRC" "$D/reset.jsonl" --browser "$D/browser.jsonl" --save "$D/resets.json"
```

For a quick check, run only the first 21 selected starts using the commands below with an empty scratch directory. The full batch can resume into the same files. Use a fresh directory after changing code or runtimes.

如需先跑 21 个代表性开局，可在全量批次前执行下列命令。之后全量命令会跳过已完成的开局。修改代码或运行环境后应换用新目录。

```sh
"$PY" "$T/native.py" "$SRC" "$D/native.jsonl" --witness "$D/witness" --witness-only
node "$T/browser.mjs" "$URL" "$D/browser.jsonl" --witness
"$PY" "$T/compare.py" "$SRC" "$D/native.jsonl" "$D/browser.jsonl" "$D" --partial
```

Run both development revisions, the paired interventions and the line-by-line checks with the full batch. The camera diagnostics supply local observations through a private Playwright route. The website does not bundle those observations.

完成全量批次后可比较开发版本、视觉干预和逐行执行。相机诊断通过 Playwright 的本地拦截传入固定观测，网站不携带这些观测。

```sh
for g in b p
do
  "$PY" "$T/pilot.py" "$SRC" --native "$D/pilot-native.jsonl" --revision "$g" --all
done
node "$T/browser.mjs" "$URL" "$D/pilot-browser.jsonl" --pilot --all
"$PY" "$T/pilot.py" "$SRC" --native "$D/pilot-native.jsonl" --browser "$D/pilot-browser.jsonl" --all --output "$D"
node "$T/panel.mjs" "$D/pilot.csv" "$D/pilot-outcomes.js"
"$PY" "$T/interventions.py" "$SRC" "$D/native.jsonl" "$D/browser.jsonl" "$D/interventions" "$URL" --save "$D/interventions.json"
"$PY" "$T/transport.py" "$SRC" "$D/witness" "$D/transport.json"
node "$T/identical.mjs" "$URL" "$D/witness" "$D/identical.json"
node "$T/optics.mjs" "$URL" "$D/witness" "$D/optics.json"
node "$T/steps.mjs" "$URL" "$D/steps.json" --witness --pilot
"$PY" "$T/evidence.py" "$D" "$D/evidence.json" --pilot
node "$T/ui.mjs" "$URL" "$D/ui.json" "$D/images" "$D/browser.jsonl"
node "$T/focus.mjs" "$URL" "$D/focus.json" "$D/images" "$D/pilot-browser.jsonl"
node "$T/auto.mjs" "$URL" "$D/playback.json" "$D/images"
```
