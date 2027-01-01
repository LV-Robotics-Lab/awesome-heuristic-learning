# HL879 · When four letters move

[Compare the two policies](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=sequence&layout=paired&seed=9#hl879) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=sequence&layout=paired&seed=9#hl879) · [Jason Wen's report](https://github.com/anu-teams/HL879/blob/d742a987f79183792566332c5af82c930cd83063/README.md) · [Source archive](https://github.com/anu-teams/HL879/blob/d742a987f79183792566332c5af82c930cd83063/HL879.zip)

On paired start **9**, advance to the slip. The cube turns less than the controller expected. Continue to the letters and switch to **Sensor**. Each dot comes from the last call to `C()`. The highlighted subset shows which points the program selected. Watch how it scores the four letters at four rotations. HL879 eventually puts J in A's slot. **Try N5** on the same start. It passes.

## What runs in the browser

- `play(C, m)` receives a point sensor and a jaw command. The sensor returns complex planar coordinates, heights in millimetres and red intensity. A table of object identities or a task name would give away part of the problem. Neither reaches the policy.
- `m(arm, x + yj, z, yaw, opening, pitch)` commands a gripper. Pitch defaults to zero. Angles are in radians. The scene tracks grips, slips, disturbances and releases with geometric rules. The arm links illustrate the path to the gripper targets. They have no influence on contacts or the score. Use **Arms** to see under the gripper. The final view clears the arms automatically.
- The four individual tasks are spelling JEPA, turning the top of a cube, inserting a marker into a cup and putting away one earbud before closing the lid. The fifth runs cube, marker and letters in a single call. The disturbance is part of the letter task.
- The [worker](../../docs/lab/hl879/engine.js) checks the archive before executing its Python programs in Pyodide. [Source instrumentation](../../docs/lab/hl879/bridge.py) separates statements on a single line, including nested calls. Choose the line number to inspect the original source. **Sensor** holds the most recent exposure while the arm moves. The final pass or failure comes from the original simulator.
- Changing policies holds the scene seed fixed. Starting directly on HL879 or HL899x uses the short policies' original roster. The other policies have a separate roster for their larger trials. The paired series always uses the shared roster. Trial numbers start at zero.

## Native comparison

Each program has 15 task and condition combinations plus 25 combinations of task and added height noise. The latter reuse starting scenes across noise amplitudes. Counts are executions, and overlapping starts should not be treated as independent observations.

| Program | Passed | Trials |
| --- | ---: | ---: |
| HL879 | 71,970 | 72,000 |
| HL899x | 71,978 | 72,000 |
| HL885 | 99,945 | 100,000 |
| HL899r | 99,954 | 100,000 |
| N5 | 99,945 | 100,000 |

Across [200 conditions](cells.csv) and 444,000 native runs, the counts, failure indices and reasons matched the published reports. All 75 groups with extra summary metrics matched those metrics. The full-precision action digests differed in all 200 groups. The author used Python 3.10.10. We ran CPython 3.10.22 on macOS arm64 with NumPy 2.2.4 and SciPy 1.15.2.

The separate paired test uses the same starts and up to ±0.4 mm of additional height noise. HL879 and HL899x each passed 2,498/2,500 and N5 passed 2,500/2,500. The two shorter programs missed sequence trials 9 and 299.

## Browser comparison

[The 8,308 checks](trials.csv) include all 7,500 paired runs plus the first, middle and final trials and every reported failure from each condition, deduplicated within a condition. This deliberately includes 212 failures. It measures runtime agreement and would give a biased estimate of success.

Both the original and instrumented programs ran inside Chrome. They agreed on their outcomes, metrics and action digests. The test also consumed the displayed trace to completion for the 808 individual checks, paired failures and four indices per paired group. The worker received only the inputs.

Native and browser results agreed on all verdicts, read and move counts and gripper choices. Across 76,164 sensor calls and 259,394 commands, the largest absolute difference in any numeric command field was 1.99 × 10⁻¹³. Only 380 unrounded command digests matched between the two runtimes. Digest agreement is a stricter test than agreement on the executed task.

## Reproduce

Use the pinned ZIP above as `HL879.zip`. The checker reads the archive into a temporary directory after verifying SHA-256 `1342d970a653f5fef3ff2bdb207e8fb234de7426f3811b49744c3834258d2276`. Run the following from this repository with NumPy and SciPy installed. Start `node tools/preview.mjs 4294` in a second terminal. The browser check requires Node.js, Playwright, Chrome and access to the pinned source archive.

```sh
python tools/hl879/native.py HL879.zip reports
python tools/hl879/fixtures.py HL879.zip reference.jsonl
node tools/hl879/browser.mjs http://127.0.0.1:4294/ reference.jsonl browser.csv
```

The native scripts can resume complete report files with `--resume`. The browser check appends to an existing output after checking its row keys. Use fresh output paths if the runtime, source or protocol changes.

## 中文说明

选配对组的 9 号开局，先看魔方打滑，再看程序怎样从点云里筛出每个字母。`C()` 返回平面坐标、高度和红色强度。`m` 接收夹爪编号、复数平面位置、高度、朝向、开度和可选俯仰角。程序自己判断当前要做什么。HL879 把 J 放到了 A 的位置，保持同一开局切换到 N5 可以通过。

夹取和计分由作者的几何仿真器计算。手臂外观随指令运动，切换显隐不会改变结果。五个版本各按作者协议重跑，原生 444,000 次执行的通过数、失败编号和原因与公开数据一致，200 组的完整动作摘要均有差异。另做的 8,308 局浏览器对照刻意包含失败样本，只适合核对两端实现。不同噪声条件复用了开局，不能把累计次数当成独立样本数。
