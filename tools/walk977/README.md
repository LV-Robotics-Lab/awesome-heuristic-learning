# Walking across robot bodies in 977 bytes · 跨机型步行

[Go2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walker=go2&shove=0.5&seconds=20#walk977) · [G1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walker=g1&shove=0.5&seconds=20#walk977) · [Go1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?walker=go1&shove=0.5&seconds=20#walk977) · [Optimax14](https://github.com/Optimax14/robotics-in-977-bytes/tree/646dd81b2d5f5611bd5b6a1072621fb61f394c4d) · [Controller](https://github.com/Optimax14/robotics-in-977-bytes/blob/646dd81b2d5f5611bd5b6a1072621fb61f394c4d/walk.py) · [Runner](https://github.com/Optimax14/robotics-in-977-bytes/blob/646dd81b2d5f5611bd5b6a1072621fb61f394c4d/run.py)

Compare Go2 and Go1 with a 0.5 m/s shove every three seconds. Select **To push** to stop after the first sideways force is written. The motor command already exists at this point. Step through integration, the height test and the next read to see how the controller reacts. The green rings locate sampled contacts. The blue path follows the horizontal projection of the centre of mass.

用同样的 0.5 m/s 横推对照 Go2 和 Go1。点「到横推」停在首次写入横向力的时刻。此时该步电机命令已经算出。单步查看积分、高度检查和下一次状态读取，就能看到推力何时影响反馈。绿圈是采样接触点，蓝线是质心在地面的投影。

## Measurements · 实测

Native and browser MuJoCo 4.2.0 agreed on the fall decision for all **14 flat-ground runs** over a requested 20 s. Only Go1 with shoves fell, at 15.814 s. The table gives final centre-of-mass X in metres, the value printed by the runner. Each pair is Python / Chrome. All 14 trajectories were computed independently.

原生和浏览器端均用 MuJoCo 4.2.0。**14 组平地实测的跌倒判定完全相同**，只有受推的 Go1 在第 15.814 秒跌倒。下表为原程序报告的终点质心 X，单位为米，每格按 Python / Chrome 排列。两端分别计算全部轨迹。

| Robot 机型 | Requested speed 要求速度 (m/s) | No push 无横推 | Push 横推 0.5 m/s |
| --- | ---: | ---: | ---: |
| Go2 | 0.8 | 16.053 / 16.053 | 16.011 / 16.011 |
| Spot | 0.8 | 15.991 / 15.991 | 15.992 / 15.992 |
| ANYmal C | 0.6 | 12.072 / 12.072 | 12.064 / 12.064 |
| G1 | 0.4 | 7.073 / 7.199 | 6.543 / 6.366 |
| H1 | 0.4 | 7.601 / 7.601 | 7.265 / 7.265 |
| A1 | 0.8 | 15.966 / 15.966 | 16.164 / 16.164 |
| Go1 | 0.8 | 15.853 / 15.853 | 12.296 / 12.296 |

The first five models use the released configurations. Our two **transfer checks**, A1 and Go1, use the model’s default starting configuration and 0.8 m/s. Optimax14 reports 919/1,040 in a broader terrain suite and 10/18 previously untuned bodies walking. The release omits those test harnesses and the sixth tuning model. Those counts stay separate from the flat-ground checks here. The simulation assumes an exact model and full state. It gives no evidence for deployment on hardware.

前五款使用作者公开的原始配置。A1 和 Go1 为本站增加的**外推核对**，采用模型默认起姿，要求速度为 0.8 m/s。作者另报告多地形测试 919/1,040，未参与调参的机型中有 10/18 能行走。该版本未公开这两套评测脚本和第六款调参模型，本站平地核对与这些数字分列。控制器直接使用完整仿真状态和精确模型，不能据此推断真机效果。

**G1 diverges.** Across the other 12 trials the maximum absolute difference in any centre-of-mass component was below 6 × 10⁻¹¹ m. For G1 it reached 0.243 m without pushes and 0.887 m with pushes. The first differences above 1 cm appeared at sample times 8.312 and 4.022 s respectively. Initially the two platforms agree on the nine gains, pose, motor limits and contact positions. The initial least-squares outputs already differ slightly in floating-point arithmetic. These observations do not isolate a single cause.

**G1 轨迹有分叉。** 其余 12 例的质心各分量最大绝对差小于 6 × 10⁻¹¹ 米。G1 无推、受推时的最大差分别为 0.243 米和 0.887 米，首次超过 1 厘米的采样时刻分别为 8.312 秒和 4.022 秒。两端的九个参数、初始姿态、力矩限制和初始接触坐标一致，最初的最小二乘解已出现微小浮点差。仅据这些结果不能确定唯一原因。

## Trace · 查看执行过程

- **9 gains** exposes the actual byte and exponential conversion for each parameter. **Contact** shows the samples and the initial support points that the policy continues to follow. **Solver** shows the matrix dimensions, rank, residual and scaled vertical contact variables for each of the three least-squares calls. Negative components raise subsequent penalties to 99. Those variables are solver estimates. **Motors** compares the requested torques and the clamped commands.
- **Calls** follows one 2 ms control cycle. The worker yields after selected expressions. It records the live Python stack for the instrumented NumPy and MuJoCo calls. Repeated visits to lines 8 and 10 are individually selectable. Controls use one live generator. Playback speed groups visits for display. The slider only revisits events already computed for this run. Pressing **Run to end** continues the same physics. Reset or a configuration change discards that history.
- The visible pose comes from the post-step joint positions in a separate kinematics buffer. The height test reads the centre-of-mass field left in the simulation after integration. This retains the pre-step sample. The runner checks for a drop below 60% of the starting height, without a distance target. Its floating-point loop reaches 20.002 s after 10,001 steps when there is no fall.
- 「九个参数」展示原字节和指数换算。「接触」列出当前采样与控制器持续追踪的初始支点。「求解器」展示三轮加权最小二乘的矩阵形状、秩、残差和缩放后的竖直接触变量。负分量使后续惩罚权重升至 99。这里给出的是求解器估计值。「电机」可核对限幅前后的力矩。
- 「调用」按 2 毫秒控制周期显示。程序在关键表达式完成后暂停，记录选取的 NumPy 和 MuJoCo 调用的 Python 栈。第 8、10 行的每次执行都可以单独回看。播放速度只改变呈现时合并的步数。滑块只能查看本次已计算的事件。「运行到结束」沿用当前物理状态继续执行，重置或切换条件会清空历史。
- 画面使用积分后的关节姿态，由独立的运动学缓冲区求出。跌倒判断沿用原脚本在积分后读取的质心字段，该字段仍为本步积分前的采样值。低于起始高度的 60% 即跌倒，无额外距离要求。由于原循环比较浮点时间，若未跌倒，20 秒测试实际会执行 10,001 步，结束于 20.002 秒。

## Reproduce · 复核方法

The native reference uses Python 3.12.15, NumPy 2.3.5, MuJoCo 4.2.0 and a single BLAS thread on macOS arm64. The web run uses Chrome 159.0.8154.113, Pyodide Python 3.14.2, NumPy 2.4.6 and MuJoCo 4.2.0 WASM. Use clean checkouts of the pinned [author release](https://github.com/Optimax14/robotics-in-977-bytes/tree/646dd81b2d5f5611bd5b6a1072621fb61f394c4d) and [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie/tree/75baad4273c9baa79bbafd158a96098831a96b3a). The author did not specify a Menagerie commit. [sources.json](sources.json) records the choice and input digests.

原生端用 Python 3.12.15、NumPy 2.3.5 和单线程 BLAS，网页端用 Chromium 内的 Pyodide Python 3.14.2、NumPy 2.4.6。作者未指定 Menagerie 提交，所选模型版本和输入摘要见 [sources.json](sources.json)。以只读方式准备上述两个固定版本，先在独立终端提供本地静态站点，再执行其余命令。

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

```sh
T=tools/walk977
UP=/path/to/robotics-in-977-bytes
MJ=/path/to/mujoco_menagerie
WORK=$(mktemp -d)
SITE=http://127.0.0.1:8080/
python "$T/pins.py"
python "$T/verify.py"
python "$T/pack.py" "$MJ"
python "$T/native.py" "$UP" "$MJ" "$WORK/native" --states
python "$T/native.py" "$UP" "$MJ" "$WORK/packed" --states --packed
node "$T/browser.mjs" "$SITE" "$UP" "$WORK/native" "$WORK/browser.json"
python "$T/verify.py" --archives "$WORK/native" "$WORK/packed" --web "$WORK/browser.json"
node "$T/screen.mjs" "$SITE" "$UP" full
node "$T/screen.mjs" "$SITE" "$UP" fallback
node "$T/screen.mjs" "$SITE" "$UP" corrupt
node "$T/online.mjs" http://walk977.localhost:8080/
```

Node tests require Playwright with a Chrome channel. The isolated tests serve the two pinned upstream files to localhost, keep native states in Node and pass the browser only the configuration and sample indices. The final command uses the real public source URLs without interception. Versions and machine arithmetic can change exact digests. The published comparisons are [native.json](native.json), [browser.json](browser.json) and [packed.json](packed.json). Native original and packed models yielded byte-identical position, velocity, control, centre-of-mass, contact-count and push records for all 137,920 ticks.

网页测试需要 Playwright 和 Chrome。本地核对只向浏览器提供原始程序、运行条件和采样编号，原生轨迹留在 Node 端。最后一条命令直接访问公开的上游源码地址。系统算术和依赖版本可能影响摘要。原模型和打包模型在原生端的 137,920 步逐字节相同，覆盖位置、速度、控制量、质心、接触数及推力。

## Source and assets · 源码与模型

Optimax14’s repository has no root code license at this revision. The browser retrieves the two original Python files at runtime and verifies their SHA-256 digests before evaluation. A local AST adapter preserves the controller calculations, original model loader, motor clipping, side-force predicate and fall test. It replaces CLI, file I/O and viewer calls, bridges relevant MuJoCo operations into WASM and inserts resumable inspection stops. The 977-byte count applies to the unmodified policy file only.

作者该版本未提供根目录代码许可证。页面按需读取上游两份 Python 文件，核验摘要后才执行。适配层保留原控制计算、模型加载逻辑、力矩限幅、侧推条件和跌倒判定，替换命令行、文件读取和查看器，桥接 MuJoCo WASM 并插入可恢复的观察点。977 字节仅指原始控制器文件。

The [model packs](../../docs/lab/walk977/models/) retain original collision shapes and dynamics. Purely visual meshes are separated from the solver. The renderer preserves their triangles with 0.02 mm position steps, quantized normals and per-vertex colours. It uses its own lighting, ground markings and camera. Without WebGL it draws measured body frames and contacts in a simple projection. Each pack carries the corresponding redistribution notice.

打包时保留原碰撞体与动力学参数，分离纯显示网格。显示模型保留原三角面，坐标精度为 0.02 毫米，法向经量化，贴图颜色按顶点采样。照明、地面标记与相机由页面提供。无 WebGL 时显示实际刚体坐标和接触点的投影。各机型均附原许可文本。

[Go2](../../docs/lab/walk977/models/go2-LICENSE.txt) · [Spot](../../docs/lab/walk977/models/spot-LICENSE.txt) · [ANYmal C](../../docs/lab/walk977/models/anymal-LICENSE.txt) · [G1](../../docs/lab/walk977/models/g1-LICENSE.txt) · [H1](../../docs/lab/walk977/models/h1-LICENSE.txt) · [A1](../../docs/lab/walk977/models/a1-LICENSE.txt) · [Go1](../../docs/lab/walk977/models/go1-LICENSE.txt)
