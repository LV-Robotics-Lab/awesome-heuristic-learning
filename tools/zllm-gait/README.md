# zLLM Gait · Berkeley Humanoid Lite

[Try the indoor circuit](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?play=0#zllm-gait) · [室内四段联程](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&play=0#zllm-gait) · [Original program](https://github.com/missionhub-oss/zllm/tree/10f2d01cf25f9429ed73275a2faa89aacc8b5723/demos/gait) · [Per-trial evidence](results.json) · [中文说明](#中文说明)

Chao Liu (Zevorn) wrote a 22-joint controller that can step over a hurdle, switch between walking and running, jump, then roll backward and get up. The [author's development video](https://github.com/missionhub-oss/zllm/blob/10f2d01cf25f9429ed73275a2faa89aacc8b5723/demos/gait/README.md) covers 26,801 cycles with Zephyr on a simulated AX650. This browser experiment runs the **Native** path at the pinned revision. Its circuit budget is **27,001 cycles**, or 108.004 simulated seconds. We did not test the virtual board, its deadlines or real hardware.

## Things to try

| Start | What to inspect |
| --- | --- |
| [Indoor 112, paused](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?play=0#zllm-gait) | Select **Run until… → Hurdle decision**. Compare the measured height with the later foot clearance. Continue to **Run mode** to inspect the width filter and the speed request. |
| [The same start with camera logging only](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?play=0&zCam=monitor#zllm-gait) | The detector still runs. Its output no longer reaches control. Compare the transition log and final distance with the default run. |
| [Jump 112](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?zGait=flat-jump-112&zTick=665#zllm-gait) | Inspect the measured joint, target and motor torque during flight. Follow the eight substeps and contact samples within one control cycle. |
| [Back roll 112](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?zGait=flat-roll-112&zTick=795#zllm-gait) | Rotate the observer or choose **Side**. Watch the forearms support the body. A full roll also requires getting back up. |
| [Outdoor 2304](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?zGait=outdoor-circuit-2304&zTick=21860#zllm-gait) | The solver has to compute over 87 seconds of simulation before opening here. On the test machine the browser stayed in CURL. The native simulation completed the roll. Look at **Checks → All checks** after finishing. |
| [Field run 104 at 25 Hz](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?zGait=field-run-104&play=0#zllm-gait) and [at 50 Hz](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?zGait=field-run-104&zHz=50&play=0#zllm-gait) | In **Checks → All checks**, find the last row of the flight table. Click the entry tick to recompute the moment the hip crosses into the finish section. Check the 0.5 ms support codes and compare the two camera rates. |
| [Flat 0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?zGait=flat-walk-0&play=0#zllm-gait) | After **Run to end**, open **All checks** and choose **Measure sway**. This optionally loads the gallery’s SciPy wheel, about 13 MB. The result describes this run only. |

**Step** defaults to one host operation. Select **Cycle**, **0.1 s** or **1 s** for longer intervals. Stepping over a C call runs its body to completion. **Calls** shows actual instrumented paths in first-entry order for the displayed cycle. × counts visits on a path. The highlighted line is the unique call site when available, otherwise the function entry. Fast playback highlights a visited policy branch in the latest displayed cycle. The timeline, scene, instruments and numbers all come from that stop, including held values from earlier exchanges. The inspector groups repeated visits and omits some arithmetic helpers. It is not a statement-by-statement debugger inside compiled code.

Select a call and its filename to read the corresponding source. **Explain** includes raw CAN words, the selected joint and all 22 axes, initial and active `struct goal` fields, a log of controller transitions, and the complete browser verdict. The last decoded input, last command and most recent camera analysis can have different timestamps. The first camera frame becomes eligible for the next command only *after* delivery. **Rays** overlays the latest geometric hits. The noisy measurements in the next report arrive later.

**Setup** changes the optical path, frame rate, motor plant or release slot. It always resets the world. Backward seeking and selecting a past transition recompute the intervening physics. Speed controls target a simulation rate. Actual wall time depends on the browser. No trajectories, images, contact samples, scored outputs or native commands enter the live controller. The inspector reads the native terminal results separately.

## Evidence

With the same initial conditions but separate sensor streams, **44 of 48 final verdicts agreed**. Both passed 24 times and both failed 20 times. The native Mac passed 27 cases and Chrome passed 25. Of the 32 default starts, 29 had the same verdict. The other 16 tests change one setting at a time. Field10 is a subset of the default starts. Both passed the same four of those ten. On walk 614993703 the native trial completed the motion but failed the gait test, while Chrome fell.

| Scenario | Native on arm64 | Chrome on arm64 |
| --- | --- | --- |
| Indoor circuit 112 | Pass, 35.184 m, four stages, roll 360.10° | Pass, 35.149 m, four stages, roll 360.13° |
| Indoor 112, camera logging only or off | Fail, 26.593 m, no switch to run | Fail, 26.686 m, no switch to run |
| Outdoor circuit 2304 | Pass, roll 360.08° | Fail, final rotation 81.43° |
| Journey circuit 104 | Pass, roll 360.00° | Fail, final rotation 81.50° |
| Field run 104, 25 Hz | Pass, one flight interval in the finish section | Fail, none there |
| Field run 104, 50 Hz | Fail, none there | Pass, one there |

The last four rows account for all four disagreements. Field run 104 illustrates how a small timing change can alter the flight test. The controller reaches the end of the course in both implementations. The run evaluator also asks whether both feet left the ground in the final section. The [author's development log](https://github.com/missionhub-oss/zllm/blob/10f2d01cf25f9429ed73275a2faa89aacc8b5723/demos/gait/iterations/README.md#L89) discusses this boundary in an earlier iteration.

The rows in [results.json](results.json) retain failures and disagreements. These settings cover different actions, overlapping seeds, previously used regression inputs and ablations. Counting successful runs in this table does not estimate performance on fresh draws.

### Which execution paths agree?

1. **Independent closed loops.** [native.py](native.py) invokes upstream `run.trial(..., "native", ...)` and checks its commit, policy, settings, ground and control clock. [compare.mjs](compare.mjs) starts the browser controller from reset in a fresh Chrome page with its own contact state, camera and sensor noise. We compare each shared tick up to the shorter run. The first difference in each channel is a one-based tick, zero-based 32-bit word index, native bits and browser bits. Position errors are in metres, joint errors in radians. Timestamps and CAN release schedules match.
2. **Same sensor packets.** In a separate controller instance, the checker supplies the original 640-byte reports and the native RGB pixels exactly when the camera pipeline delivers them. Both the instrumented and plain C builds run decoding, the image analysis and policy from a fresh state. We compare the 340-byte decoded observation, 66 requested float values, the packed 576-byte transmit buffer and any recorded camera and navigation fields. This isolates the controller from state drift. Across 480,579 native ticks the two builds matched all 40,849,215 observation words, 31,718,214 requested control values, 69,203,376 transmit words and all logged camera and navigation fields bit for bit. In the independent simulations, command words diverged on 427,951 of 466,433 common ticks. The Chrome runs comprised 466,492 decisions and 3,731,936 integrations.
3. **Same optical pose.** For every native exposure, an independent instance renders that pose again in the browser and executes the original C detector with the corresponding exposure-time observation. These browser images are used only for the optical check. In 47,653 captures the mean absolute error was 0.494 counts on the 0–255 channel scale. 72.31% of channels were identical and 97.54% were within two counts, with a maximum error of 255. At least one detector field differed on 19,744 of 46,578 delivered frames. For example, 752 surface labels and 208 hazard flags differed.
4. **Same trajectory, independent Python runtime.** CPython reads each browser history, constructs the arrays with the same adapter, and calls the original `GroundLog.finish` and `evaluate`. The checked numeric fields and exact nonnumeric checks include continuous stages and failures. All nonnumeric comparisons agreed. The largest absolute difference across 3,271 numeric fields was 2.8422 × 10⁻¹⁴.
5. **Substep isolation.** In [three separate tests](substeps.json), step 112 with each motor model and roll 112 with electric motors, Chrome received native reports and the original applied torque before each integration. All 60,024 substeps agreed exactly in position and velocity. Without replacing the torque, the first electrical difference appeared on substep two at 2.14 × 10⁻¹³ N·m. Even under the same commands and joint motion, differences in the electric drive's internal state grew to 0.462 N·m. The ideal plant produced identical torque under those conditions. Separately, the browser's NumPy noise generator differed from native NumPy on 20 of 21,464,496 values, by at most 8.89 × 10⁻¹⁶.
6. **Optional rhythm measurement.** [The development log](https://github.com/missionhub-oss/zllm/blob/10f2d01cf25f9429ed73275a2faa89aacc8b5723/demos/gait/iterations/README.md) reports a decrease from 19.1° to 3.6° for the median trunk roll range per cycle on flat seed 0. The cited speed coefficients of variation are 0.488 and 0.057. The browser can call the published [walking_metrics](https://github.com/missionhub-oss/zllm/blob/10f2d01cf25f9429ed73275a2faa89aacc8b5723/demos/gait/reference/smoothness.py) with the current simulated poses and contacts. It uses the original cycle detector and SciPy filtering. In the pinned native and Chrome trials on flat 0, respectively, we measured 3.483° and 3.491°, with speed coefficients of 0.06236 and 0.06205 over 27 cycles each. Running the two SciPy versions on the same Chrome output in seven cases gave a maximum absolute discrepancy below 1.25 × 10⁻¹¹. We have not reproduced the older controller or the historical board recordings.

**Compatibility.** In the same Chrome instance type on arm64 we also forced the scalar Wasm build on the indoor circuit, jump 112, outdoor circuit 2304 and both field run 104 cases. In all five comparisons the two Wasm builds produced identical SHA-256 hashes of their complete evaluator rows, spanning 68,910 cycles. This does not cover other browsers or CPUs.

**Where the motor discrepancy starts.** The [optional math check](math.mjs) feeds the first 64 native substep inputs through the original `electrical/drive.c` in isolation. The two electric trials share this opening sequence. The largest torque discrepancy was 0.208 N·m in the portable build. Supplying Darwin’s paired `__sincos` and exponential reduced it to 4.45 × 10⁻¹⁶ N·m or less. Adding the host hyperbolic tangent made all 1,408 torques identical. This explains the small initial difference for those inputs. The test cannot assign later falls to a single cause. None of these host substitutions are available in the gallery.

### Boundaries of this reproduction

- **Control and timing.** [build_wasm.py](build_wasm.py) reads the pinned Git blobs, verifies controller files against the native build manifest, and compiles the C17 policy, vision, servo, network and electric drive. The controller digest is `1f75533cc0b31a871dd60cc3ae5ed814210382b99d7bdc9663221968aa1d3a22`. The camera and planner cooperate on a fixed 4 ms clock via the original [Native interface](https://github.com/missionhub-oss/zllm/blob/10f2d01cf25f9429ed73275a2faa89aacc8b5723/demos/gait/communication/bridge.py). CPU response delay is zero. There are four 1 Mbit/s CAN links, a configurable 250 or 0 µs transmit phase and the sampled bus delay. The electrical plant uses a 10 kHz current loop and 20 kHz PWM. The gallery does not emulate QEMU virtual timers, Zephyr scheduling, DMA or board overruns.
- **Physics.** [scene.py](scene.py) runs the original parameter draws, terrain generator and initialization, including the payload, bias, initial attitude and independent moving terrain bodies. Models come from `mj_saveModel` with the original collision shapes. Each trial starts a new MuJoCo **3.17.0** instance. Eight 0.5 ms integrations follow each decision. The [Wasm adapter](host.c) shares earlier gallery build helpers for the ABI and elementary functions. It preserves double precision, adapts reduction order and uses the [fused multiply-add probe](../mj315/fused.c). Browsers without the needed relaxed SIMD rounding use the software path. Numerical differences can grow in the drive, contacts and feedback loop.
- **Sensing.** At reset NumPy regenerates noise, bias and acquisition timing. All readings are produced from live simulator state. The host ports IMU sampling and quantization, VQF attitude updates, four range beams, eight pressure channels and ground bookkeeping. The C policy gets sensors and delayed visual cues. It has no ground-truth base pose or route map. The **monitor** path runs vision for logging. **Off** suppresses captures and retains the mounted camera mass. The decoded fields, current and pressure are shown in controller order. Moving the observer never moves the physical camera.
- **Optics.** [art.py](art.py) exports MuJoCo scene geometry, materials, lights and textures. The 160 × 120 [software rasterizer](eye.c) uses the actual camera transform and the zLLM exposure and delivery schedule. Reduced visual meshes, shading, texture filtering, sky and rasterization differ from the native OpenGL pipeline. The separate Three.js observer can hide nearby decorative walls, extend the floor for viewing and mark a joint. None of these viewer choices changes contact geometry or the policy input.
- **Judging.** [bridge.py](../../docs/lab/zllm-gait/bridge.py) imports the original Python evaluator, extracts the camera scheduler and contact definitions with their source line numbers, and provides host arrays. On wasm32 the nanosecond interval is explicitly 64-bit to prevent overflow when multiplying sample indices. Body tilt over 45° or hip height below 0.245 m triggers a fall check after a complete cycle. During the roll the interval from 2 to 7 seconds inclusive permits inversion. A finished route can still miss the posture or human-reference gait tests. Field10 uses the [ten published inputs](https://github.com/missionhub-oss/zllm/blob/10f2d01cf25f9429ed73275a2faa89aacc8b5723/demos/gait/iterations/field10.json) with the pinned policy. These were used in development. The browser makes no claim to pass the hardware-timing conditions of `challenge.py`.

## Reproduce on macOS

The reference machine ran macOS 27.3.1 arm64, Apple Clang 21.0.0, CPython 3.12.15, NumPy 2.3.5, SciPy 1.18.1, MuJoCo 3.17.0, VQF 2.1.2 and fast-simplification 0.2.0. Chrome 159.0.8154.113 used Python 3.14.2, NumPy 2.4.6 and optional SciPy 1.18.0 through the existing gallery runtime. The checks used Node 26.15.0 and Playwright 1.62.1. Use an OpenGL-capable host for the original camera. Versions and floating-point math may affect trajectories.

Start in the gallery root with Git, a C17 compiler, [WASI SDK 35.0](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), Python 3.12 and Node. Use a separate temporary directory. The following helper checks out the pinned commits. Sparse checkouts skip the original video files. Supply any Git sparse patterns after the destination.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1
export TOOLS="$PWD/tools/zllm-gait"
export ROOT=$(mktemp -d)
export ZLLM="$ROOT/zllm" WALK_WORK="$ROOT/walk" WASI=/path/to/wasi-sdk-35.0
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$WALK_WORK/sources" "$WALK_WORK/src"

fetch_gait_source() {
  repo=$1
  revision=$2
  dest=$3
  shift 3
  git init -q "$dest" || return 1
  git -C "$dest" remote add origin "https://github.com/$repo.git" || return 1
  if [ "$#" -gt 0 ]
  then
    git -C "$dest" config remote.origin.promisor true
    git -C "$dest" config remote.origin.partialclonefilter blob:none
    printf '%s\n' "$@" | git -C "$dest" sparse-checkout set --no-cone --stdin || return 1
    git -C "$dest" fetch --filter=blob:none --depth=1 origin "$revision" || return 1
  else
    git -C "$dest" fetch --depth=1 origin "$revision" || return 1
  fi
  git -C "$dest" checkout -q --detach FETCH_HEAD
}

fetch_gait_source missionhub-oss/zllm 10f2d01cf25f9429ed73275a2faa89aacc8b5723 "$ZLLM" \
  '/LICENSE' '/NOTICE' '/demos/gait/*' '!/demos/gait/media/*' '!/demos/gait/iterations/*' \
  '/demos/gait/iterations/field10.json' '/src/drivers/ax650x/*' '/boards/shields/ax650x_sim/*'
fetch_gait_source HybridRobotics/berkeley-humanoid-lite-assets fc90fedd008b1e56a22e3c5221548d6b24f49707 \
  "$WALK_WORK/src/berkeley" '/LICENCE' '/data/robots/berkeley_humanoid/berkeley_humanoid_lite/mjcf/*' \
  '/data/robots/berkeley_humanoid/berkeley_humanoid_lite/meshes/*'
fetch_gait_source google-deepmind/mujoco 800a109a4bdd02cb60404d565db4ae16fb04a53b \
  "$WALK_WORK/sources/mujoco" '/LICENSE' '/include/' '/src/engine/'
fetch_gait_source dlaidig/vqf 86ba56bdd3158b9b05f9f9fe5596866ba326438c "$ROOT/vqf" '/vqf/cpp/*' '/LICENSES/*'
fetch_gait_source danfis/libccd 7931e764a19ef6b21b443376c699bbc9c6d4fba8 "$ROOT/ccd"

python3.12 -m venv "$ROOT/env"
export PYTHON="$ROOT/env/bin/python"
"$PYTHON" -m pip install -r "$ZLLM/demos/gait/requirements.txt"
npm install --prefix "$ROOT/test" playwright@1.62.1
export NODE_PATH="$ROOT/test/node_modules"
(
  cd "$ZLLM/demos/gait" &&
  "$PYTHON" -c 'import build;build.build(build.HERE / "policy",None,False,True)'
)
```

Compare the checked-in models, visuals, source archive and binary hashes. The native build above must finish before these steps. The Wasm command reads build helpers from this repository. Use `--write` only to regenerate the output deliberately. The optional bare build omits the path probes and is used only in testing.

```sh
nice -n 12 "$PYTHON" "$TOOLS/scene.py" "$ZLLM" "$WALK_WORK"
nice -n 12 "$PYTHON" "$TOOLS/art.py" "$ZLLM" "$WALK_WORK"
export PLAIN="$ROOT/plain"
build_gait_wasm() {
  nice -n 12 "$PYTHON" "$TOOLS/build_wasm.py" --wasi-sdk "$WASI" --work "$WALK_WORK" \
    --zllm "$ZLLM" --ccd "$ROOT/ccd" --vqf "$ROOT/vqf" "$@"
}
build_gait_wasm
build_gait_wasm --plain --out "$PLAIN" --write
```

Run the checks sequentially. Native inputs, poses and captures are private temporary test files removed after each comparison. The numeric checker starts a fresh headless Chrome instance for each case. The table is written only with `--write`. Without that flag the summary command compares its output with the committed reports and flags any numerical change, including platform drift.

```sh
nice -n 12 node "$TOOLS/check.mjs" "$ROOT/paired"
SCALAR=1 nice -n 12 node "$TOOLS/check.mjs" "$ROOT/scalar" 2 0 9 13 37
nice -n 12 node "$TOOLS/summarize.mjs" "$ROOT/paired" "$ROOT/scalar"
nice -n 12 node "$TOOLS/substeps.mjs" "$ROOT/substeps.json" --math
nice -n 12 node "$TOOLS/ui.mjs" "$ROOT/screens"
```

For a shorter check, pass explicit zero-based indices after the destination, such as `0 2 9 47`. The order is defined by [check.mjs](check.mjs). The summary compares full batches. The screen checks use a local read-only server and an isolated Chrome profile. The profile never interacts with a logged-in browser.

The optional `--math` switch targets macOS arm64 with Node’s [experimental foreign function interface](https://nodejs.org/api/ffi.html). It builds [paired.c](paired.c) with the local compiler and [motor-probe.c](motor-probe.c) with WASI SDK, checking the original drive sources against their digests first. Omit the switch on other systems. The substep comparisons run without host math imports.

[UI checks](ui.json) record the observed stops, mode changes and viewport tests. The tests exercise the full controller and the results panel, including bilingual navigation and compact display sizes.

## Source and redistribution

The [notice](NOTICE.txt) and [license files](../../docs/lab/zllm-gait/licenses/) describe the code, robot, dataset and toolchain. The [source ZIP](../../docs/lab/zllm-gait/source.bin) is also downloadable from **Original**. [pin.js](../../docs/lab/zllm-gait/pin.js) gives SHA-256 digests. The controller and experiment harness are Apache-2.0. The gallery's compiled Berkeley models, inertia data and visual meshes retain CC BY-SA 4.0. The human walking reference is an existing CC BY 4.0 derivative of the [Horst et al. walking dataset](https://doi.org/10.17632/svx74xcrjr.2), used only by the evaluator. See also their [2019 paper](https://doi.org/10.1038/s41598-019-38748-8).

## 中文说明

[运行室内 112](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&play=0#zllm-gait) · [只记录相机](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&play=0&zCam=monitor#zllm-gait) · [起跳](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&zGait=flat-jump-112&zTick=665#zllm-gait) · [户外后滚失误](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&zGait=outdoor-circuit-2304&zTick=21860#zllm-gait) · [平地 0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&zGait=flat-walk-0&play=0#zllm-gait)

这里把作者 Native 分支的 C17 控制器编译到 WebAssembly，直接计算 22 个关节的指令。每 4 毫秒读取一次惯导、测距、足底和手臂压力、编码器与电机数据。相机曝光时与同拍观测配对，送达后才有机会在下一拍生效。原 CAN 队列与驱动模型更新电流、力矩和温度，MuJoCo 3.17.0 每拍推进 8 个 0.5 毫秒物理步。操作者可以旋转外部视角，控制器只能接收它自己的传感器数据。

在“运行到…”中选“跨栏决策”，查看测高与放行码，再跳到“进入跑步”看滤波后的通道宽度。“调用”列出当前控制拍实际执行过的主要 C 路径和最终 Python 判定。× 为同一路径累计次数。默认单步停在宿主调用边界，C 函数内部执行到返回。点击调用和文件名可定位原始语句。数字来自当前停点，可能有沿用的上拍数据。在“讲解”中可查原始 CAN 报文、22 轴、目标参数、切换记录和判据。后退或定位到某一拍会从开局重新计算。实际播放速度由设备性能决定。

两端从各自的初始状态独立闭环运行，48 组中有 **44 组的最终判定相同**。24 组都过，20 组都未过。原生共过 27 组，Chrome 共过 25 组。测试含 32 个默认开局及 16 个单项设置变体，重复使用部分种子，不能据此估计新种子的通过率。

室内联程 112 两端均通过四段，原生和 Chrome 分别前进 35.184 米、35.149 米。让相机只记录或关闭后，两端都没切到跑步。户外 2304 与混合联程 104 的原生版本均完成后滚翻，Chrome 最终的净转角都只有约 81°。同一个多地表跑步 104 在 [25 Hz](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&zGait=field-run-104&play=0#zllm-gait) 和 [50 Hz](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&zGait=field-run-104&zHz=50&play=0#zllm-gait) 下出现相反的判定差异。双方均到达终点，区别在于进入末段后是否检测到双脚同时离地。点击末段进入拍，可从头计算至该时刻并核对每 0.5 毫秒的支撑状态。

把原生程序的相同观测包与相机图像送到单独的测试实例，带追踪和不带追踪的 C 版本在 480,579 拍上的 31,718,214 个指令值均逐位一致。独立闭环时，两端共有的 466,433 拍中，427,951 拍的指令存在至少一处差异。固定原生曝光姿态比较 47,653 帧，RGB 通道平均绝对误差为 0.494（量程 0–255）。用相同力矩单独核对 60,024 个物理子步，位姿和速度全相同。电驱仿真在第二个子步就出现微小力矩差异，见 [子步试验](substeps.json)。平地 0 的 27 个步态周期中，躯干侧摆范围中位数分别为 3.483°、3.491°。这两组数来自当前提交的仿真。同一台 Mac 的 Chrome 额外测试了 5 个开局设置（共 68,910 拍），强制使用标量 Wasm 后，各局完整评测输入的 SHA-256 均和加速版一致。

浏览器使用同一物理模型和原传感、控制时序。外观网格经过减面，160 × 120 头部相机使用独立 CPU 光栅化，渲染和原生 OpenGL 存在差异。驱动及接触的舍入误差也会随反馈累积。闭环失误按实际结果保留。原开发录像使用 QEMU 和 Zephyr，共 26,801 拍。当前代码的联程预算为 27,001 拍，网页采用固定时钟的 Native 路径，不包含虚拟主板时钟、线程调度、DMA 截止期或真机验证。Field10 是已用于开发的十组原始输入，限于回归对照。

原生与网页复测的数值、误差和故障见 [results.json](results.json)。对照脚本会单独提供相同传感包和图像以核对 C 计算，也会固定原生曝光位姿比较两种相机。只有离线核验脚本可以读取这批临时数据，交互页运行时没有读取轨迹的路径。授权见 [NOTICE.txt](NOTICE.txt)。机器人衍生几何和模型按 CC BY-SA 4.0 发布，离线评测使用的原作人体步态统计来自 Horst 等人的 CC BY 4.0 数据。
