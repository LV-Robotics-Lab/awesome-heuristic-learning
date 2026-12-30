# Two RGB images to spell JEPA · 两次取景拼 JEPA

[Run the final program](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=524206873208239&revision=v2#evojepa) · [Run v1 on the same start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&layout=524206873208239&revision=v1#evojepa) · [Measurements for each run](verification.json)

[zirui’s evocode](https://github.com/zirui/evocode/tree/40d7a94ca043237208373d194be26032eb807c36/solve_jepa) uses a moving camera to arrange four letters in 7.4 seconds. Try **Push #1**. The judge pushes P at 3.368 s. Both arms have already planned how to move J and A. They wait for a second image before planning E and P. The two programs know the possible push windows and receive only RGB during an episode. They do not read the object poses, forces or condition label.

| Program | Bytes | J and A | E and P | Author’s dev result | Author’s test result |
| --- | ---: | ---: | ---: | ---: | ---: |
| [v1](../../docs/lab/evojepa/v1.py) | 2,673 | 1.02 s | 4.02 s | 2,998/3,000 | Unreported |
| [Final](../../docs/lab/evojepa/solution.py) | 2,867 | 1.02 s | 4.14 s | 2,998/3,000 | 2,999/3,000 |

The menu calls Final **v2**. The [author’s results](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/solve_jepa/results.jsonl) cover plain, push and late push, each with 1,000 starts. In the test split the [push scheduler](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/letters.py) cannot generate a safe shove for row 440, seed `139884901990091`. We reproduced this setup failure. The published evaluator counts it as a miss without drawing a replacement. There is no trajectory to display for that row.

## Inspect an observation

**Go to image** runs the simulation from reset to the requested exposure. The first image arrives at the zero-based Python counter `t = 51`, the second at 201 or 207. The gallery counts invocations from one, so its cycle number is one higher. Step through **Original** to follow the same camera and controller lines as the live trace. **Calls** shows measured Python call paths and selected NumPy operations.

The inset retains both 1280 × 840 RGB inputs. Open it and turn off **Marks** to inspect the original pixels. The temporary table tint samples every third pixel. The solver works at full resolution. Fitted edges establish the projection onto the 24 mm letter tops. The controller estimates J’s orientation from a second moment and searches for upright boxes around E, P and A. Each cross marks a calculated grasp. Dashed lines project the XY coordinates passed to inverse kinematics onto the letter plane. Dots advance with the queued targets. The main 3D view shows the resulting physical motion, including any shove.

The [two Python files](../../docs/lab/evojepa/) retain their original bytes and [MIT license](../../docs/lab/evojepa/LICENSE.txt), copyright 2026 zirui. The policy sizes exclude the benchmark camera, runtime and scene. The gallery loads [eye.py](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/eye.py) from its pinned upstream revision and validates its length and SHA-256. In memory, the camera uses [the author’s import substitution](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/solve_jepa/prepare.py) and a WebGL adapter for its renderer. **Original** displays the two source files with a separator. The shared [5 KB Robot setup](../jepa4948/README.md) supplies the MuJoCo starts, PiPER meshes and their license, camera geometry and independent judge.

## Measured scope

Both releases passed all seven selected starts in native MuJoCo 4.2.0 and in Chrome with the same physics version. These 14 paired runs cover seven distinct rows from [the test split](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/results/draw/seeds.csv). The sample uses zero-based rows 0 and 1 within each condition, plus push row 145. The full test score above comes from the author.

| Comparison | Measurement |
| --- | ---: |
| Matching exposure times | 28/28 |
| Physics substeps per run | 1,850 |
| Scalar actuator values compared | 414,400 |
| Identical RGB pixels across native OpenGL and Chrome SwiftShader | 29,696,242/30,105,600 |
| Largest grasp position difference with independent renders | 0.461 mm |
| Largest joint angle difference with independent renders | 0.01955 rad |
| Largest finger position difference | 0 mm |
| Largest absolute command difference on identical RGB | 2.58 × 10⁻¹⁴ |

The interpreter inserts pauses in memory after measured operations. Each plan segment exposes its actual inputs to `joints`. The browser test checks every instrumented command against an unmodified copy on that same live image. Each call also writes five rows of 16 actuator targets into MuJoCo. A separate native check reruns the unmodified policy on the captured browser RGB and compares all 414,400 values. The captured data are used only by these tests. Differences between independent renders can change a grasp even when verdicts agree.

The judge requires all four letters to reach 42 mm. Over the final 16 cycles it checks horizontal error ≤ 5 mm, height error ≤ 2 mm and rotation ≤ 5°. It also checks release, stability, joint limits, contacts and simulator warnings. A shove must move its letter by at least 35 mm. The verdict appears after the final cycle.

## Reproduce

Use a separate checkout of [5 KB Robot at 399c409](https://github.com/ziangit/5kb-robot/tree/399c40902f9535fe8506730e3f0efdbcb32bf3bb). The recorded native run used Python 3.12.15, NumPy 2.6.0 and MuJoCo 4.2.0 with native rendering. Browser tests require Chrome, Node.js and `playwright-core`. They start a loopback server. Set `PLAYWRIGHT_CORE` to an absolute module path if needed. For the local checks `ROBOT` supplies the same digest-checked camera file.

```sh
export ROBOT=/path/to/5kb-robot
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
OUT="$(mktemp -d)"
python tools/evojepa/native.py "$ROBOT" "$OUT"
node tools/evojepa/browser.mjs "$OUT"
python tools/evojepa/compare.py "$OUT" "$OUT/verification.json"
node tools/evojepa/ui.mjs
```

The native script verifies the pinned environment inputs and applies the evaluator’s import and policy injection in memory. The browser tests check timing, source spans, all 600 inverse kinematics calls per episode, each path endpoint, reset during observation, both image stops, and running directly to the end. The full-page check covers English and Chinese at desktop and mobile widths, both releases, all three conditions and the camera viewer. WebGL output can vary across devices.

## 中文说明

[最终版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=push&layout=524206873208239&revision=v2#evojepa)与[首版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=push&layout=524206873208239&revision=v1#evojepa)在同一起点运行。推移样本 #1 在 3.368 秒推动 P。双臂在 1.02 秒一起观察 J 和 A，再于 4.02 秒或 4.14 秒观察 E 和 P。策略预先知道可能发生推移的时间窗。运行过程中只读取两帧 RGB，随后执行排好的双臂关节指令。

点击“运行到第 1 帧”后，可打开小窗查看输入。关闭“标记”即可检查原始图像。按“单步”可以依次查看桌边拟合、颜色筛选、抓点和运动规划。“原始代码”跟随 Python 实际暂停的语句，“调用”展示真实函数调用和次数。十字是估计抓点，虚线把逆运动学收到的平面坐标投影到字母顶面，圆点指示当前取出的目标。主画面由 MuJoCo 推进。程序的 t 从零计数，界面执行轮数从一开始。

作者报告最终版在测试集通过 2,999/3,000。推移 #440 在生成外力时找不到可行方向，按原评测计为失败。本地也复现了这一初始化错误。可运行的七个样本来自普通、推移、晚推移各自的第 0 和第 1 行，以及推移第 145 行。两个版本在原生与 Chrome 中各通过 7/7。独立渲染时最大抓点偏差约 0.461 毫米，最大关节角差约 0.01955 弧度。将浏览器实拍的相同图像交给原生程序后，414,400 个执行器数值的最大绝对误差约为 2.58 × 10⁻¹⁴。完整测试集成绩来自作者，逐次复现读数见[核对数据](verification.json)。
