# MonoBow · one open A4 string

[Run the first attempt](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?mbCase=test05&mbCue=listen#monobow) · [Inspect contact on the retry](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?mbCase=test05&mbTake=2&mbTick=1150#monobow) · [Fan Zhou’s source](https://github.com/fanchou/MonoBow/tree/0a5773319307a4c73debd2081b6f732fec3de8ec) · [License and credits](../../docs/lab/monobow/NOTICE.md) · [Browser checks](checks.json)

The task is to keep one open string sounding steadily near 440 Hz for a 2.5 s bow stroke. The arm has three hinges and a vertical slide. The controller runs every millisecond and regulates bow pressure using the measured contact force. A pair of traveling waves advances 96 samples per step. Its tangential reaction acts back on the arm at the next step.

After each stroke the simulated bridge load passes through seven resonances, a band-pass filter and a resampler. The listener gets only the resulting 24 kHz signal. It checks the 100 sustain windows for pitch, level, periodicity and energy near the fundamental. At least 95 windows must qualify. Separate limits apply to the 95th percentile of pitch error, level variation, mean level and peak amplitude. Only a failed listening test allows the arm to reset and try the next frozen stroke on the same rig.

On Grid 05, stroke 31 gives 55 qualifying windows and a level deviation of 1.54 dB, above the 1.2 dB limit. Stroke 36 reduces nominal pressure from 153.9 to 98.8 mN and moves the bow from 54.2 to 61.3 mm from the bridge. All 100 windows qualify. Select **Take** to revisit either attempt and **Hear stroke** to hear its simulated signal. Fresh 18 takes all three attempts.

## What runs

The browser runs MuJoCo 4.2.0 with the original arm.xml. A JavaScript port runs the frozen open-string controller, waveguide and listening test. The live trace groups actual operations and counts repeated calls within a step. **By line** advances through those groups. **Original** shows the corresponding Python and MJCF. The simulation computes the arm motion and the sound locally. The visual contact ring indicates a solved contact. The rendered string shows the collision geometry at the rig’s string height.

The test covers the frozen single-arm experiment. It excludes training, the continuous training score, fingering, sequences and physical hardware. Each new run starts from rest. The feedback rule tries candidates 31, 36 and 32 in order. The listener makes a binary decision after each stroke.

## Comparison

For [these panels](https://github.com/fanchou/MonoBow/blob/0a5773319307a4c73debd2081b6f732fec3de8ec/evidence/robust-summary.json), the original Python and Chrome both needed 209 strokes. All 209 verdicts and counts of qualifying windows matched, including all 13 failed attempts.

| Panel | Conditions | Passed on first attempt | Passed within three |
| --- | ---: | ---: | ---: |
| Grid | 12 | 11 | 12 |
| Blind | 24 | 24 | 24 |
| Reserve | 32 | 31 | 32 |
| Fresh | 64 | 58 | 64 |
| Confirmation | 64 | 61 | 64 |
| Total | 196 | 185 | 196 |

Nine conditions first passed on the second stroke and two on the third. For test01, test05, fresh12, fresh18, fresh31, fresh41, fresh42 and fresh43 we also compared all 42,500 one-millisecond intervals across 17 strokes. The largest absolute discrepancies were 6.03 × 10⁻¹² N in normal force and 1.96 × 10⁻¹² N in tangential force, rounded up. The [report](checks.json) includes arm position, speed, distance and listener metric differences.

## Reproduce

Run from the gallery repository root with Python 3.12, Node.js, Playwright Core, Chrome and the GitHub CLI. The Python step regenerates the local source snapshots and configuration. The browser step writes checks.json. Use another port by setting BASE to the address ending in a slash.

```sh
set -eu
work=$(mktemp -d)
source_dir="$work/source"
mkdir -p "$source_dir/monobow" "$source_dir/evidence"
rev=0a5773319307a4c73debd2081b6f732fec3de8ec
for file in LICENSE requirements.txt evidence/robust-frozen.json evidence/robust-summary.json \
  monobow/arm.xml monobow/physics.py monobow/robust.py monobow/listener.py monobow/string.py \
  monobow/train.py monobow/learner.py monobow/hand.py
do
  gh api -H 'Accept: application/vnd.github.raw+json' \
    "repos/fanchou/MonoBow/contents/$file?ref=$rev" > "$source_dir/$file"
done
python3.12 -m venv "$work/env"
"$work/env/bin/python" -m pip install -r "$source_dir/requirements.txt"
"$work/env/bin/python" tools/monobow/native.py "$source_dir" "$work/ref"
python3 -m http.server 4325 --bind 127.0.0.1 --directory docs >"$work/server.log" 2>&1 &
pid=$!
trap 'kill "$pid"' EXIT
node tools/monobow/compare.mjs "$work/ref"
node tools/monobow/ui.mjs
```

## 中文说明

目标是让机械臂在 2.5 秒内稳定拉响一根 A 空弦。机械臂每毫秒根据实测接触力修正弓压，弦模型每毫秒推进 96 个采样点，切向反力在下一步施加给机械臂。听音器只接收这次仿真生成的拾音信号，整弓结束后决定是否尝试下一种冻结弓法。选择「接触点」看弓毛与弦的位置，点击「试弓」回看每次结果。

在网格 05 中，弓法 31 的持续段有 55 个窗口合格，音量标准差 1.54 dB，超出 1.2 dB 限制。弓法 36 将标称弓压从 153.9 降至 98.8 毫牛，距琴桥从 54.2 增至 61.3 毫米，100 个窗口全部合格。扩展 18 则需要三次试弓。

原生 Python 和 Chrome 对 196 个仿真工况分别运行 209 弓，逐弓判定和合格窗口数全部一致。首弓通过 185 个，第二弓再通过 9 个，第三弓再通过 2 个。另对 8 个工况的 17 弓逐毫秒核对关节状态、接触与反力。本页仅覆盖冻结的单臂空弦评测，未复现训练、指法、多音演奏或真机。
