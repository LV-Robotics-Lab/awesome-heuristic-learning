# Di Zhang · HL-15 · Meta-World

[Timed delivery][late] · [Same start, ordinary delivery][early] · [Inspect the ball pixels][inspect] · [All ten tasks](suite.csv) · [Author’s study][paper]

**Any step** asks whether the goal condition ever held. **Step 500** asks whether it held on the final control step. A ball can pass through an open hoop and keep falling. These scores answer different questions even when the arm, goal and physics are identical.

## Three comparisons to try

1. On [paired Basketball #1][late], choose **To release**. The generator has prepared its next action. The evaluator takes a side photograph after 488 completed actions. The first positive-to-negative gripper command takes effect on action 489. Click **Step line** three times to apply the command, advance five simulation steps and test the goal. In [ordinary delivery][early] opening happens on command 224. Both actors can reach the goal, but only the timed one passes at step 500 on this start.
2. On [paired Basketball #254][inspect], click the camera inset, select the first top view and choose **Ball pixels**. Orange marks the chosen connected component. Cyan marks the others. **Raw RGB** restores the original frame. Change **RGB shading** to [Vertex only][vertex] to see the same start with the simpler camera. The RGB readout has a capture time because the actor takes occasional photographs.
3. [StickPull #83][pull] is one of six published misses. On [#43][transient] the author reported a transient success. The green target can be close while the stick tip fails the insertion condition. Compare [#43 at the first success][gain] and [#74 at the first loss][loss]. Both starts pass during the episode. Their changes at step 500 go in opposite directions. On #74, choose **First loss**. The run stops at the first unsuccessful step after a success and shows the tip coordinates relative to the slot. The live counters under the scene report this run. The separate **Published** label shows the author’s first and final result for the chosen start.

Every selection runs the original Python controller and the MuJoCo solver in the browser. **First read**, **To release** and **Run to end** compute through the requested stopping point. You can orbit the spectator view without moving a sensor. **Original** tracks the actual Python yield that supplied a command. **Calls** shows the runtime stack for each operation. It distinguishes resuming the generator, taking a photograph, setting the actuator inputs, integrating the contacts and testing success.

## What runs

This is the ten-task simulation in [Di Zhang’s frozen project][root]. The [five PiPER tasks](../hl15/README.md) have their own environment and splits. The original repository also reports alternate training and development runs. The browser uses only the released evaluators and frozen policies described below.

- [The regular actor][quality] combines the version 3 runtime with the latest overlay. [The timed actor][timed] adds the terminal Basketball overlay. Their frozen manifests cover 14 and 15 runtime files respectively. The packer validates the resolved Python and JSON byte hashes, including the dispatch table. The viewer displays the active program and the helpers it uses.
- The controller runs under Pyodide. It receives the task identifier, a callable that renders a fresh 384 × 384 RGB view and its own command history. The arm moves through its planned commands between reads. It receives no object coordinates, seed, reward or success flag. Live Python frame events supply call relationships and the suspended source line.
- The port uses the ten relevant branches of [EnvPool 1.4.0][env]. It reproduces the seeded reset, mocap constraints, action scaling, target sites and per-step success predicates. Each reset settles the hand for 50 cycles. Each of 500 four-component commands advances five MuJoCo 3.11.0 steps of 2.5 ms, for 6.25 simulated seconds after reset. The fourth component drives the two opposed gripper actuators. Contacts move the objects. Dense rewards and the full state observation vector are outside the browser comparison.
- The [scene assets][assets] are the unmodified XML, texture and mesh dependencies of the ten scenes. The sensor rasterizes the active fixed-camera MuJoCo scene in software with four coverage samples, directional shadows, vertex lighting and a mipmapped table texture. It can differ from EnvPool’s native OpenGL renderer. The independent Three.js viewer uses the current simulation transforms. The displayed poses, camera images, commands and verdicts are computed during execution.
- A trial number is the **one-based row within its task**. The ten tasks share 500 published seeds. Only the reader interface imports [the published comparison labels](../../docs/lab/hl15mw/published.js). The simulation worker receives a seed and the selected task and options. The separate Basketball timing experiment pairs its two programs on 500 other seeds. Switching between **Paired** and **Suite** changes the cohort even if the trial number stays the same.

The Basketball success test is `sqrt(dx² + dy² + (2 dz)²) ≤ 0.08 m` at hoop height 0.3 m. The [terminal study][terminal] measures something extra. Its evaluator photographs camera 4 before opening and again after step 500. A rise of at least eight pixels in projected orange-ball to cyan-finger separation, together with final success under an open command, passes the author’s RGB proxy. This signal cannot establish loss of contact or whether the ball will stay at the goal. The policy never receives those evaluator images. The release counter is one-based.

In ShelfPlace the green goal site is a child of the shelf body. [EnvPool writes the world target into the site’s local position](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/metaworld/metaworld_env.h#L1377-L1398). This places the green marker away from the shelf opening. The port keeps that marker in both views and evaluates against the original target vector. The policy observes the shelf edges.

## Two browser evaluations

The [author’s full split][paper] reports **4,994 / 5,000** any-step successes and **4,488 / 5,000** terminal successes. [Published per-episode records][records] include the first success, both verdicts and an action digest. Each camera setting below ran all 2,500,000 commands independently. The first round used only vertex normals. The second applied the mesh rule in the matching MuJoCo renderer after inspecting differences on the same cohort. These are implementation comparisons on known starts. They do not constitute an additional held-out benchmark.

Each task row reports counts out of 500 trials.

| Task | Any, author | Any, vertex | Any, MuJoCo normals | Final, author | Final, vertex | Final, MuJoCo normals |
|---|---:|---:|---:|---:|---:|---:|
| Assembly | 500 | 500 | 500 | 500 | 500 | 500 |
| Basketball | 500 | 497 | 500 | 0 | 0 | 0 |
| BinPicking | 500 | 500 | 500 | 500 | 500 | 500 |
| BoxClose | 500 | 499 | 500 | 500 | 499 | 500 |
| Disassemble | 500 | 500 | 500 | 500 | 500 | 500 |
| PegInsertSide | 500 | 500 | 500 | 500 | 500 | 500 |
| PickPlaceWall | 500 | 500 | 500 | 500 | 500 | 500 |
| ShelfPlace | 500 | 500 | 500 | 500 | 500 | 500 |
| StickPull | 494 | 494 | 494 | 488 | 489 | 489 |
| StickPush | 500 | 500 | 500 | 500 | 500 | 500 |
| **All 5,000** | 4994 | 4990 | 4994 | 4488 | 4488 | 4489 |

With MuJoCo normals, 4,997 starts agree with the published records on **both** verdicts. The first-success field, including shared misses, matches on 4,844. On 3,327 starts the entire action buffer matches the published digest. The corresponding vertex-only counts are 4,993, 4,527 and 1,980. The regular suite provides no complete success-step list, so this full comparison uses only the published fields.

The heading **MuJoCo normals** refers to a shading rule in our software camera. Both configurations use the same MuJoCo physics and the same frozen programs. [Per-task comparisons](normal-change.csv) record corrected and newly introduced differences. [Changed outcomes](different.csv) preserve both directions of disagreement by start. [Full results](suite.csv) and the [vertex-only control](vertex/suite.csv) also record the sampled camera numbers and steps, success intervals and SHA-256 of the 500 × 4 little-endian float32 actions. The minimum and final measures have task-specific meanings, including a signed height difference for Disassemble. A minimum measure alone cannot establish success.

### Which starts differ?

1. The earliest different action digest and first-success step in both evaluations occur on [Assembly #8][timing]. The native run first succeeds at step 323. Both browser runs reach the criterion at 319. On [Assembly #46][timing2], the first later case, the values are 299 and 304. These small timing changes leave both verdicts intact.
2. In the vertex-only run the earliest different any-step result occurs on [Basketball #118][basket]. The earliest different final result occurs on [BoxClose #312][box]. The identical aggregate final count of 4,488 hides two discrepancies in each direction. With MuJoCo normals, both of those starts agree with the original records.
3. With MuJoCo normals all 5,000 any-step results agree. The earliest changed final verdict is [StickPull #43][gain]. The browser ends with the tip inserted, as it also does on [#203][gain2]. In the published records those two starts pass transiently. On [#74][loss] the direction is reversed. These three differences leave one more terminal success in the browser.

The [insertion check](../../docs/lab/hl15mw/world.js) explains the first loss on #74. Steps 284 to 466 pass. At step 467 the slot is 116.323 mm from the goal, within the 120 mm limit. Its tip has slipped to x = -0.00975 mm relative to the slot, outside the required x ≥ 0. At step 500 the x offset is -0.603 mm.

| StickPull | Native | Native commands in WebAssembly | Browser commands in native EnvPool | Browser | First changed action | Final slot distance in browser | Final tip x in browser |
|---|---|---|---|---|---:|---:|---:|
| #43 | #288 / × | #288 / × | #288 / ✓ | #288 / ✓ | 285 | 119.708 mm | 2.345 mm |
| #74 | #284 / ✓ | #284 / ✓ | #284 / × | #284 / × | 209 | 116.481 mm | -0.603 mm |
| #203 | #307 / × | #302 / ✓ | #302 / ✓ | #299 / ✓ | 285 | 118.245 mm | 8.571 mm |

Each pair shows the first passing step and the verdict on step 500. The command swaps use ordinary unaltered dynamics. They isolate differences after simulation from changes in the actions produced by the different camera inputs. The first action column compares the two complete live runs.

On #43 and #74 changing only the input commands in native EnvPool reverses the final verdict. The same observation sequences fed to CPython and Pyodide yielded identical command values on both starts. In #43 one changed command at step 285 was enough. In #74 the cap estimates at step 207 already differ by 0.052 mm. Five commands differ, starting at step 209. On #203 changing the solver build alone also changes the verdict, even with exactly the native commands. The evidence does not single out one cause for #203.

### Separate Basketball study

| Program | Camera | Any | Final | Open command and final | RGB proxy |
|---|---|---:|---:|---:|---:|
| Ordinary | Published | 500 | 0 | 0 | 0 |
| Ordinary | Vertex only | 497 | 0 | 0 | 0 |
| Ordinary | MuJoCo normals | 500 | 0 | 0 | 0 |
| Timed | Published | 500 | 500 | 500 | 500 |
| Timed | Vertex only | 497 | 497 | 497 | 497 |
| Timed | MuJoCo normals | 500 | 500 | 500 | 500 |

The native timed-release records end with four consecutive successful open-command steps in 493 cases and five in seven cases. The browser with MuJoCo normals ends with four in 493 and five in 7. Across 250,000 evaluated steps with each program, the individual success bits differ on 265 ordinary and 0 timed steps.

Only 52 ordinary and 51 timed command buffers match all the published bytes with MuJoCo normals. The opening step agrees on 487 ordinary starts and every timed start. The agreement in timed scores does not imply identical actions or trajectories.

Each row uses 500 paired starts. The two actors share the initial conditions. These 1,000 trials per camera are separate from the ten-task totals. The author publishes the [complete lists of successful and open-command steps][pairdata]. See [paired.csv](paired.csv) and the [camera control](vertex/paired.csv) for per-start discrepancies and image proxy values.

## Why a camera detail can change the result

[MuJoCo 3.11.0’s mesh upload][mesh] uses a triangle’s face normal for an individual untextured corner when its dot product with the vertex normal falls below 0.8. Triangles with texture coordinates retain their stored vertex normals. The [shared adapter](../../docs/lab/hl15mw/normals.js) implements this rule across all scene meshes. The camera switch changes only that choice. It leaves mesh positions, dynamics, lighting parameters, motion programs, segmentation thresholds and success conditions fixed.

For the timed [paired start #254][inspect] (seed 18599633), native EnvPool produced one orange component of 232 pixels at the first exposure. Vertex-only shading split it into 108 and 105 pixels. The actor chooses the largest component. Its estimated centre moved by 12.845 mm. With the mesh rule the selected region has 232 pixels and the centre differs from native by 0.000 mm. The mean absolute RGB channel difference from native fell from 0.889 to 0.277 out of 255 on that frame.

The first changed vertex-only action was #302. Native physics driven by the vertex-only commands also missed. With the new camera the browser first passed at step 497 on this start.

The zoomed mask is a display calculation on the captured RGB pixels. The crosshair comes from the selected position returned by Python, projected back through the actor’s calibration at 32 mm. The overlay appears only when that result agrees with the independently computed component centroid. The gallery keeps the unmarked image available.

### Isolated checks

The 66 original native controls include #1, #2, #3, #250 and #500 in each task, all six published StickPull misses and five starts from each paired Basketball actor. CPython with native EnvPool matched all 66 published action digests and both verdicts. These runs cover 33,000 commands.

| Test on the same 66 starts | Result |
|---|---|
| Native commands in MuJoCo WebAssembly | Both verdicts agree on all 66. One of 33,000 individual bits differs. StickPull #500 first passes at step 280 in WebAssembly and 281 in native EnvPool. Maximum absolute error in the three object observation coordinates is 2.365 mm. |
| Native RGB in the original policy under Pyodide | 60/66 action digests match. Maximum absolute component difference is 1.73e-16. |
| Both sensors at the same 167 capture times | Mean channel difference from native is 0.5164 with vertex normals and 0.2983 with the MuJoCo rule. |
| Full browser, vertex only | 66/66 agree on both verdicts. 5 step bits and 180 command vectors differ. |
| Full browser, MuJoCo normals | 66/66 agree on both verdicts. 3 step bits and 121 command vectors differ. |

- [Browser checks](browser.csv) and the [vertex-only control](vertex/browser.csv) compare locally generated native trajectories against browser execution. [Camera checks](optics.csv) compare both cameras at the native exposure times while the simulator follows the same commands. Pixel error means the average absolute difference per eight-bit channel over the whole frame. The MuJoCo rule reduced this error on all 167 frames. Across the 5,000 full live runs, 328 first-success differences disappeared and 11 new ones arose.
- The 28 [selected cases](selected.csv) include every changed any-step or terminal verdict in either round, the first earlier and later first-hit comparisons when available, the published StickPull terminal misses, and the paired Basketball controls. They deliberately overrepresent discrepancies. With the same native commands, WebAssembly changed 110 of 14,000 step verdicts concentrated on StickPull #43, #81 and #203. Only #203 changed a terminal verdict. Some of the 28 are also among the original 66, so the two sets should be reported separately.
- [Crossed checks](effects.csv) and the [vertex-only control](vertex/effects.csv) separate the implementations. `wasm_native` runs the native actions in WebAssembly. `native_live` runs actions from freshly rendered browser RGB in native EnvPool. `cpython_live_rgb_max` compares CPython and Pyodide on the same browser sensor inputs. A blank first-success field means no successful step. The cap and tip errors compare estimates made at the same completed action count in the two live runs. Physical states can differ by then. [Aligned frames](selected-optics.csv) cover this additional selection.

## Repeat the comparisons

Use the [pinned checkout][root] and its [native dependency lock][lock]. The native checks here used macOS on Apple silicon, CPython 3.13.18, EnvPool 1.4.0, envpool-assets 0.5.0 and NumPy 2.6.0. The test installation used the Meta-World asset subset from the official wheel. A complete installation of the lock also includes unrelated environments and can be large. Native rendering depends on platform and graphics driver.

Browser checks used Chrome 159.0.8154.113, Node 26.15.0, Playwright Core 1.62.1, Pyodide Python 3.14.2 and NumPy 2.4.6. The testing scripts require a local Chrome channel and an installation of `playwright-core` visible to Node. Run from the gallery repository root. In one terminal serve the existing site.

```sh
python3 -m http.server 4313 --bind 127.0.0.1 --directory docs
```

In another terminal use your Python environment containing the pinned EnvPool installation. The verification script runs one browser or native process at a time. Give it an empty scratch directory outside the web root. It generates raw private validation fixtures there and writes the comparison tables into its `reports` subdirectory.

```sh
export PYTHON=/path/to/native-environment/bin/python
nice -n 12 sh tools/hl15mw/verify.sh /path/to/embodied-hl-15 http://127.0.0.1:4313/ /path/to/scratch
```

For a quick interface test, run `node tools/hl15mw/ui.mjs http://127.0.0.1:4313/`. It checks both languages, ten tasks, a mobile layout, stepped poses, calls, source highlighting, sensor history and the two camera settings. To rerun a slice of the full suite, pass inclusive row numbers after a fresh output path. The paired script accepts paired trial numbers in the same positions. Use `MW_DRAW=vertex` to select the camera control.

```sh
node tools/hl15mw/suite.mjs http://127.0.0.1:4313/ /path/to/embodied-hl-15 /tmp/hl15-slice.jsonl 618 618
node tools/hl15mw/paired.mjs http://127.0.0.1:4313/ /path/to/embodied-hl-15 /tmp/hl15-pair.jsonl 254 254
```

To inspect the package build without changing the distributed files, point the packer at a fresh output directory. It reads [EnvPool’s task table][tasks], checks the released file hashes, extracts the two lists of seeds, and packages only the 72 referenced Meta-World assets. Each scene file has its own [SHA-256](../../docs/lab/hl15mw/files.json).

```sh
python3 tools/hl15mw/prepare.py /path/to/embodied-hl-15 /path/to/envpool /path/to/envpool_assets/mujoco/metaworld/assets /tmp/hl15-package
node tools/hl15mw/normals.mjs
```

The reader file stores a signed first-success step for each of the 6,000 published results. Zero means the episode never passed. A positive value means it passed at the last step, a negative value means it passed only before that. The interface test compares every label and seed with the respective evaluation record.

The optional raster build uses [WASI SDK 35.0][wasi]. On a working copy, `CC=/path/to/wasi-sdk/bin/clang sh tools/hl15mw/build.sh` writes `raster.wasm` and prints its hash. The sensor validates that hash at load time. The renderer has no task names, target coordinates or stored images.

## 中文导读

[同一起点的定时投篮][latezh]与[常规投篮][earlyzh]各执行 500 步。曾达标只要求有一步通过，末步达标只看第 500 步。定时策略先等待，重新读图，执行抓取和搬运，直到第 489 条指令才从闭合切换到张开。评测器在开爪前与第 500 步各拍一张侧视图。投影距离的变化不能直接判断物理接触，也不能保证球停留在篮筐。

[配对起点 254][inspectzh]可切换「MuJoCo 法线」与「仅顶点法线」。点开左上角的真实相机图，选第一张俯视图，再点「球心分色」。橙色是入选连通域，蓝色是其余候选，十字标在 Python 实际返回的估计中心。原始图像始终可以切回。右侧调用记录来自正在执行的程序，原始代码标记当前动作对应的 `yield`，许多动作沿用此前依据图像生成的计划。

作者公开的十项成绩为曾达标 4,994 / 5,000，末步达标 4,488 / 5,000。Chrome 使用 MuJoCo 法线时两项分别为 4,994 与 4,489，仅顶点法线对照为 4,990 与 4,488。另选的 500 个投篮起点逐一配对，作者定时策略的末步成绩为 500 / 500，网页两种相机分别为 500 / 500 和 497 / 500。逐局结果见[十项表](suite.csv)、[配对表](paired.csv)和[不同的起点](different.csv)。

[拉杆第 74 组][losszh]选择「首次失分」，网页重新计算到曾达标后第一次未达标。使用默认法线时，第 284 至 466 步达标。第 467 步虽然距离不超过 120 毫米，杆尖已不满足插入判据。[第 43 组][gainzh]和第 203 组则从作者记录的末步未达标变为达标。默认模式下，5,000 局中只有这三局的末步判定与原记录不同。因此总数多出一局。第 43 组只有第 285 步的动作不同，将这组网页动作交给原生 EnvPool 后，末步同样达标。第 203 组即便使用相同的原生动作，仅更换物理引擎构建也会改变末步判定。作者首次达标步数和末步结果在界面中单独标出，控制器与判分程序不读取这一栏。

这套结果来自十个选定的 Meta-World 仿真任务，和 [PiPER 五项](../hl15/README.md) 分开统计。定时投篮在 250,000 个控制步的判定完全吻合，500 局里有 51 局动作字节完全一致。两轮测试使用相同的公开起点，第二轮在分析首轮差异后对齐了通用网格法线规则。没有根据起点改动作、成功阈值或程序输入。表中保留了不一致的起点及对照数据。这里没有真机测试，也没有重新评估其他训练方法。

## Source and terms

Di Zhang’s [MIT license](../../docs/lab/hl15mw/LICENSE) covers the original policy code. The [upstream notes](../../docs/lab/hl15mw/THIRD_PARTY.md) describe the original repository. This viewer additionally distributes the referenced Meta-World scene files under the [Meta-World MIT license](../../docs/lab/hl15mw/licenses/MetaWorld-MIT.txt). The EnvPool port follows its [Apache 2.0 license](../../docs/lab/hl15mw/licenses/EnvPool-Apache-2.0.txt). The shared [official MuJoCo package](../../docs/lab/vendor/mj311full/README.md) includes the Apache 2.0 terms and third-party notices. The raster module includes the [WASI runtime notices](../../docs/lab/hl15mw/licenses/WASI-SDK.txt).

[root]: https://github.com/trotsky1997/embodied-hl-15/tree/bfba8728e36c6d11a11ad30d0745a6d201a82c1a
[paper]: https://github.com/trotsky1997/embodied-hl-15/blob/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/docs/QUALITY-LATEST.md
[quality]: https://github.com/trotsky1997/embodied-hl-15/blob/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/quality_latest/FROZEN.json
[timed]: https://github.com/trotsky1997/embodied-hl-15/blob/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/basketball_terminal_suite/FROZEN.json
[records]: https://github.com/trotsky1997/embodied-hl-15/blob/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/data/latest-quality-episodes/heuristic.csv.gz
[pairdata]: https://github.com/trotsky1997/embodied-hl-15/tree/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/data/basketball-terminal
[terminal]: https://github.com/trotsky1997/embodied-hl-15/blob/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/docs/BASKETBALL-TERMINAL.md
[lock]: https://github.com/trotsky1997/embodied-hl-15/blob/bfba8728e36c6d11a11ad30d0745a6d201a82c1a/requirements-envpool-lock.txt
[env]: https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/metaworld/metaworld_env.h
[tasks]: https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/metaworld/tasks.h
[assets]: https://github.com/Farama-Foundation/Metaworld/tree/b9839f6210b68c38feb2ad92df33f8fd7c38d689/metaworld/assets
[mesh]: https://github.com/google-deepmind/mujoco/blob/b85fdca54f0e0038b804af146a0b4e94199e00d0/src/render/classic/render_context.c#L233-L319
[wasi]: https://github.com/WebAssembly/wasi-sdk/tree/cd0673eeb91c404ee808e4215dbc157ee9a5cca4
[early]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=Basketball&actor=paired&layout=1#hl15mw
[late]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=Basketball&actor=timed&layout=1#hl15mw
[inspect]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=Basketball&actor=timed&layout=254#hl15mw
[vertex]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=Basketball&actor=timed&layout=254&draw=vertex#hl15mw
[earlyzh]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=Basketball&actor=paired&layout=1#hl15mw
[latezh]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=Basketball&actor=timed&layout=1#hl15mw
[inspectzh]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=Basketball&actor=timed&layout=254#hl15mw
[pull]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=StickPull&layout=83#hl15mw
[transient]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=StickPull&layout=43#hl15mw
[gain]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=StickPull&layout=43&revision=hit#hl15mw
[loss]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=StickPull&layout=74&revision=loss#hl15mw
[losszh]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=StickPull&layout=74&revision=loss#hl15mw
[gain2]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=StickPull&layout=203&revision=hit#hl15mw
[gainzh]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=StickPull&layout=43&revision=hit#hl15mw
[timing]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=Assembly&layout=8#hl15mw
[timing2]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=Assembly&layout=46#hl15mw
[basket]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=Basketball&actor=quality&layout=118&draw=vertex#hl15mw
[box]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=BoxClose&layout=312&draw=vertex#hl15mw
