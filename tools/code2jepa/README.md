# Code2JEPA on a local contact fixture

[Letters](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters#code2jepa) · [Two pushes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push#code2jepa) · [Cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube#code2jepa) · [Markers](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker#code2jepa) · [Earbuds](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=bud#code2jepa)

[Ling-Hao Chen’s Python file](https://github.com/LinghaoChan/code2jepa/blob/fafabb14dea6f3e115ccf520ff78235f52577b4a/code2jepa.py) defines a state-based controller for five tabletop tasks. The browser executes those exact 3,517 bytes at 50 Hz in CPython via Pyodide. The [author’s demonstration](https://x.com/Evan_THU/status/2137812814526099468) and [Jiayi Weng’s reported scores](https://x.com/Trinkle23897/status/2138187184964256041) concern other setups. The public repository does not include the imported `eval_code2jepa` module, its robot, layouts, object properties or task checks. **All contact results here belong to our reconstructed fixture, tabletop-1.** No original benchmark score, robot hardware or search process is reproduced.

## Try the feedback

In **Push**, the first force moves J during approach. The program compares two observations and spends another 16 commands aiming. When E moves during descent, Python abandons that reach and lifts the empty jaws. Look for lines 74 and 76 in **Original**. The code never receives a push flag. **Nudge** pauses playback and queues one extra horizontal force on the first item. **Offset** translates all loose pieces by up to 20 mm on each axis before a fresh run. These custom inputs are excluded from the standard layout counts.

The program reads a center, yaw and target XY per piece in meters and radians. **Cube** supplies only the core XY. Its Python branch uses two measurements, at steps 0 and 67, and interpolates between them. The other four branches pass current object state to a Python generator each command. A 3 mm approach threshold, 4 mm descent threshold and 45 mm lift test trigger distinct recovery paths. For the two insertion tasks, identity comes from the initial left-to-right order. Rotating the 3D camera never changes the observation.

## What each trace means

Each highlighted operation completes before the next one starts. The [bridge](../../docs/lab/code2jepa/bridge.py) loads the Python module unchanged. CPython monitoring records function entries, generator resumptions and the source lines actually visited. **Python** highlights those line numbers in the original source. The compact row shows where the outer Python generator is suspended. Its tooltip retains source event order and duplicate visits. One call of `act` is a single trace operation. The program’s commands appear before the joints move.

The [worker](../../docs/lab/code2jepa/index.js) writes 14 position targets and steps MuJoCo ten times at 2 ms per step. Each draw uses the newly integrated coordinates. Pad loads are sampled on the last substep of each 20 ms interval. A green light means an active pad with a normal constraint force over 0.002 N. The numeric mask assigns 1 and 2 to the left fingers, 4 and 8 to the right. The display reports orientations and errors rounded for readability. Local tests compare unrounded quantities.

## Fixture and local checks

[Fixture geometry](../../docs/lab/code2jepa/fixture.js) and [scoring](../../docs/lab/code2jepa/world.js) are original to this site. Layout 0 uses the public peer probe’s letter poses and initial cube XY. Layouts 1–7 perturb poses with the deterministic generator in the fixture. Our grippers have Cartesian position drives, yaw, roll and opposing finger slides. We interpret the last command value as the full jaw gap. In Cube the shorter command omits yaw. Housing, flanges and lights are decorative. Only the pads and finger arms collide. Each loose object has a free joint. The right cube layer and case lid have hinges. The cup and case body are fixed. The scene contains no grasp weld, magnetic attraction, saved command or recorded object trajectory.

A local pass requires a two-finger loaded lift on each loose object, no numerical warning and five consecutive final commands in the accepted pose with the pads released. Tilt, support, grip, duration and settling criteria are fixture choices. The Python code supplies the letter XY and yaw thresholds and the lid threshold.

| Task | Commands | Local additional checks |
| --- | ---: | --- |
| Letters | 1,100 | All four centers rise above 45 mm. XY error is at most 8.5 mm, yaw error at most 0.103 rad. Each letter lands flat at 10 ± 2 mm. |
| Push | 1,250 | Same placement test. At steps 15 and 285 a 20 ms horizontal force gives a nominal acceleration of 20 m/s² before contact resistance. J and E must each move over 4 mm within ten commands. |
| Cube | 334 | A 66 mm cube rises above 100 mm with the left pads on the core and the right pads on the hinged layer for at least ten samples between 10° and 80°. Final turn error is under 0.08 rad from 90°. Core drift is under 12 mm. |
| Markers | 560 | Both 154 mm markers rise above 120 mm. Lower endpoints finish inside the 36 mm inner radius of the cup and near the floor. Both shafts cross the rim at 78 mm. Both upper ends project above it. |
| Earbuds | 705 | Both heads rise above 45 mm, then stand upright within 8 mm of their docks at 47.5 ± 4 mm. The jaws must contact the open lid and close it to at least −0.08 rad. |

## Independent tests

[Chrome 159.0.8154.113](browser.json) and [native Python 3.12.15 on macOS arm64](native.json) agreed on **all 40 local verdicts and reasons**. The two simulations ran independently with MuJoCo 4.2.0. For a separate check of the controller, we also sent each browser observation to native Python after the trial and compared every returned component. The largest absolute difference across 31,592 paired commands was 6.94 × 10⁻¹⁸ in the native output units.

| Local task | Native passes | Chrome passes |
| --- | ---: | ---: |
| Letters | 8 / 8 | 8 / 8 |
| Push | 8 / 8 | 8 / 8 |
| Cube | 8 / 8 | 8 / 8 |
| Markers | 6 / 8 | 6 / 8 |
| Earbuds | 8 / 8 | 8 / 8 |

Both marker failures were retained. On [layout 1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker&layout=1#code2jepa) the second marker finished outside the cup. Its final distance from the cup center was 288.994 mm in Chrome and 311.162 mm in native MuJoCo. This 22.168 mm difference is the largest in the comparison. On [layout 2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker&layout=2#code2jepa) the first marker missed. Across the 38 passing runs the largest difference in final XY error was 1.317 mm. Matching verdicts do not imply identical contact trajectories.

The [instrumented test](check.mjs) also verified 189,664 traced operations and 315,920 integration calls. Integrated coordinates changed only in the physics row. The [page test](browser.mjs) checked the running worker’s body transforms against rendered Three.js matrices, stepped paused operations and exercised live playback, recovery branches, resetting and controls at four widths.

On the separate 10 mm sensor test, Python running in Chrome tracked all 500 pairs. The largest difference from the released approach coordinates was 2.84 × 10⁻¹⁴ mm. This is a check of input response alone.

The [peer harness](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/peers/probes.py) by YQ (jiayaoqijia) tests a different question. It translates synthetic observations by 10 mm and checks whether the first approach follows within 2.5 mm. For a cube it compares the midpoint of both hands on step 60. For the other tasks it compares the first left-hand descent. Push withholds the shift until step 15. We use [the published inputs and outputs](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/results/probes/rows.jsonl). No contact model or success criterion for placement is involved. See the [MIT notice](LICENSE-jepa-rgb.txt).

## Run the checks

Use Python 3.12, Node.js 22.18 or newer and Playwright. Run the following in an isolated checkout with a virtual environment and Chrome available. The pinned upstream file is fetched and hash-checked before any import. It has no license file in the pinned repository and is not included in this checkout. For an offline local test, put a verified copy in `docs/media/sources/code2jepa.py`. The loader looks there only on localhost. The regular page also tries the pinned GitHub and jsDelivr URLs. The local loader accepts no alternate hashes.

~~~sh
work=$(mktemp -d)
python -m pip install mujoco==4.2.0 numpy==2.5.5
curl -fL https://raw.githubusercontent.com/LinghaoChan/code2jepa/fafabb14dea6f3e115ccf520ff78235f52577b4a/code2jepa.py -o "$work/code2jepa.py"
curl -fL https://raw.githubusercontent.com/jiayaoqijia/jepa-rgb/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/results/probes/rows.jsonl -o "$work/rows.jsonl"
python tools/code2jepa/reference.py "$work/code2jepa.py" --out "$work/native.json"
~~~

Serve the site separately with `python -m http.server 4198 --bind 127.0.0.1 --directory docs`. The numerical checker uses the checked-in [native run](native.json) and launches original CPython for each live observation stream. The [page test](browser.mjs) exercises the shipped worker, playback controls and renderer. Compare your native and Chrome reports to the supplied files when changing runtime versions.

~~~sh
url=http://127.0.0.1:4198/
PYTHON=python HP_BROWSER=chrome node tools/code2jepa/check.mjs "$work/code2jepa.py" "$work/rows.jsonl" "$url" "$work/browser.json"
HP_BROWSER=chrome node tools/code2jepa/browser.mjs "$url"
~~~

The controller digest is `07a380b1d2962cd1d71981f16c9c22088e6b36819f3b35501c185fb4a6939d78`. The shared runtime uses [Pyodide](../pybot/), [MuJoCo 4.2.0](../../docs/lab/vendor/mujoco-LICENSE.txt) and [Three.js](../../docs/lab/vendor/three-LICENSE.txt), including its rounded-box geometry.

## 中文说明

浏览器直接执行 Ling-Hao Chen 的原始 3,517 字节 Python 程序。每 20 毫秒输入一次物体状态，收到左右夹爪目标，再推进 10 次 MuJoCo 接触仿真。Python 调用、写入指令、推进物理、读取接触和判定归位分步显示。原始代码页通过 CPython 解释器事件标出当前指令实际访问的行。

作者公开文件没有附带评测器。双夹爪机构、物体、布局、扰动与判据均由本站重建。我们没有复现翁家翌报告的分数。拼字扰动在第 15 步推 J、第 285 步推 E，分别观察重新瞄准和中止下降。魔方只在第 0 和 67 步记录平面中心。两种插入任务按初次从左到右的顺序固定物体身份。

本地共测 40 个布局，原生 MuJoCo 和 Chrome 的判定及原因全部一致，均通过 38 次。两次失败在插笔布局 1 和 2。布局 1 的第二支笔偏离杯心，原生与浏览器的最终误差相差 22.168 毫米。把浏览器实际读取的状态交给原生 Python 后，31,592 对控制指令的最大分量差为 6.94 × 10⁻¹⁸。独立的 10 毫米感知检查中有 500 对输入，第一次接近位置全部跟随平移。此检查不涉及抓取或最终归位。
