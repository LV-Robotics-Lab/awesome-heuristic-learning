# Recovering pushed letters with two PiPER arms · 双臂拨回字母

[Development 20007 · 开发例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&revision=richard&push=2&layout=20007#jepa-copula) · [Y reversal · 反例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&revision=richard&push=2r&layout=207118928615574724#jepa-copula) · [Results · 逐局数据](results.json) · [Upstream · 作者项目](https://github.com/Richardafcs/control-challenges/tree/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1)

In development case 20007, the evaluator pushes a placed J for 110 ms. After 360 ms, J has travelled 252.49 mm. **To push** pauses at 4.810 s. Press **Rescue / end** to stop at the first extra move, or at the verdict if none occurs. Here the new policy queues a sweep at 9.260 s on [line 93](https://github.com/Richardafcs/control-challenges/blob/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1/sim/policy.py#L93). Step to see the remaining targets, then play to watch the wrist lean in and pull J back. **Compare** runs both policies from scratch, leaving the displayed trial paused.

开发例 20007 中，评测器对已经归位的 J 施力 110 毫秒。从施力开始计时 360 毫秒，J 已移动 252.49 毫米。点「跳至施力」停在 4.810 秒，再点「补救或终点」，会在 9.260 秒停到第 93 行。此时首个拨回动作刚入队。逐行查看其余目标，再点「运行」看夹爪倾斜、伸到字母外侧并向内拨回。如果没有触发补救，第二次跳转会跑到终点。「对比」会另开两次仿真，保留当前画面和控制器状态。

| Independent runs · 独立实跑 | Copula Lab | Richardafcs |
|---|---:|---:|
| 20007 · 2× | Timeout 38.800 s | Pass 26.760 s |
| 207118928615574724 · 2× reverse Y | Pass 24.442 s | Timeout 38.800 s |

The second case is the only test draw where reversing Y changed a win for Copula Lab into a loss for the new policy. P collides with another letter. The extra pressing and turning attempts can consume the remaining time. Both versions see the same 126.93 mm displacement. Choose **2× flip Y** to negate the Y force component while preserving the draw. Start IDs are decimal strings throughout, including URL parameters.

第二行是反转 Y 的独立测试中唯一一局原版通过而新版失败的例子。P 撞上其他字母，后续按压、翻面尝试会耗尽时间。两版测得的推移量都是 126.93 毫米。「2 倍反 Y」只反转推力的 Y 分量，开局保持不变。长种子从网址到仿真都以十进制字符串传递。

## What the browser runs · 浏览器计算流程

Each **2 ms** tick calls the selected Python `Policy.step(q,v,p,M)` in Pyodide. Both programs receive the same observation types, joint positions, joint velocities and object poses. Initialization also supplies the task, arm bases and goals. The policy receives neither a seed nor a force schedule. It returns seven targets per arm. MuJoCo 4.2.0 propagates the new state, and the [shared evaluator](../../../docs/lab/copula/trial.js) checks contacts, placement, grip, release and settling. The original Python programs and controller observation bridge are SHA-256 checked before compilation.

The trace shows selected real operations. CPython monitoring callbacks capture call paths, line events and returns during each single Python invocation. The viewer steps through those events before writing `ctrl`, stepping MuJoCo and checking contacts. The physical clock advances only at `mj_step`. **Original** highlights the file line at a Python stop. Control code and evaluator operations have distinct roles. A queued target may execute many ticks later. The camera follows displaced bodies independently of the policy.

浏览器每 2 毫秒调用一次原始 Python 程序，输入关节位置、速度和物体位姿。初始化时还提供任务、双臂基座和目标。程序看不到种子与施力日程。两臂共输出 14 个控制量，MuJoCo 4.2.0 推进物理，再由移植的评测器检查接触、抓持、摆放、释放和静置。选择其他任务可切换排列、受扰复位、双笔入杯、单耳机入盒和魔方右层转面。

逐行视图采用 CPython 监测回调，显示每次实际调用期间采集的部分行、函数调用和返回值。Python 完成本拍计算后，按发生顺序展示事件，再写入控制量并推进物理。停在 Python 事件时，「原始代码」同步标出源行。执行入队动作与安排该动作可能相隔许多步。镜头跟随物体只影响显示。

### Published bytes · 文件字节数

| File | Bytes | LF | SHA-256 |
|---|---:|---:|---|
| [baseline/copula.py](https://github.com/Richardafcs/control-challenges/blob/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1/baseline/copula.py) | 5,081 | 150 | `d2decf8e18c39ab21b444bcec97fbffa058d0111e15ff7cd9e7d589793a0e754` |
| [sim/policy.py](https://github.com/Richardafcs/control-challenges/blob/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1/sim/policy.py) | 4,897 | 171 | `59ac937bea045d0d7121b32507f07d98b74804cc40d268772168b457680e7812` |

The raw sizes include indentation, comment text, blank lines and the final LF. Both files are ASCII. The original has two comment lines and seven blank lines. The new file has one comment line and no blank lines. The author's [formatter](https://github.com/Richardafcs/control-challenges/blob/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1/pack.py) reproduces the 4,897-byte submission from `policy_readable.py` with an identical syntax tree. Applied to the original, that formatter yields 4,032 bytes. Both labels use the authors' actual published files. The viewer, Python runtime, geometry and input data are outside this size comparison.

两份文件均计入缩进、注释、空行和末尾换行。原版两行注释、七行空行，新版一行注释、无空行。作者的排版工具能由可读版生成逐字节一致的 4,897 字节文件，语法树不变。同样整理原版可得到 4,032 字节。因此发布文件相差 184 字节不代表新增逻辑更短。运行时、展示程序、场景和输入不计入。

## Evidence · 结果与边界

The author's [test plan](https://github.com/Richardafcs/control-challenges/blob/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1/results/plan.json) has 6,000 distinct seeds. Five groups of 1,000 pair the standard setup with a 5 mm shift per movable object. Richardafcs reports 10,000 passes in these paired trials. A further 1,000 draws compare both policies with two double-force directions. Copula Lab and Richardafcs respectively passed **524 and 1,000** in the original direction, **847 and 995** with reversed Y. The 100 development draws are separate. The base program on the five standard and shifted groups can also be run for comparison. Those extra comparisons have no corresponding baseline scores in this archive.

[作者记录的 14,000 局](https://github.com/Richardafcs/control-challenges/blob/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1/results/trials.jsonl)使用 6,000 个独立种子。前五组各 1,000 个开局，常规和每个自由物体各移 5 毫米复用同一起点，新版通过 10,000/10,000。最后一组 1,000 个开局用于两版和两个双倍推力方向的配对。原方向通过数为 524 和 1,000，反转 Y 为 847 和 995。额外的 100 个开发开局单列。其他五组也能手动切回原版对照，这些额外原版结果没有对应的作者记录。

We ran **27 selected cases** independently in Chrome and native Python. They include the featured development pair, both policies on all five new-policy reverse misses, five additional new-policy pushes, and the first test draw of each task with both offsets on the new policy. This selection tests behavior and failure cases. It is unsuitable for estimating overall accuracy.

- All 27 verdicts and finish times agree with native execution and the corresponding published records. The sample covers 340,196 physics steps and 2,788,814 trace events.
- Phase and item changes match in 26 independent simulations. On the long-ID timeout Chrome and the published record include a final sweep absent from our native run. On shifted cube seed `567171546949982213` the maximum error is 2.195 mm in the archive, 2.201 mm natively and 2.193 mm in Chrome. All pass.
- The `maxPosition` and `maxTarget` fields compare independent simulations at matching probe ticks, including phase changes and every 250th tick. They mix coordinates, angles and actuator units. Diverging contacts can produce large differences.
- We separately recomputed all 340,196 commands with native Python using the **identical observations** consumed in Chrome. All 27 phase and item sequences match. The largest absolute difference across the 14 control components was 1.57 × 10⁻¹³. This tests controller arithmetic separately from simulation drift.

本机和 Chrome 分别抽测 27 局，包含两版各跑开发例、两版各跑新版反向失败的全部五个种子、新版另五局双倍推力，以及新版五项首个测试开局各跑常规和位移。抽样专门包含失败，不能用来估计总体通过率。27 局的判定、用时与作者记录均吻合，26 局的阶段和目标切换也在两套独立仿真中完全一致。长种子反例末段，Chrome 和作者记录出现拨回动作，本机独立仿真未出现。魔方偏移例三者误差分别为 2.195、2.201、2.193 毫米，均通过。另将 Chrome 的观察逐步交给本机 Python，340,196 组指令的最大分量绝对误差为 1.57 × 10⁻¹³，全部 27 局阶段与目标切换一致。

## Reproduction · 复核

Use a clean checkout of the linked upstream project at `5365eab770d759e6e35c48e5cf7aaedc21372c2b`. Set `UP` to its `jepa-4plus1` directory. Use the upstream requirements with Python 3.12 and install Playwright and Chrome for the browser checks. The results here used Python 3.12.15, NumPy 2.5.5 and MuJoCo 4.2.0 on arm64. The upstream plan names Python 3.12.14. Chrome 159 ran Python 3.14.2 and NumPy 2.4.6 with MuJoCo 4.2.0. Run from the gallery root with `docs/` served on loopback.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
OUT=$(mktemp -d)
F=tools/copula/richard
SITE=http://127.0.0.1:4316/
python3 -I -B "$F/prepare.py" "$UP"
python3 -I -B "$F/reference.py" "$UP" "$OUT/native.json"
CONTROL_SOURCE="$UP" PYTHON="$(command -v python3)" node "$F/browser.mjs" "$SITE" "$OUT/native.json" "$OUT/results.json"
node "$F/screen.mjs" "$SITE" main
node "$F/screen.mjs" "$SITE" classic
node "$F/screen.mjs" "$SITE" bad
```

`prepare.py` validates the program bytes, publication hashes and scene templates. The package contains only poses, shifts and push parameters. To reproduce the published uniform draws we keep NumPy PCG64 and round the scalar multiplication before adding the lower bound. This avoids platform-dependent fused multiply-add differences. All 4,600 recorded doubled-force vectors match exactly. Use `reference.py --local-rounding` to explore local NumPy defaults. The browser verifier checks source events, one return and control write per step, 55 steps of force, the 2 ms clock and when the verdict becomes available. Setting `CONTROL_SOURCE` also runs the same-observation check without saving control tapes.

程序及场景来自 [Richardafcs](https://github.com/Richardafcs/control-challenges/tree/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1) 与 [Copula Lab](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45)，双倍推力实验参考 [xbsheng](https://github.com/xbsheng/heuristic-learning-robustness-audit/tree/243c261874610b4852f094581a49aaf317eeaf3e)。输入包仅含初始位姿、位移及施力参数。重建时保留 NumPy PCG64，区间缩放先乘后加、逐次舍入，避开平台融合乘加的差异。全部 4,600 条双倍推力向量与作者记录逐条一致。

[Upstream notice](../../../docs/lab/copula/richard/NOTICE.md) · [Copula Lab MIT](../../../docs/lab/copula/richard/LICENSE) · [AgileX PiPER MIT](../../../docs/lab/copula/richard/assets/agilex_piper/LICENSE)
