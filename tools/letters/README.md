# Two arms spell JEPA

[Try the video’s starting layout](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=stack&layout=3640001#letters1746) · [Try a known miss](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=stack&layout=3640007#letters1746) · [Ken Wu’s policy](https://github.com/KenWuqianghao/jepa-letters/blob/6cfcd3618db84fabcf90656a986b2e806506cc4f/policy.py) · [Foreloop’s task](https://github.com/Foreloop-Lab/INTACT-zero-reproduce/tree/cd96ed3ccd8d9ee9adedebad657a0eefb8f1c61b)

Choose **First fault** to recompute the opening of `stack`. On layout 3640001 the program asks both grippers for about 24.88 mm at command 28. The simulator forces the right target to 70 mm. **Inspect** shows both values, the image estimates and all twelve joint targets. At simulation time 1.68 s the latest head image is still the one captured at 0.96 s. The next plan can use the image at 1.92 s. Click the inset to enlarge the exact input. **Run to end** evaluates the remaining commands.

The player exposes all ten release modes and 80 seeds, 3640000–3640079. The controller never sees the seed, mode, intervention flags, contacts, object state or measured joints. This is a fixed-camera, fixed-color simulation. The 1,746 bytes count only `policy.py`. The physics engine, camera, Python runtime and player are separate.

## Follow a decision

- The worker runs MuJoCo 4.1.0, with the original MJCF, objects, contact solver, resets and interventions. Foreloop’s Python `Bench`, `Record`, `Piper` and scoring functions run in Pyodide through a small [MuJoCo binding](../../docs/lab/letters/bridge.py). No trajectory, action, image or verdict is loaded into a run.
- On reset, 36 physics steps settle the scene before the displayed clock starts. Each of 50 decisions renders the head and both wrist cameras at 320 × 240 using the [WebGL port](../../docs/lab/letters/camera.js) of Foreloop’s renderer. Pillow resizes all three to 224 × 224. The controller reads only the head view and the last **sent** command. It keeps pose estimates, target letters and phases between calls.
- Each decision returns 16 two-arm commands. Each arm has six joint angles and a normalized gripper gap. Each command takes six linear interpolation intervals of four 2.5 ms steps. Sending a target leaves the pose unchanged until `Record.step` applies it. The episode takes 800 commands and 48 simulated seconds. The orbit view uses separate pose data, brighter arm materials and dashed targets. It omits the back wall. None of these changes reach the cameras.
- **Lines** checks that the compact file and Ken Wu’s [formatted version](https://github.com/KenWuqianghao/jepa-letters/blob/6cfcd3618db84fabcf90656a986b2e806506cc4f/readable.py) have identical syntax trees. It inserts yields into the compact program at assignments, loop dispatches and branches. A paused predicate is passed back to the same branch. **Unmodified** instead calls the exact 1,746 bytes once per image. **Original** highlights compact source spans during policy execution. Environment rows describe the worker’s corresponding rollout operations. **Calls** includes real frame entries, generator resumptions and selected NumPy or math calls. A displayed `mj_step` is Foreloop’s Python binding call with four engine substeps during actuation.
- The [original judge](https://github.com/Foreloop-Lab/INTACT-zero-reproduce/blob/cd96ed3ccd8d9ee9adedebad657a0eefb8f1c61b/simulation/letters.py) tests qualifying lifts, transport, release, both arms, collisions, limits, required disturbances and J replacement when required. All four letters must stay stable for the last six samples. Strict requires 15 mm and 10° with no table strike. Fine additionally requires 6 mm and 4°.

## Measurements

[One row per trial](results.csv) compares the strict and fine verdicts, required interventions and replacement of J. The individual JSON reports include event times and image errors.

| Selected cases | Trials | Strict and fine passes in Chrome | Native Python | Ken Wu’s CSV |
| --- | ---: | ---: | ---: | ---: |
| [All ten modes, seeds 3640001 and 3640007](verification.json) | 20 | 17 | 17 | 17 |
| [Further published misses](misses.json) | 12 | 0 | 0 | 0 |

The second set uses `aOpen`, `missA` and `stack` on 3640017, 3640041, 3640048 and 3640078. With the three misses on 3640007 it covers every failure in the [author’s 800 rows](https://github.com/KenWuqianghao/jepa-letters/blob/6cfcd3618db84fabcf90656a986b2e806506cc4f/results/code_800.csv). Chrome, desktop Python and the author’s CSV agree on all 32 strict and fine outcomes. These are targeted checks. **785/800** is [Ken Wu’s reported result](https://github.com/KenWuqianghao/jepa-letters/tree/6cfcd3618db84fabcf90656a986b2e806506cc4f), outside this 32-trial comparison. The neural model was not run.

1. **Does pausing change the run?** Across 1,600 decisions and 25,600 commands, Lines and Unmodified produced identical head bytes, previous commands, sent targets, applied gap targets, raw contacts, positions recorded as float32 and complete result rows. The trace visited 223,492 operations. Both outcomes of each of the six policy predicates occurred on `stack` 3640001.
2. **Does the same input give the same output?** A fresh native instance of the original program received the browser’s head images and previous commands in order. All 358,400 float32 targets matched bit for bit.
3. **Do independently rendered runs agree?** On `stack` 3640001, the first resized head image differed in 10 of 150,528 channels by at most 7 levels. All 800 commands matched exactly. Both runs triggered interventions at 28, 92, 192, 300 and 396. Across 32 independent trials, 21,573 of 25,600 entire dual-arm commands matched exactly. Rendering and contact differences can change when an arm retries. On 3640007 the overall intervention validity differed in `aOpen`. The J displacement in `missA` and `stack` happened 256 commands later in Chrome. Comparing the same command index after paths diverged gave differences up to 1.70 rad and 42 mm.

Chrome ran CPython 3.14.2, NumPy 2.4.6, Pillow 12.2.0 and WebGL 2 with four samples and 1,536-pixel shadow maps. WebGL uses GLES-compatible shader declarations and a uniform block. The desktop comparison used macOS arm64, CPython 3.12.15 and the packages below. macOS OpenGL 4.1 required changing the context request and GLSL version directive from 430 to 410. Other drivers, hardware, multisampling and numerical libraries may give different paths and outcomes.

## Repeat the comparison

Use separate source checkouts at the linked commits. `FORE` is the Foreloop tree, `KEN` is Ken Wu’s tree and `NPM` is the extracted `package` directory from `@mujoco/mujoco@4.1.0`. [Source hashes](source.json) and [credits](../../docs/lab/letters/NOTICE.md) cover the runtime inputs and build. The browser normally fetches the eight pinned Foreloop files from GitHub or jsDelivr. An offline localhost test can add `--local docs/media/sources` to the build command. Keep that mirror private.

```sh
# Python 3.12 and Node with Playwright and a locally installed Chrome.
python -m pip install numpy==2.5.5 Pillow==13.0.0 mujoco==4.1.0 scipy==1.18.1 \
  moderngl==5.13.0 glcontext==3.3.0 shapely==2.2.0 mapbox-earcut==2.1.0
python tools/letters/build.py "$FORE" "$KEN" "$NPM" --check
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Run the following from the project root in another shell. Set `GL=--gl410` on macOS. The native check extracts the released rollout, resize, target checks and code wrapper to skip the PyTorch-only model imports. It runs the original `Env("prism")`.

```sh
URL=http://127.0.0.1:8080/
export HP_BROWSER=chrome
node tools/letters/ui.mjs "$URL"
for group in primary misses; do
  out="../letter-check/$group"
  mkdir -p "$out"
  if [ "$group" = primary ]; then
    seeds=3640001,3640007
    modes=all
    python tools/letters/native.py "$FORE" "$KEN" $GL --traces "$out/native" > "$out/native.jsonl"
  else
    seeds=3640017,3640041,3640048,3640078
    modes=aOpen,missA,stack
    python tools/letters/native.py "$FORE" "$KEN" $GL --traces "$out/native" \
      --seeds 3640017 3640041 3640048 3640078 --modes aOpen missA stack > "$out/native.jsonl"
  fi
  for revision in lines plain; do
    LETTER_TRACES="$out/web" node tools/letters/browser.mjs "$URL" "$seeds" "$modes" "$revision" \
      > "$out/$revision.jsonl"
  done
  python tools/letters/compare.py "$out" "$KEN" --out "$out/report.json"
done
python tools/letters/summary.py "$KEN" ../letter-check/primary/report.json \
  ../letter-check/misses/report.json > ../letter-check/results.csv
```

For a separate full sweep use `native.py ... --all` and `browser.mjs "$URL" all all plain`. Omit `--traces` and `LETTER_TRACES` for verdict-only output. The JSONL reports can be compared by seed and mode. The detailed comparison tool above needs both revisions and their local trace files.

## 双臂拼出 JEPA

打开[作者视频对应的开局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=stack&layout=3640001#letters1746)，选择“首个干扰”。第 28 条指令请求左右夹爪各张开约 24.88 毫米。仿真器把右侧目标改成了 70 毫米。“查看数值”可以核对请求值、施加值、关节角和图像估计。此时仿真已到 1.68 秒，小窗仍显示 0.96 秒拍摄的头部图像。下一次拍摄在 1.92 秒。

- 十种模式、80 个布局都可以单独选择。物理和评分采用 Foreloop 的任务及 MuJoCo 4.1.0。三台相机每 0.96 秒成像，程序只读取头部图和上次发出的指令，另有跨轮记忆。种子、干扰标志、物体坐标和测得的关节状态都不进入策略。观众可以旋转视角，虚线目标框只在这个视角出现。
- “逐行”核对两份作者源码的语法树后，在原程序内加入暂停点。“原版”每轮直接调用 1,746 字节文件。“原始代码”显示当前语句，“调用”包含 Python 进入、恢复和实际执行的函数。每轮输出 16 条双臂指令。选择目标时物理状态不变，执行时每条指令积分 24 次，历时 60 毫秒。
- 800 条指令结束后检查双臂参与、抓取、搬运、释放、碰撞、限位、干扰生效和必要的 J 复位。四个字母在最后六次采样中都必须稳定。严格标准要求误差不超过 15 毫米、10 度且全程没有撞桌。精细标准进一步要求 6 毫米、4 度。
- [两组布局的 20 次对照](verification.json)通过 17 次，另加[12 个已知失败样本](misses.json)。共 32 次，浏览器、原生 Python、作者记录三方的严格和精细判定逐次一致，覆盖作者全部 15 个失败样本。**785/800 是作者在完整测试集上的结果**。本次专门选取了失败布局，未运行神经网络。
- 原生 Python 读取相同的 1,600 张头部图像和上次指令后，358,400 个单精度目标逐位一致。逐行和原版运行也一致。独立成像时，25,600 条完整双臂指令有 21,573 条完全相同。渲染和接触的微小差异会改变重试时刻。布局 3640007 有一次干扰有效性判定不同，另两次移动 J 相差 256 条指令。上述命令可复核这些差异。
