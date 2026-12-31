# ELF3 walking · two clocks and delayed feedback

[Original project](https://github.com/MineSunshineone/elf3-heuristic-learning/tree/faccdd84fc9f02d219c40d15a6d1533c262bc2fa) · [Controller](https://github.com/MineSunshineone/elf3-heuristic-learning/blob/faccdd84fc9f02d219c40d15a6d1533c262bc2fa/policy/heuristic_walk.py) · [Gate A](https://github.com/MineSunshineone/elf3-heuristic-learning/blob/faccdd84fc9f02d219c40d15a6d1533c262bc2fa/eval/gate_a.py) · [Published scorecard](https://github.com/MineSunshineone/elf3-heuristic-learning/blob/faccdd84fc9f02d219c40d15a6d1533c262bc2fa/reports/scorecard.json)

**Simulation only.** The author describes the [early hardware footage](https://github.com/MineSunshineone/elf3-heuristic-learning/blob/faccdd84fc9f02d219c40d15a6d1533c262bc2fa/README.md) as assisted walking ending in a fall. The current controller was evaluated in simulation. These results do not establish independent walking on a physical robot.

## Try it

Open `#elf3` for the 0.8 m/s forward case. The pinned revision includes no redistribution license for the author’s files. This site ships no ELF3 program, robot model, original recording or motion trajectory. Choose one of the following sources.

- **Load from GitHub** requests ten public files, 138,818 bytes total, directly from the pinned revision. The client omits credentials and uses GitHub’s contents API if raw delivery fails.
- **Choose local folder** reads only those ten paths from the selected repository root. Use a checkout with the original line endings. The browser does not upload the files.

Both paths validate lengths and SHA-256 digests against [the manifest](../../docs/lab/elf3/pins.json) before running any downloaded Python. A worker checks the files again. The selected bytes stay in memory across case changes within the page. The shared Python, NumPy and MuJoCo runtimes are separate downloads from the site. Loading the gallery alone does not request the author’s source.

| Selection | What to watch |
| --- | --- |
| `?elf=1#elf3` through `?elf=12#elf3` | The original flat-ground schedule in release order, with seeds 903001 to 903012. Standing, four forward speeds, reverse, two side steps, two turns, start and stop, and an arc. |
| `?elf=ccw#elf3` | Case 9 sits close to the 20 cm settled-foot-spacing limit. Run to the end for the unrounded decision. |
| `?elf=manual#elf3` | Free keyboard input to the original `Controls.key` and simulator. The normal initial state has seed 0 and no added sensor noise. Forces, latency, encoder quantization, motor limits and ground contact remain active. No score. |

In **Manual**, W/S and A/D change forward and lateral targets in 0.1 m/s increments. Q/E change yaw rate by 0.2 rad/s. Space zeros all three. Keys 1, 2 and 3 select 60, 80 and 100 N. Brackets rotate the push direction by 30° relative to body heading. P pushes the waist for 150 ms. M cycles the sole friction coefficient through the five original settings. Commands queued while paused take effect at the next input poll. The viewer’s height and tilt check ends the interactive run here. Reset starts again.

**Inspect at 2.3 s** recomputes the case from reset and suspends it after the live estimator call. Use **Step line** to inspect the two legs in sequence. In **Calls**, repeated invocations belong to the current cycle. **Explain** links excerpts to file and line numbers. **Original** shows the complete, verified Python and MJCF files including `magic.py`, the 14,941-byte single-file equivalent. The active controller comes from `policy/heuristic_walk.py`.

## What runs

- The original environment supplies delayed IMU, encoder and previous command data at 500 Hz. Its sensor noise, bias, impact transients, motor losses, initial joint jitter and delay draws remain active on Gate A. The controller estimates centre-of-mass motion and foot loading, plans foot placements and solves for joint targets, gains and feedforward torque.
- The original motor loop runs at 1 kHz. The WebAssembly build of MuJoCo 3.11.0 loads the released flat-ground MJCF and computes both 1 ms steps per policy call. [bindings.py](../../docs/lab/elf3/bindings.py) and [physics.js](../../docs/lab/elf3/physics.js) map the subset of MuJoCo’s Python interface used here to the Wasm API, including actual contact frames and force queries. The bridge checks explicit force ranges because the JS package lacks an array view for the joint force-limit flags.
- The scene draws the 39 visible primitives of the author’s simplified model. Coincident spherical surfaces are painted once to prevent flickering. An independent render state recomputes body transforms and contact points from current positions. Orange dots indicate the seven collision capsules per foot in contact with the plane. The load split is the controller’s estimate. Evaluator-only contact forces and true torso speed never enter the policy.
- [trace.py](../../docs/lab/elf3/trace.py) inserts cooperative stops into selected functions in memory. Branches retain their original tests. Each stop records real local values, with call entries collected as functions execute. The viewer only advances body positions on MuJoCo integration. **Run to end** still evaluates every tick. Wall-clock playback can be slower than simulated time.
- The browser calls `gate_a.measure` with the original scoring code. The native check validates the released suite fingerprint. NumPy versions differ, so the browser run is a diagnostic and cannot certify a frozen suite identity. No later training, validation or terrain split is opened by this demo.

## Measured comparisons

[Results by seed](checks.csv) compare the release, native Python 3.12.15 with NumPy 1.26.4 on Apple silicon, and Chrome 159.0.8154.113 with Pyodide Python 3.14.2 and NumPy 2.4.6. Both physics builds use MuJoCo 3.11.0.

| Test | Observed result |
| --- | --- |
| Published Gate A | 12/12 |
| Native `python -m eval.gate_a --jobs 1` and independent native measurement | 11/12 in both. Case 9 missed `steady_20cm`. |
| Independent browser simulation | 12/12. Every case completed. |
| Same 48,800 native observation packets | Maximum absolute differences of 3.78 × 10⁻¹⁵ rad for targets, 5.69 × 10⁻¹⁴ for proportional gains, 3.56 × 10⁻¹⁵ for derivative gains and 2.71 × 10⁻¹³ N·m for feedforward torques, rounded up. The packaged `magic.f` and full policy agreed exactly within each runtime on these packets. |
| Independent closed loops | Across 97,600 physics steps, maximum absolute component differences were 0.01679 m for root translation, 0.01861 rad for hinged joints and 11.564 N·m for applied controls. The largest per-case joint RMS difference was 0.001630 rad, rounded up. |
| Browser run with and without line stops | Identical per-case SHA-256 hashes of all post-integration samples. Each sample contains 38 positions, 37 velocities and 31 controls in little-endian binary64. All 1,171,220 displayed operations were checked against the simulated clock and actual integration calls. |
| [Manual diagnostic](manual.json) | Over 4,800 physics steps, 23 keys produced 3 pushes, 450 loaded milliseconds and 5 friction changes. Peak joint-angle difference was below 1.38 × 10⁻⁹ rad. The schedule is a local interaction test. |

The [settled foot spacing rule](https://github.com/MineSunshineone/elf3-heuristic-learning/blob/faccdd84fc9f02d219c40d15a6d1533c262bc2fa/eval/gate_a.py#L139-L183) compares directly with 0.20 m. On case 9 the native minimum was 0.1998644247 m and the browser minimum was 0.2001895365 m. Initial contact counts differed on five cases. In case 9 the lowest capsule began about 9.52 × 10⁻¹⁷ m above the plane natively and 4.51 × 10⁻¹⁷ m below it in Chrome. Near-contact arithmetic can affect the subsequent trajectory. We retained the original placement and threshold. Other builds may land on either side.

## Run the checks locally

Use a checkout of revision `faccdd84fc9f02d219c40d15a6d1533c262bc2fa` with the files in the manifest. The native checks also read `eval/splits.json` and `reports/scorecard.json`. Use Python with the project’s pinned dependencies, Node, Playwright and Chrome. Start `node tools/preview.mjs 4305` at the gallery root in a separate terminal. The following commands read `$ELF3` and use an external scratch directory for about 165 MiB of native recordings. Keep those recordings outside the site.

```sh
export PYTHON=/path/to/python
export ELF3=/path/to/pinned/checkout
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
scratch=$(mktemp -d)
"$PYTHON" tools/elf3/native.py "$ELF3" "$scratch"
node tools/elf3/check.mjs "$ELF3" "$scratch" --csv "$scratch/compared.csv"
node tools/elf3/manual.mjs "$ELF3"
node tools/elf3/ui.mjs "$ELF3"
```

Use `node tools/elf3/ui.mjs --remote` to test the explicit GitHub option. Both browser tests use the site’s dedicated worker for English desktop and Chinese 320 px layouts, including the source picker, pause, step, finish, reset, real keyboard and on-screen pushes. Native recordings are only read by the numerical comparison tool. The website has no access to them.

The suite fingerprint checked on the native side is `6f079d862b7368727db9868dc3a6c1edcc3fbf787e1100cbd30aa78848ee5980`. The [Wasm package and license notes](../../docs/lab/vendor/mj311full/README.md) document the engine inputs.

## 中文说明

这是 ELF3 **仿真**。作者注明，早期真机试验有人搀扶，最后摔倒。此版控制器尚未验证真机自主行走。原仓库在本次固定版本中没有附再分发许可。页面只在用户选择后从作者仓库或本地目录读取十个文件，逐一核验哈希。本地文件不上传。

原版平地 Gate A 共 12 项。作者公布 12 项通过，Chrome 实测 12 项，Mac 原版实测 11 项。第 9 项逆时针转向的稳态最小足距分别为 Chrome 20.019 厘米和 Mac 19.986 厘米，原门槛为 20 厘米。对同一批传感器输入，两端策略输出最大绝对差小于 3 × 10⁻¹³。闭环中接触与姿态可逐步分离。浏览器加入单步跟踪前后，97,600 个物理步的位置、速度与控制量逐项哈希一致。

可在 2.3 秒处暂停，逐行查看估计、逆运动学、力矩和积分。橙点对应足底碰撞体的实际触地状态，承重比例来自策略估计。手动模式可以调摩擦、改指令、对腰部施加 150 毫秒推力。该模式单独验证交互，不计入平地测试。这次仅复测平地基础项目，未运行训练、独立验证和坡地扰动项目。
