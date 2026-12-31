# Which camera readings matter for pen spinning? · 转笔需要读什么？

[Jiayi Weng’s 365-byte program](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/365b.py) chooses where to start an eight-pose loop from one noisy camera reading. [HL Try](HADES.md) tested what happens when the camera reports only height. The paired experiment here also tests the complementary condition. It preserves the measured pen direction while holding the encoded height at the noiseless center of the release range.

**Direction accounts for most of the gain in this controller.** With the height input held constant, reading the pen direction raised the number of passes from 210 to 879 out of 1,024. Restoring the measured height as well brought the total to 895. It rescued 81 releases and lost 65 others. An individual change of one 20 ms tick can turn a pass into a drop.

**对这支 16 毫米笔，保留方向读数带来的改善最大。** 固定高度后，恢复方向让独立验证组多通过 669 局。再恢复高度，净增 16 局。两种方向相反的例子见下表。所有组都用同一份握法和起拍公式，未重新搜索参数。四组的中心高度对照由本站补充，HL Try 原始试验及粗笔复测单列在[原始记录对照](HADES.md)中。

## Same releases, different inputs · 固定开局，改变读数

| Input to the program · 传给程序的读数 | Selection · 筛选 /128 | Validation · 验证 /1,024 | Dropped · 落地 | Other failures · 其他失败 |
|---|---:|---:|---:|---:|
| Both fixed · 两项固定 | 28 | 210 | 726 | 88 |
| Height only · 只读高度 | 25 | 219 | 731 | 74 |
| Direction only · 只读方向 | 110 | 879 | 144 | 1 |
| Full camera · 完整观测 | 111 | 895 | 129 | 0 |

The two failure columns apply to the 1,024 validation releases. A pass requires hand contact, no floor hit through 60 s, no simulation warning and at least ten effective turns. The merged tables retain both the original CPU score and the Node/WASM score. The latter supplies floor times and failure categories. The original search for a constant starting tick used the 128 selection releases. Its best tick, 13, passed 417 of the 1,024 validation releases.

两列失败数只统计验证组。通过要求手碰到笔、持续 60 秒不落地、没有模拟警告并达到 10 个有效圈。反转会抵消正转。原先在筛选组中选出的固定第 13 拍在验证组通过 417 局。它和按中心高度、固定方向算出的第 33 拍是两组不同的基线。

On the 1,024 paired releases the change from direction alone to both readings was +1.56 percentage points. An approximate paired 95% interval spans -0.75 to +3.87 points. The interval includes zero.

在 1,024 个配对开局上，同时读两项相比只读方向的通过率差为 +1.56 个百分点，配对近似 95% 区间为 -0.75 到 +3.87 个百分点。区间包含零，不能据此认定额外读取高度一定能提高通过率。

### Does the replacement value matter? · 固定值为什么影响结论？

Yes. The controller reads a compressed palm-frame height. For the 128 selection releases, setting it to zero and fixing direction at +X starts at tick 18 and passes 51. Keeping that zero and restoring direction passes just 20. Replacing zero with the geometric center changes the same comparison to 28 versus 110. The four centered conditions use a midpoint given by the published release limits, with no fitting. See the [coordinate conversion](METHOD.md).

控制器使用掌坐标系下经过压缩的高度。HL Try 的固定读数把高度填成零，只保留方向并延用这个零值时，筛选组仅通过 20 局。把同一项换成按几何中点换算的 0.2327753274，保留方向可以通过 110 局。零值会将整套动作平移到另一个起点。这个实验检验的是既有控制器对输入的敏感性，不能据此判断其他控制器能否只用一项读数完成任务。

## Try the same seed · 在同一开局下对照

The left link changes the measured values supplied to `play(eye)`. The right link restores the full reading on the same drop. Try another seed and the program recomputes its starting tick. The times and effective turn counts below come from WASM.

左列替换传给 `play(eye)` 的部分读数，右列恢复同一开局的完整观测。换开局后，程序会重新计算起拍。下表为 WASM 结果。

| Seed · 开局 | Selected input and tick · 指定读数对应的起拍 | Full camera · 完整观测 |
|---|---|---|
| 1845240 | [Direction · 方向 29](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look-direction&seed=1845240#pen) · ✓ 30.77 | [28](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look&seed=1845240#pen) · ↓ 0.825 s |
| 1845257 | [Direction · 方向 36](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look-direction&seed=1845257#pen) · ↓ 7.285 s | [37](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look&seed=1845257#pen) · ✓ 30.75 |
| 1845627 | [Height · 高度 35](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look-height&seed=1845627#pen) · ✓ 30.27 | [37](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look&seed=1845627#pen) · ↓ 0.585 s |
| 1845289 | [Height · 高度 35](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look-height&seed=1845289#pen) · 60 s, 0.24 ✗ | [15](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=look&seed=1845289#pen) · ✓ 30.79 |

✓ Pass, effective turns · 通过，有效圈数　↓ First floor hit · 首次落地　✗ Below ten turns · 圈数不足

## Evidence · 逐种子结果与复核

- [128 selection releases](results/factors-128.csv) and [1,024 validation releases](results/factors-1024.csv) list the encoded inputs, starting ticks, scores and provenance for every condition. [Summary](results/summary.json) includes the paired comparisons and approximate intervals.
- [2,599 additional integrations per engine](results/additional.csv) supply 2,824 missing scores per engine. For one seed, two inputs can give the same sequence of 48 commands. [Eight control runs](results/smoke.csv) check the two runners against earlier results. [Methods and commands](METHOD.md) specify the versions and checks.
- 原生与 Node/WASM 对新增 2,599 局的过关判定全部一致，保留两位小数的圈数一致 2,540 局，最大相差 0.08 圈。两端数值可能随平台变化。这里用 Node 运行网页的物理模块，未在浏览器中另跑全部试验，也没有测试真机。
- To check the released tables with the Python standard library, run `python3 -IB verify.py --repo ../../.. --report results --data-only` in this folder. [Full verification](METHOD.md) also checks the pinned simulator files.
- Both integrations use MuJoCo 3.15.0. All 2,599 additional verdicts agreed between native and Node/WASM. Rounded turns agreed on 2,540 of 2,599 runs, with a maximum difference of 0.08 turns. These figures cover the simulation on Apple arm64.
