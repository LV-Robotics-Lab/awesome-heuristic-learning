# MyoHand · five fingertip targets

[Run the hand](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#myo-reach) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#myo-reach) · [Original Python](https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/myo_reach_hl/hand.py) · [Author’s evaluator](https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/myo_reach_hl/bench.py) · [Paired starts](episodes.csv)

Siyuan Liu’s controller gets five three-dimensional fingertip offsets every 20 ms. It combines reflexes with short muscle pulses. In the [first random start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoSeed=15970000#myo-reach), choose **Pulses**. At 1.48 s the program scores 160 candidates. The first minimum is row 81. Open **Tables** to see which of the 39 channels it changes. Close it, choose **Original** and step once to see the next scoring pass.

- Rings show goals and dots show fingertip sites. Drag to orbit. Select a finger to dim the other goals. **Tendons** hides the bones. The path points come from MuJoCo’s tendon wrapping computation. Color and thickness illustrate activation, with color saturating at 25%. They do not measure anatomical muscle diameter.
- The bars show the square root of the current activation. White marks show the square root of the magnitude of the candidate currently under inspection. Select a channel for the signed command, applied excitation and resulting activation. Until integration, these can refer to different phases of the same decision.
- **Live trace** groups arithmetic by operation. Each stop suspends a running Python expression or follows a measured environment call. **Calls** reads the suspended generator chain. Repeated `cap` calls in a comprehension share one stop. **Original** highlights the matching statement in the published file. The 15-step strip fills only during steps 86–100.
- The [fixed target](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoGoal=fixed#myo-reach) takes a different branch. **Late bias** pauses at control tick 58, where the published late offsets replace the intermediate ones.

## What passes

Each trial must complete 100 control steps without a fault or early termination. At each of the last 15 steps, the Euclidean norm of **all 15 error components together** must be below 62.5 mm. The independent `below20` column requires every fingertip to stay within 20 mm throughout that window. `peak_point_mm` records the worst individual fingertip error over the window.

| Starts | Published | Native | Chrome | Each tip <20 mm, native and Chrome |
|---|---:|---:|---:|---:|
| Random 15970000–15970255 | 252/256 | 252/256 | 252/256 | 56/256 |
| Fixed 15970000 | 1/1 | 1/1 | 1/1 | 1/1 |
| Additional 20271269–20271284 | — | 16/16 | 16/16 | 2/16 |

The same random starts fail in all three columns. Try [15970037](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoSeed=15970037#myo-reach), [15970157](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoSeed=15970157#myo-reach), [15970176](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoSeed=15970176#myo-reach) and [15970183](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoSeed=15970183#myo-reach). The author’s [featured hand example](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoSeed=15970044#myo-reach) was selected for its low error. The extra starts are outside the published hand CSV. The release does not establish which seeds were used during offline calibration.

## How the comparison works

1. [native.py](native.py) calls Liu’s unmodified `bench.trial` through a thin Gymnasium observer. The reference uses CPython 3.12.15 on macOS arm64, MyoSuite 3.2.0, myo-sim 0.3.0, Gymnasium 1.2.3, NumPy 2.5.4 and MuJoCo 3.11.0. The [published CSV](https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/results/reaches.csv) and native run agree on both flags. Fourteen random peak values differ by 0.00001 mm.
2. [compare.mjs](compare.mjs) runs unmodified Python with the native observation history in Chrome 159.0.8154.113 using the gallery’s Pyodide and NumPy 2.4.6. All 1,064,700 float32 command components match. Only the test harness loads those temporary observation files.
3. After a fresh reset, the browser generates its own targets and updates the hand with the official [MuJoCo 3.11.0 WebAssembly build](../../docs/lab/vendor/mj311full/README.md). Every policy call sees the browser’s own state. In the test only, a second uninstrumented controller verifies each instrumented call on this same history. All 27,300 command vectors match, and all 27,300 instantaneous pass flags agree with the native loop.
4. The dynamics and numeric libraries on the two platforms accumulate small differences. The largest absolute closed-loop action difference is 1.56 × 10⁻⁵. The maximum difference in a float32 fingertip coordinate is 0.000120 mm or less. The full-precision goal coordinates differ by up to 2.23 × 10⁻¹⁶ m. See [summary.json](summary.json) and [episodes.csv](episodes.csv).
5. [ui.mjs](ui.mjs) checks the real gallery in an isolated Chrome profile, including the source highlight, conditional calls, table values, camera independence, start selection, both pass and fail, and English and Chinese viewports. [ui.json](ui.json) records the tested sizes. These are desktop Chrome viewport tests. Physical phones and other engines may differ.

The browser loads the actual compiled `hand_pose` model. The fixed and random registrations share this model. The [adapter](../../docs/lab/myo-hand/index.js) implements the relevant CPU reset, observations, action transform, dynamics and success/termination logic. Five targets are sampled in registration order with NumPy’s seeded generator. The policy reads `obs[61:76]`. MyoSuite’s sigmoid converts float32 actions to excitations. Each call advances ten 2 ms steps and refreshes kinematics. The renderer has no role in policy input. The demonstration does not reconstruct training or evaluate unrelated standing, torso or arm tasks. The [release notes](https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/results/README.md) describe the measured pulse responses and the unreleased offline search.

## Reproduce locally

Run from the repository root with Python 3.12, Node, a local Chrome installation and Playwright. Use a fresh virtual environment. The pinned minimal package list covers the hand task. Other MyoSuite environments require additional dependencies. `--download` retrieves only the files listed in [source.json](source.json) and verifies SHA-256 before import. To use an existing clean checkout, replace `"$out/source"` with its path and omit `--download`.

```sh
out="$(mktemp -d)"
python3.12 -m venv "$out/env"
"$out/env/bin/python" -m pip install --no-deps -r tools/myo-hand/requirements.txt
nice -n 12 "$out/env/bin/python" -IB tools/myo-hand/native.py \
  --source "$out/source" --download --out "$out/native"
"$out/env/bin/python" -IB tools/myo-hand/package.py "$out/native"
npm install --prefix "$out/check" --no-save playwright-core@1.62.1
export PLAYWRIGHT="$out/check/node_modules/playwright-core"
nice -n 12 node tools/myo-hand/compare.mjs "$out/native" "$out/chrome"
nice -n 12 node tools/myo-hand/ui.mjs "$out/ui"
```

Add `--quick` to `native.py` to check eight starts, including the four misses. By default `package.py` verifies the regenerated uncompressed model and digest manifest against the gallery. MJB compilation can vary by platform. Use `--write` only in a separate checkout when deliberately rebuilding the local assets and rerun the comparison after any change. `compare.mjs` reads the checked-in gallery files and writes new reports to the requested output directory.

In the CSV, `same_cmd` compares native and browser commands under the same native observations. `same_changes` counts changed ticks. `loop_cmd`, `excitation`, `activation` and `tip_mm` are maximum component differences from independently stepped loops. `joint_mm` compares the combined five-tip norm with the native tape’s float32 millimetre value. `first_cmd` and `first_hit` are one-based steps. Empty values indicate no difference or no published reference.

## 中文说明

在[默认开局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&myoSeed=15970000#myo-reach)点击「脉冲评分」，控制器会运行到 1.48 秒，从 160 个候选中首次选中第 81 行。打开「校准表」查看五指的预测位移和 39 路募集增量。关闭后选择「原始代码」，单步可进入下一次真实评分。圆环代表目标，实点代表指尖。拖动可旋转手部，点击肌肉条可看命令、兴奋度和实际激活。

正式判据要求全程无故障完成 100 步，末 15 步的五指合并误差每一步都小于 62.5 毫米。作者、原生和浏览器在同样的 252 组随机开局上通过，共 256 组。其中 56 组还满足每根手指始终小于 20 毫米的更严格要求。固定目标两项都过。额外 16 组正式通过 16 组，严格通过 2 组。前三列的通过率只代表各自的仿真条件。

同一观察历史下，网页与原生的 1,064,700 个动作分量全部一致。独立闭环中，浮点数值有小幅差异，27,300 次逐步判定全部一致。网页运行原控制器与三份校准表，实时推进物理。离线搜索未公开。界面中的彩色肌腱路径和线宽用于显示模型状态，不能用来测量人体组织尺寸。

## Sources and licenses

Liu’s unchanged 20,697-byte Python program and its three NPZ files are provided under the [MIT license](../../docs/lab/myo-hand/LICENSE-Liu.txt). [MyoSuite 3.2.0](https://pypi.org/project/myosuite/3.2.0/) and [myo-sim 0.3.0](https://pypi.org/project/myo-sim/0.3.0/) provide the Apache-2.0 hand model, derived from MoBL and 2nd-Hand. See [NOTICE.txt](../../docs/lab/myo-hand/NOTICE.txt), [Apache 2.0](../../docs/lab/myo-hand/LICENSE-Apache.txt), [source and wheel hashes](source.json) and [browser hashes](../../docs/lab/myo-hand/assets.js).
