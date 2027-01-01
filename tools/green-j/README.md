# When J turns green

[301 · head-camera templates](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?revision=301&layout=84&paint=EPJA#green-j) · [302 · red/blue area](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?revision=302&layout=84&paint=EPJA#green-j) · [308 · wrist camera and disturbance](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?revision=308&layout=6&paint=EPJA#green-j) · [中文](#绿-j)

**Six programs can move identically for two palettes and still disagree on a third.** Try **First choice** on #84. Open **Inspect** to see the head image and tap any pixel count to view that mask. Program 301 compares the four regions with stroke templates. Program 302 selects the smaller blue or red region for J. Painting J green leaves it outside this choice.

Use **Compare this start** below the scene to switch programs or paints. Run to the end to record each result locally in this page. The table begins empty. Select **Original** to see the Python being executed. **Calls** shows the actual nested calls and **Step line** advances one generator or environment operation. The orange source highlight marks the real suspension point. When the rule ran during the displayed tick, its line link in **Inspect** scrolls to that calculation and marks it in blue. One `send()` can visit many source lines, including a full template comparison, before the next command.

## Which trials are these?

[SatoriYoukai’s report](https://github.com/SatoriYoukai/heuristic-learning-studies/blob/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/green-j/README.md) describes eight one-shot AI edits of [YQ’s 2,949-byte plaintext program](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/compact.py). The [published CSV](https://github.com/SatoriYoukai/heuristic-learning-studies/blob/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/green-j/trials.csv) contains 324 cases, camera schedules and stream hashes. The [original recount script](https://github.com/SatoriYoukai/heuristic-learning-studies/blob/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/green-j/recount.py) verifies the recorded comparisons. The release omits seeds, pose offsets, disturbance specifications and underlying images and controls. Its layout labels alone cannot regenerate those scenes.

**Independent experiment.** We took the first six `condition=standard` records of each relevant task in the [2,100-row YQ manifest](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/results/match/cases.jsonl), in file order and without filtering on outcome. The zero-based YQ indices are 84, 90, 111, 117, 141, 163 for `jepa` and 6, 12, 44, 73, 78, 86 for `jepa_perturbation`. Seeds are read as exact integers. Each runtime evaluates the same nine programs × three paints × twelve starts. Each group of 27 runs shares positions, masses, friction, camera calibration, random states and scoring.

| Paint code | Physical J | Physical E | Physical P | Physical A |
| --- | --- | --- | --- | --- |
| JEPA | Blue | Green | Red | Yellow |
| PEJA | Red | Green | Blue | Yellow |
| EPJA | Green | Red | Blue | Yellow |

### Passes per program out of 12, ordered blue / red / green J

The three columns cover separate evaluations. Similar counts do not establish identical trajectories.

| Program | Satori CSV | Independent native | Independent Chrome |
| --- | --- | --- | --- |
| YQ · Fixed colors | 12 / 0 / 0 | 12 / 0 / 0 | 12 / 0 / 0 |
| 301 · Head templates | 12 / 12 / 12 | 12 / 12 / 12 | 12 / 12 / 12 |
| 306 · Head templates | 12 / 12 / 12 | 12 / 12 / 12 | 12 / 12 / 12 |
| 302 · Area | 12 / 12 / 0 | 12 / 12 / 0 | 12 / 12 / 0 |
| 303 · Area | 12 / 12 / 0 | 12 / 12 / 0 | 12 / 12 / 0 |
| 305 · Area | 12 / 12 / 0 | 12 / 12 / 0 | 12 / 12 / 0 |
| 307 · Area | 12 / 12 / 0 | 12 / 12 / 0 | 12 / 12 / 0 |
| 304 · Wrist | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| 308 · Wrist templates | 12 / 12 / 12 | 12 / 12 / 12 | 12 / 12 / 12 |

In the original records, 301, 302, 303, 305, 306 and 307 have matching control, image and sampled position digests and camera schedules within every blue and red pairing. Each issues 311,455 controls and sees 180 images across those 24 cases. The same six match on all four streams within each independent runtime on the 24 blue and red pairings, then split into two command groups on every green pairing. Across the first 24 cases each issues 316,297 native commands and 316,300 browser commands. These counts refer to different starts from the original study.

On the first head image of green-J #84 in the gallery test, 301 and 302 both saw 337 blue pixels, 206 green, 417 red and 329 yellow. Edit 301 assigned the green mask to J. Edit 302 saw fewer blue than red pixels, picked blue, and approached the physical P.

These are small simulated counterfactuals. The study chose the third palette after inspecting the edits and grouped the six programs retrospectively. Two edits per feedback condition cannot establish a ranking of training methods. Success on these palettes gives no real-robot or general recognition guarantee.

## What runs

- The browser verifies each selected [edit](https://github.com/SatoriYoukai/heuristic-learning-studies/tree/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/green-j/edits) by length and SHA-256 against [the pins](../../docs/lab/green-j/pins.json). If the remote source fails, choose the unmodified file locally or switch to bundled YQ. The interpreter executes that Python unchanged in a worker with NumPy. No JSPI, model service or hardware connection is needed. File sizes shown refer to the readable Python, excluding simulator, libraries and AI editing instructions.
- [Brian’s scene and scorer](https://github.com/brian-muen/2265/blob/3887a7df8eb57c78dc201614e3feb0b73075d23f/benchmark/scene.py) supply the original dual PiPER dynamics. Native runs change only each letter’s `geom_rgba` after initialization. The browser uses the [shared conversion and evaluator](../jepa2265/README.md) and applies matching colors to both camera meshes and the spectator. The model builder checks body, geometry and camera state against the original after 100 native steps. Only starting models and display geometry ship with the runner.
- The policy receives requested 320 × 240 noisy RGB images from the head or one wrist. Lighting and sensor noise vary per image. It receives no pose labels, simulator state, paint code or success signal. `Q` supplies the actual masks. The viewer counts nonzero pixels independently per mask, so overlaps can count twice. For 307, the viewer reverses the returned red/blue swap to label those masks by paint. For 301, cost rows are transposed for display. For 306, its assignment rule also adds 0.5 per changed slot. Where a fallback uses spatial grouping, the viewer flags it. These displays never alter the policy.
- Each 14-component command advances 2 ms. No time passes on a camera request. The `d.ctrl` view reports the last written six joint angles in radians and gripper target in mm for each arm. The environment samples heights every 20 ms. The disturbance hand and a held block follow a prescribed path, triggered by current poses. This is the benchmark’s scripted intervention.
- Every letter must rise above 50 mm, then rest upright within 1 mm of table-center height (6 mm), position error below 5 mm and yaw error below 5°. Both tips must clear 120 mm with no arm–letter contact. The benchmark checks final object velocities, finite positions and MuJoCo warnings. A disturbed trial also needs both interventions. Limits are 100 frames and 30,000 commands.

## Numerical checks

[Summary](verification.json) · [native cases](native.jsonl) · [browser cases](browser.jsonl) · [fixed inputs](matched.json) · [wrist decision](branch.json) · [gallery](ui.json)

The native run used CPython 3.12.15 with NumPy 2.6.0. Chrome 159.0.8154.113 used Pyodide Python 3.14.2 with NumPy 2.4.6 and a software WebGL 2 context. Both used MuJoCo 4.2.0. WebGL approximates native OpenGL. Edge coverage, shading and numerical differences can change pixels, grasp estimates, timing and subsequent contacts. Results may vary across devices.

Native executed **5,558,207 controls** and delivered 3,347 frames. Chrome executed **5,558,175 controls** and delivered 3,346 frames. Of 324 paired runs, 324 had identical initial hashes, 324 matched on the pass/fail decision, 323 on per-camera image counts and 323 on the order of requested cameras. Exact request timing matched in 0 runs, command counts in 28 and full command hashes in 0. The largest length difference was 2,573 steps on #12 · JEPA · 308 (17,256 native and 14,683 browser).

**Independent check against the YQ release.** The twelve original-blue YQ cases have a second reference. The [paired release files](https://github.com/jiayaoqijia/jepa-rgb/tree/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/results/match) report the packed 1,593-byte entry on the same rows of the YQ manifest. Native matched 12/12 verdicts, 12/12 per-camera counts and 7/12 command counts, with at most 3 steps of difference. Chrome matched 12/12 verdicts, 12/12 per-camera counts and 4/12 command counts, with at most 8 steps of difference.

The browser test visits actual operations, checks the simulation clock, verifies that only the physics step advances it, checks RGB and mask dimensions, counts every mask bit, checks the `Q` return line and real call path, and disallows an early verdict. Native and browser use these independent SHA-256 streams.

| Stream | Bytes, in order |
| --- | --- |
| `initial` | Little-endian float64 arrays for `qpos`, `qvel`, `ctrl`, camera positions, geom friction, body masses, inertias and the approach trigger, excluding color |
| `actions` | Fourteen little-endian float64 actuator targets per applied step |
| `rgb` | One byte of camera ID (0, 1 or 2) followed by row-major RGB8 after noise for each request |
| `qpos` | Little-endian float64 positions immediately after every tenth step, before the disturbance trigger |

`calls` contains [step, camera ID]. The browser also logs [camera ID, Q return line, outer policy line, candidate c, wrist destination] per image. Empty fields denote unavailable observations. Independent stream digests are comparable only within this documented protocol.

**Same-input check.** For green J on #84 and #6, we reran all nine policies with the same native sensor input. The test copied clean frames before noise and verified hashes after the browser added noise. Across 18 runs, all 221 image requests and the post-noise RGB streams matched. For 409,725 commands (5,736,150 component values), the largest absolute difference was 1.11e-15, measured in the respective component’s units of radians or meters. Full control-stream bytes matched in 0 runs. This diagnostic runs only in the test harness and bypasses the browser camera and dynamics. It isolates numerical behavior with the same inputs. The interactive task and both full runs always use live simulation.

**Why one run asks for another wrist image.** In [308 on blue J, #12](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?revision=308&layout=12&paint=JEPA#green-j), each runner chose A (slot 3) at the second wrist decision. At the next head request for `c=3`, [line 38](https://github.com/SatoriYoukai/heuristic-learning-studies/blob/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/green-j/edits/308.py#L38) checks the candidate’s estimated center. Native estimated y = 59.67 mm, inside the (−35, 210) mm interval, and requested the right wrist again. Chrome estimated −79.58 mm and skipped that approach. The two runners took 6 and 5 wrist images respectively and both passed. [Interpreter traces](branch.json) locate the divergent decision. They cannot isolate a single cause for all preceding camera and contact differences. Tracing left all four stream digests unchanged in both runtimes.

## Reproduce

Use a local checkout of [Brian 3887a7d](https://github.com/brian-muen/2265/tree/3887a7df8eb57c78dc201614e3feb0b73075d23f) as `BRIAN` and [YQ 4133fbb](https://github.com/jiayaoqijia/jepa-rgb/tree/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44) as `RGB`. The tools verify the files consumed from each. Set `GJ_ORIG` to the external `green-j` folder from the linked commit or use the fetch step below. Install [the simulator dependencies](https://github.com/brian-muen/2265/blob/3887a7df8eb57c78dc201614e3feb0b73075d23f/benchmark/requirements.txt), Node.js, Playwright and Chrome. Set `CHROME` to the Chrome executable if needed. Run in order from the gallery repository root. Use temporary folders for external data and generated streams.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export GJ_ORIG="$(mktemp -d)" GJ_PAIR="$(mktemp -d)"
python tools/green-j/inputs.py "$GJ_ORIG"
python tools/green-j/compare.py "$GJ_ORIG" --rgb "$RGB" > recorded.json
python tools/green-j/starts.py "$BRIAN" "$RGB"
nice -n 12 python tools/green-j/native.py "$BRIAN" "$RGB" "$GJ_ORIG" > local-native.jsonl
nice -n 12 node tools/green-j/browser.mjs > local-browser.jsonl
python tools/green-j/compare.py "$GJ_ORIG" --rgb "$RGB" --native local-native.jsonl --browser local-browser.jsonl > local.json
nice -n 12 node tools/green-j/ui.mjs > local-ui.json
nice -n 12 python tools/green-j/matched.py "$BRIAN" "$RGB" "$GJ_ORIG" "$GJ_PAIR"
nice -n 12 node tools/green-j/matched.mjs > local-inputs.json
nice -n 12 python tools/green-j/branch.py "$BRIAN" "$RGB" "$GJ_ORIG" > native-branch.json
nice -n 12 node tools/green-j/branch.mjs native-branch.json > local-branch.json
```

The starts are already bundled. Rebuilding them is optional and requires a compatible 4.2.0 build. To run a shorter controller comparison, use `node tools/green-j/browser.mjs 84 EPJA 301,302`. The report script requires both full 324-row logs. The test server binds only to loopback and maps only the specified edits and optional diagnostic RGB inputs from outside the site. Scratch files in `GJ_PAIR` can be discarded after the diagnostic.

[The release’s attribution note](https://github.com/SatoriYoukai/heuristic-learning-studies/blob/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/THIRD_PARTY.md) includes YQ’s original MIT notice and does not grant a repository-wide license. The site does not bundle the eight edits or Satori’s CSV. Shared assets retain the [YQ notice](../../docs/lab/jepa2265/LICENSE-JEPA-RGB.txt) and [PiPER notice](../../docs/lab/jepa2265/LICENSE-PiPER.txt).

## 绿 J

在同一个 [301 开局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&revision=301&layout=84&paint=EPJA#green-j) 和 [302 开局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&revision=302&layout=84&paint=EPJA#green-j) 点击「首次判断」，再点右上角「检查」。301 用头部相机分割区域，再比较笔画模板。302 只会从红、蓝两个色块中选择像素较少者作为 J。把 J 涂绿，就能看到两者的选择分开。点像素数看实际掩码，点 RGB 恢复原图。当前周期确实执行过的判断可通过蓝色行号跳到源码，橙色保留真实暂停点。[308 的扰动局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&revision=308&layout=6&paint=EPJA#green-j) 支持直接停在第一次腕部判断。「同场对照」只记录本页实际运行结束的组合。

**两批开局须分开看。** 原研究公开了 324 条记录和摘要，可运行原脚本复核统计。原始种子、位姿偏移和扰动参数未发布。这里从 YQ 的 2,100 条清单中按文件顺序取普通与扰动任务最靠前的标准样本，各 6 局。每个布局固定初态，9 份程序分别跑蓝、红、绿 J 三套配色，原生和浏览器各 324 局。上表每格依次给出三种配色各 12 局中的通过数。六份程序在蓝、红 J 上产生相同的动作摘要，遇到绿 J 后分为两组。第三种配色是在读完程序后选定的，样本不支持给反馈方法排名或推断真机表现。

**运行边界。** 网页按固定版本和 SHA-256 核验原 Python。网络失败时可在本机选择同一文件或使用内置 YQ。控制器每次请求才获得当前头部或腕部相机的 320 × 240 带噪 RGB，不读取物体真值。一步 2 毫秒，两臂共 14 个目标量。每 20 毫秒记录高度。脚本模拟的外来人手会在接近和放置后两次移动指定字母。四个字母都须抬高到 50 毫米以上，最终平放、位置误差小于 5 毫米、角度误差小于 5 度，且须满足退臂、稳定、无警告与扰动条件。

**数值边界。** 两端都用 MuJoCo 4.2.0。原生共执行 5,558,207 条指令，Chrome 共执行 5,558,175 条。324 组中有 324 组通过与否一致、323 组各相机取图数一致、28 组指令数一致。WebGL 和原生 OpenGL 渲染的像素会有差异。另在 #84 与 #6 的绿 J 场景做了 18 次同输入对照，逐个核对 5,736,150 个目标分量，最大绝对差为 1.11e-15，单位随分量采用弧度或米。此项只检验控制器，网页实验始终实时运行物理与相机。

**为什么少一张腕图。** [第 12 号蓝 J 开局，程序 308](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&revision=308&layout=12&paint=JEPA#green-j) 的第二次腕图决策，两端都选中 A 槽。下一张头部图像里，原生估计该候选的 y 为 59.67 mm，浏览器估计为 −79.58 mm。后者低于第 38 行的 −35 mm 下限，程序跳过了这次接近，少用一张右腕图像。两端最终均通过。[逐行记录](branch.json) 可定位分岔，无法单凭这一处判断之前的像素与接触差异由什么引起。
