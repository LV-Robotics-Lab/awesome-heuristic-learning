# Five robot tasks from RGB · 4,057 B

[Run the recovery example](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=recovery&shift=1&layout=0#giuliano) · [Original policy](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/policy.py) · [Protocol](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/METHOD.md) · [Full browser results](holdout.csv) · [Native and detailed comparisons](results.csv) · [Summary](checks.json)

Two Cartesian arms have to recognize the task from color alone. Try **Find J again** on Recovery, Shifted, #0. A separate paddle has pushed the blue letter out of place. At 4.93 s the fourth RGB image tells the program where J ended up. Select **Original** and step three times. The marker moves from the new position estimate in **policy.py** at line 49 to the grasp plan at 28 and its first command at 25. When the harness runs **trial.py** line 213, the clock advances to 4.94 s.

The dashed targets and orange displacement arrow appear only in the spectator view. Click **RGB** to inspect the actual last image, without guide marks. Rotating or zooming the spectator camera leaves that input unchanged. The arm labels give the current tick and length of each movement segment. The pinch reading is the strongest simultaneous two-pad grip in the last five physics substeps, measured at the weaker fingertip.

## Starts and original recordings

Each task has two independent sets of 500 starts. The shifted set widens the position ranges. Matching draw indices across sets do not imply matching seeds. The picker uses zero-based draw order within each set. The five uncut films use the first shifted start, selected before the draw.

| Task | Draw #0 seed | Author's recording |
|---|---:|---|
| [Letters](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters&shift=1&layout=0#giuliano) | 6444669527995886661 | [18.08 s](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/media/full/01-letters.mp4) |
| [Cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&shift=1&layout=0#giuliano) | 7283219223103901097 | [8.80 s](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/media/full/02-cube.mp4) |
| [Markers](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=markers&shift=1&layout=0#giuliano) | 7196383863912927705 | [6.32 s](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/media/full/03-markers.mp4) |
| [Earbud](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pod&shift=1&layout=0#giuliano) | 6969400308621247486 | [5.60 s](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/media/full/04-pod.mp4) |
| [Recovery](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=recovery&shift=1&layout=0#giuliano) | 8034088075148281280 | [26.96 s](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/media/full/05-recovery.mp4) |

The [release reel](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/releases/download/v1.0.0/five-tasks.mp4) joins these recordings. Each film's companion JSON and NPZ in [media/full](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/tree/0081bbf8f5d2354ab49f61babffc41308d26b0c8/media/full) supports an independent numerical comparison. The browser never reads those files or the published trial outcomes.

## Scope and measurements

- **Author.** The [released ledger](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/tree/0081bbf8f5d2354ab49f61babffc41308d26b0c8/evidence/final) reports 5,000/5,000 on Windows, with 500/500 in every task and split. The author built a simplified MuJoCo environment for these task ideas. This evaluates calibrated simulated gantries, flat RGB colors, fixed object shapes and a known goal row. Results apply to this world. They establish no performance on hardware, PiPER or Luna.
- **Independent native run.** On macOS arm64, the controller passed all 5,000 trials in the original environment with CPython 3.10.22 and MuJoCo 3.3.7. The verdict and number of control ticks agreed on every seed. Across 6,336,360 ticks the recovery paddle ran 1,476 times. Maximum measured penetration was 0.9392 mm. At the recorded exposure times, 15,578 of 16,222 RGB arrays matched the publication byte for byte. The 16-channel robot command digest matched on 1,457 runs. The whole-tape digest matched on 753 runs.
- **Original film starts.** All 18 native RGB frames and the per-substep contact flags for the five shifted starts matched their saved arrays. Across those five runs the largest absolute component difference among the 16 robot references was 1.11 × 10⁻¹⁶ in the stored units. Joint states and forces can differ. These checks use the numeric NPZ files. They do not test video encoding.
- **[Full Chrome run](holdout.json).** In Chrome 159.0.8154.113 the controller passed 500 of 500 starts in each of the ten groups. The published and browser runs agree on all initial coordinates, 5,000 verdicts, 6,336,360 control ticks and 1,476 pushes. Of 16,222 RGB observations, 16,008 had the same exposure tick and bytes as the published image. The 16-channel robot command digest agreed for 219 complete runs. The digest that also includes the paddle agreed for 194. An exact task result does not imply an identical trajectory.
- **Detailed Chrome comparison.** Chrome 159.0.8154.113 ran indices 0, 124, 249, 374 and 499 from each of the ten groups. All 50 verdicts and tick counts agreed with both the source ledger and the native runs. Of 175 images, 173 matched the published hashes at their recorded tick and 170 matched the independent native run. The largest robot-reference differences against native were 0.0183 mm for translations and 0.00009661 rad for rotations. Two cube runs had one different contact flag each. The full control-tape SHA-256 matched the native tape once and the published tape zero times. Passing the same physical tests does not imply identical floating-point trajectories.

**Separate controls.** The [development probes](development.json) use the idle and stale-image functions from the [published checks](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/checks.py). At development seed 82, both Python and Chrome rejected idle control and accepted the active program on each task. At recovery seed 31 the unmodified policy passed after eight images and 2,264 ticks. Supplying its first image on every request made it fail the regrasp check after 16 requests and 3,604 ticks. These trials sit outside the 5,000 recorded starts.

The [full browser table](holdout.csv) uses a `seed-` prefix to preserve the 19-digit numbers in spreadsheets. All its match columns compare Chrome with the published ledger. The separate [native and detailed comparison table](results.csv) contains one row per draw. Read the seed as a decimal string to retain all 63 bits. A 1 in a match field means exact agreement, except that frame-match fields count matching timestamp and image-hash pairs. Blank Chrome cells indicate starts outside the detailed comparison. The tape digest includes settling, final holds and any paddle commands. The robot digest covers just the 16 references yielded during control.

## What actually runs

The 4,057 bytes cover the complete uncompressed controller, including image processing and motion. Its SHA-256 is **cdb63b78313f8b0679e91c94e7daeb047adee3d27c042e579d136e921a75bfa0**. The [world](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/world.py), [camera](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/camera.py), [judge](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb/blob/0081bbf8f5d2354ab49f61babffc41308d26b0c8/trial.py), dependencies and tracing code are separate.

- **Perception.** The generator receives only the RGB arrays it requests. The orthographic depth buffer resolves occlusion among all scene geometries, including the fingers, and produces a 1320 × 960 image. The controller sees no task id, seed, depth, measured joints, contacts, disturbance schedule or score. Color masks select the routine. The letter tasks re-observe between placements. Cube, markers and earbud plan from one image and run open loop at the policy level.
- **Motion.** Both arms have three linear axes, a three-axis wrist and two independently driven fingers. The program yields 16 position references at 100 Hz. Each command advances MuJoCo by five 2 ms steps with position servos. The separate recovery actuator moves a force-limited paddle against J. Its random schedule starts only after placement. There are no prerecorded positions, contact labels or actions in the player.
- **Scoring.** The harness holds the initial pose for 40 ticks and the final command for at least another second. The original judge inspects all substep loads, elevated grasps, support, stability, pose, release, forbidden contacts and limits. For recovery it also requires paddle contact, over 50 mm of displacement for each stroke, a fresh observation and a later elevated pinch. The verdict appears only after these tests return.
- **Interpreter.** The browser verifies the source files, seed list, compiled models, adapter and engine against the [manifest](../../docs/lab/giuliano/manifest.js). Pyodide executes the unchanged Python policy. CPython monitoring records actual helper returns, lines, calls and generator resumptions. The adapter inserts suspension points into the evaluator and drains the observations from a synchronous policy call before the next exposure, actuator handoff or physical advance. The original view includes both files, with file-relative line numbers. The live trace condenses operations for readability.
- **Port.** Six MuJoCo 3.3.7 MJB templates come from the author's XML generator, including both earbud sides. The released Python setup regenerates each layout and disturbance schedule from its seed at runtime. The WASM adapter supplies model bindings and ports the CPU triangle rasterizer and five-step contact recorder to C. The original Python judge and camera projection run in Pyodide. Chrome uses NumPy 2.4.6 and OpenCV 4.11.0.86. The native environment uses NumPy 2.2.6 and OpenCV 4.12.0.88. The simulated clock remains independent of rendering and trace pauses.

## Reproduce the checks

Start at the gallery repository root. Use 64-bit CPython 3.10 and a local Node environment with Playwright and Chrome. The sparse fetch below excludes all films. The manifest pins the review revision even if the upstream default branch changes.

~~~sh
scratch=$(mktemp -d)
src="$scratch/source"
rev=0081bbf8f5d2354ab49f61babffc41308d26b0c8
git clone --filter=blob:none --no-checkout \
  https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb.git "$src"
git -C "$src" restore --source="$rev" --worktree -- \
  LICENSE requirements.txt policy.py trial.py camera.py world.py run.py verify.py checks.py \
  evidence/final 'media/full/*.json' 'media/full/*.npz'
python3.10 -m venv "$scratch/venv"
py="$scratch/venv/bin/python"
"$py" -m pip install -r "$src/requirements.txt"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 NUMBA_NUM_THREADS=1
(cd "$src" && "$py" verify.py && "$py" checks.py)
(cd "$src" && "$py" -c "from trial import trial; assert trial('recovery', True, 31)['passed']")
nice -n 12 "$py" tools/giuliano/native.py "$src" "$scratch/full" --layouts all --films
nice -n 12 "$py" tools/giuliano/native.py "$src" "$scratch/panel" \
  --layouts 0,124,249,374,499 --films --dumps
~~~

Serve the gallery locally in a second terminal with the following command.

~~~sh
python3 -m http.server 4393 --bind 127.0.0.1 --directory docs
~~~

Run these checks from the first terminal. The browser finishes each simulation before reading its private native comparison arrays. The report joins the full and detailed runs by task, split, draw index and seed, and verifies that the two native runs agree on observations and controls.

~~~sh
nice -n 12 node tools/giuliano/browser.mjs http://127.0.0.1:4393/ "$scratch/panel"
HP_BROWSER=chrome nice -n 12 node tools/giuliano/holdout.mjs http://127.0.0.1:4393/ "$src" "$scratch/holdout"
"$py" tools/giuliano/ledger.py "$scratch/holdout"
nice -n 12 node tools/giuliano/ui.mjs http://127.0.0.1:4393/
nice -n 12 node tools/giuliano/rejection.mjs http://127.0.0.1:4393/ "$src" "$scratch/dev.json"
nice -n 12 "$py" tools/giuliano/report.py \
  "$src" "$scratch/full" "$scratch/panel" --out "$scratch/report"
~~~

The full browser command can resume in its output directory with the same implementation and browser version. Only the task, split and draw number reach the page. The comparison script joins all 5,000 seeds to the native rows and checks the 50 trials measured in greater detail. Run `python3 tools/giuliano/ledger.py` without arguments to verify the saved tables offline.

The optional engine build needs WASI SDK 35 and local Git objects for [MuJoCo 3.3.7](https://github.com/google-deepmind/mujoco/tree/f1d45bd5422c74beddfb0d1deb590a02583d21de) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8). Set the three path variables below to their local directories. The build compiles one source at a time with floating-point contraction disabled. It shares the gallery's 3.3.7 build method with Five on CPU.

~~~sh
out="$scratch/models"
nice -n 12 "$py" tools/giuliano/build_engine.py "$WASI_SDK" "$MUJOCO" "$LIBCCD" --out "$out"
cp docs/lab/giuliano/bridge.py "$out/"
nice -n 12 "$py" tools/giuliano/prepare.py "$src" --out "$out"
~~~

The upstream programs, generated model inputs and ported kernels are accompanied by the [original MIT license](../../docs/lab/giuliano/LICENSE.txt). The runtime includes [MuJoCo](../../docs/lab/giuliano/LICENSE-MuJoCo.txt) and [libccd](../../docs/lab/giuliano/LICENSE-libccd.txt) with their respective notices.

## 中文说明

这份 4,057 字节的 Python 程序只在需要时向一台标定好的俯视相机要 RGB 图像。选择「恢复任务」偏移组第 0 局，在 4.93 秒暂停。推杆刚把蓝色的 J 推离目标，程序用第四帧图像重新定位它。点开「原始代码」逐步执行，可以看到程序从重新定位返回抓取规划，再发出新的控制指令。

Chrome 和原生 Python 分别跑完了五个任务、两种开局、每组 500 局的全部测试。两端都通过了 5,000 局，逐局判定和结束步数都与作者一致。浏览器有 16,008 / 16,222 帧输入和作者逐字节相同，整局机器人指令完全相同的有 219 局。另取 50 局与本机原生 Python 细比，175 帧中有 170 帧完全相同。成绩仅适用于这个固定配色和光照的仿真环境。
