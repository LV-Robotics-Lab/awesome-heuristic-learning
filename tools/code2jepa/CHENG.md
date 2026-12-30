# Cheng’s 999-byte program on a local contact fixture

[Letters](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=letters#jepa999) · [Push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push#jepa999) · [Cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube#jepa999) · [Marker](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker#jepa999) · [Earbuds](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=bud#jepa999)

[Zhenglin Cheng’s post](https://x.com/cheng_zhenglin/status/2137841881212150237) gives a short Python function, `play(C,m,Z,G,A,n,p)`. The 999 bytes cover the decision program. Point-cloud sensing, five external callbacks including motion planning, geometry, physics and judging are outside that byte count. Cheng reports over 99% success on five tasks and over 98% on simple out-of-distribution tests. The post does not supply the original environment or evaluator. **Our measurements concern the reconstructed fixture `cheng-contact-1` only. They cannot verify those reported rates.**

The [recovered file](../../docs/lab/cheng/play.py.txt) restores the `y.top` token that X formats as a link. Its SHA-256 digest is `f34274748530ef92f6d8e7abdb5f6574bacd31a051ed377b9242795296385972`, matching the [independently documented digest](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/docs/comparison.md). The [loader](../../docs/lab/cheng/source.js) checks both the byte length and digest before execution.

## When the program sees a change

Try **Push**, layout 0. The program first scans at 0.48 s. A horizontal force on the first tile at 0.58 s displaces it by about 11 mm. At 0.94 s Python calls `C()` again inside line 19. The next `m(c,v,a)` uses that fresh measurement. **Cloud** shows the last scan and its timestamp. The timestamp stays fixed while the arm moves. **Nudge** pauses and queues another push for the next command. A push *after* the final scan of that tile can spoil the grasp. In **Offset**, changing X or Y translates loose pieces by up to 20 mm and starts over. Rotating the view leaves the sensor fixed.

**Python** shows the complete source. Green highlights mark CPython line events on the current resumption. Amber marks the exact callback expression waiting for a result. It stays in place while the motion helper is interpolating. For example, `Z(z)`, `G(w)` and `Z(v)` all occupy line 20. Their highlighted spans differ. **Calls** reports interpreter entries, real scikit-learn clustering when invoked, motion samples and integration calls. A source line can run several times in one resumption or stay suspended across many physics steps.

## What runs

* The [CPython bridge](../../docs/lab/code2jepa/cheng-bridge.py) inserts a yield around each external callback expression in the syntax tree, preserving source locations. The caller resumes with the measured cloud for `C` and with `None` for the motion helpers. NumPy, the original branching and actual scikit-learn DBSCAN run in Pyodide. The native comparison executes the untransformed file.
* [Cloud selection](../../docs/lab/code2jepa/cheng-helpers.py) follows [YQ’s MIT-licensed probe](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/peers/probes.py). See the [license](LICENSE-jepa-rgb.txt). Here, both `C(230)` and `C()` sample a fixed orthographic view. We do not infer a physical meaning for the 230 argument. Rays through a 680 × 440 mm work area intersect current boxes and cylinders at 1 mm spacing. A point is the highest visible surface at that XY, rounded to millimeter height. Plane, hands and artwork are excluded. The goal mat has color index 28. Other surfaces have index 1. The display alone takes maximum height in each 2 mm cell, shown blue to yellow with the mat in orange.
* The [motion adapter](../../docs/lab/code2jepa/cheng-helpers.py) interprets complex XY and scalar height in millimeters. The remaining values are yaw, half-opening and tilt. Yaw subtracts π/2 to match the jaw axis and uses the nearest equivalent angle. Roll negates tilt. `m` can set one or both hands. Omitted values hold. `Z` is absolute unless its second argument requests a relative move. `G` sets the half-opening and `A` rotates the first hand. `n=2` and `p=π/2` select Cube. Single-hand tasks use `p=−π/2` for tiles and `p=0` otherwise.
* The local helper interpolates each move with `u²(3−2u)` at 50 Hz. Duration uses nominal rates of 460 mm/s in space, 350 mm/s vertically, 86 mm/s for the total gap, 3.2 rad/s in yaw and 2.6 rad/s in roll. The longest duration determines the step count with an eight-command minimum. The explicit first command uses 24 samples. After `play` returns the actuators hold their last targets for 40 periods.
* [MuJoCo 4.2.0](../../docs/lab/code2jepa/cheng-scene.js) advances ten 2 ms steps per command. Both tools have XYZ, yaw, roll and independently driven opposing jaws. Single-hand tasks park the second tool off the table. Only the pads and finger arms collide. Loose pieces move through free joints. The top cube layer and lid have hinges. Grasping uses frictional contact throughout. No object is attached, teleported to a goal or moved by a recorded trajectory.

The separate [synthetic probe](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/peers/probes.py) measures how the first approach or push rescan follows a 10 mm translation. Its point clouds and outcomes are independent of the contact tests below.

## Local checks and results

[Layout 0](../../docs/lab/code2jepa/cheng-scene.js) is a reference arrangement. Layouts 1–7 perturb angles and positions with a deterministic generator. Tile layouts also permute the pickup lanes. These small, calibrated layouts exercise each branch. They do not estimate the probability of success on unseen tasks.

Every [local check](../../docs/lab/code2jepa/cheng-contact.js) requires five final commands in the accepted pose with no pad load and no solver warning. Green pad lights indicate a contact constraint force above 0.002 N on the last integration substep. Bits 1 and 2 describe the left fingers and bits 4 and 8 the right fingers.

| Task | Geometry and local criterion | Native / Chrome |
| --- | --- | --- |
| Letters | The four marked tiles are rectangular prisms with 31, 34, 37 and 40 mm widths, 30 mm depth and 30 mm height. The program sorts them by measured aspect ratio. Each must rise above 55 mm under grip, then land flat within 8.5 mm and 0.103 rad of its printed target. | 8 / 8 each |
| Push | Same task. A force at step 29 acts for 20 ms with nominal acceleration 20 m/s² before resistance. The first tile must move over 4 mm within ten commands. | 8 / 8 each |
| Cube | A 54 mm cube sits on the table. The left hand turns the 18 mm top layer −90° within 0.08 rad. Both grips must be loaded for eight samples between −80° and −10°. The core must stay upright and finish within 12 mm. | 8 / 8 each |
| Marker | The program makes one insertion with the left 150 mm marker. A second marker remains in the scene. The selected marker must rise above 90 mm under grip and finish inclined toward vertical with both endpoints inside the 233 mm cup. | 8 / 8 each |
| Earbuds | Each head must rise above 55 mm under grip. Both stems finish upright within 6 mm of their sockets. The pads must touch the hinged lid and close it to at least −0.08 rad. | 8 / 8 each |

[Chrome 159.0.8154.113](cheng-browser.json) and [native CPython 3.12.15 on macOS arm64](cheng-native.json) used independent MuJoCo runs. All 40 verdicts, reasons, control counts and callback sequences agreed. The largest absolute difference in a final planar distance was below 0.000054 mm. Solver trajectories can still differ.

The [numerical test](cheng-check.mjs) also passed the browser’s measured geometry at each scan to the untouched [native Python program](cheng-native.py). Across 104 scans, 992 total callbacks and 15,684 actuator commands, maximum absolute differences were 8.89 × 10⁻¹⁶ or less for the callback records and 1.78 × 10⁻¹⁵ or less for actuator components. The comparison includes every target and sample. It checked 80,644 displayed operations and 156,840 integration calls. Only the integration row changed joint coordinates.

A separate negative control on Letters, layout 0, queued a **Nudge** at step 57, after the tile’s last scan. The first tile moved 11.08 mm and never reached lift height. Three of four tiles finished in place. The browser reported a missed grasp. This trial appears under `extra` and is excluded from the standard layout totals.

## Repeat the checks

Use Python 3.12, Node.js 22.18 or newer, Playwright and Chrome. Browser packages include CPython 3.14.2, NumPy 2.4.6, SciPy 1.18.0 and scikit-learn 1.8.0. See the [Pyodide notices](../../docs/lab/hlimage/CHENG-NOTICES.md). The native command below uses the independent Python stack. Run it in a virtual environment.

~~~sh
work=$(mktemp -d)
python -m pip install mujoco==4.2.0 numpy==2.6.0 scipy==1.18.1 scikit-learn==1.10.0
python tools/code2jepa/cheng-native.py docs/lab/cheng/play.py.txt --out "$work/cheng-native.json"
~~~

Separately serve the checkout with `python -m http.server 4198 --bind 127.0.0.1 --directory docs`. The numerical test checks the supplied [native report](cheng-native.json) and invokes CPython again on freshly measured inputs. The [page test](browser.mjs) checks actual worker poses against rendered body matrices, interpreter highlights, branch calls, pause and single stepping, control widths and live playback.

~~~sh
url=http://127.0.0.1:4198/
PYTHON=python HP_BROWSER=chrome node tools/code2jepa/cheng-check.mjs "$url" "$work/cheng-browser.json"
CHENG=1 HP_BROWSER=chrome node tools/code2jepa/browser.mjs "$url"
~~~

## 中文说明

[Zhenglin Cheng 发布的 999 字节程序](https://x.com/cheng_zhenglin/status/2137841881212150237)包含决策代码。原帖未附传感器、运动接口和评测环境。本站重建点云、动作辅助函数、夹爪、物体和判据，所有接触结果只属于本地场景 `cheng-contact-1`，无法验证作者报告的成功率。

程序只在调用 `C` 时读取点云。点「点云」可查看最近一次观测及时间戳。推移任务的布局 0 在 0.48 秒首次扫描，0.58 秒推开第一片字牌，0.94 秒重新扫描并修正抓取位置。「Python」中绿色标出本次执行经过的源码行，橙色标出正在等待的具体表达式。多次回调写在同一行时，橙色仍能区分每次调用。

浏览器仅在外部回调处插入可暂停的 `yield`，原有分支、NumPy 计算和 scikit-learn 聚类都在 CPython 运行。点云每毫米采一个格点，从当前 MuJoCo 碰撞几何计算可见表面。夹爪用接触和摩擦抓取物体，不会把物体绑定到手上。每 20 毫秒发送一条执行器指令，推进十个物理子步。魔方转顶层，插笔只操作左笔，耳机要放入槽内并用夹爪合盖。

五项任务各八个本地布局，原生 MuJoCo 和 Chrome 的 40 次结果与原因一致。用浏览器每次实测的几何输入运行未改写的 Python 程序，992 次回调和 15,684 条执行器指令的最大绝对差分别小于 8.89 × 10⁻¹⁶ 和 1.78 × 10⁻¹⁵。另在拼字布局 0 的第 57 步追加轻推，首片字牌的最后一次扫描已经结束，夹爪抓空，只有三片归位。独立的 10 毫米感知测试只检查接近阶段对平移的响应。

## Does the first approach move with the object?

[Run the 10 mm test](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fixture=probe&task=push#jepa999) · [Measurements](cheng-probe.json) · [Reference points](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/results/probes/rows.jsonl)

The second mode isolates a sensing decision. For each of 100 starts in each task, the browser sends Cheng’s program a pair of synthetic point clouds. The second input moves the loose objects 10 mm. In **Push**, the first scan stays unchanged and the shift appears on the closer scan. The two crosshairs show the actual approach requests from Python. If their difference follows the shift within 2.5 mm, the test passes. **Push** uses the corrected approach, the second request. The other tasks use the first one.

This mode uses [YQ’s surface sampler and protocol](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/peers/probes.py) with 1 mm grid spacing. All 500 decisions agreed with the reference. The 1,000 coordinates differed by at most 5.7 × 10⁻¹⁴ mm in Euclidean distance. The viewer reads 2,600 clouds for these pairs. There is no contact simulation in this mode. A tracked approach alone cannot establish that a gripper lifted or placed anything.

To check the result, serve `docs/` at `http://127.0.0.1:4216/`, set `YQ` to a checkout of `jiayaoqijia/jepa-rgb` at the commit above, then run the following in this repository.

```sh
HP_BROWSER=chrome node tools/code2jepa/cloud-probe.mjs "$YQ/results/probes/rows.jsonl"
HP_BROWSER=chrome node tools/code2jepa/cloud-ui.mjs http://127.0.0.1:4216/
```
