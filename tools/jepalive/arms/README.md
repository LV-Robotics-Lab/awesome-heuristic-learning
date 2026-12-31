# Which hand should pick up a letter?

[Open PAJE in the browser](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=swap&revision=reset&layout=01-PAJE#jepa-jiufeng) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=swap&revision=reset&layout=01-PAJE#jepa-jiufeng) · [Zhiyao’s report](https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/0df5431e7e44b763e40d9a66d12c296a73e6da48/ARMS.md)

The letters start in the order **PAJE** on the table. The program always picks **J, E, P, A** in that sequence. Pause on the arm assignment in the Python code. Changing the assignment makes the right arm take J and E. Now toggle the return motion. The gripper that just released a letter can stay over that spot or pull back while the other arm moves.

## What the four programs change

The [experiment](https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/0df5431e7e44b763e40d9a66d12c296a73e6da48/ARMS_PROTOCOL.md) uses 16 sets of four starting slots. Each slot has up to 12 mm of jitter on each horizontal axis. All 24 permutations use the same slots within a set. The letters keep their original orientations. Every version sees the same 384 layouts. Byte counts cover the full five-task Python files.

| Pick by | After release | Policy | Bytes | Author’s passes out of 384 |
| --- | --- | --- | ---: | ---: |
| Letter | Hover | `fixed` | 4,805 | 89 |
| Grasp position | Hover | `side` | 4,821 | 46 |
| Letter | Return | `reset_only` | 4,794 | 156 |
| Grasp position | Return | `reset` | 4,810 | 378 |

The spatial rule assigns a positive estimated x coordinate to the right hand. Returning home changes the joint targets over 31 commands. Physics continues throughout that movement. With hovering, switching to the spatial rule reduced the number of successful layouts by 43. With retraction, it increased the count by 222. These paired results apply to the tested starting positions and orientations.

## What runs here

- [Input loader](../../../docs/lab/jepalive/arms.js) checks each program against the author’s SHA-256. For the two intermediate controls it applies the precise edits from [arm_variants.py](https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/0df5431e7e44b763e40d9a66d12c296a73e6da48/arm_variants.py). The comparison uses the `orders` group only. The other groups in the archive are outside this test.
- A verified 320 × 240 RGB frame from the original experiment provides the single head-camera exposure. The simulator starts at the corresponding saved pose. The controller gets the task and pixels. The layout ID, pose and outcome stay outside the policy. The viewing camera is independent of that exposure.
- The [Python bridge](../../../docs/lab/jepalive/bridge.py) yields the actual assignment as Python executes it. The [test worker](browser.mjs) checks the source visit, which letter and arm the call used, the call path and all 20 MuJoCo steps for every tick. Python sends 1,208 sets of 14 joint targets at 50 Hz. The simulation holds the last command for another 25 ticks. A run covers 24.66 s in the simulated scene.
- The [judge](../../../docs/lab/jepalive/scene.js) checks all letters at 100 ms intervals during the final half second. Each center must have risen above 22 mm and its final distance and rotation errors must stay below 18 mm and 15° at all five checks. The code rounds those errors to two decimals before comparison and checks for physics warnings and nonfinite states.

## Local comparison

On [01-PAJE](trials.csv), the published, native and Chrome verdicts matched for each of the four policies. Only the combined change passed. The largest final error was 1.55 mm. Each browser run matched its native counterpart on all 16,912 command values after quantization to 10⁻⁷. The 384-layout scores above come from the author's records.

The CSV keeps the upstream, native and browser measurements separate. Four-position fields are ordered J, E, P, A. A check bit represents all four letters together. Targets are hashed as signed little-endian 32-bit integers before actuator clipping. The local model built on macOS has SHA-256 `a1cc537930e0976adea3a1f1de5ef600790403a33725016edf6b13fca550ac81`. Its XML differs from the locked Linux build. The checker verifies the other locked source files, first frames, initial states and all four policy identities. Small changes in contact arithmetic can affect final positions.

## Reproduce

With Python 3.12, NumPy 2.6.0, SciPy 1.18.1 and MuJoCo 3.4.0 installed, prepare the environment. The browser uses Chrome, Playwright and the [PiPER worker dependencies](../README.md). Start `node tools/preview.mjs 4293` in a separate terminal at the gallery root.

```sh
git clone https://github.com/ZhiyaoWen999/intact-zero-5kb.git /tmp/intact
git -C /tmp/intact checkout 0df5431e7e44b763e40d9a66d12c296a73e6da48
(cd /tmp/intact && python -m zipfile -e piper.zip . && python build.py jepa)
python tools/jepalive/arms/native.py /tmp/intact /tmp/arms --layout 01-PAJE
node tools/jepalive/arms/browser.mjs http://127.0.0.1:4293/ /tmp/arms/browser.jsonl 384 '' 01-PAJE
python tools/jepalive/arms/compare.py /tmp/intact /tmp/arms /tmp/paired.csv --layout 01-PAJE
```

Remove `--layout 01-PAJE` and the last three arguments of the Node command for the full 1,536 trials per runtime. Both runners resume by layout and policy within the same environment. Use a new output directory after any code or dependency change. The published outcomes enter the comparison only after both runners have finished.

## 中文说明

PAJE 是起始排列，双臂始终依次抓取 J、E、P、A。先保持悬停，只切换选臂规则，再改成松手回位，对照同一开局。位置规则只决定用哪只手，撤臂决定上一只手会停在哪里。初始图像来自作者保存的仿真相机，策略只看一次。之后的运动、碰撞和五次终局检查都由浏览器重新计算。表中是作者在固定朝向下的 384 组结果。逐项数据保留了各环境的独立判定。
