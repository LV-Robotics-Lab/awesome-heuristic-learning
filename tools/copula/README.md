# INTACT-Zero-HL on two PiPER arms

[Move the cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#jepa-copula) · [Arrange JEPA](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=jepa#jepa-copula) · [Push a letter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb#jepa-copula) · [Insert two markers](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker#jepa-copula) · [Seat an earbud](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods#jepa-copula)

[Copula Lab’s 5,081-byte program](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/sim/policy.py) drives two AgileX PiPER arms at 500 Hz. Each command sets six joint targets and a gripper opening per side. The program reads joint positions, velocities, object positions and rotations from MuJoCo. It also has the goals and the first stroke of each letter. These tests use simulated state. The authors’ [camera and six-face cube experiments](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments) have separate controllers and are outside these results.

For the [six-face experiment](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=shuffle&layout=27#jepa-copula), both arms can pick up and roll a free cube. The solver reads all 54 stickers. [Program and checks](../solve/README.md) · [Author’s update](https://x.com/JiarenCai/status/2138191007573536931)

## Why move halfway?

The cube starts on a fixed stand with one layer turned −90°. The left gripper holds the body while the right turns that layer back. During the turn the body must stay within 4 mm of its starting position. After release it must finish less than 4 mm from the goal. A 5 mm shift separates the start from the goal. Moving halfway gives both checks room.

The default [development case](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&layout=217789319714092#jepa-copula) shifts the cube by approximately −0.1024 mm in X and −4.9990 mm in Y. **Compare** runs the three programs in separate worlds with this same start, leaving the live state and its call trace untouched. These are the final position errors measured in Chrome and in the original Python evaluator.

| Cube program | Python bytes | Pickup | Chrome | Native | Verdict |
| --- | ---: | --- | ---: | ---: | --- |
| [Fixed](../../docs/lab/copula/fixed.txt) | 5,099 | Constant point | 26.820 mm | 26.820 mm | Fail |
| [Measured](../../docs/lab/copula/measured.txt) | 5,071 | Read the cube once | 5.555 mm | 5.555 mm | Fail |
| [Centered](../../docs/lab/copula/center.txt) | 5,081 | Read once, then center | 2.832 mm | 2.832 mm | Pass |

**Centered** computes the midpoint while planning. After grasping it moves the closed grippers there over 220 steps, or 440 ms. On this run the two grippers carried the load for 672 steps during the turn. The hinge rotated 90.397°. The [evaluator](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/sim/eval.py) requires at least 540 such steps, an actual turn between π/2 inclusive and 1.68 radians exclusive, and at most 1° remaining. It also checks base stability, release, retraction and settling. [A different start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&layout=32808457665634#jepa-copula) passes all three programs.

**Move** accepts a click, drag or slider input. It offsets each loose object by the same chosen X and Y, up to 10 mm per axis, before compiling the scene. Fixtures, arm mounts and targets stay put. The published +5 mm plan instead draws an independent direction per object. Custom starts still receive a live verdict and are excluded from benchmark counts.

## Paired push test

[Jump to the push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=20000&push=2#jepa-copula) and select **Compare**. The green E is already in place when a force moves it 286.8 mm. One direction leads to a timeout at 38.8 s. Reversing just the Y component lets the arms finish at 23.5 s. Choose either row to inspect the new run and follow the controller line by line.

In [xbsheng’s paired experiment](https://github.com/xbsheng/heuristic-learning-robustness-audit/tree/243c261874610b4852f094581a49aaf317eeaf3e), both runs in each pair start with the same poses, policy and goal. The evaluator pushes the same letter at the same trigger, for 110 ms. The arrow shows the direction of the applied force. Distance is measured 360 ms after the push begins. **2×** doubles the force. Travel depends on friction and contact.

| Force and target | Starts | Original Y | Reversed Y |
| --- | ---: | ---: | ---: |
| 1×, all letters | 10000–10099 | 100/100 | 100/100 |
| 2×, all letters | 20000–20099 | 54/100 | 87/100 |
| 2×, gripper approaching | 53 of the 100 | 48/53 | 47/53 |
| 2×, already placed | 47 of the 100 | 6/47 | 40/47 |

The largest difference appears after a letter has been placed. In 49 of the stronger pairs, both directions succeeded. Only the original direction worked in 5, only the reversed direction worked in 38, and both failed in 8. The force groups use **different** seeds. These results compare directions within a group.

The [400 Chrome runs](paired.csv) covered 4,825,015 MuJoCo steps with the JavaScript port of the 5,081 B policy. All verdicts, reasons, pushed letters, target types and trigger steps matched the two published logs. Durations differed in three trials, by up to 4.638 s. Four reported displacements differed by up to 0.05 mm. The [summary](paired.json) lists the affected seeds. Only inputs enter the scene file. No trial reads the comparison scores to decide what to do.

**Numerical sensitivity.** Running the original evaluator on Apple silicon with the native NumPy sampler gave 85/100 at 2× with Y reversed. Seeds 20062 and 20073 timed out. On this host a multiply and add in a uniform draw can round together. Rounding the two operations separately reproduced the published forces exactly and brought the native result to 86/100. Seed 20062 still timed out. Chrome used those separately rounded inputs and reached 87/100. The formula for the draws is the same for every seed. The contact trajectory can change even when the measured displacement looks the same.

## What the other tests measure

- **Letters** uses the current pose to choose a letter and an arm. The program checks for a blocked goal again after it lifts the letter. Each object needs at least 200 two-finger grip steps, a lift of at least 50 mm and a final position within 6 mm, with orientation checks.
- **Push** applies a horizontal force for 55 steps, or 110 ms. The evaluator measures displacement 180 steps after onset, clears previous grip and lift credit for the displaced letter and requires at least 25 mm of motion. The program has no push signal. If the active letter moves more than 13 mm during approach, lowering or grasp, it abandons that pickup and replans. In [the active case](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=6191498160217375#jepa-copula), J moves 41.33 mm after the force starts at step 189. In [the placed case](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&layout=2917267018619208#jepa-copula), the push starts at step 4,855 and the letter returns to the work list.
- **Markers** checks assignment to the two arms, insertion order and the final upright poses. Both caps must touch the cup floor. A robot arm touching the cup fails the run.
- **Earbud** seats one stem in the right well of an open case. The [earlier miss](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods&layout=4872946492012544#jepa-copula) ends just 0.304 mm from the goal. Its 3.5716° yaw error exceeds 0.06 radians, about 3.438°. This negative control is separate from both test plans.

Every successful run includes 175 settling steps with open grippers, no arm contact with the objects and at least 65 mm of clearance. The evaluator also checks collisions, motion, finite state and solver warnings.

## How the browser runs

- [Preparation](prepare.py) verifies upstream file hashes and evaluates `sim.env.scene()` for the published seeds. The browser bundles only scene templates, initial placement draws, extra offsets, disturbance parameters, meshes and policy text. Each generated template must match all its layouts once the placement fields are removed. No commands, trajectories or outcomes are used to run a trial.
- The [browser policy](../../docs/lab/copula/policy.js) adapts the authors’ [JavaScript implementation](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/letters/src/policy.js) to the three published Python versions, including angle wrapping, ranking, centering and retraction. [Trial](../../docs/lab/copula/trial.js) implements the released evaluator and steps MuJoCo 4.2.0 WebAssembly every 2 ms. The worker counts finger contact only when its active normal constraint force exceeds 0.002. Finger masks 3 and 12 refer to the two pairs of fingers.
- The highlighted [statements](../../docs/lab/copula/notes.js) summarize real calls in the browser adapter. A planning line queues a target. A control write changes the motor command. The robot moves on the physics line. The scorer reads MuJoCo’s post-step fields in the same order as Python. A separate forward-position pass from the integrated coordinates supplies the [rendered poses](../../docs/lab/copula/stage.js), without changing the next controller observation. The original code tab shows the exact Python source. The byte counts refer to that file alone.
- The [manifest](../../docs/lab/copula/manifest.js) records the source revision and hashes. The browser uses the site's shared [MuJoCo](../../docs/lab/vendor/mujoco-LICENSE.txt) binary. Its uncompressed SHA-256 is `669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a`. The visual geometry reuses Copula Lab’s compressed 20-part PiPER mesh for both arms. The slimmer task-specific fingers, table, letter targets and camera framing affect display only. Attribution covers [Copula Lab](../../docs/lab/copula/LICENSE.txt), the [RosenYin PiPER model](../../docs/lab/copula/PiPER-LICENSE.txt) adapted via MuJoCo Menagerie, and [Three.js](../../docs/lab/vendor/three-LICENSE.txt) including its r180 MarchingCubes and RoundedBoxGeometry modules.

## Verification

### Python and WebAssembly

The [native sample](native.json) contains 32 evaluations with Python 3.12.15, MuJoCo 4.2.0 and NumPy 2.5.5 on macOS arm64. The [checker](check.mjs) runs the browser controller and evaluator in Node.js 26.15.0. All 128,536 step records matched the native phase, item index and countdown. First-command components differed by at most 4.02 × 10⁻¹⁴. Verdicts agreed on 31 of 32 runs. Both the verdict and failure reason agreed on 30. Across those 30, the largest reported position-error difference was 0.053 mm and the largest turn-angle difference was 0.209°.

### Chrome and the released records

[Chrome 159.0.8154.113](chrome.json) stepped MuJoCo 4.2.0 for **31,974,352 steps in 5,600 trials**. The current 5,081-byte program matched all 5,000 published test verdicts, reasons and durations. The fixed, measured and centered cube programs also have a separate historical comparison on 200 common development starts.

Each test row below includes 500 standard starts and 500 shifted starts. The last column counts records in which every reported field matched at the release’s precision. Numerical contact outcomes can differ even when the pass criteria agree.

| Task | Standard passes in Chrome | +5 mm passes in Chrome | Same verdict | All rounded fields equal |
| --- | ---: | ---: | ---: | ---: |
| Cube | 500 / 500 | 500 / 500 | 1,000 / 1,000 | 589 / 1,000 |
| Letters | 500 / 500 | 500 / 500 | 1,000 / 1,000 | 956 / 1,000 |
| Push | 500 / 500 | 500 / 500 | 1,000 / 1,000 | 956 / 1,000 |
| Markers | 500 / 500 | 500 / 500 | 1,000 / 1,000 | 987 / 1,000 |
| Earbud | 500 / 500 | 500 / 500 | 1,000 / 1,000 | 833 / 1,000 |

Across the two test plans, 4,321 of 5,000 records matched every rounded field. All 1,000 pushes matched the release’s target, letter index and trigger step (507 active, 493 already placed). Both insertion steps matched on all 1,000 marker trials. The largest absolute differences were 0.122 mm in reported maximum position error, 0.254° in the cube turn and 0 mm in push distance. The full report separates numerical fields by task and test plan.

| Cube development program | Published passes | Chrome passes | Same verdict | Same reason |
| --- | ---: | ---: | ---: | ---: |
| Fixed | 33 / 200 | 33 / 200 | 200 / 200 | 199 / 200 |
| Measured | 1 / 200 | 2 / 200 | 199 / 200 | 199 / 200 |
| Centered | 200 / 200 | 200 / 200 | 200 / 200 | 200 / 200 |

Two starts on the historical development set illustrate sensitivity to numerical differences. The evaluator uses its normal thresholds throughout.

- [Fixed, 93274951783776](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&revision=fixed&layout=93274951783776#jepa-copula) failed in both runs. Python reported a grip or turn failure. Chrome reported that the right layer had not returned. Neither run registered a loaded two-handed turning step.
- [Measured, 141849536572822](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&revision=measured&layout=141849536572822#jepa-copula) ended 4.008 mm from the goal in Python and 3.994 mm in Chrome. Node.js gave 3.992 mm. The two WebAssembly runs pass this 4 mm boundary. The published result and this native run fail it.

## Reproduce the checks

Use Python 3.12 in a virtual environment, Node.js 22.18 or later and Playwright. Run commands from the repository root. `HP_BROWSER=chrome` selects installed Chrome. Omit it for Playwright’s Chromium.

~~~sh
work=$(mktemp -d)
git clone https://github.com/copula-lab/intact-zero-hl.git "$work/source"
git -C "$work/source" checkout --detach 220c9d79ebeed0d71e7586128f36a83a58465a45
python3.12 -m venv "$work/env"
. "$work/env/bin/activate"
python -m pip install -r "$work/source/requirements.txt"
python tools/copula/prepare.py "$work/source"
python tools/copula/reference.py "$work/source" --output "$work/native.json"
node tools/copula/check.mjs "$work/native.json"
~~~

Preparation checks the bundled inputs by default. Use `--write` only to regenerate them. The Node checker also works on its own with the checked-in sample if the final argument is omitted.

Serve the site from another terminal.

~~~sh
python3 -m http.server 4348 --bind 127.0.0.1 --directory docs
~~~

The [interactive test](browser.mjs) mounts the site's production worker, controls and stage in a test page. It checks the five tasks, revision comparison, manual XY shift, historical failure, source bytes and layouts at 1,440, 900, 375 and 320 pixels. The [batch test](batch.mjs) runs the same `Trial.tick()` in one Chrome tab without drawing. Only task, variant, offset mode and seed are sent to the browser. The test compares outcomes after each run. The [synchronization check](../sync/) separately verifies the worker, calls, poses, pause and single-step behavior.

~~~sh
url=http://127.0.0.1:4348/
HP_BROWSER=chrome node tools/copula/browser.mjs "$url"
curl -fL https://intact-zero-hl.public-pages.copulaai.com/lab/reproduce.zip -o "$work/reproduce.zip"
python tools/copula/prepare.py "$work/source" --kit "$work/reproduce.zip" --records "$work/published.json"
HP_BROWSER=chrome node tools/copula/batch.mjs "$work/published.json" "$work/runs.jsonl" "$url"
python tools/copula/report.py "$work/published.json" "$work/runs.jsonl" --out "$work/chrome.json"
python tools/copula/report.py "$work/published.json" "$work/runs.jsonl" --compare tools/copula/chrome.json
~~~

The ZIP reader checks the [release archive](https://intact-zero-hl.public-pages.copulaai.com/lab/reproduce.zip) against SHA-256 `709632d8616f5d57ab1773722c8d255eb3bffc0d060f799ed3fa556b52a8f637` and reads only JSON. Current scores come from `verification/full-cube/centered/records`. Development outcomes come from [the fixed-stand comparison](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/eval/fixed_stand.json). The batch runner appends completed trials and can resume the same unchanged test. Use a fresh output path after changing the runtime or inputs. The report checks for missing and duplicate trials. `--compare` also checks the complete ordered output digest, including small differences in rounded metrics. When using another browser build, inspect the two reports if that digest changes.

### Rebuild the paired experiment

Use the two checkouts below and the Python environment above. Run the browser commands while the local server is available. `paired.py` checks both published logs, both programs and the scene inputs. The two native runs use the original Python evaluator with different rounding in the random sampler. Use fresh output paths so trials from earlier builds cannot be mixed in.

~~~sh
git clone https://github.com/xbsheng/heuristic-learning-robustness-audit.git "$work/push"
git -C "$work/push" checkout --detach 243c261874610b4852f094581a49aaf317eeaf3e
python tools/copula/paired.py "$work/source" "$work/push" --references "$work/pairs.json"
HP_BROWSER=chrome node tools/copula/batch.mjs "$work/pairs.json" "$work/paired.jsonl" http://127.0.0.1:4348/
HP_BROWSER=chrome node tools/copula/pairs.mjs http://127.0.0.1:4348/
python tools/copula/paired_native.py "$work/source" "$work/push" "$work/mac.jsonl"
python tools/copula/paired_native.py "$work/source" "$work/push" "$work/unfused.jsonl" --unfused
python tools/copula/paired.py "$work/source" "$work/push" --chrome "$work/paired.jsonl" --native "$work/mac.jsonl" --unfused "$work/unfused.jsonl" --csv "$work/paired.csv" --report "$work/paired.json"
~~~

### Check the six-face experiment

The [separate solver](../solve/README.md) has its own simulation and controller. Compare all 18 turns on the 54-sticker display and check the gallery controls, actual arm movements and gripper contact conditions using the server above.

~~~sh
node tools/copula/face-grid.mjs
HP_BROWSER=chrome node tools/copula/solve.mjs http://127.0.0.1:4348/
~~~

## 中文说明

[反向推力实验](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=disturb&push=2&layout=20000#jepa-copula)固定开局、字母和施力时机，只反转推力的 Y 分量。以 2 倍推力的 100 对为例，原方向通过 54 次，反向通过 87 次。仅看被推走的是已摆好的字母时，结果分别为 6/47 和 40/47。Chrome 的 [400 次运行](paired.csv)与作者记录的通过判定全部一致，3 次用时和 4 次位移有差异。Apple 芯片上直接运行上游 Python，在 2 倍反向组通过 85 次，另两次超时。完整差异见[逐项记录](paired.json)。

此版本在浏览器中用 MuJoCo 4.2.0 运行双臂接触仿真。每 2 毫秒读取关节位置、速度、物体位置和朝向，再计算 14 个控制量。场景文件只含初始条件、扰动参数和模型。轨迹、指令、通过与否均实时计算。右侧逐行显示浏览器实现实际执行的操作，原始代码页可逐字核对相应版本的 Python 文件。动作规划、写入控制量、推进物理和判定接触是不同步骤。

五项任务中的魔方只在支架上转动右层。[六面复原](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=shuffle&layout=27#jepa-copula)是另一个实验，会拿起整个魔方换手。

单层转动的默认开发起点把魔方平移 5 毫米，依次对比固定抓取、按实测位置抓取、夹紧后向目标移动一半三种程序。手动移位不会改动固定装置和目标。拼字扰动持续 110 毫秒，既可能推走正要抓的字母，也可能推走已放好的字母。程序根据新位置自行补救。RGB 视觉扩展和六面魔方求解不计入本组结果。

Chrome 共运行 5,600 次、31,974,352 个物理步。在作者公开的两组测试中，5 个任务各测 500 个常规起点和 500 个额外平移 5 毫米的起点。5,000 次运行的通过判定、原因和时长均与公开记录一致，其中 4,321 次的全部字段在作者保留的精度下一致。1,000 次推移的触发时刻、字母编号和目标类型全都相同，1,000 次插笔的两次入杯时刻也都一致。

另有 200 个开发起点，分别运行 3 个魔方版本。600 次判定中有 599 次一致。实测位置抓取版的一次落点在 Chrome 中偏差为 3.994 毫米，在原生 Python 中为 4.008 毫米，分处 4 毫米阈值两侧。固定抓取版还有一次均失败但原因不同。详见[完整结果](chrome.json)。
