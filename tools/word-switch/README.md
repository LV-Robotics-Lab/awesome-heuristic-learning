# Angrycain · Word switch / 目标换词

[Try four programs](../../docs/?task=switch&seed=7&revision=policy&layout=JEPA-CODE#word-switch) · [Original experiment](https://github.com/Angrycain/heuristic-learning-jepa/tree/756cfabe2702c6898076cedb0f3fb30c3a92b88d) · [File hashes](../../docs/lab/word-switch/pins.json) · [11 paired checks](results.json)

This is Angrycain's **single-task extension** of the four-letter spelling challenge. A Cartesian gantry has two sliding fingers and no wrist. The policy receives only a 520 × 400 synthetic orthographic RGB image. The prompt and tiles share a font and scale. A controller chooses two planar points, then a common motion primitive runs 551 MuJoCo steps at 400 Hz. Contact forces carry the tile. A maximum of 12 transfers is allowed.

Angrycain 用自建龙门夹爪单独扩展了拼字任务。双指平移，不能转腕。程序只读 520 × 400 合成正射 RGB 图，图卡和字牌共用字体，1 像素对应 1 毫米。程序输出两个平面坐标。每次取放执行共享动作，在 400 Hz 的 MuJoCo 中积分 551 拍，靠接触力搬牌，每盘最多 12 次。实验没有覆盖其余四项任务或真机。

## Try the same opening / 同一开局比较

- With seed 7, the target changes from JEPA to CODE after move two. **Plan once** ends at JEPA. **Fill gaps** ends at JEDF. **9 angles** and **Regrip** each reach CODE in seven moves. The second-position E is useful in the last slot.
- [Tilted seed 799949695](../../docs/?task=tilt&seed=799949695&revision=angles#word-switch) gives `ZI_C` in four moves. Regrip gets ZINC in seven. [Combined seed 799949705](../../docs/?task=combo&seed=799949705&revision=policy#word-switch) ends at `SPI_` after 12 moves. N is present but its absolute yaw is about 0.204 rad, beyond the 0.18 rad tolerance.
- Drag the board to orbit, or use the arrow keys and Home. Colour cues, the gripper support and arrows belong to this observer view. RGB shows the **latest decision image** at rest. No new image is taken during a transfer. Results under the board appear only after running that version on the selected setup.
- 种子 7 在第 2 步把 JEPA 改成 CODE。开局规划版得到 JEPA，只补空位版得到 JEDF。九角度版与原位重夹版都会把 E 从第 2 格移到第 4 格，用 7 步拼出 CODE。
- 种子 799949695 的大角度条件可复现九角度版的 `ZI_C` 和重夹版的 ZINC。组合压力种子 799949705 会用完 12 步，N 已在第 4 格，偏航绝对值约 0.204 弧度，超过 0.18，结果为 `SPI_`。
- 拖动桌面或用方向键旋转视角，Home 复位。颜色、箭头和夹爪横梁只用于旁观。RGB 显示最近一次决策的输入，搬运中不另取图。底部保留同一开局中各版已经跑完的成绩。

## Scope and scoring / 范围和判分

A tile must have reached a centre height of 49 mm, finish within 5 mm of the slot centre at a height of 9 ± 1 mm and satisfy the yaw tolerance. After a further 100 ticks, accepted tiles must stay face up and move no more than 1 mm. The word, intervention and stability checks must all pass. Removal is a pose reset of an occupied tile, with its lift flag cleared. Cycle shifts the card left after four moves. Combined changes the word after two moves with extra position and yaw variation.

评分独立使用真实位姿。牌心须曾升至 49 毫米，最终离槽中心不超过 5 毫米，高度 9±1 毫米，偏航绝对值不超过 0.18 弧度。再静置 100 拍，合格牌位移不能超过 1 毫米且牌面朝上。最终拼词、事件触发和稳定性必须同时通过。移牌直接重置一块已放好字牌的位姿并清除抬升记录。循环左移在第 4 步后触发，组合压力在第 2 步后改词并加大初始位置及角度扰动。

The counts below come from the [author's frozen table](https://github.com/Angrycain/heuristic-learning-jepa/blob/756cfabe2702c6898076cedb0f3fb30c3a92b88d/holdout.csv). Each cell counts successes on the same 400 seeds. The 9,600 unique keys correspond to 1,200 distinct initial image digests. We checked the table and reran a small sample separately.

下表来自作者保存的留出记录。每格在相同 400 个种子上统计通过数。9,600 条记录键唯一，共 1,200 个开局图摘要。本站核对了整张记录表，实际重跑范围见下方抽查。

| Program | Fixed 固定 | Remove 移牌 | Switch 换词 | Cycle 左移 | Tilt 倾斜 | Combined 组合 |
|---|---:|---:|---:|---:|---:|---:|
| first.py | 400 | 0 | 0 | 0 | 129 | 0 |
| refill.py | 400 | 400 | 0 | 0 | 129 | 0 |
| angles.py | 400 | 400 | 400 | 400 | 189 | 83 |
| policy.py | 400 | 400 | 400 | 400 | 400 | 321 |

The 2,619 B count covers `policy.py` only. The shared `Physics.move` primitive uses another 847 B within the 4,194 B `physics.py`. The 535 B refill policy imports the detector from `first.py`. The intermediate `revise.py` was a development variant outside the four frozen policy columns.

2,619 B 仅指最终策略文件。共享动作另计 847 B，属于 4,194 B 的物理环境文件。补空版文件本身为 535 B，还依赖开局版的检测函数。开发期间的 revise.py 不在四版留出对照内。

## Verification / 抽查

[The 11 trials](trials.json) include all four policies on the demonstration and seven held-out combinations covering all six conditions. Native Python and Chrome agreed on all **81 RGB digests** (16 hex digits of SHA-256, following the benchmark), **71 actions and their history**, **4,291 source stops** (file, line, event, owner and physics tick) and every final field. All seven held-out rows matched the original 13 columns. Comparing every 117-component qpos vector at those stops gave maximum absolute differences below 3.47 × 10⁻¹¹ mm for translations and 1.58 × 10⁻¹² for quaternion components. Sampled poses do not cover every integration tick.

抽查涵盖种子 7 的四版和另外七局留出试验。原生端与 Chrome 的 81 次 RGB 图像摘要、71 次动作与历史、4,291 个源代码停点和全部结果字段相同。七局留出记录的 13 个字段均与作者表格一致。逐停点对比 117 维 qpos，平移最大差小于 3.47 × 10⁻¹¹ 毫米，四元数分量最大差小于 1.58 × 10⁻¹²。比较的是采样点，未逐积分拍比对。

The browser retrieves seven original modules at a fixed revision and checks their SHA-256 hashes before loading them. They are not redistributed here. The original `bench.run` controls setup, observations, decisions, perturbations and scoring. The MuJoCo bridge uses one real 4.2.0 model and solver state, with Python array views for qpos, qvel and ctrl. The Python observer uses the original 30 Hz frame hook and selected source lines. JSPI pauses the actual call. Without JSPI each request recomputes up to the requested stop or batch from the seed, which is slower. No recorded action is an input.

浏览器按固定提交取七个原始模块并核验 SHA-256，本目录不打包上游代码。原版 bench.run 负责开局、观测、决策、干扰和判分。浏览器通过适配层使用 MuJoCo 4.2.0 的真实模型和求解器状态，按原版 30 Hz 回调、动作阶段边界和决策行展示。支持 JSPI 时直接暂停 Python 调用，否则从种子重算至所需停点或批次，速度较慢。运行不读预录动作。

### Repeat locally / 本地复核

Use a clean checkout of the pinned original and serve the collection from its `docs` directory. Install Playwright in your own Node environment with Chrome available. All three environments use MuJoCo 4.2.0. The recorded native run used CPython 3.12.15, NumPy 2.4.6, SciPy 1.18.1 and Pillow 13.0.0. Chrome used Pyodide with Python 3.14.2, NumPy 2.4.6, SciPy 1.18.0 and Pillow 12.2.0. The original release used NumPy 2.2.4, SciPy 1.17.1 and Pillow 12.3.0.

用固定提交的干净上游副本，在本站仓库根执行以下命令。启动服务后，在另一个终端运行核对脚本。使用已安装的 Chrome 与 Playwright。原生临时文件只供 Node 端对照，浏览器接收试验设置。

```sh
python -m http.server --directory docs --bind 127.0.0.1 8000
```

```sh
upstream=/path/to/heuristic-learning-jepa
git -C "$upstream" rev-parse HEAD
# 756cfabe2702c6898076cedb0f3fb30c3a92b88d
out=$(mktemp -d)
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 \
  python -I tools/word-switch/native.py "$upstream" "$out/native.json.gz"
node tools/word-switch/browser.mjs http://127.0.0.1:8000/ "$out/native.json.gz" "$out/report.json"
```
