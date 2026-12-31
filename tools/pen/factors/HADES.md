# HL Try and the two pen grips · 同一批落笔的复测

[HL Try](https://github.com/Hades-HY-LI/HL-try/tree/f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2) adds an editable lab and an input ablation to [Jiayi Weng’s Dex5-S task](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/README.md). The two 365-byte controllers and their eight poses came from the original project. Each trial gives the controller one noisy reading at release, followed by 60 seconds of open-loop targets. The simulated joint motors use feedback.

HL Try 增加的是本地实验界面和输入消融。两份 365 B 控制器、八个手势、场景和判定都出自 Weng 原作。控制器只在松笔时读取一次，此后循环输出目标角度。模拟电机仍按目标做底层控制。没有硬件测试。

## What the records establish · 可配对的证据

The [three official CPU logs](https://github.com/Hades-HY-LI/HL-try/tree/f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2/results/pen/reference) report turns to two decimals and pass or fail. HL Try’s [per-trial JSONL](https://github.com/Hades-HY-LI/HL-try/tree/f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2/results/pen/replay) adds the first-touch and floor times, six-decimal turns and failure cause. This [joined CSV](hades/grip_comparison.csv) aligns them with the gallery’s [16 mm native](../native.csv), [16 mm WASM](../results.csv) and [17.6 mm pair](../grips.csv) by diameter, grip and seed. Seeds run from 845230 to 845357. The CPU evaluator, two programs and scene archive have identical SHA-256 values at [HL Try’s pin](https://github.com/Hades-HY-LI/HL-try/blob/f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2/penlab/source.py#L7-L16) and [the gallery’s pin](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree).

| 16 or 17.6 mm · 笔径与握法 | Pass · 通过 | Floor before 1 s · 一秒内落地 | Other drops · 之后落地 | CPU vs CPU, verdict and 2 dp · 判定与两位圈数 | WASM verdict · 判定 | WASM turns, 2 dp · 圈数 |
|---|---:|---:|---:|---:|---:|---:|
| 16, original · 原版 | 111/128 | 13 | 4 | 128/128 | 128/128 | 123/128 |
| 17.6, original · 原版 | 113/128 | 12 | 3 | 128/128 | 128/128 | 126/128 |
| 17.6, adjusted · 调整 | 118/128 | 7 | 3 | 128/128 | 128/128 | 124/128 |

All 384 verdicts agree. The 42 floor times and 342 successful end times also agree at the recorded precision. The comparison with WASM found 11 differences in rounded turns, all on passes. The largest gap was 0.03 turns on seeds 845292 and 845269. No site CSV in this comparison reports the first hand contact. A matching end time does not imply an identical trajectory. Native scoring continues after the first floor contact with no further turn credit. The gallery’s 365-byte WASM module stops at the floor.

三组原生得分与本站原生逐行一致。与本站 WASM 的 11 条两位圈数差异都在过关局，最大相差 0.03 圈。首次手部触笔来自 HL Try 的细表，站内对照表没有该列。原生在落地后继续积分，但判分截至首次落地前。站内 365 B 演示在落地时停止。表格比较不能证明整条轨迹相同。

- With the original grip, increasing diameter saved seven drops and lost five. With the wider pen, changing 62 of 176 targets saved ten and lost five. [The seed lists](hades/hades_summary.json) retain both directions.
- 原握法换粗笔，7 局获救、5 局反而掉笔。粗笔上再换调整版，10 局获救、5 局反向变化。[845268 原版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845268&grip=wide#pen) 与 [调整版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845268&grip=adjusted#pen) 在 0.285 秒首次触笔，前者于 0.945 秒落地，后者完成 30.74 圈。反例 [845298 原版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845298&grip=wide#pen) 通过，[调整版](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845298&grip=adjusted#pen) 达到 28.98 圈仍在 56.905 秒落地。
- [The original video’s 1,024 drops](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/README.md#L3-L29) gave 913, 869 and 923 passes. Its per-drop identifiers are absent from the cited release. These are separate aggregates. The gallery’s validation group of 1,024 seeds is a different experiment.
- Weng 原视频的三组 1,024 次试验只据汇总比较，原作发布的 CPU 128 局另用一批开局。本文复测的粗笔结果比普通笔多过 2 局，不能据此推断变粗更容易。站内另一组 1,024 局也不能与视频逐种子相配。

## The camera lesson · 输入消融

[The lesson](https://github.com/Hades-HY-LI/HL-try/blob/f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2/docs/lesson.md#L15-L55) attributes development to Codex. Its [three branches](https://github.com/Hades-HY-LI/HL-try/blob/f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2/penlab/sim.py#L77-L90) call the same published policy. No targets or coefficients were re-optimized. HL Try ran 48 releases at 16 mm with all three inputs. Its [practice](https://github.com/Hades-HY-LI/HL-try/tree/f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2/results/pen/practice) and [held-out](https://github.com/Hades-HY-LI/HL-try/tree/f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2/results/pen/held-out) groups have no common seed with the gallery’s 128 or 1,024. The [lesson CSV](hades/camera_lesson.csv) retains the published outcomes and independently reconstructs the first tick. The extra 128-case comparisons below select the same command loop from the [native](../native-grid.csv) and [WASM](../phase-grid.csv) sweeps.

| Controller input · 输入 | HL Try 0–15 | HL Try 1000–1031 | Gallery 845230–845357 · 本站 |
|---|---:|---:|---:|
| Fixed · `[0,0,0,1,0,0]` | 6/16 | 8/32 | 51/128 |
| Height · `[0,0,e[2],1,0,0]` | 4/16 | 5/32 | 25/128 |
| Original · `e` | 12/16 | 30/32 | 111/128 |

HL Try 的三个分支只修改传给原版的输入。固定读数得到 `floor(18.299) = 18` 拍，和站内按 128 局筛出的第 13 拍、历史链接采用的第 36 拍分别计分。只给高度时仍读原相机的带噪编码高度，方向固定为掌心坐标的正 X。其在本站这批开局上只选到 32–38 拍。25 次通过外还有 10 次撑到 60 秒但未通过，不能把所有失败都算作掉笔。与完整观测配对，恢复方向救回 91 局、丢失 5 局。对照组填什么数值会改变相位。详见[中心高度对照](README.md)。

## Verification · 复核

Run `python check_hades.py /path/to/unitree /path/to/HL-try --repo /path/to/awesome-heuristic-learning --out /tmp/hades-check` with the versions in [the method](METHOD.md). The HL Try commit is `f303b54b7554e9e4ab7c66fbbe04d2068b4b66f2`. The program checks [Git blob IDs](source.json), the two pinned 365 B programs, published per-drop outcomes, seed ranges, reconstructed inputs and actual commands. It does not execute HL Try scripts or rerun the 528 published integrations. This comparison covers the pen experiment only.

The two comparison files under `hades/` incorporate measurements by Hades-HY-LI. [HL Try’s MIT notice](hades/HL-Try-LICENSE.txt) accompanies the records. The original controller, evaluator and [Unitree scene](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree/licenses) retain their respective terms.
