# Following a motion with Unitree G1

[Run all six seconds](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#boneseed) · [Inspect the left punch](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?boneTick=56&boneJoint=15#boneseed) · [Compare the crouch](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?boneTick=155#boneseed) · [Original release](https://github.com/cr8br0ze/heuristic-humanoid/tree/5f558cb045074cecb66fefb5e479f73d43122461/G1-Boneseed-tracker)

The blue figure follows a prescribed motion. The silver robot has to generate that motion with motors, inertia, joint limits and contact. At the left punch, the shoulder’s measured position, desired pose and provisional servo command are three different angles. Advance one line to see the provisional write, then inspect the final target after the C routine returns. Choose **Overlay** to see how the two poses diverge.

蓝色机器人显示参考动作，银色机器人靠电机出力，在重力、关节限位和接触作用下跟踪它。打开[左拳的控制现场](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&boneTick=56&boneJoint=15#boneseed)，左肩在这一刻的实际角度、目标姿态和电机初步解算角并不相同。单步可查看后续写入，等 C 函数返回后再比较最终电机目标。切到「重叠」能看到跟踪误差。

## What changes at a tick

Every 20 ms the wrapper combines 93 sensor and history values with 10 target poses, sampled at offsets 1, 6, …, 46. Each pose has 67 components. **Inputs** opens all 763 values in order. The policy receives relative root displacements and rotations. The comparison display and stop tests can access world poses. The policy cannot read the measured world position from its input.

The controller estimates support and future motion, assembles a balance and tracking problem, and computes 29 position targets. MuJoCo holds those commands for four 5 ms steps. The next tick uses the resulting angles, rates, orientation and previous commands. The stop bits are 1 for a pelvis height error over 0.25 m and 2 for a difference over 0.8 between the two vertical axis components.

The browser executes the original C program compiled with selected probes. JavaScript implements the Python observation and simulation wrappers. The trace maps those steps back to `demo.py` and `controller.py`. **Play** normally advances a control tick. **By line** and **Step** traverse the visits in order, including both feet and all 29 pairs of servo and provisional writes. Selecting a joint and pressing **servo()** returns to its visit within that tick. C computes the whole action before returning the recorded visits. The inspector can revisit each record without integrating physics again. The calls list covers the instrumented sites. It omits internal operations between the probes.

每 20 毫秒计算一次控制。93 个当前观测和历史量加上 10 帧前瞻目标，每帧 67 个数，共 763 个输入。程序根据身体状态、足底支撑与未来动作求出 29 个电机目标，物理引擎再推进 4 步，每步 5 毫秒。点「输入」可读全部数值。控制器能看到相对位移和姿态，只有仿真器与判定逻辑使用当前世界位置。

网页运行由原始 C 代码编译的程序，按次序记录指定位置经过的值。外层观测与物理调度由 JavaScript 对应实现，追踪器标回原始 Python 行号。「逐行播放」会依次显示同一拍内的真实调用记录。点选关节再点 **servo()** 可查看该关节的单次计算。C 返回后才能查阅这批记录，逐行回看不会再次推进物理。未执行的分支没有记录。

## Comparison with native execution

The [short motion](https://github.com/cr8br0ze/heuristic-humanoid/blob/5f558cb045074cecb66fefb5e479f73d43122461/G1-Boneseed-tracker/demo.py#L85-L117) comes from the author’s `synthetic` routine. The gallery contains its reference poses, the model, meshes and solver. Native inputs, commands and simulated trajectories are kept outside the web directory. The [comparison program](compare.mjs) reads them after Chrome has returned its arrays. The native check also verifies that adding the Python observer leaves the native trajectory unchanged.

| [Six-second example](report.json) | Count | Maximum absolute difference |
| --- | ---: | ---: |
| Reference values | 10,836 | 0 |
| Observations | 228,900 | 9.66 × 10⁻¹⁰ or less |
| Position targets | 8,700 | 3.71 × 10⁻¹⁰ rad or less |
| Simulated positions including base | 10,836 | 6.26 × 10⁻¹¹ or less |

Both runs finished 300 ticks. Joint tracking RMS relative to the prescribed motion was 0.01689 rad, excluding the initial pose. Peak pelvis height error was 50.50 mm. The run produced 24,900 C visits and 2,700 wrapper events. The 193,356 B count applies to `g1.c`, including its constants. It excludes wrapper, simulator, meshes and the input motion. The author reports 124,013 completions in 129,514 standard motions, including mirrors. That set was available for tuning. The six-second check does not measure that aggregate result or hardware performance.

[Import checks](imports.json) cover an uncompressed prefix, a deflated column-major array with big-endian floats and a deliberate 44 cm height discontinuity. Both implementations stopped at tick 16 with code 1 on the last test. The other two completed 110 and 120 ticks. Arbitrary movements, CPUs and compiler choices can produce different contact trajectories.

默认六秒的 300 拍均通过终止检查。关节跟踪均方根误差 0.01689 弧度，骨盆最大高度差 50.50 毫米。完整数据集的 95.75% 来自作者，含镜像且参与开发。网页没有复测全部动作或真机。另造一个第 16 帧突然升高 44 厘米的输入，原生与网页都在第 16 拍触发高度越界，停止码为 1。

### Try a local motion

Choose **Open .npz**. Supply `qpos[T,36]` and optionally scalar `fps=50`. Use pelvis position in metres, orientation `w,x,y,z` and 29 angles in the [joint order](../../docs/lab/boneseed/scene.json). The browser accepts stored and deflated numeric NPY files with 2–601 frames, up to 4 MiB per archive. Use float32 or float64. It normalizes each quaternion. File data stays local. An invalid rate, shape or quaternion is rejected.

### Reproduce

Use Python 3.12 with NumPy 2.2.6 and MuJoCo 3.5.0. Set `TRACKER` to the pinned repository’s `G1-Boneseed-tracker` directory, and `WORK` to an empty directory outside the site. Start the preview with `node tools/preview.mjs 4292` from the collection root. Install Playwright and use `HP_BROWSER=chrome` for the Chrome channel.

```sh
python tools/boneseed/native.py "$TRACKER" "$WORK/native"
python tools/boneseed/fixtures.py "$WORK/native/ref.bin" "$WORK"
base=http://127.0.0.1:4292/
node tools/boneseed/compare.mjs "$base" "$WORK/native" "$WORK/report.json"
for name in clip other drop
do
  python tools/boneseed/native.py "$TRACKER" "$WORK/$name" --motion "$WORK/$name.npz"
  node tools/boneseed/compare.mjs "$base" "$WORK/$name" "$WORK/$name.json" "$WORK/$name.npz"
done
node tools/boneseed/screen.mjs "$base" "$WORK" "$WORK"
```

To rebuild the assets use [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), [MuJoCo 3.5.0](https://github.com/google-deepmind/mujoco/tree/881544c0c58dc2e95fbd132a5ec90b99e012b6f7) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8). The build contracts eligible multiplies and adds to follow the native arm64 compiler. The simulator exposes only the model operations this example uses.

```sh
python tools/boneseed/build.py "$WASI_SDK" "$MUJOCO" "$LIBCCD" "$TRACKER"
python tools/boneseed/export_scene.py "$TRACKER"
```

The [browser directory](../../docs/lab/boneseed/) includes the upstream MIT notice, Unitree’s BSD notice, MuJoCo’s Apache 2.0 license and libccd’s BSD license. The 35 visual parts reuse all 393,270 triangles from the published STL meshes. Their transforms are recomputed from the two poses by independent display kinematics. No BONES-SEED dataset files are distributed.

## The separate HumanoidDojo policy

Zichong Meng’s [second program](https://github.com/cr8br0ze/heuristic-humanoid/tree/5f558cb045074cecb66fefb5e479f73d43122461/G1-HumanoidDojo) drives 43 motors and includes statistics from demonstrations. In its own Python 3.11 environment with the pinned requirements, `python check.py` ran two passes of 150 ticks on synthetic inputs. Each requested one black RGB image. All 43 × 5 command matrices were finite and identical across resets. That check exercises the interface. It gives no score for the 40 tasks, which require the external scenes, Isaac camera and benchmark evaluator.
