# LIBERO 67 KB · Pick up the cream cheese

Run the [live simulation](../../docs/index.html#libero-67kb) or the [author’s recorded-input check](../../docs/index.html?sight=demo#libero-67kb). The original instruction is **pick up the cream cheese and place it in the basket**. This page covers the second task in LIBERO-Object, index 1, with its original starts 30 through 49. All results concern simulation.

## Three experiments

* In [start 48 with both pushes](../../docs/index.html?layout=48&push=both&cue=retry#libero-67kb), the fingers close after the cheese has moved. The measured gap is about 4 mm, below the plan’s 5 mm threshold. Step back once to inspect the lift check. The program retracts, looks again, grasps a second time, then updates the drop target as the basket moves. [Jump to the basket correction](../../docs/index.html?layout=48&push=both&cue=follow#libero-67kb).
* In [start 48 with only the basket moving](../../docs/index.html?layout=48&push=basket&cue=end#libero-67kb), choose **Compare** and run the other camera condition. The arm starts over from the same state. The frozen controller receives the opening cameras and the pose at exposure but keeps reading the current robot. It delivers to the old location. The two comparison rows come from completed executions in the current tab.
* In [start 37 with only the item pushed, frozen vision](../../docs/index.html?layout=37&push=item&sight=frozen&cue=end#libero-67kb), both tested engines put the cheese in the basket and release it. It moved 5.35 cm during the push. The protocol requires at least 6 cm, so the strict result is a failure.

**Live scene** displays a front-camera view even on cycles when the agent does not request vision. **Input** shows the last front image actually delivered. The wrist view retains its last requested frame. The labels identify their input indices, beginning at zero. **Orbit** pauses execution for inspection. Drag to turn and scroll to zoom. Only the two calibrated cameras feed Python. **By line** changes playback to instrumented stops. **Step** advances one stop and **Back** revisits its saved output. **Original** follows the exact file and line. Open the calls list to see selected Python frame entries and generator resumes between stops, grouped by path. The adapter pauses between observation, action, integration and evaluation. Inside a synchronous call it records actual branch visits and returned values before the next physics operation.

## Source and boundary

The [public controller](https://github.com/User7680251/libero-67kb/tree/ec253023ef1bfce97c0805a57d85d2a00c925bb6/policy) has 29,959 bytes of Python, 3,019 bytes of priors and 34,452 bytes of compressed visual features, a total of **67,430 bytes**. It assumes familiar objects, views and layouts. The browser imports the original program and executes it with Python, NumPy and OpenCV. It does not supply ground-truth object coordinates, contact flags, disturbance signals or evaluator results to the policy.

The [upstream README](https://github.com/User7680251/libero-67kb/blob/ec253023ef1bfce97c0805a57d85d2a00c925bb6/README.md) assigns the full 1,996/2,000 LIBERO, 9,253/10,030 LIBERO-Plus and 245/260 two-push results to the version **before shortening**. The [basket-only comparison](https://github.com/User7680251/libero-67kb/blob/ec253023ef1bfce97c0805a57d85d2a00c925bb6/benchmark/README.md#scoring) spans 13 basket tasks. Our measurements are confined to the released short program, one of those tasks and the 20 starts selected by its disturbance protocol. We also pair the same starts with the single-item intervention and with ordinary scoring.

Live runs need WebGL 2, OffscreenCanvas, Pyodide and the shared MuJoCo 3.3.1 build. Original visual meshes, textures, starts and the feature bank are SHA-256 checked on demand, about 47 MB for the live path. If network access fails, supply the matching files from the two pinned repositories, using **Choose folder** separately for each. Only the named lengths and digests are accepted. Selected files stay local. The [manifest](../../docs/lab/libero67/files.js) and [notices](../../docs/lab/libero67/NOTICE.md) identify sources, modifications and third-party terms.

## Measurements

We ran all 20 starts under each combination. Every cell shows passes out of 20. The undisturbed runs use the original any-hit test. Each push condition uses the full disturbance protocol.

| Physical intervention | Python, live | Chrome, live | Python, frozen | Chrome, frozen |
| --- | ---: | ---: | ---: | ---: |
| None | 20 | 20 | 20 | 20 |
| Cheese | 20 | 20 | 0 | 0 |
| Basket | 20 | 20 | 0 | 0 |
| Both | 20 | 20 | 0 | 0 |

All 160 pass/fail decisions, hit flags, final five-sample checks and force event intervals agreed. In all 120 disturbed runs the two evaluators agreed on push validity, lift, release, withdrawal and push distances rounded to 0.01 cm. Frozen RGB lets the arm read its own live pose. Failures can include an insufficient push or an event that never triggers.

The complete phase schedules and camera requests matched in 156 of 160 pairs. Control counts matched in 158 pairs. No live-physics trajectory had a byte-identical sequence of continuous commands. The four pairs with different timing involved three distinct starts.

* With frozen vision at #30, the second retraction began at control index 113 in Python and 114 in Chrome for both the cheese-only and two-push cases. Both ended at 231 commands.
* With frozen vision at #34 and a basket push, release began at 133 in Python and 127 in Chrome. Both failed after 151 and 145 commands respectively.
* With live vision at #44 and both pushes, release began at 158 in Python and 159 in Chrome. Both passed after 176 and 178 commands respectively.

The reference ran CPython 3.11, NumPy 1.26.4, OpenCV 4.10.0, MuJoCo 3.3.1 and robosuite 1.4.1 on macOS arm64. Chrome 159.0.8154.113 ran CPython 3.14.2 through Pyodide with NumPy 2.4.6, OpenCV 4.11.0 and the same MuJoCo and controller versions. Results may depend on the graphics and math backends.

[Paired runs](pairs.csv) · [Original Python results](native.jsonl) · [Chrome results](chrome.jsonl) · [Field comparisons and actual call counts](checks.json) · [Camera and sensor differences](samples.json)

### Independent input check

The [recording](https://github.com/User7680251/libero-67kb/tree/ec253023ef1bfce97c0805a57d85d2a00c925bb6/example) supplies poses and requested camera observations, without commands. The browser runs the author’s `demo.main`, requests each image and recomputes all 217 controls. `demo.verify` requires exact request order, phases and gripper timing. It accepts the reference byte digest or the author’s separate non-IPP arm digest after rounding to three decimals. Both local runs passed the non-IPP check and agreed exactly with one another on all 1,519 Float64 components, including all seven components of every action, and all 218 phase entries, including the stop. Their unrounded digest is `36d08ccd5dd208a23e729668fb19f3547bed2238051e1bd337615862dd05c28e`. It differs from the author’s IPP reference. The rounded digest matches the published alternative `e8a4ac0098d2c5df92908c68e46672fbd993826de4086bf27dbb78df29ddca4c`. This mode does not resimulate contact or evaluate success.

### Live physics and scoring

1. [native.py](native.py) instantiates the locked LIBERO model. It separates group-1 visual meshes from physics, retaining every collision geom, body, joint, site and actuator. All ten physics meshes match the shared Panda files byte for byte. The original operational-space controller runs unchanged. The compact scene uses a 16 MiB arena. In a native shadow comparison, the same actuator commands and external wrenches were applied to both models. All [817,800 substeps](shadow.txt) matched exactly on `qpos`, `qvel`, `xpos` and `site_xpos`. This checks the physical reduction independently of camera and policy differences.
2. The browser reads the exact 50×110 initial-state array from the pinned `.pruned_init` archive without executing pickle instructions. The packer compares every value with LIBERO’s own loader. Only indices 30–49 are exposed. The episode seeds are `141196 + j`, and push seeds are `38626075 + j`. Ten open commands run before measuring the first observation.
3. The [environment adapter](../../docs/lab/libero67/cell.py.txt) supplies robosuite 1.4.1 with the live Jacobian, mass matrix and bias terms from [MuJoCo](../../docs/lab/libero67/world.js). Every 50 ms action uses 25 solver steps at 2 ms. The OSC updates its goal on the first step, calculates arm torques each step, and the Panda gripper increments its target by 0.01 in normalized units. The camera and nine robot readings use the original sensor clock at substep 24. The evaluator reads the state at substep 25.
4. The [camera implementation](../../docs/lab/libero67/optics.js) uses the original two camera transforms and fields of view, the original object models and textures, and WebGL 2 per-vertex lighting. The packed Panda triangles have at most 2.84 μm of vertex error. Quantized normals, antialiasing, texture filtering, OpenCV and floating-point backends can alter pixels and subsequent controls. Across 20 paired openings (5,000 substeps before the policy acts), maximum absolute differences were 2.89 × 10⁻¹⁵ in generalized position, 2.18 × 10⁻¹³ in velocity, 1.25 × 10⁻¹² in actuator commands and 5.13 × 10⁻¹¹ in solver warm starts. At the initial 0.498 s exposure, the nine policy pose fields differed by at most 5.83 × 10⁻¹⁶. Mean absolute 8-bit channel errors were 0.283 front and 0.349 wrist. The largest per-image 95th percentiles were 1 and 2, and isolated channel errors reached 55 and 43. These image measurements cover only the opening pair at each start.
5. The [loop adapter](../../docs/lab/libero67/experiment.py.txt) inserts inspection yields into the benchmark and demo entry points in memory. Device imports and suite construction stay native. The exact policy, command adapter, force servo, event protocol and assessment files run unchanged. The simulation sends front RGB, both cameras or only pose according to the program’s requests. The moving targets receive horizontal force and torque through MuJoCo. No attachment or scripted success is used.
6. Without pushes the original 280-step rule accepts any in-region sample while the controller acts. The disturbed budget is 380 controls. A valid item movement is at least 6 cm and a valid basket movement is at least 9 cm. Both finger contacts must occur, then a contact must remain while the object rises more than 7.5 cm. A controlled hit is required. The last ten samples must be in the basket without finger contact and with aperture above 58 mm, and the grip site must finish above 19.5 cm. The region test treats the cheese origin as a point. Twenty further open commands follow the last policy action. **Kept** in the records uses the last five region checks. **Released** uses the stricter ten-sample check.

### Interaction checks

[UI checks](ui.json) cover English and Chinese, step, pause, backtracking to the same RGB frame, an observer-only camera orbit, switching input conditions, a second run from the same start and returning to the Tabletop selector. The test follows the active source and corresponding value at each landmark, including the rejected first grasp at line 42 and basket correction at line 449. At #48, trace on and off gave identical actions and reports for the two-push case with live vision and the basket-only case with both camera settings. The [file picker test](picker.json) rejected wrong bytes of the same length before accepting a matching local file. The [public-source check](public.json) loaded all 18 live inputs from the pinned upstreams and reached the first visual estimate. All three entry paths had the same opening RGB digest. The full 160 browser trials used the local copies of those inputs.

## Repeat the checks

Use Python 3.11 in a clean environment with PyTorch 2.6.0 and the author’s [benchmark dependencies](https://github.com/User7680251/libero-67kb/blob/ec253023ef1bfce97c0805a57d85d2a00c925bb6/benchmark/requirements.txt). Set `POLICY` and `LIBERO` to the roots of [ec253023](https://github.com/User7680251/libero-67kb/tree/ec253023ef1bfce97c0805a57d85d2a00c925bb6) and [8f1084e3](https://github.com/Lifelong-Robot-Learning/LIBERO/tree/8f1084e3132a39270c3a13ebe37270a43ece2a01). The author recommends Linux with EGL. These native checks used macOS arm64 with CGL for offscreen rendering. The helper calls the benchmark setup and episode functions directly, changing the display backend on macOS. The browser checks use Node and Playwright with Chrome. Set `CHROME` to the executable if needed.

```sh
cd tools/libero67
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 PYTHONHASHSEED=8271
python audit.py
python audit.py --only-assets --policy "$POLICY" --libero "$LIBERO"
scratch=$(mktemp -d)
nice -n 12 python native.py "$POLICY" "$LIBERO" --pack
nice -n 12 python reference.py "$POLICY" "$LIBERO" --shadow all >"$scratch/native.log"
tail -n 1 "$scratch/native.log" >shadow.txt
nice -n 12 node compare.mjs "$POLICY" "$LIBERO"
nice -n 12 python samples.py "$POLICY" "$LIBERO" "$scratch/inputs"
nice -n 12 node samples.mjs "$POLICY" "$LIBERO" "$scratch/inputs"
nice -n 12 node ui.mjs "$POLICY" "$LIBERO" ui.json
L67_BAD=1 nice -n 12 node ui.mjs "$POLICY" "$LIBERO" picker.json
L67_REMOTE=1 nice -n 12 node ui.mjs "$POLICY" "$LIBERO" public.json
python audit.py --csv
```

The first two audit commands are read-only. Subsequent commands rebuild the files and numerical evidence. The temporary arrays in `$scratch/inputs` contain reference readings for the comparison script and are never used by the gallery. The default verifier serves the two pinned repositories on loopback and checks their digests. `L67_REMOTE=1` tests public inputs. Results can depend on platform, browser and GPU.

## 中文导读

这里实跑的是公开的 67,430 字节程序，范围限定在 LIBERO-Object 的奶油奶酪任务和编号 30–49 的二十个开局。作者公布的大规模成绩来自缩短前的版本。上方表格统计本次测量，原生环境、浏览器和记录输入各自独立。

原生与浏览器各跑 160 局，逐局判定一致。实时视觉通过 80/80，冻结首帧时无扰动通过 20/20，有扰动通过 0/60。158 组控制步数一致，156 组阶段和取图时刻一致。两端独立渲染，连续动作序列均有字节差异。另用作者给出的同一组观测，原生和浏览器重算的 1,519 个动作分量逐值相同，均通过作者为无 IPP 环境提供的三位小数检查。

第 48 号开局选择「移动两者」。奶酪先被推开，首次提起时的开度约 4 毫米，低于计划中的 5 毫米。选择「重新抓取」后退一步，可检查触发分支的原始条件。继续运行会看到再次定位、夹取，随后篮子在运输中移动，策略根据画面修正放置地点。改用「拖篮子」和「对照」，可从同一开局独立运行实时视觉与冻结首帧。冻结只影响两幅图和拍摄时的位姿，当前机械臂测量仍然实时更新。

「输入」显示最近实际送入策略的正面图。腕部图同样标注最近一次请求编号。「环绕」可暂停并查看场景。程序只收到指令、机器人测量和请求的图像，计分器另读物理状态。第 37 号开局选择「推奶酪」和「冻结首帧」，奶酪虽然放入篮子，但推移只有 5.35 厘米，低于规定的 6 厘米，严格判定失败。独立的「记录输入」模式只重算作者保存的相机和位姿对应的 217 个动作。

网页按摘要校验原始文件。网络不可用时可分别选择两个锁定仓库的本机目录，文件只在本地读取。详细来源和许可见[说明](../../docs/lab/libero67/NOTICE.md)。
