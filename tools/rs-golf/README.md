# Four Panda tasks in Policy Golf

[Raise the cube][lift] · [Place the can][can] · [Stack the cubes][stack] · [Fit the square nut][nut] · [Expand all 25 servo steps][split]

In [the nut example][nut], choose **Find switch**. When the hole centre first clears 970 mm, Python switches its aim from the handle to the post. Open **Original** to see the precise expression. Switch to **Signals → Input** before stepping. Highlights follow the array elements actually read between stops. The value shown on return from Python precedes clipping and the arm controller.

## Results

Each program has 500 held-out starts, numbered 300000–300499. [The original evaluator][common] gives credit for the first successful 20 Hz decision, with a limit of 500. Byte counts cover only the submitted Python. The four submissions total **560 bytes**. The environment, controller, physics engine, reset parameters and viewer are additional software and data.

Each row covers 500 starts. Triples give the published, native and Chrome results in that order. The last two columns compare native and Chrome seed by seed. 每项各 500 局。三组数字依次为作者、原生、Chrome。后两列按相同种子逐局比较原生与 Chrome。

| Task / 任务 | Bytes | Passes / 通过 | Mean decisions / 平均步数 | Same verdict / 成败一致 | Same stop / 步数一致 |
|---|---:|---:|---:|---:|---:|
| [Lift][lift] | 49 | 500 / 500 / 500 | 86.588 / 86.588 / 86.588 | 500 | 500 |
| [PickPlaceCan][can] | 118 | 500 / 500 / 500 | 147.120 / 147.110 / 147.116 | 500 | 489 |
| [Stack][stack] | 128 | 500 / 500 / 500 | 126.440 / 126.438 / 126.438 | 500 | 500 |
| [NutAssemblySquare][nut] | 265 | 482 / 482 / 482 | 144.178 / 144.264 / 144.268 | 500 | 488 |

On Apple silicon, native CPython 3.12.15 and NumPy 1.26.4 reproduced the author's **1,982 passes and 18 timeouts**, including all failure IDs. The author supplies the failure list and mean durations. Our new native runs also matched [the previous native check](../policy-golf/results.csv) on each stopping step.

Chrome 159.0.8154.113 independently ran 252,205 decisions, integrating 6,305,125 physics steps. The compact trace visited 5,802,599 expression or environment stops. Chrome agreed with native Python on **2,000 / 2,000 verdicts** and **1,977 / 2,000 stopping steps**.

**Three neighbouring nut trials.** In Chrome, [300097](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300097#golf-robot) timed out with the hole centre at 945.38 mm, still above the 870 mm limit. The release test had first returned true on decision 82. At the end, both pads touched the nut, the x and y coordinates were within tolerance and the distance test passed. On [300098](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300098#golf-robot) the centre reached 843.28 mm and the trial passed on decision 118. On [300099](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300099#golf-robot) both trials timed out. Their centres already differed by at least 1 mm on one axis by decision 44. Use **Find switch** to see the browser first cross the policy’s 970 mm threshold on decision 302. Native Python never crossed it. Their observed object positions differed by up to 0.970 m along a single axis.

Across all four tasks, 105 pairs of independent runs differed by at least 1 mm on an object-position component at some common decision. The largest such gap was 0.97042 m. The same policy made a different height choice in the two simulators on at least one shared step in 29 runs, and a different release test in 35. The programs consume each simulator’s own observations. These differences can accumulate during contact.

The table compares independent runs up to the earlier stopping point in each pair. The ≥ 1 mm, Aim and Release columns count trials with at least one position-component gap of 1 mm, different height decisions or different release decisions, respectively. 表中后四列按两端共有的决策步统计，依次为位置分量相差至少 1 毫米的局数、最大单轴偏差、瞄准条件不同的局数及释放条件不同的局数。

| Task | Native decisions | Chrome decisions | ≥ 1 mm | Peak axis gap | Aim | Release |
|---|---:|---:|---:|---:|---:|---:|
| Lift | 43,294 | 43,294 | 0 | 0.553 mm | — | — |
| PickPlaceCan | 73,555 | 73,558 | 33 | 55.358 mm | 12 | 11 |
| Stack | 63,219 | 63,219 | 2 | 3.382 mm | 0 | 0 |
| NutAssemblySquare | 72,132 | 72,134 | 70 | 970.417 mm | 17 | 24 |

**Identical inputs.** We also passed all 252,200 original native observation vectors to Python in Chrome. Lift, PickPlaceCan and Stack returned exactly equal raw and clipped actions on all 180,068 of their inputs. For NutAssemblySquare the maximum absolute component difference was 4.4409 × 10⁻¹⁶ before clipping and 1.1102 × 10⁻¹⁶ after clipping. 35,300 raw vectors and 35,265 clipped vectors had some nonzero difference. The traced Python and the untouched lambda returned equal numerical values on every test input within Chrome.

[A separate run](components.mjs) executed the four source files without probes on the same observations. Only the nut policy’s two wrist corrections differed. In the raw return, Rx differed on 27,146 inputs and Ry on 13,168, with some overlap. There were no sign changes on any channel. See [counts and per-axis maxima](components.json).

Initial joint positions and velocities matched exactly. The largest initial sensor difference was 9.992 × 10⁻¹⁶. For the can and nut, giving the observer identical hand and cached object poses produced identical relative positions. The largest absolute error in a component of the relative quaternion was 4.1723 × 10⁻⁷. Quaternion comparison allows a common sign reversal. The browser solves the symmetric 4 × 4 eigensystem with Jacobi rotations. Native robosuite uses NumPy’s eigenvalue solver on a float32 matrix.

With native joint state and clipped action supplied to both controllers, the largest first-servo target differences were 1.1102 × 10⁻¹⁵ m in translation and 2.6645 × 10⁻¹⁵ on a rotation-matrix entry. The largest first-servo torque error was 2.7489 × 10⁻⁷ N·m. Finger commands matched exactly. Across 45,950 individual servo updates on 12 sampled starts, the observed peak error was 4.7903 × 10⁻⁸ N·m for torque and 3.5763 × 10⁻⁷ for the checked observation components. All decision-level pass tests agreed. No pseudoinverse fallback was needed in the independent browser runs.

[Original report][author] · [Per-seed results](results.csv) · [Paired checks](checks.json) · [Observed calls and expressions](profiles.json) · [Model checks](models.json) · [Attribution and licenses](../../docs/lab/rs-golf/NOTICE.md)

## Read the scene

- A blue mark follows the latest measured object centre. The gold mark is the controller's grip-site goal for this decision. The trail joins measured centres. A touching finger lights up. The translucent pad appears only when its collision shape contacts the selected object. **Markers** hides these guides. Drag to orbit or cycle through the work area, full arm, overhead, grip and object views.
- **Lift** uses the sign of the height difference to drive the fingers. One finger position changes the vertical command. Only the cube centre needs to clear 840 mm. The green patch marks that height at the cube's current horizontal position. **First grip** finds the first decision ending with both pads in contact. A shorter contact between two decisions does not count toward this shortcut.
- **PickPlaceCan** switches its aim to (150, 350) mm above a height of 960 mm. The release rule reads the can's y coordinate. The centre must land strictly between 100 and 295 mm along x, 280 and 525 mm along y, and 800 and 900 mm vertically. Green outlines the upper boundary of this compartment.
- **Stack** aims at B when A rises above 880 mm. At scoring time A must be above 840 mm and touch B without simultaneous contact on both finger pads. The viewer outlines B's top face. The environment does not test how long the stack stays up.
- **NutAssemblySquare** computes both horizontal errors and both yaw corrections. The submitted gain is `1667 × 0.06² = 6.0012`, slightly different from the [commented example][readable]. The policy's release condition uses a 3 mm radius. The judge accepts a centre below 870 mm within 30 mm of the square post separately along x and y, without an additional angle test. Green outlines the upper boundary. For both the can and nut, the judge also checks `1 − tanh(10d) < 0.6` for distance d in metres from the grip site to the centre. This requires a distance greater than about 42.365 mm.

## What executes

[The four original one-line programs][tasks] run in Pyodide 0.26.4 with Python 3.12.1 and NumPy 1.26.4. [trace.py](../../docs/lab/rs-golf/trace.py) inserts generator stops in their abstract syntax trees. It passes the same object back after each yield. A subscript probe records the actual read after NumPy returns. Boolean tuple indexing still evaluates both operands. The command order in **Live trace** follows the evaluated expressions and then the environment bridge. **Original** highlights the matching source span only while Python is suspended.

The policies see numeric state. The first nine entries are the grip-site xyz, wrist body quaternion in xyzw order, and both finger slide coordinates. The joint difference measures the distance between the two joint coordinates. Fingertip surface spacing depends on the gripper geometry. The remaining entries come from the selected environment's object-state sensor. The can and nut tasks express the previous cached object pose in the current grip frame. These seven entries start at zero. Camera images, overlays and scores never feed the policy.

[The browser environment](../../docs/lab/rs-golf/world.js) is a task-specific port of robosuite 1.5.2. Each reset supplies only the corresponding initial joint and solver state, variable shape and body transforms. No later observations, commands, contacts, trajectories, stop times or answers are stored with the simulator. Lift samples its three cube half-sizes independently and the browser compiles the matching MJCF before stepping.

Each 50 ms decision clips the seven outputs to [−1, 1]. The first three set a translation of at most 50 mm per axis. The next three set a rotation vector of at most 0.5 rad per component. The sign of the last output changes each finger target by 4 mm up to its limit. Positive closes. At each of 25 substeps MuJoCo 3.3.0 runs `mj_step1`, [the pose controller](../../docs/lab/rs-golf/osc.js) computes seven torques from fresh feedback, and `mj_step2` integrates for 2 ms. Compact mode groups the last 24 calls. **Signals** lets you restart with every substep exposed. In both modes the same solver and control calls execute.

The controller uses robosuite's separate translation and rotation blocks, stiffness 150, critical damping, velocity and gravity bias, and a null-space correction toward the reset posture. It retains the initial inertia cache computed before the fingers are set. The port solves the full-rank systems by Cholesky factorization with a symmetric eigensolver fallback for the pseudoinverse. The native implementation uses NumPy inverses and pseudoinverses. The [coordinate helpers](../../docs/lab/rs-golf/algebra.js) retain float32 operations in the original quaternion path. Numerical differences during contact can change later decisions.

The physical display uses the latest integrated joints in separate MuJoCo data. As in robosuite's `lite_physics` path, body and site readings, contacts and the pass test use the final pre-integration cache. The two finger readings include that last 2 ms. Only the published state inputs and success test are implemented. The benchmark does not request a camera or use the dense reward. These are simulations.

## Independent checks

1. [native.py](native.py) checks the upstream files and installed versions, calls the original `common.episode` and records actual inputs, raw actions, clipped commands and controller state privately. [pack.py](pack.py) writes the zero-time parameters. It removes textures and 54 non-colliding arm surfaces from each physics model. It compares 41 parameter arrays and runs a second native model with identical control signals on seed 300000 for every task. Joint positions and velocities matched exactly across 12,100 substeps. The scratch arena is 16 MiB, replacing the legacy allocation of over 1.3 GB per data instance. A solver warning aborts the browser trial.
2. Actual physics mesh files are preserved. For display, the viewer uses 168,208 triangles with 16-bit vertex quantization. The largest position quantization error was about 10.8 µm. Only the viewer uses this approximation. Colours and lighting are gallery choices. The viewer omits the room, debug targets and disabled props.
3. [compare.mjs](compare.mjs) uses the site's loader, Runner and a dedicated Chrome worker. Every independent run for one task finishes before a separate worker receives the private native arrays. The test checks the instrumented Python against the untouched lambda on every live and fixed input. It compares raw and clipped outputs on identical native observations. It also sets the original joint positions and velocities and supplies the same clipped command for each first servo update.
4. On 300000, 300097 and 300499 for each task, the probe also checks all 25 servo updates, the pre-integration sensor cache and the judge. The sensor test omits the two post-integration finger readings and treats opposite quaternion signs as the same orientation. The test compares compact and expanded execution for the full trajectory, including every decision's observation, action, initial state, pose goal and first torques. The [interface test](ui.mjs) checks the displayed spans, actual calls, reset, pause, contacts, timing, languages and layout.
5. [compat.mjs](compat.mjs) checks the two added solver exports against the previous [3.3.0 build][before] on the existing robot tasks. All 8,000 trials across 16 existing programs matched their previous records. For 48 sampled runs both engine builds also produced identical state digests across 6,006 resets and decision boundaries, including positions, velocities, controls, actuator state, mocap, warm-start acceleration and elapsed time. See [compatibility.json](compatibility.json).

### Reading the CSV

`first_grip` is the first browser decision ending with both pads touching. `first_goal` and `first_release` are first true predicates. Zero means never observed or not applicable. `shared` counts decisions available in both runs. The `max_*` columns compare those independent prefixes component by component. `max_xyz` is the maximum absolute object-centre component difference in metres. `first_mm` is its first crossing of 0.001 m. `first_action` counts from one and responds even to last-bit differences. `same_*` compares identical native inputs, including the first controller update at each decision. `inner_*` applies only when `inner_steps` is positive. `operations` counts actual compact trace stops.

### Repeat locally

The reference machine used macOS on arm64, Python 3.12.15 and [the pinned native packages](../policy-golf/requirements.txt). The browser scripts use Node.js, Playwright and Chrome. Platform-dependent packages and numerical tolerances may differ on other systems. Serve `docs/` on a loopback address. The shared Python loader can read a local verified cache or fetch the pinned public runtime. Keep native records outside the site.

```sh
export UPSTREAM=/path/to/policy-golf
export WORK=/path/to/temporary-directory
export SITE=http://127.0.0.1:4314/
mkdir -p "$WORK"
nice -n 12 python -IB tools/rs-golf/native.py "$UPSTREAM" "$WORK/native" --resume
nice -n 12 python -IB tools/rs-golf/pack.py "$UPSTREAM" "$WORK/native" --report "$WORK/models.json"
nice -n 12 node tools/rs-golf/compare.mjs "$UPSTREAM" "$WORK/native" "$WORK/browser"
nice -n 12 node tools/rs-golf/components.mjs "$WORK/native" "$WORK/components.json"
nice -n 12 node tools/rs-golf/ui.mjs "$WORK/screens"
nice -n 12 python -IB tools/rs-golf/audit.py
```

For a quick check with the distributed models, use just the three adjacent nut starts. With the same environment variables and local server, run the following two commands. They do not rebuild the site.

```sh
nice -n 12 python -IB tools/rs-golf/native.py "$UPSTREAM" "$WORK/three" --task rs-NutAssemblySquare --first 300097 --count 3
START_SEED=300097 COUNT=3 nice -n 12 node tools/rs-golf/compare.mjs "$UPSTREAM" "$WORK/three" "$WORK/quick" rs-NutAssemblySquare
```

The packer checks the distributed files by default. Add `--write` on a separate checkout to regenerate the bundle. Platform differences can change a file digest. Use the published bundle for a comparison with these browser results. The component script checks a new native run against the reported fixed-input counts, so differences in native math libraries may cause a mismatch. The offline audit independently checks the distributed files and table arithmetic without running simulation. For the compatibility test, use the previous wrapper and its three generated files under `MJ330_BEFORE`. `GYM_WHEEL` and `WHEEL` may point to separate local copies of Gymnasium-Robotics 1.4.3 and Meta-World 3.1.2 respectively. The loaders validate the pinned bytes.

```sh
export MJ330_BEFORE="$WORK/old-engine"
mkdir -p "$MJ330_BEFORE"
for name in index.js build.js scene.js engine.bin
do
  git show bcbffc9397709863fc699241d0e4d815b587537b:docs/lab/vendor/mj330/"$name" > "$MJ330_BEFORE/$name"
done
nice -n 12 node tools/rs-golf/compat.mjs "$WORK/compatibility.json"
```

## 中文说明

[举方块][zlift] · [罐子入格][zcan] · [叠方块][zstack] · [方螺母套柱][znut] · [展开 25 个伺服步][zsplit]

在方螺母示例中按「定位切换」，程序会停在孔心高度首次超过 970 毫米的判断处。打开「原始代码」可以查看实际求值的表达式。「信号」中的高亮数字是自上个 Python 停点后真实读取的输入。拖拽可旋转视角，右上角可在操作区、全景、俯视、跟随夹爪和跟随物体间切换。蓝点跟随最新读到的物体中心，金点是本次夹持目标，绿色框标出判定位置或高度。与物体接触的手指会亮起，指垫接触时会显示实际碰撞盒。

[四份原始 Python][tasks] 用 NumPy 读取状态向量。49、118、128、265 字节只计提交的程序，合计 560 字节。仿真器、控制器、开局参数和显示资源另计。每秒决策 20 次，每次用 25 个 2 毫秒物理步更新七轴力矩。默认合并显示后 24 步，也可以从「信号」页展开。物体位姿和接触判定保留最后一次积分前的缓存，两指关节与画面使用积分后的状态。罐子和螺母的相对位姿用当前腕姿变换上一次缓存的物体位姿，初值为零。

每项 500 个测试种子，范围为 300000 至 300499。按[原评测][common]，500 次决策内首次达标就停止。方块中心须高于 840 毫米。叠放另需接触底块且双侧指垫不再同时接触上块，不要求持续稳定。罐子要进入指定格。螺母与方柱的水平偏差各轴须小于 30 毫米，中心低于 870 毫米，判定不另查角度。罐子和螺母还要求夹持点离开物体中心约 42.365 毫米以上。

Apple 芯片上的原生 Python 3.12.15 与作者的 2,000 个判定逐一相符，共 1,982 局通过，18 局超时。Chrome 159.0.8154.113 独立运行 252,205 次决策，通过 1,982 局。与原生对比，2,000 局成败相同，1,977 局结束步数相同。

将原生的 252,200 组输入逐一交给浏览器。举方块、罐子入格、叠方块三项共 180,068 组，动作逐项相同。方螺母的限幅前后动作分量最大绝对差分别为 4.4409 × 10⁻¹⁶ 和 1.1102 × 10⁻¹⁶。另用未经插桩的程序[逐分量复核](components.json)，差异仅在方螺母的 Rx、Ry 两个手腕修正量，其余五个分量完全一致。七个分量均未发生符号变化。

在相同关节状态和相同限幅指令下，每次决策首次更新的力矩分量最大相差 2.7489 × 10⁻⁷ N·m。另抽查 12 局共 45,950 个伺服步，各决策的成败判定都相符。

两端各自闭环运行时，105 局的物体位置至少有一个分量曾相差 1 毫米以上。例如方螺母 [300097](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300097&lang=zh#golf-robot) 在 Chrome 中第 82 步首次满足松开条件，结束时水平位置已对准，中心仍高达 945.38 毫米，未达标。[300098](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300098&lang=zh#golf-robot) 在第 118 步达标。[300099](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300099&lang=zh#golf-robot) 两端都超时。第 44 步已有一轴相差至少 1 毫米，Chrome 第 302 步首次切换到方柱，原生始终未切换。该局物体坐标的最大单轴差为 0.970 米。

开局包只含初始状态和几何参数。相机、标记和判定结果均不输入策略。实际物理使用 MuJoCo 3.3.0，网页按 robosuite 1.5.2 适配了机械臂控制器、观测和判定。所有运行均为仿真。详见[逐局记录](results.csv)、[数值核验](checks.json)及[来源与许可](../../docs/lab/rs-golf/NOTICE.md)。

[lift]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-Lift&seed=300000#golf-robot
[can]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-PickPlaceCan&seed=300000#golf-robot
[stack]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-Stack&seed=300000#golf-robot
[nut]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300000#golf-robot
[split]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-Lift&seed=300000&servo=1#golf-robot
[zlift]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-Lift&seed=300000&lang=zh#golf-robot
[zcan]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-PickPlaceCan&seed=300000&lang=zh#golf-robot
[zstack]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-Stack&seed=300000&lang=zh#golf-robot
[znut]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-NutAssemblySquare&seed=300000&lang=zh#golf-robot
[zsplit]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=rs-Lift&seed=300000&servo=1&lang=zh#golf-robot
[common]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/common.py#L90-L103
[author]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/verified.json
[tasks]: https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks
[readable]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/readable/rs-NutAssemblySquare.py
[before]: https://github.com/lv-robotics-lab/awesome-heuristic-learning/tree/bcbffc9397709863fc699241d0e4d815b587537b/docs/lab/vendor/mj330
