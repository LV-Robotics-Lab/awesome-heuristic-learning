# Two PiPER arms and five RGB tasks · 双臂 PiPER 的五项视觉操作

[Po's Rust controller](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/src/lib.rs) runs inside a browser worker with MuJoCo 4.2.0 and a live camera. In **Tabletop → Po · Rust · RGB**, select a task, distribution and zero-based row number. The size of 38,671 bytes counts the complete UTF-8 source with comments and native interface.

在 **桌面操作 → Po · Rust · RGB** 中可切换任务、开局分布和从 0 开始的行号。浏览器工作线程运行 Rust 控制程序、MuJoCo 4.2.0 和实时相机。38,671 字节为含注释及原生接口的完整 UTF-8 源码大小。

## Published trials · 公开开局

Each cell gives the success counts in order **author / native rerun / Chrome**. Each task has 200 rows per distribution. The separate [held-out claim of 4,975/5,000](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/README.md#L70-L78) has no per-trial logs here and is excluded.

每格依次给出 **作者 / 原生复测 / Chrome 复测** 的通过局数。每个分布每项 200 局。另报的留出测试 4,975/5,000 缺少逐局记录，另计。

| Task · 任务 | Standard · 标准 | Perturbed · 加大扰动 | Development · 开发 |
|---|---|---|---|
| Letters · 拼字 | 200 / 200 / 200 | 200 / 200 / 200 | 200 / 200 / 200 |
| Cube · 方块 | 200 / 200 / 200 | 200 / 199 / 199 | 200 / 200 / 200 |
| Markers · 插笔 | 200 / 200 / 200 | 198 / 199 / 198 | 200 / 200 / 200 |
| Earbud · 耳机 | 200 / 200 / 200 | 198 / 198 / 198 | 200 / 200 / 200 |
| Recovery · 恢复 | 200 / 200 / 200 | 200 / 200 / 200 | 200 / 200 / 200 |
| All · 合计 | 1000 / 1000 / 1000 | 996 / 996 / 995 | 1000 / 1000 / 1000 |

The three sets of reports have 2,996, 2,996 and 2,995 successful trials. Native and author verdicts agree on 2,998/3,000. Chrome agrees with the author on 2,999/3,000 and with native on 2,999/3,000. Only 1,342 native and Chrome runs have the same command count, and 2,460 match all three camera counts. Verdict agreement alone does not establish identical trajectories.

原生与作者逐局判定相同 2,998/3,000，Chrome 与作者相同 2,999/3,000，与原生相同 2,999/3,000。其中原生与 Chrome 指令数相同的有 1,342 局，三路相机请求次数分别相同的有 2,460 局。判定一致仍可能经历不同轨迹。

The supplied [generator](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/benchmark/generate.py#L18-L56) regenerated the 3,000 public starts exactly. For the separate 5,000, the master seed 987654321 and count of 1,000 perturbed trials per task still leave two other split sizes unspecified. [Two examples](seeds.json) share 713 seeds and have 0 identical rows at the same index. Neither was scored as the author's test.

原生成器逐行还原了公开的 3,000 个开局，其中 2,995 个种子超出 JavaScript 安全整数范围，界面按十进制字符串处理。对单列的 5,000 局，主种子 987654321 与每任务 1,000 个扰动样本尚不能确定另外两组的数量。保持这两个已知条件，仅改开发和标准组的数量，两份示例清单共用 713 个种子，行号与内容同时相同的仅 0 行。未将任一清单作为作者留出组评分。

### What triggered the extra look? · 为什么程序会再看一次？

The Chrome controller selected its matching [Rust task branch](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/src/lib.rs#L353-L387) on all 3,000 starts. Both letter tasks enter the same function. It [waits and rechecks](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/src/lib.rs#L548-L565) when more than 140 pixels change by over 55 in summed absolute RGB difference. Immediately after a grasp attempt it [clears the comparison image](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/src/lib.rs#L640-L654). The number of waits and the number of physical displacements measure different events.

- Ordinary letters had zero outside moves. **232/600** still entered this wait at least once.
- Recovery had two outside moves per episode. **365/600** never entered this wait. Both groups completed all 600 episodes. Re-localization and pose correction remain available independently of the image-change threshold. This comparison alone does not isolate their individual contributions.

Chrome 在全部 3,000 局都选中对应任务分支。两种拼字任务执行同一个函数。若三通道绝对差之和超过 55 的像素多于 140 个，程序就会等待后再拍。抓取尝试结束后，代码还会清空比较底图。普通拼字没有外力干预，仍有 **232/600** 局触发这段等待。复原任务每局发生两次外力移位，反而有 **365/600** 局从未触发等待。两组均全部完成，帧差等待次数和移位次数应分开解读。程序还会从新图像定位并检查放置误差，本对照无法单独量化各机制的贡献。

[Trials · 逐局表](trials.csv) · [All comparisons · 对照统计](checks.json) · [Rerun margins · 失败边界](margins.json)

### Cases to inspect · 推荐对照

- [Earbud transfer](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=standard-0#pochen-jepa). Choose **Handoff** to stop just before the left fingers open. Compare the two actual finger positions with the last commands and the wrist image's capture time. 在[耳机入盒](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=standard-0#pochen-jepa)中点“双臂交接”，停在左爪松开前，核对指爪实测位置、指令与腕部图像拍摄时刻。
- [Cube #495](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=perturbed-495#pochen-jepa). The author's log passes. Native and Chrome register simultaneous elevated grips and a 90° turn but both fail. Native measured 49.23 mm and Chrome measured 46.52 mm of base drift against a 10 mm limit. [方块第 495 局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=perturbed-495#pochen-jepa)中作者记录通过。原生与 Chrome 都达到空中双爪夹持和 90° 转角，最终均未通过。原生测得底座偏移 49.23 毫米，Chrome 测得 46.52 毫米，超过 10 毫米门限。
- [Marker #350](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=perturbed-350#pochen-jepa). Native passes with a black-marker vertical component of 0.963. The author's log and Chrome fail. In Chrome the black marker's vertical component is about 0.958 against the strict threshold of 0.96. [插笔第 350 局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=perturbed-350#pochen-jepa)中原生复测通过，黑笔轴竖直分量为 0.963。作者与 Chrome 判定失败。Chrome 的黑笔轴竖直分量约 0.958，需大于 0.96。
- [Sorting #15](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=perturbed-15#pochen-jepa) entered the image-change wait 15 times with zero outside interventions in Chrome. [Recovery #10](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=standard-10#pochen-jepa) had two interventions and zero such waits. The RGB threshold is sensitive to changes in the image. Later localization and retries can recover a moved letter. Chrome 中[拼字第 15 局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=perturbed-15#pochen-jepa)无人移位，却触发了 15 次画面变化等待。[复原第 10 局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=standard-10#pochen-jepa)有两次移位，却没有触发该等待。帧差门限检测的是画面变化，后续定位和重试也能找回字母。
- Compare the [first development recovery case](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=dev-14#pochen-jepa) with [its frozen head image](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?layout=dev-14&sight=stale#pochen-jepa). 对比复原任务首个开发开局的[实时输入](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=dev-14#pochen-jepa)和[头部首帧冻结](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&layout=dev-14&sight=stale#pochen-jepa)。

## What the program can see · 程序能看见什么

The same Rust controller starts on all five tasks. It requests a 320 × 240 head, left wrist or right wrist RGB image. Otherwise it can send fourteen actuator targets and advance MuJoCo by 2 ms, or stop. Its internal `q` holds the last commanded target. Only a camera reply sends sensor data to Rust. The trial number, task, true pose, contacts and scoring state stay on the evaluator side.

五项任务共用同一段 Rust。每次调用可索取 320 × 240 的头部、左腕或右腕 RGB 图像，或发送 14 个执行器目标值，令 MuJoCo 积分 2 毫秒，也可结束。内部 `q` 记录上一组关节指令。只有索图时才会向 Rust 送入观测，任务、开局、真实位姿、接触和判分信息都保留在环境一侧。

- The head image arrives after 40 holds. The controller normalizes each channel by the median on a 380-pixel grid, tests the blue table, yellow points and color span, then chooses its task routine. [Rust dispatch](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/src/lib.rs#L352-L391)
- Earbud transfer uses a wrist view of the case and one of the loose bud. The cube program uses only the head camera. Marker insertion pauses to limit swing. The letter routine can ask for more images, detect changes and retry. Ordinary letter sorting and recovery share that branch.
- 先保持 40 步，索取头部图像，按每通道 380 个采样点的中位数归一化。程序用桌面蓝色、黄色点数及彩色区域宽度选择分支。耳机分支分别用两路腕部图像定位空槽和待拿耳机，转方块只用头部图像。插笔时会停下来等笔稳定。拼字与两次移位恢复共用同一分支，可复拍、检测变化和重试。

The large view lets you orbit the workcell. Its goal markers and intervention arrow exist only for the viewer. The inset shows the latest bytes requested by the program and the time of that exposure. **Mask** colors pixels accepted by the most recently completed Rust scan. The outline bounds the scanned region. Enlarge the inset and hover to inspect an input pixel. The finger bars open a joint table. It reads the pending Rust request on a send operation and the actuator targets at all other stops. **Next image** continues through actual controls until the next camera reply or the end. The named milestone starts a fresh run and switches to a close view on reaching the event. **Wide** returns to both arms. In Letters, **Frame Δ** stops at the first threshold crossing or the second comparison at line 554, whichever occurs first. The overlay recomputes the changed pixels from the corresponding head images, and is available only when its count matches Rust. **Run to end** advances the current run.

主视图可旋转，目标提示和移位箭头只供观察。左上角保留最近一次请求的图像和拍摄时刻。**掩码**给最近一次 Rust 扫描中选中的像素着色，矩形表示扫描范围。点图放大后，移动指针可查看具体像素的 RGB。点指爪色条可查看每个关节的读数和目标，发送一行暂停时显示待写入的 Rust 请求，其他时刻显示执行器当前目标。**下一帧图像**沿当前轨迹继续计算到下次返回图像或结束。任务事件按钮从头计算，遇到指定事件会停下并切换近景，点“全景”恢复双臂构图。拼字任务里的**帧间变化**会停在第 554 行首次超过门限或第二次比较的时刻，取先到者。界面使用实际的两次头部图像复算每个变化点，计数与 Rust 相同才显示。**运行到结束**从当前位置完成本局。

The stepper stops on the numbered Rust expressions and on the evaluator operations shown below them. Each high-level call comes from a live function entry. To avoid crossing the Wasm boundary once per pixel, the angle, classification and projection helpers send the first call in each suspension interval and count every invocation. A scan reports the whole accepted region when the loop exits. **Original** displays the complete upstream `lib.rs` including its native API. The Python statements at the bottom of the trace identify the corresponding worker operations.

逐行功能会停在带行号的 Rust 表达式和下方评分环境的执行步骤上。调用来自运行时的函数入口。角度、颜色分类、反投影三个高频函数在相邻暂停点间显示首次调用，累计次数包含每一次调用。扫描循环结束时汇总选中的像素。**原始代码**展示完整上游 `lib.rs`，包括原生接口。执行列表末尾的 Python 语句标明工作线程中对应的环境操作。

### Scoring · 评分

The [official scorer](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/benchmark/scene.py#L281-L428) checks lift and grip conditions every ten simulator steps. At the end both tips must be above 120 mm, with no robot–prop contact. Prop speed, finite state and MuJoCo warnings also matter. The limits are 30,000 controls and 100 exposures.

[原版评分器](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/benchmark/scene.py#L281-L428) 每十个物理步检查抬升高度和夹持条件。结束时两侧爪尖须高于 120 毫米、机械臂与道具无接触，物体速度、数值状态和 MuJoCo 警告都要合格。单局上限为 30,000 条控制和 100 次实际曝光。

| Task · 任务 | Key conditions · 主要条件 |
| --- | --- |
| Letters · 拼字 | Lift all four above 50 mm. Finish flat within 5 mm and 5° of each target. 四块都要高于 50 毫米，最后平放，位置偏差小于 5 毫米，转角误差小于 5°。 |
| Recovery · 移位恢复 | Apply the same letter tests after two actual interventions on one block. 同一字母须实际经历两次移位，同时满足拼字条件。 |
| Cube · 转方块 | Two simultaneous opposite grips above 70 mm near the quarter turn. Finish within 5° of 90°, base upright within 10 mm of its start. 接近四分之一圈时双爪须同时夹住上下两部分，方块中心高于 70 毫米。最终顶层转角距 90° 小于 5°，底座直立，距起点小于 10 毫米。 |
| Markers · 插笔 | Lift each above 155 mm, settle inside a standing cup at 64–74 mm height, under 26 mm radius, vertical component above 0.96. 两笔都要高于 155 毫米，最后杯子直立，笔中心高度介于 64 与 74 毫米，距杯心小于 26 毫米，笔轴竖直分量大于 0.96。 |
| Earbud · 耳机 | Lift above 60 mm. Seat both buds upright to under 2.5 mm on each axis and under 1 mm height error. Lid under 5°. 散落耳机须提至 60 毫米以上，两只耳机竖直入槽，横纵向误差各小于 2.5 毫米、高度误差小于 1 毫米。盖角绝对值小于 5°。 |

### Browser boundaries · 浏览器移植范围

[build.py](build.py) verifies the unmodified [Rust source](../../docs/lab/pochen-jepa/lib.rs.txt) and retains the decision body through line 779. [transport.rs](transport.rs) replaces thread and C bindings with cooperative suspend/resume calls and adds observation probes. Binaryen Asyncify preserves the Rust call stack. The camera noise generator is compiled separately. The native comparison uses the original Rust thread, C ABI, Python harness and MuJoCo renderer.

[pack.py](pack.py) exports one MuJoCo 4.2.0 model per task from the author's own rig and stores only start data for each selected trial. The worker restores free and fixed body poses, randomizes the model and advances the complete dynamics on every command. It reuses this site's [PiPER simulator](../../docs/lab/jepa2265/simulation.js), [scoring code](../../docs/lab/jepa2265/scene.js) and [WebGL camera](../../docs/lab/jepa2265/optics.js). Surface normals, antialiasing, spotlight attenuation and omitted cast shadows can alter RGB. Native and Wasm arithmetic can differ. Even with identical starts, the closed loops can issue different commands.

[build.py](build.py) 核验上游源码，保留第 779 行及之前的决策逻辑。[transport.rs](transport.rs) 用可暂停和恢复的调用替换原生线程及 C 接口，加入观测探针。Binaryen Asyncify 保留 Rust 调用栈。相机噪声由独立模块生成。原生对照保留上游 Rust 线程、C 接口、Python 环境和 MuJoCo 渲染器。

[pack.py](pack.py) 从作者的工作台导出每项任务的 MuJoCo 4.2.0 模型，每局仅存初始数据。工作线程按选定开局恢复自由体和固定件的位姿，执行环境随机化，每条指令都推进完整物理。沿用站内 PiPER 物理接口、评分与 WebGL 相机。表面法线、抗锯齿、聚光衰减和省略的投影阴影会影响像素。原生与 Wasm 数值运算也可能有差异。同一开局的闭环可能产生不同指令。

### Independent checks · 独立核验

- All five official [benchmark tests](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/benchmark/test_benchmark.py) passed with the native library in this setup.
- All 3,000 starts matched the Python digests for the initialized model parameters, camera positions, qpos, commands, mocap state, trigger and sampled random draws. Six test streams matched Python lighting and NumPy noise and clipping on 600 complete test frames. 20 runs in fresh Chrome workers matched the corresponding batch runs, including the first camera digest and all recorded results except wall time.
- [All 3,000 native image streams](alignment.json) were computed again with the unmodified Rust controller. Native reports repeated exactly on 3,000 trials. On the same images the Node Wasm controller matched the camera, step and stop schedule in every trial. The 46,830 camera replies led to 28,271,366 commands. Of 395,799,124 scalar targets, 364,250,260 matched exactly and the rest differed by at most 2.665e-15. Line stops on and off gave identical command hashes. The browser generates its own images in the separate closed-loop evaluation. [Per-trial errors](alignment.csv)
- [Identical image inputs](identical.json) separated target arithmetic from rendering. On 20 complete native traces, Wasm in Node requested the same 281 RGB frames at the same steps and generated 183,485 actions. Across 2,568,790 scalar targets, the largest absolute difference was 1.78e-15. Enabled and disabled line stops produced identical target bytes.
- [Camera check](optics.json) used native geometry and camera transforms solely in a test harness. Across 281 images, 69.71% of channel bytes matched, with mean absolute difference 0.6574 on a 0–255 scale. This camera check uses the same poses. It says nothing about the position the policy will reach in a separate run.
- [Control experiments](negative.json) start from the first development row of each task. The original program with live vision succeeds on all five. Holding the initial state and feeding constant gray RGB at 128 each fail all five. Freezing the first head image also fails recovery. Wrist images remain live under this last intervention.
- [Stepper](steps.json) checks resets, masks, source line numbers, camera timing, nested calls, command counts, milestones and terminal scores on 20 episodes. [UI checks](ui.json) drive the actual gallery controls, including the raw source, input bytes, pause, reset, mask and milestone buttons.
- [Automatic display](auto.json) uses the ordinary play button without seeking. Five runs across all tasks showed 97 camera replies at the requested simulation times. Step counts, image-change waits and results agreed with the batch run.

原生环境通过作者全部五项单测。第二次原生实跑的 3,000 份报告与首轮一致。这次将 46,830 次相机返回的实际 RGB 交给 Node 中的 Wasm，3,000 局的相机编号、请求时刻与终止时刻全部吻合。28,271,366 条指令共 395,799,124 个目标值，364,250,260 个完全相同，最大绝对差 2.665e-15。开关行级停顿所得指令哈希全部相同。此项核对隔离了渲染差异，另列的 Chrome 闭环始终自己生成图像。

全部 3,000 个开局的初始化参数、位姿、控制、相机与随机数样本通过对照，另核验了 600 幅测试图的照明、像素噪声与截断。20 局原生图像逐幅输入 Wasm 后，相机编号和时刻均相同。183,485 条动作的 2,568,790 个标量目标最大绝对差为 1.78e-15，开关行级探针不影响输出字节。同位姿单独核对 281 张图，69.71% 的通道字节相同，平均绝对差 0.6574，量程为 0 至 255。相机检查只使用相同位姿，不代表单独闭环得到相同动作。五项各取首个开发开局，实时图像均通过，静止与纯灰输入均失败。冻结头部首帧、保留实时腕部图像时，两次移位恢复也失败。

另在 20 局逐步检查了掩码、函数调用、源码行号与评分。用通常的播放键各跑一项，不跳转。97 次取图均在请求时刻显示，终点步数、帧差等待次数与判定和批处理一致。

### Reproduction · 复核方法

Run `python -B tools/pochen-jepa/verify.py` for an offline check of the packaged model and program hashes, starting rows, seed joins, camera counts and reports. It does not repeat the simulations. The following commands rebuild the programs and rerun the trials.

用 `python -B tools/pochen-jepa/verify.py` 可离线核对模型和程序哈希、开局与种子、相机请求数和各份结果之间的一致性。重新编译和运行各局请使用下方命令。

Reference setup on Apple silicon with macOS 27.3.1, CPython 3.12.15, NumPy 2.4.6, MuJoCo 4.2.0, rustc 1.90.0, Binaryen 125, Node 26.15.0, playwright-core 1.56.1 and Chrome 159.0.8154.113. Run from the gallery repository root in a disposable checkout with Python dependencies installed. Chrome runs headless with SwiftShader using an empty profile. Playwright allows only same-origin preview requests. Use the branch's full gallery files, including `tools/jepa2265` and the local MuJoCo Wasm runtime.

以下命令在本图集根目录执行。建议使用独立副本，先准备对应版本的 Python、Rust、Binaryen、Node、Playwright 和 Chrome。在正式复核中仅启动一个评分工作线程。测试脚本使用临时浏览器配置，只请求本地预览站点。下方的开局编号从 0 开始。

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 BINARYEN_CORES=1
export PYTHONDONTWRITEBYTECODE=1
export MUJOCO_GL=glfw  # macOS
T=tools/pochen-jepa
W=$(mktemp -d)
CHECKOUT="$W/jepa"
git clone --filter=blob:none --sparse https://github.com/pochenai/jepa.git "$CHECKOUT"
git -C "$CHECKOUT" sparse-checkout set src benchmark reports
git -C "$CHECKOUT" checkout --detach dd550e4c0ac5128033f4c585c84a1679c9c413e8
rustup target add --toolchain 1.90.0 wasm32-unknown-unknown
export RUSTC="$(rustup which --toolchain 1.90.0 rustc)"
LIB="$CHECKOUT/target/release/libjepa_policy.so"
mkdir -p "$CHECKOUT/target/release"
"$RUSTC" --edition=2021 --crate-name jepa_policy --crate-type cdylib \
  -Copt-level=3 -Clto=yes -Ccodegen-units=1 -Cstrip=symbols \
  "$CHECKOUT/src/lib.rs" -o "$LIB"
(cd "$CHECKOUT" && python -m unittest -v benchmark.test_benchmark)
python "$T/seeds.py" "$CHECKOUT" > "$W/seeds.json"
python "$T/pack.py" "$CHECKOUT" --audit "$W/starts.json"
python "$T/build.py" --wasm-opt "$(command -v wasm-opt)"
python "$T/noise.py" "$CHECKOUT" > "$W/noise.json"
node "$T/noise.mjs" "$W/noise.json"
python "$T/native.py" "$CHECKOUT" "$W/native.jsonl" perturbed standard dev --library "$LIB"
python "$T/align.py" "$CHECKOUT" "$LIB" "$W/native.jsonl" "$W/alignment.jsonl" --out "$W"
```

Start the local server with `node tools/preview.mjs 4306` in another shell. Use the same variables as above. Each full pass appends JSON lines and skips completed keys. Use a fresh output file if any software, environment or setting changes.

另开终端以 `node tools/preview.mjs 4306` 启动本地服务，在原终端继续。整批评测逐行追加，可以从中断处继续。代码、环境或配置有改动时请使用新的输出文件。

```sh
URL=http://127.0.0.1:4306/
set -- standard-0 standard-1 standard-6 standard-10 standard-15 \
  perturbed-0 perturbed-1 perturbed-2 perturbed-13 perturbed-15 \
  perturbed-94 perturbed-350 perturbed-495 perturbed-684 perturbed-856 \
  dev-0 dev-3 dev-4 dev-6 dev-14
python "$T/native.py" "$CHECKOUT" "$W/sample.jsonl" "$@" --library "$LIB" --witness "$W/witness"
node "$T/identical.mjs" "$W/witness" > "$W/identical.json"
node "$T/optics.mjs" "$URL" "$W/witness" "$W/optics.json"
python "$T/negative.py" "$CHECKOUT" "$LIB" > "$W/negative-native.json"
node "$T/negative.mjs" "$URL" "$W/negative-native.json" "$W/negative.json"
node "$T/step.mjs" "$URL" "$W/steps.json" "$@"
node "$T/browser.mjs" "$URL" "$W/browser-starts.jsonl" --audit "$W/starts.json"
node "$T/browser.mjs" "$URL" "$W/fresh.jsonl" --fresh --probes "$@"
node "$T/browser.mjs" "$URL" "$W/chrome.jsonl" --probes
VERSION=$(node --input-type=module -e \
  "import {launch} from './$T/browser.mjs'; const {browser}=await launch('$URL'); console.log(browser.version()); await browser.close()")
python "$T/compare.py" "$CHECKOUT" "$W/native.jsonl" "$W/chrome.jsonl" \
  --audit "$W/starts.json" --starts "$W/browser-starts.jsonl" --fresh "$W/fresh.jsonl" \
  --version "$VERSION" --out "$W" --site "$W/site"
python "$T/margins.py" "$CHECKOUT" "$LIB" "$W/checks.json" "$W/margins.json"
node "$T/ui.mjs" "$URL" "$W/ui.json" "$W/chrome.jsonl"
node "$T/auto.mjs" "$URL" "$W/auto.json" "$W/chrome.jsonl"
```

`align.py` repeats each native trial and waits for Node to check that trial’s RGB and command buffers before moving on. It saves only comparison statistics, with an error threshold of 10⁻¹¹. The witness directory is temporary and used only by the two isolation checks. `compare.py` emits a compact `reference.js` for retrospective comparisons, loaded only after a live verdict. Keep test frames, native transforms and raw target arrays outside the site's public files. Save seeds as decimal strings when opening the CSV in a spreadsheet.

`align.py` 每完成一局原生仿真，就等待 Node 核对本局 RGB 与指令，之后再开始下一局。仅保存对照统计，误差门限为 10⁻¹¹。临时见证数据仅供两个隔离测试使用。`compare.py` 另生成只含对照信息的 `reference.js`，界面在现场判分后才加载。核验图像、原生变换与指令数组不属于网页文件。用表格程序打开 CSV 时，请将种子列设为文本，以免丢失十进制低位。

### Sources and notices · 来源与许可

- [Po's announcement](https://x.com/pochenai/status/2138903989496488126), [fixed repository](https://github.com/pochenai/jepa/tree/dd550e4c0ac5128033f4c585c84a1679c9c413e8), [Chinese notes](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/README-ZH.md) and [file digests](pin.json).
- Controller, model definitions, evaluation and published trials from pochenai/jepa. © 2026 PO, [MIT notice](../../docs/lab/pochen-jepa/LICENSE-PO.txt). [The original rig](https://github.com/pochenai/jepa/blob/dd550e4c0ac5128033f4c585c84a1679c9c413e8/benchmark/rig.py#L1-L6) credits the [AgileX PiPER model](https://github.com/google-deepmind/mujoco_menagerie/tree/main/agilex_piper) for kinematics, limits and inertia. © 2024 RosenYin, [MIT notice](../../docs/lab/pochen-jepa/LICENSE-PiPER.txt).
- Rust's [copyright notice](https://github.com/rust-lang/rust/blob/1.90.0/COPYRIGHT), [MIT](../../docs/lab/pochen-jepa/LICENSE-Rust-MIT.txt), [Apache 2.0](../../docs/lab/pochen-jepa/LICENSE-Rust-APACHE.txt), [standard library notices](COPYRIGHT-library.html.txt) and the gallery [MuJoCo license](../../docs/lab/vendor/mujoco-LICENSE.txt).
- 以上链接给出作者声明、固定版程序与评测数据、机械臂参数来源及相关许可证。原版用基本几何体构成双臂和夹爪。网页使用该构型，未嵌入作者录像。
