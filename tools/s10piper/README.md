# S10 + PiPER in MuJoCo

[Compare two descents](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lesson=descent&drive=8&s10At=check#s10piper) · [Inspect the pitch guard](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lesson=ascent&version=selected&s10At=check#s10piper) · [Try the starting parameters](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lesson=ascent&version=initial&s10At=check#s10piper) · [Full measurements](verification.json)

The controller reads local joint angles, rates and a gyroscope. It writes 24 targets every 5 ms. Each call to `mj_step` advances the articulated robot by five 1 ms substeps. The camera can see the base and the steps. The scoring routine can see the final position. Neither signal enters the controller.

The [release](https://github.com/Ytydt-Reuz/heuristic-learning-s10piper/tree/28fbd5e117419906d35743f1d8ffe5d4e6b76558) defines twelve lessons. Choose from six flat motions, two grades, two flights of stairs and two arm reaches. Carry measures the tool during motion with no payload. **Selected** reads `configs/policy.json`. **Initial** uses `train.search.initial()`, which already contains a gait and starting values. Both run today's controller. Changing parameters does not restore earlier Python revisions.

## What to watch

* **Downstairs.** An earlier drive interval in the [authors' change log](https://huggingface.co/datasets/HL-locomotion/heuristic-learning-agent-trace/blob/e414a7de3d441749064aa7d978854da85be83fee/public_changes.jsonl) was 8 s. Change just the drive time from 8 to 10 s. With selected parameters the rear hubs finish about 281 mm above ground in the first run and 81 mm in the second. In the first run both rear wheels are still on the bottom step. The target distance in the loss also changes with the duration. Compare the wheels directly.
* **Upstairs.** After 1,600 climbing updates, the next pitch check accepts −30° through −8°. Use **Check pitch** at world tick 2,201 and step one line. In Chrome the selected parameters give −7.45°. The controller freezes the pose targets. With initial parameters it keeps reading the motion table and reaches the top.
* **Reach.** Open the calls at an arm update to follow the target into inverse kinematics. During a moving reach, the published score measures the tip in the body frame with pitch compensation. It samples every fourth tick during the commanded interval.

### A branch that changes across machines

| Selected ascent | First pitch hold | Final x (m) | Published loss formula |
|---|---:|---:|---:|
| Linux x86-64, emulated with Blink | None | 2.1070 | 0.0777 |
| macOS arm64 | 2,201 | 0.0792 | 6.5273 |
| Chrome, WebAssembly | 2,201 | 0.0995 | 6.5347 |

All 26 runs were checked across the three builds. The selected ascent was the only case where their protection decisions differed. All three use MuJoCo 3.16.0 and the same XML, policy and schedule. Physics diverges before the guard. On the two desktop builds, the first recorded difference above 10⁻¹¹ appears at tick 1,212. The first control difference above that threshold follows one tick later. Horizontal positions differ by a centimetre at tick 2,108. The same run in Chrome first departs from the Linux build at tick 1,214. These comparisons locate differences without assigning them to a particular contact or floating-point instruction. The gallery always shows the outcome its own physics produced.

## How the trace works

[package.py](package.py) checks the release commit, verifies the upstream model checksums and packs the Python modules, configuration, XML and 27 original meshes. The asset [manifest](../../docs/lab/s10piper/manifest.json) records byte offsets and SHA-256 hashes. The source has an [MIT license](../../docs/lab/s10piper/LICENSE) and the robot model has its [own license](../../docs/lab/s10piper/MODEL-LICENSE.txt).

In a worker, [probes.py](../../docs/lab/s10piper/probes.py.txt) inserts stops in the Python syntax tree. The trace shows selected executed statements and their calls. Use **By call** to follow individual stops and **Original** to see the surrounding source or the parameter file. The worker snapshots geometry after physics and recomputes from reset to seek backwards. The [bridge](../../docs/lab/s10piper/mujoco.py.txt) maps the MuJoCo calls used by these modules to the WebAssembly simulator. Video is a separate reference.

[The independent browser check](browser.mjs) runs each lesson twice per parameter set, once with interactive instrumentation and once by importing the original Python. All 26 runs agreed on each reported result and the loss. All 3,449,600 values across 39,200 ticks were identical within that runtime. Each tick has 31 positions, 30 velocities, 24 controls and 3 gyro readings. The desktop comparisons in [verification.json](verification.json) report numerical drift separately. The browser guard code 1 denotes a pitch hold and 2 denotes a rate lock. World ticks count from one. Positions are in metres, yaw is in radians and guard pitch is in degrees.

## Reproduce

From the gallery root, keep all recordings outside the site. Python 3.10.22, NumPy 2.2.6 and MuJoCo 3.16.0 were used with the upstream desktop requirements. Use Chrome with Playwright available to Node.

```sh
here="$PWD/tools/s10piper"
runs=$(mktemp -d)
git clone https://github.com/Ytydt-Reuz/heuristic-learning-s10piper "$runs/release"
cd "$runs/release"
git checkout --detach 28fbd5e117419906d35743f1d8ffe5d4e6b76558
python3.10 -m venv "$runs/env"
. "$runs/env/bin/activate"
python -m pip install -r requirements.txt
python -m train.verify
python "$here/package.py"
python "$here/probe.py" "$runs/mac"
```

Run the same probe in the pinned checkout on Linux x86-64 and bring the resulting directory back as `$runs/linux`. Only the simulator is required. Use fresh output directories for a new comparison. The optional history check uses [this trace revision](https://huggingface.co/datasets/HL-locomotion/heuristic-learning-agent-trace/tree/e414a7de3d441749064aa7d978854da85be83fee).

```sh
hf download HL-locomotion/heuristic-learning-agent-trace --repo-type dataset --revision e414a7de3d441749064aa7d978854da85be83fee --local-dir "$runs/history"
python -m train.replay --trace-dir "$runs/history"
```

Replaying recorded selections recovered policy digest `a35d73f27f1477cb990040f31d8ec42f82a29afd9f08b049f7c2bf6ee8968228`. A fresh search can select different parameters.

Serve the gallery from its root with `node tools/preview.mjs 4294` in a separate terminal. Then check physics, visible controls and end states.

```sh
node "$here/browser.mjs" http://127.0.0.1:4294/ "$runs/web"
node "$here/screen.mjs" http://127.0.0.1:4294/ "$runs/web" "$runs/screens"
python "$here/report.py" "$runs/web" "$runs/screens" "$runs/mac" "$runs/linux" --out "$runs/report.json"
```

For a stair-only Linux check, pass `ascent descent short` after the output directory to `probe.py` on Linux and add `--stairs-only` to `report.py`. The `counts` field records how many cases each runtime contributed.
