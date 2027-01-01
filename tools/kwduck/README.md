# MicroDuck · Yuan Kaiwen

[Run the two walks](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#microduck-kaiwen) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#microduck-kaiwen) · [Controller](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/walk.py) · [Experiment log](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/EXPERIMENTS.md) · [Post](https://x.com/Kaiwen66lc/status/2138860326074659049)

**Does removing a hip sine term make a better walker?** It raises the short-walk pass count. In the 133 pairs where both variants pass natively, median forward travel falls from 5.57 to 4.08 cm. Neither result establishes sustained walking or a reliable step off the mat.

**去掉髋部的一个正弦项，短程通过次数增加。** 原生复算中，两版都通过的 133 组，前进距离中位数从 5.57 降到 4.08 厘米。短程达标仍可能滑行、停在垫上或踩在两种地面之间。

## How to read the experiment · 看对照

Both panels run the same Python program in independent MuJoCo worlds. A uses the tuned coefficient −0.079. B changes only that coefficient to zero. Choose **To brake** to compute the 64 forward commands, then **Run to end** for braking. A stopped panel freezes at its own last sample. Use **Feet** to inspect sole contacts. The coloured dots mark the last solver contacts through the sole, with no force threshold. The gold line is 2 cm ahead of the starting base. Forward distance uses the initial heading.

两边都运行作者的 Python 步态，仿真状态相互独立。拍号从 0 开始。点「到刹车」看 64 拍前进结束、第一条制动指令算出的时刻，再点「运行到结束」看是否撑过 50 拍制动。触发保护的一边会停在自己的最后一拍。「双脚」视角的彩点表示上一次物理计算的接触点。黄色虚线在基座起点前 2 厘米处。可点击 A 或 B 跟踪对应的真实调用。

| Case · 开局 | What to watch · 观察点 |
|---|---|
| [Mat edge · 垫边](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#microduck-kaiwen) | In Chrome, A travels 8.79 cm then stops at tick 74. B travels 3.68 cm and brakes upright. Neither crosses. A 走得远却中止，B 制动成功但未跨出垫子。 |
| [Refit · 重标定](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kwFit=after#microduck-kaiwen) | Same pose 16 and seed 431504. A passes and B stops. Native A meets the wood criterion, Chrome A misses it. 同开局反转，跨界判定也出现平台差异。 |
| [Sensitive pair · 两个判定反转](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kwFit=after&kwPose=live22#microduck-kaiwen) | With start 22, native A finishes and B stops at 107. Chrome A stops at 102 and B finishes. 在「判分」页对照两端结果。 |
| [Tuning · 调参](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kwFit=after&kwPose=live15&kwPair=initial&kwSeed=fixed#microduck-kaiwen) | A uses the first constants. B uses the tuned set. Multiple coefficients change together. 仅限开发组，同时改变多项参数。 |

The original `walk.py` is 2,054 bytes. It uses 14 encoders, forward gravity, pitch rate and the requested speed. The program filters speed, alternates the knees over 16 phases and adjusts hip and ankle pitch from feedback. Each of 14 joint goals passes through two calls to `clip`. The benchmark adapter controls a separate jaw, scales and filters commands and queues them for the servo model. The nominal clock is 50 Hz. Measured packet jitter and 5 ms integration steps make 64 commands differ from exactly 1.28 seconds.

程序读取 14 个关节角、重力前向分量、俯仰角速度与速度指令。16 拍周期交替抬膝，髋、踝俯仰使用反馈，关节逐一限幅。外层适配器加入嘴部控制，再由电机模型和物理引擎推进。50 Hz 是标称频率，种子会改变采样间隔和噪声，64 拍的仿真时间不一定刚好是 1.28 秒。

## Simulation scores · 仿真判分

The [protocol](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/PROTOCOL.md) crosses three measured upright starts, two parameter sets, three surfaces and seeds 431501–431512. The corrected reset revisits these same seeds. The [first run](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/evidence/fresh.json) could initialize feet inside the mat. The [reviewed run](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/evidence/reviewed/fresh.json) also corrects support estimation on wood. Only the first use of the later seeds was unseen.

| Corrected reset · 修正版 | Published & native A | B | Chrome A | B |
|---|---:|---:|---:|---:|
| Mat · 垫上 | 51/72 | 63/72 | 48/72 | 63/72 |
| Wood · 木板 | 56/72 | 72/72 | 56/72 | 72/72 |
| Edge · 垫边 | 31/72 | 56/72 | 30/72 | 58/72 |
| All short walks · 短程合计 | 138/216 | 191/216 | 134/216 | 193/216 |
| Edge finish on wood · 末十次双脚仅触木板 | 1/72 | 0/72 | 0/72 | 0/72 |

A pass requires **over 2.00 cm** after rounding the distance at tick 64 to two decimals and no guard stop through 50 subsequent zero commands. Even a long slide can fail on braking. Edge completion separately requires both feet contacting wood alone at **all ten final samples** with no guard stop. The drop is 5 mm and the base starts 5 cm from the lip. The refit changes delay, gains, offsets and contact parameters together. The original and refitted dynamics are separate from the historical and corrected reset versions.

短程在第 64 拍沿初始朝向量距离，保留两位小数后须严格超过 2.00 厘米，且制动结束前不中止。跨界另判，要求最后十次采样每次都双足只接触木板且全程无保护中止。垫厚 5 毫米，基座开局离垫边 5 厘米。重标定改变电机延迟、增益、偏差与接触参数。「物理参数」和「地面初始化」是两个独立选项。修正版复用了已知种子。

- In native runs, removing the sine term gains 58 passes and loses 5. In Chrome it gains 61 and loses 2. Chrome and native agree on 414 of 432 individual short-walk verdicts.
- On development starts, the corrected native results are 10, 111 and 139 of 162 for initial, tuned and no-sine respectively. Chrome obtains 11, 109 and 138. The first tuning comparison changes several constants.
- The old reset yields 144 and 189 of 216 natively, 142 and 188 in Chrome. The separate benchmark that switches to a factory network for standing and braking is outside these runs.

[Per-trial results](results.csv) · [Matched counts](summary.json) · [Digests](sha256.json)

## What ran on the robot · 实机边界

**The real walks used an earlier table-based controller.** Its [feedback law](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/archive/controller.py) combines four local responses from 2,080 centres fitted to [Pollen model outputs](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/archive/NOTICE). All nine [setup attempts](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/evidence/setup.json) for the later hardware comparison reported current stops and zero timed packets. There is no hardware pass rate for the two scalar variants.

| Trial · 试验 | Packets | Effective drive | Alternating lifts | Projected odometry | Outcome |
|---|---:|---:|---:|---:|---|
| 13 | 51 | 0.94 s | 3 | 2.6 cm | One-second probe · 短探测 |
| 14 | 176 | 3.44 s | 11 | 24.6 cm | Heading drift · 偏航 |
| 15 | 270 | 5.32 s | 17 | 73.1 cm | Braking · 制动 |
| 16 | 201 | 3.92 s | 14 | 65.6 cm | Tipped at edge · 垫边倾倒 |

The **Hardware** panel checks the [published packets](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/evidence/hardware.json) on demand. It runs the [supervisor](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/archive/supervisor.py) and the original [scorer](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/archive/verify.py#L125) on 698 walking packets plus an initial standing sample per recording. Foot lifts use forward kinematics in a separate model and an alternating height difference above 4 mm for two consecutive samples. A long pass requires ≥9.8 s drive, >20 cm projected odometry, ≥16 alternating lifts in at least nine one-second windows, and gaps below 1.1 s. All three long attempts fail. Odometry can drift.

Native verification additionally rebuilt the four controller graphs, verified each digest, and compared each with its reference on 1,100 synthetic inputs. The maximum absolute action difference was 6.26 × 10⁻⁷. In [trial 15](https://github.com/KleinYuan/micorduck-hl/blob/8f5670ec397167060370f7ee9e97111a4f7ff876/sim/trial15.py), both 270-sample native simulations matched the published tracks within the author's tolerances. The nominal simulation predicted 37.5 cm and +14.8°, fitting the same trial gave 72.3 cm and −30.1°, and odometry measured 73.1 cm and −29.8°. That reconstruction used a different 6 mm mat. It tests a fit to one recording. [Hardware checks](hardware.json)

实机采用更早的查表反馈器，表格来自出厂网络的响应。网页「实机记录」用独立模型、原监督器和判分程序复核四段实机数据。可拖动读数，记录不参与左侧控制。第 13 次是短探测，三次长试全部未达十秒目标。第 15 次机载里程计给出 73.1 厘米，不能当作外部定位真值。6 毫米垫子的拟合用了同一次记录，不能视作独立样本。后续九次实机准备都在计时前因电流中止，短程仿真对照没有对应的实机通过率。页面没有设备连接或电机指令发送功能。

## Numerical checks · 数值核对

The two reset versions each have 432 later-seed trials and 486 development trials. Native CPython 3.12.15, NumPy 2.6.0 and MuJoCo 4.1.0 matched all 1,836 published metric dictionaries on Apple Silicon. Chrome 159.0.8154.113 used the same MuJoCo version, Pyodide 0.26.4, CPython 3.12.1 and NumPy 1.26.4. Browser contacts may diverge across systems.

- **Same inputs.** Across 180,684 native observations, browser and native joint goals differed by at most 1.1102230246251565 × 10⁻¹⁶ rad. The traced and plain Python functions agreed exactly on these observations. This isolates the policy from contact drift.
- **Closed loop.** The browser independently computed 180,465 control calls and 720,867 physics steps from its own state. The native runs used 721,726 physics steps. In each of the 1,836 browser runs the instrumented and plain variants had the same score dictionary, physics step count and final `qpos`. The two engines agreed on all initial poses and the substep clocks through the common part of each trial.
- **Trace.** An AST transform suspends the executing Python functions, including nested calls to `leg`, `goal` and `clip`. The stack comes from suspended generator frames. The trace shows selected executed expressions, tests and returns. It consolidates repeated visits within a sample and counts them. Original displays the loaded files. Seeking back starts a fresh execution. The drawing uses a separate MuJoCo kinematics buffer.
- **Scope.** The Chrome adapter translates the selected `MjSpec` edits to MJCF, calls the shared 4.1.0 WebAssembly engine, suppresses terminal formatting and skips the unused process-pool import. It loads the same BAM actuators, delay and timing code. It uses no factory network for these scalar walks. The read-only hardware panel scores packets. ONNX graph reconstruction and the separate trial 15 simulations run in the native check.

同输入核对把控制规律和物理差异分开。向浏览器原程序喂入 180,684 次原生观测，目标角最大差约 1.11 × 10⁻¹⁶ 弧度。闭环时浏览器完全使用自己的状态，计算 180,465 拍、720,867 个物理子步。1,836 局中，每局插桩版与未插桩版的浏览器终局指标、子步数和最终广义坐标都一致。原生与浏览器间的微小差别会放大，结果表保留不同判定和失败局。原始文件、程序执行和观测来自各自的对应设置。

## Reproduce locally · 本地复核

Use a separate scratch directory. The commands read public sources, run simulation and rescore recorded sensors. They do not contact a robot. Review the pins and licenses before fetching. From the gallery root, use Python 3.12 and a supported desktop Chrome installation.

```sh
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
export MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
work=$(mktemp -d)
src="$work/micorduck-hl"
git init -q "$src"
git -C "$src" fetch --depth=1 --filter=blob:none https://github.com/KleinYuan/micorduck-hl.git 8f5670ec397167060370f7ee9e97111a4f7ff876
git -C "$src" checkout FETCH_HEAD -- requirements.txt setup.sh walk.py archive sim evidence
sh "$src/setup.sh"
python3.12 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" tools/kwduck/prepare.py "$src" --output "$work/assets"
cmp "$work/assets/files.json" docs/lab/kwduck/files.json
"$py" -m pip install -r "$src/requirements.txt"
nice -n 12 "$py" tools/kwduck/native.py "$src" "$work/native" --historical --development --hardware
cmp "$work/native/hardware.json" tools/kwduck/hardware.json
```

Each native sample contains only the controller input, output, `qpos` and clock used for comparison. Keep these temporary sensor files outside the gallery. The preparation script verifies 103 source and model files. Its optional `--cache` output is private. Never publish that cache. The `--hardware-only` option to `native.py` skips the scalar suite.

Run `node tools/preview.mjs 4306` in a second terminal from the gallery root. Install `playwright-core` in the local tools environment. To keep the repository untouched, copy the verifier to a temporary directory with its own Node dependency. The browser needs access to the public pinned files described below.

```sh
cp -R tools/kwduck "$work/checks"
npm install --prefix "$work" --ignore-scripts --no-audit --no-fund playwright-core@1.56.1
nice -n 12 node "$work/checks/check.mjs" "$work/native" "$work/chrome" http://127.0.0.1:4306/
"$py" tools/kwduck/report.py "$work/chrome" "$work/results"
nice -n 12 node "$work/checks/ui.mjs" http://127.0.0.1:4306/
```

The first browser command resumes completed cases in its output directory. Use a new directory for a fresh measurement. The test harness is separate from the live worker. The page reads aggregate results and terminal native numbers only to display comparisons. No archived commands or poses drive the two robots.

`results.csv` reports the initial conditions, forward and wood decisions, final travel, guard, maximum goal delta at identical inputs and the first common input that differs by more than 10⁻⁹. Empty wood fields designate a different floor. `distance_cm` is the published score field, evaluated at the last available sample for an early stop. `finish_cm` is the final travel. `reference.json` contains only per-case terminal native scores. The UI regression checks the recorded Chrome version’s results, stack, sensor panel, mobile layout and route. A numerical mismatch on another platform merits investigation.

## Sources and rights · 来源与许可

- [KleinYuan/micorduck-hl](https://github.com/KleinYuan/micorduck-hl/tree/8f5670ec397167060370f7ee9e97111a4f7ff876) provides the original programs and data. This revision has no repository-wide license. The gallery retrieves the selected files directly from the pinned origin or its CDN mirror, checks sizes and SHA-256 before use, and does not redistribute the project’s Python sources, poses, sensor packets or footage.
- [Pollen Robotics MicroDuck](https://github.com/pollen-robotics/microduck_rl/tree/5cb94acc14fdaeca0e0e2b20e076b18761db0aaf) supplied the robot. Its 39 original mesh files are loaded on demand under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Credit © Pollen Robotics. The visual adaptation changes lights, floor materials, viewpoints and contact annotations. The adapted scene is licensed under the same noncommercial share-alike terms. [Model notice](../../docs/lab/kwduck/MODEL-TERMS.md)
- [Pollen’s MJCF and servo configuration](../../docs/lab/kwduck/LICENSE-Pollen.txt) and [Rhoban BAM](https://github.com/Rhoban/bam/tree/7aa9bb8c2d6d926fb60972e3de121893a3d7d6ec) are Apache-2.0. The small [bundle](../../docs/lab/kwduck/deps.bin) is a gzip concatenation of the unmodified files indexed under `vendor` in the [manifest](../../docs/lab/kwduck/files.json). [BAM license](../../docs/lab/kwduck/LICENSE-BAM.txt)
- The page shares the gallery’s [MuJoCo 4.1.0 build](../../docs/lab/vendor/mj41/), [Python loader](../../docs/lab/py312.js) and [Three.js](../../docs/lab/vendor/). Roughly 26 MB of original meshes and inputs, plus 26 MB of Python and NumPy, load on first use. Sensor records load only on request.

作者代码与数据在运行时从固定上游读取并校验。模型版权属于 Pollen Robotics，39 个网格按需获取，可视场景改编遵守 CC BY-NC-SA 4.0 的署名、非商业及相同方式共享要求。包中只随附 Apache-2.0 的模型描述、电机配置和 BAM 依赖及相应许可。
