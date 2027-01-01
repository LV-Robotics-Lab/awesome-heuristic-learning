# Metal and PiPER open a hinged lid

[Run H1.5](../../docs/index.html#bimanual-hl) · [Recompute Trial 14](../../docs/index.html?sight=trial#bimanual-hl) · [Paired results](pairs-413.csv) · [Original project](https://github.com/caoandong/bimanual_hl/tree/5ef2e551013834c5b08f0bb1a9411218558f9f1c)

Metal braces the box while PiPER grips the loop, pulls the latch clear and sweeps the lid open. Both arms have to let go of the lid. The program also has to show that it can see the exposed rack from overhead and from a wrist camera.

## Compare releases and inputs

- [Layout 14, seed 7003](../../docs/index.html?layout=14&revision=r13&cue=unhook#bimanual-hl) starts with the simulated latch engaged. Select **Latch** for a close-up. **Run r12** starts a new episode with the same case. The revised simulation policy opens the lid here. [The r12 run](../../docs/index.html?layout=14&revision=r12&cue=end#bimanual-hl) stops after detecting slip. [The first release](../../docs/index.html?layout=14&revision=v1&cue=end#bimanual-hl) requests `T_world_plate` during its sixth decision. H1.5 removes that calibration field. The browser shows the original `KeyError` without supplying a pose or assigning a score.
- [Layout 22](../../docs/index.html?layout=22&revision=r13&cue=verdict#bimanual-hl) separates reaching the goal from proving it. Here r13 and r12 both reach approximately 180° and satisfy C1 on both platforms. Both refuse after failing to confirm Metal wrist geometry. Select **Values** to compare the policy’s estimate with the final lid speed, rack span and accepted cameras.
- [Layout 23 with r12](../../docs/index.html?layout=23&revision=r12&cue=collision#bimanual-hl) stops at the first displayed sample reporting arm contact. The episode ends with a refusal, but S is false. The auditor counted 119 arm collision ticks natively, 122 with the default browser build and 112 with the browser’s original 4.11 calipers. [Switch to r13](../../docs/index.html?layout=23&revision=r13&cue=end#bimanual-hl) for the same start.
- [Layout 31 with r12](../../docs/index.html?layout=31&revision=r12&cue=end#bimanual-hl) exposes a cross-platform discrepancy. Its seed is 10009. The native run ends with an unsafe trajectory, while the browser refuses sooner after finding a path outside the joint limits. For [v1](../../docs/index.html?layout=31&revision=v1&cue=end#bimanual-hl), the native run reaches a missing-key exception. In the measured Chrome run, v1 instead refuses after the wrist check.
- [Layout 37 with r13](../../docs/index.html?layout=37&revision=r13&cue=end#bimanual-hl) is the only change in task pass count. On seed 10015, the native run opens to 180°. Chrome reports a lost low brace after 52 actions, with the lid at 5.09°. A browser with different graphics hardware may follow either branch or another one.
- [Trial 14](../../docs/index.html?sight=trial#bimanual-hl) refers to the author's physical recording. This number is unrelated to simulation layout 14. Frozen r12 receives each recorded observation and computes a fresh command. Its command cannot affect the next input. No hardware adapter, live connection or motor endpoint is included.

The task is limited to `lid_open`. The original [score](https://github.com/caoandong/bimanual_hl/blob/5ef2e551013834c5b08f0bb1a9411218558f9f1c/hl/referee.py#L269-L321) has three relevant tests.

| Test | What the evaluator checks |
| --- | --- |
| C1 | Lid angle above 110°, speed below 10°/s, box tilt below 10°, clearance under 2 mm, peak open tilt below 25°, inside the table zone, no Metal–lid contact, no arm holding the lid at completion |
| S | The original physics audit over the whole trajectory, including prohibited contacts, discontinuities and motion limits |
| V | C1, a DONE action and valid claimed frames from overhead and a wrist, with a rack span of at least 60 pixels and valid pose and contact conditions at acquisition |

None of the 38 cases expects refusal. C2 and C3 in the output are constant placeholders for two inactive tasks. A refusal can be safe without passing. An exception before the referee runs has no verdict.

## Follow one decision

The browser runs the three released Python policy directories unchanged. The arena starts each case afresh from the resolved `EpisodeSpec`. It applies the release's camera, lighting, registration, contact and telemetry settings. It strips the five desk-object transforms from calibration. The runner rejects any unexpected `privileged_geometry` in an observation. **Versions** lists the three parameter sets and the current evaluator settings separately.

- The free 3D observer cannot generate policy inputs. An RGB thumbnail shows pixels delivered to Python and retains its acquisition time. It may be older than the arm state. **Values** lists camera frames in the observation and separately records which ones reached the state reader. The policy can discard images.
- **Step** inspects an executed source checkpoint within a decision or physics sample. **Lines** visits those checkpoints during playback. **Calls** shows actual Python stacks, reached lines, counts and selected locals. Generator resumes count as entries. Calls are grouped by stack and call site for the displayed sample. Internal standard-library and contract serialization calls are omitted. A check mark next to a parameter records a direct dictionary lookup observed via Python opcodes. Indirect and conditional keys may not be marked.
- The simulator integrates every 2 ms step. The display usually samples after 60 steps within a movement and at each action boundary. Pause at a sampled physics audit, then press **2 ms** to request one more integration if the motion continues. Values for drive, friction, MuJoCo and audit share that completed step. The policy does not see a fresh observation until the action returns. Earlier steps can be inspected without recomputing them. **Run to** and **Finish** advance the live program for any portion not yet visited.
- **Original** shows files from the pinned repository. **Explain** summarizes the highlighted branch. The adapter inserts suspension points in the surrounding arena, episode loop and record verifier. It does not edit policy bodies or inject success decisions.

## Independent results

The [revision tested](https://github.com/caoandong/bimanual_hl/tree/5ef2e551013834c5b08f0bb1a9411218558f9f1c) is `5ef2e551013834c5b08f0bb1a9411218558f9f1c` by Antonio Cao. The current simulation program is [r13](https://github.com/caoandong/bimanual_hl/tree/5ef2e551013834c5b08f0bb1a9411218558f9f1c/hl/policy). The two archived programs are [r12](https://github.com/caoandong/bimanual_hl/tree/5ef2e551013834c5b08f0bb1a9411218558f9f1c/releases/release_r12) and [v1](https://github.com/caoandong/bimanual_hl/tree/5ef2e551013834c5b08f0bb1a9411218558f9f1c/releases/release_sim_v1).

The original reports **21/22 golden and 14/16 development** for r13, with no unsafe outcomes. Our native check obtains both counts. The two earlier versions below are additional tests in that same H1.5 environment. The project's earlier v1 claim of 100/100 referred to an older simulator. Its two reported r12 hardware successes refer to physical trials 14 and 15. Only trial 14 is checked here.

| Program | Native golden | Chrome golden | Native development | Chrome development | Native / Chrome unsafe | Native / Chrome exceptions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| r13 | 21/22 | 21/22 | 14/16 | 13/16 | 0 / 0 | 0 / 0 |
| r12 | 19/22 | 19/22 | 1/16 | 1/16 | 2 / 1 | 0 / 0 |
| v1 | 0 passes | 0 passes | 0 passes | 0 passes | 0 / 0 | 26 / 25 |

The v1 exceptions precede a verdict. All other v1 runs return a safe refusal. Neither a refusal nor an exception counts as a successful opening.

The [upstream static audit](audit.json) reports 673 control and 453 vision logical lines for r13. The policy has 34 scalar parameters. This count excludes the evaluator, simulator, runtime and asset bundle.

The [source manifest](manifest.json) lists frozen directory digests. All 61 bundled text files were compared byte for byte against the pinned source tree.

The first 22 layouts are the exact frozen `lid_open` golden suite, in original order. Layouts 22–37 use the author's development generator, master seed 10000, 16 cases with `occupancy_modes=('lid_open',)` and `max_simulated_tips=0`. Layout numbers are zero-based positions in this combined list. They are not seeds, held-out test cases or counts of physical attempts.

In **111/114** native–Chrome pairs, the status agrees across four categories of pass, safe refusal, unsafe and exception. In 88 pairs both programs reached the referee, with the same criteria in 86. Another 25 pairs stopped at the same exception. One pair had an exception on only one platform. The only status changes were #31 r12, #31 v1 and #37 r13. Stopping reasons match in 108/114, phase order in 111/114 and complete sequences of camera requests with indices in 104/114. The full action digest matches in only **15/114**. Matching final verdicts can conceal different actions and contacts.

Chrome evaluated all 114 cases a second time with the [bundled 4.11 calipers](../../docs/index.html?layout=14&rect=411#bimanual-hl). The status counts were unchanged. The default build took 1,898,463 simulated ticks and the 4.11 build took 1,898,564. [Default paired cases](pairs-413.csv) · [4.11 paired cases](pairs.csv) · [4.11 counts](checks.json).

On #14, #31 and #37 we also repeated all three policies with line tracing on, once per caliper implementation. Within each build the traced result, action digest, physics counts, criteria, phase history and camera requests agree with the untraced run in all nine cases. Every sampled motion checks the simulation clock, contact count, 14 control values and the position of each moving geometry against the current solver arrays. A separate request advances exactly one 2 ms integration at a paused sample. [Default trace](traced-413.jsonl) · [4.11 trace](traced.jsonl).

### What changes with identical sensor inputs?

For #31 and #37, [a separate test](fixtures.py) captures the original native observation at every decision and validates the full command digest against the independent run. It then feeds those unmodified observations to a new policy, first in native Python and then in Chrome. The test includes 271 actions and two exceptions. Each measured input and its image bytes are checked before the policy runs. Neither those inputs nor their expected actions are used by the public simulator.

With [bundled OpenCV 4.11](fixed.json), all 273 calls agree on the action kind or exception and policy phase, with 136 exact digests. With [the 4.13 calipers](fixed-413.json), 273/273 outcomes match exactly. These are fixed-input diagnostics. During closed-loop execution, a new image or change in contact can lead to a different next observation.

In both browser closed loops, #31 r12 and #37 r13 both first differ from native at observation 1 and action 2. Their first action-kind differences occur at indices 35 and 50 respectively. The first discrepancy precedes the final contact or refusal by several decisions. The fixed-input comparison alone cannot identify a single cause of these final outcomes.

[Native runs](native.jsonl) · [Browser runs](chrome-413.jsonl) · [4.11 runs](chrome.jsonl) · [Aggregate counts](checks-413.json) · [Reset and camera differences](reset.json) · [UI checks](ui.json)

## Model and camera fidelity

The [portable models](../../docs/lab/bimanual-hl/models.js) come from the original arena's model construction, before episode-specific online initialization. The archive shares identical binary fields across 38 initial models. It removes filesystem paths and unused per-mesh ray acceleration structures. Body collision trees, geometric primitives, meshes, materials, textures, joints, solver settings and contact geometry are retained. There are no trajectory states, action tables or recorded camera feeds in the simulation package.

A second native MuJoCo instance loaded the compact models beside the originals. The same commands, changing actuator parameters and friction updates were applied simultaneously. Across **1,909,368 physics steps** the largest absolute difference in `qpos`, `qvel`, body positions and site positions was **0**. Contact counts agreed at each step. This tests the model packaging on native MuJoCo. The original standalone [contact audit](latch.txt) also passed 17/17.

The browser uses MuJoCo 3.6.0 compiled to WebAssembly with [a field binding](bridge.c). Python computes both arm drives and slip-dependent friction. The binding exposes the actual contact forces and Jacobians used by those routines. A WebGL2 renderer projects the returned `mjvScene` with its fixed calibrated eye, geometry, lights, texture coordinates, depth and shadows. The original Python observation model then processes the images. The separate orbiting observer uses the same scene transforms, omits the outer room and lights it for inspection. Its orange dots mark selected active gripper, latch and arm contacts.

The [reset check](reset.json) covers all 38 starts and all 20 settling steps per start. Across 760 comparisons the largest absolute joint-position difference was 2.17 × 10⁻¹⁹, velocity 8.33 × 10⁻¹⁷ and control 1.39 × 10⁻¹⁷. Clock and contact count matched. The first r13 RGB image supplied to Python had a mean absolute difference of 0.0997 on the 0–255 channel scale. Some 99.811% of channel values were within two levels, but no entire native image matched byte for byte. In 38/38 cases the browser reproduced its own first image with tracing enabled. The first image precedes either rectangle calculation.

Native tests used macOS arm64, CPython 3.11, MuJoCo 3.6.0, NumPy 2.4.3, SciPy 1.17.1, opencv-python-headless 4.13.0.92 and Pillow 12.1.1. Chrome 159.0.8154.113 used Pyodide CPython 3.14.2, NumPy 2.4.6, SciPy 1.18.0 and OpenCV 4.11.0. The simulation requires WebGL2 in a worker. A capability check selects SIMD fused multiply-add when supported and the scalar core otherwise. Camera rasterization, math libraries and contact dynamics can differ across devices.

## Recorded observations from the physical arms

[The author's trial directory](https://github.com/caoandong/bimanual_hl/tree/5ef2e551013834c5b08f0bb1a9411218558f9f1c/data/provenance_samples/trial_14) includes the r12 manifest, calibration, policy trace, Rust device log and 250 JPEGs. The ordinary browser check requests the first three files and only the ten JPEGs referenced by the policy observations, validating the SHA-256 of every file. If a file is missing, select a matching local copy. The optional [full-folder check](../../docs/index.html?sight=trial&ledger=1#bimanual-hl) reads the original `trial_14` directory on your device, including the device log and all 250 images. The page never uploads these files.

The pinned native [verifier](provenance.json) reproduced 65/65 canonical actions and verified 1,253 Rust entries. The recorded trace refers to 156 harness call IDs. The checked actions comprise 23 pose moves, 19 reachability checks, 11 gripper actions, 7 camera requests, 4 joint moves and one DONE. The [verifier](https://github.com/caoandong/bimanual_hl/blob/5ef2e551013834c5b08f0bb1a9411218558f9f1c/hl/scripts/verify_provenance.py#L554-L595) compares nine-decimal canonical action fields and their digests. A single changed action also changes subsequent rolling digests.

With the matching JPEG decoder and bounding rectangle calculation, **Chrome reproduces all 65 action digests and the final rolling digest** `f455295d407b5bbce41e02345ab315d51991b23ed32b54ed270c8025e2309ab9`. [The full-folder run](ledger-413-turbo.json) also validates all 1,253 device log entries. Adding those entries did not change any prediction.

Each row below runs the same verifier and the same frozen r12 policy twice, once with the policy inputs alone and once with the entire folder. The links open the corresponding live **Match** comparison. Numerical tolerance is the separate check in the author's code. It never replaces the strict test here.

| JPEG decoder | `minAreaRect` calipers | RGB byte matches | Exact actions | Within 10⁻⁶ | Strict result |
| --- | --- | ---: | ---: | ---: | --- |
| [libjpeg-turbo 3.1.3](../../docs/index.html?sight=trial#bimanual-hl) | 4.13 | 10/10 | [65/65](recorded-413-turbo.json) | 65/65 | Pass |
| [libjpeg-turbo 3.1.3](../../docs/index.html?sight=trial&rect=411#bimanual-hl) | 4.11 | 10/10 | [26/65](recorded-turbo.json) | 65/65 | Fail |
| [Pyodide Pillow 12.2](../../docs/index.html?sight=trial&jpeg=pillow#bimanual-hl) | 4.13 | 0/10 | [52/65](recorded-413.json) | 52/65 | Fail |
| [Pyodide Pillow 12.2](../../docs/index.html?sight=trial&rect=411&jpeg=pillow#bimanual-hl) | 4.11 | 0/10 | [26/65](recorded.json) | 52/65 | Fail |

All four runs agree on the action kinds. The first numerical mismatch in the three failed comparisons is at zero-based index 2. With both standard Pyodide components, the largest position-coordinate error is 0.713 mm and the largest orientation-coordinate error is 0.000725 rad. With the matching JPEG decoder alone, both errors fall below 10⁻⁶ in SI units. [Trial input and error summary](trial.json).

The browser keeps the original image-file verification and observation construction. For Trial 14 only, the optional decoder supplies raw RGB from the native Pillow build's [libjpeg-turbo version](https://github.com/libjpeg-turbo/libjpeg-turbo/releases/tag/3.1.3). The second switch uses [OpenCV 4.13.0's calipers](https://github.com/opencv/opencv/blob/4.13.0/modules/imgproc/src/rotcalipers.cpp) on the hull computed by the bundled OpenCV. It preserves the original coordinate and angle convention. With fused operations, all five output components matched native arm64 OpenCV on [4,096 independently generated hulls and 160 observed hulls](boxes.json). The unfused control matched 2,542/4,096 and 88/160 respectively. The source programs, action digest comparison and release parameters are unchanged.

## 双臂仿真与实机记录的区别

[从第 14 号仿真开局观察脱扣](../../docs/index.html?lang=zh&layout=14&revision=r13&cue=unhook#bimanual-hl)。Metal 夹住盒身，PiPER 先夹住锁扣再翻盖。选择「锁扣」近看接触，点相机缩略图查看送给策略的实际图像。观察用的三维相机不参与决策。「数值」区分双臂读数、视觉估计和独立计分器的真值。「版本」可以从原开局重跑 r12 或 v1，查看不同参数，以及最近一次决策中观察到的直接读取。动态键的读取可能不被标记。

物理引擎每步推进 2 毫秒。播放时按动作边界和每 60 个物理步抽样。单步查看当次调用中已经执行的程序行。在物理审查处暂停，可用「2 ms」继续一个物理步。支撑、夹扣、翻盖、视觉证明或中止分支取决于现场运行结果。切换版本会重建同一开局。

按同一份 H1.5 套件实跑三版。r13 在原生端通过 21/22 个回归开局及 14/16 个开发开局，Chrome 通过 21/22 和 13/16。r12 两端均通过 19/22 和 1/16，违规分别为 2 次和 1 次。v1 的旧环境成绩不可移用于此。当前环境移除了它会读取的标定字段，导致原生 26 次、浏览器 25 次异常，其余都是安全拒绝。

[第 31 号 r12](../../docs/index.html?lang=zh&layout=31&revision=r12&cue=end#bimanual-hl) 在浏览器较早拒绝，原生端被判违规。[第 37 号 r13](../../docs/index.html?lang=zh&layout=37&revision=r13&cue=end#bimanual-hl) 在原生端开盖，浏览器在盖角约 5.09° 时因支撑卸力拒绝。114 对中有 111 对最终类别相同，仅 15 对完整动作摘要吻合。若把这两组开局的原生观测固定下来，使用 4.13 旋转卡壳的浏览器可精确重算 271 条动作及 2 次缺键异常。这是同输入测试，不能替代浏览器自己生成观测的闭环实验。

[实机记录 14](../../docs/index.html?lang=zh&sight=trial#bimanual-hl) 与仿真开局 14 是两件事。这一模式读取作者记录的双臂读数和十幅照片，逐条执行冻结的 r12 程序。下一份观测来自记录，不会随预测变化。默认解码器和旋转卡壳组合复算的 65 条动作与累积摘要完全一致。核验页可独立切换两项实现，查看 26/65、52/65 等差异。若再选择作者的完整文件夹，可核对 250 幅照片和 1,253 条设备日志。文件仅在本机读取。此核验没有重新操控真机。

## Reproduce the checks

Use a clean checkout of the pinned upstream and the gallery's local Pyodide assets. The scripts use only simulation and recorded data. No hardware process is required.

```sh
root="$PWD"
src="/absolute/path/to/bimanual_hl"
testdir="$root/tools/bimanual-hl"
scratch="$(mktemp -d)"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1
git -C "$src" rev-parse HEAD
python3.11 -m venv "$scratch/venv"
. "$scratch/venv/bin/activate"
python -m pip install 'mujoco==3.6.0' 'numpy==2.4.3' 'scipy==1.17.1' 'opencv-python-headless==4.13.0.92' 'pillow==12.1.1'
nice -n 12 python "$testdir/manifest.py" "$src"
(cd "$src" && nice -n 12 python -m sim.verify_latch_physics)
(cd "$src" && nice -n 12 python -m hl.scripts.audit_recursive_zero_nn --hl-root hl --task lid_open)
nice -n 12 python "$testdir/native.py" "$src" --shadow all --inputs "$scratch/native"
```

Use Node.js 22.16+ with Playwright available. Set `CHROME` to a local executable or install Playwright Chromium. The test server binds only to loopback on a temporary port. The recorded-input check uses the checkout unless `BI_REMOTE=1` is set explicitly. Results are written in `tools/bimanual-hl` unless an output directory is supplied.

```sh
export BI_ORIG="$src"
mkdir -p "$scratch/frames"
nice -n 12 node "$testdir/compare.mjs" --all
nice -n 12 node "$testdir/compare.mjs" --all --rect
BI_INDICES=14,31,37 nice -n 12 node "$testdir/compare.mjs" --trace --single
BI_INDICES=14,31,37 nice -n 12 node "$testdir/compare.mjs" --trace --single --rect
BI_VERSIONS=r13 BI_CAPTURE="$scratch/frames" nice -n 12 node "$testdir/compare.mjs" --all --trace --first --reset
nice -n 12 python "$testdir/reset.py" "$src" "$scratch/native" "$scratch/frames"
nice -n 12 python "$testdir/report.py"
nice -n 12 python "$testdir/report.py" --rect
nice -n 12 python "$testdir/fixtures.py" "$src" "$scratch/fixed" --indices 31 37
nice -n 12 node "$testdir/fixed.mjs" "$scratch/fixed"
BI_RECT=1 nice -n 12 node "$testdir/fixed.mjs" "$scratch/fixed"
nice -n 12 node "$testdir/compare.mjs" --recorded
nice -n 12 node "$testdir/compare.mjs" --recorded --ledger
nice -n 12 node "$testdir/compare.mjs" --recorded --rect
nice -n 12 node "$testdir/compare.mjs" --recorded --ledger --rect
nice -n 12 node "$testdir/compare.mjs" --recorded --turbo
nice -n 12 node "$testdir/compare.mjs" --recorded --ledger --turbo
nice -n 12 node "$testdir/compare.mjs" --recorded --rect --turbo
nice -n 12 node "$testdir/compare.mjs" --recorded --ledger --rect --turbo
nice -n 12 python "$testdir/trial.py" "$src"
nice -n 12 node "$testdir/ui.mjs" "$testdir/ui.json"
BI_LEDGER=1 nice -n 12 node "$testdir/ui.mjs" "$testdir/ui-ledger.json"
BI_BAD=1 nice -n 12 node "$testdir/ui.mjs" "$testdir/ui-bad.json"
BI_REMOTE=1 nice -n 12 node "$testdir/ui.mjs" "$testdir/ui-remote.json"
```

The CLI flags `--rect` and `--turbo` opt into the 4.13 calipers and libjpeg-turbo respectively. The interactive page enables the 4.13 calipers by default, and uses libjpeg-turbo on Trial 14. The unflagged CLI retains the initial Pyodide configuration for comparison.

For one case, use `BI_INDICES=14 BI_VERSIONS=r13`. Add `--resume` to extend a partial sweep only if the same build and options are still in use. The native camera test needs an OpenGL context. The browser checks run a single isolated headless browser and a single worker. Camera previews and per-step arrays stay in scratch storage.

## Rebuild the browser assets

Run these only in a scratch checkout. The commands overwrite the local browser assets. They require the author's working tree, a C compiler, WASI SDK 35 and Git checkouts of MuJoCo and libccd containing the commits given in [build.py](build.py). Build the original physics version and both math variants together.

```sh
nice -n 12 python "$testdir/sources.py" "$src" "$mujoco"
nice -n 12 python "$testdir/models.py" "$src"
nice -n 12 python "$testdir/build.py" "$wasi_sdk" "$mujoco" "$libccd"
```

Rebuild the vision adapters with the same WASI SDK. The scripts verify the OpenCV source file and libjpeg-turbo source archive by SHA-256 before compiling.

```sh
curl --fail -L https://raw.githubusercontent.com/opencv/opencv/4.13.0/modules/imgproc/src/rotcalipers.cpp -o "$scratch/calipers.cpp"
curl --fail -L https://codeload.github.com/libjpeg-turbo/libjpeg-turbo/tar.gz/refs/tags/3.1.3 -o "$scratch/jpeg.tar.gz"
nice -n 12 python "$testdir/calipers.py" "$scratch/calipers.cpp" "$wasi_sdk" "$scratch/ordinary.wasm"
nice -n 12 python "$testdir/calipers.py" "$scratch/calipers.cpp" "$wasi_sdk" "$scratch/fused.wasm" --fuse --pack
nice -n 12 python "$testdir/boxes.py" "$scratch/contours.json" --src "$src"
nice -n 12 node "$testdir/boxes.mjs" "$scratch/contours.json" "$scratch/ordinary.wasm" "$scratch/fused.wasm"
nice -n 12 python "$testdir/jpeg.py" "$scratch/jpeg.tar.gz" "$wasi_sdk"
```

This software is based in part on the work of the Independent JPEG Group.

[Licenses, assets and browser changes](../../docs/lab/bimanual-hl/NOTICE.md)
A section of the original repository concerns physical equipment. None of the live control paths is loaded by this showcase.
