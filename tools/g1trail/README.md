# Unitree G1 on a mountain trail

[Ride a full course](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#g1trail) · [Approach a lit gate](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?trail=a00&trailAt=53712#g1trail) · [Change the light](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?trail=a01&trailAt=53712#g1trail) · [All run digests](checks.csv)

The [hlrobot controller](https://github.com/requiemk0612/hlrobot/tree/e3145d9c40cba6f816ebc8ba5dbe560c63146397/trail)
has to mount a bicycle, turn, follow a signal, avoid moving gates, climb, ride on one foot, get both feet back on the pedals, brake and dismount. The frozen **transfer** program runs at 500 Hz inside a 1 kHz MuJoCo simulation.

To see how feedback changes the ride, select **Light A/B**. Pause at the lit gate and alternate A and B. The camera and time stay fixed. Reversing the first light changes the lateral target, steering, and eventually both wheel crossings. Try **Step** to inspect the two passes over the legs and arms. The line number at the bottom opens the corresponding statement in [the C implementation](ride.c). **Original** also links to the C++ and Python sources at the pinned revision.

## What runs locally

The worker starts from a compiled model, an initial pose, a road map, signals and the frozen parameters. The road inputs in `tracks/` store the model differences and losslessly encoded double-precision samples. They contain no ride trajectories. The worker solves contacts, computes joint torques and integrates the dynamics. It never receives the expected outcomes. On the main thread, MuJoCo computes transforms for the G1 meshes and the bicycle from the current pose. Trees, road markings, wheel spokes and camera controls are visual aids.

Each control cycle stores the two pre-step poses, the issued torques and an ordered list of events with values. A cycle can end after one physics step. Live playback highlights a visited operation that explains the maneuver. Selecting a row pauses at that visit. Single steps reveal the previous calculations, new branches, repeated solves and intervening physics steps in order. Display values are rounded from float32. Simulation and trajectory verification use float64.

## Results

[Upstream experiments](https://github.com/requiemk0612/hlrobot/tree/e3145d9c40cba6f816ebc8ba5dbe560c63146397/trail_evidence) and the site use the same indexed courses. The first two columns below report finishes. The last counts matching pass/fail decisions on the same start, including matching failures.

| Set | Author log | MuJoCo WebAssembly | Same verdict |
| --- | ---: | ---: | ---: |
| test3 | 89 / 100 | 95 / 100 | 86 / 100 |
| stress3 | 96 / 100 | 92 / 100 | 90 / 100 |

There are **24 changed verdicts**. Small numerical changes in contact dynamics can accumulate over several minutes. For instance, [test3 #2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?trail=t02#g1trail) fails the author's recovery check and passes in WebAssembly. Both verdicts appear at the finish. These figures describe simulation only.

The signal pair uses the first transfer course for 60 seconds, outside both test sets. The first light comes into range at 47.575 s. The first changed pre-step pose occurs at 48.443 s. In the WebAssembly runs the rear wheel crosses at −0.842 m and −1.515 m relative to the road center, a shift of 0.674 m before rounding. Both wheels hit the selected pad in both runs.

## How the comparison works

1. [oracle.cpp](oracle.cpp) compiles the upstream `trail/sim.cpp` and policy against the same WebAssembly physics engine. [reference.py](reference.py) passes its full force and motion table to the original `trail/judge.py` for the 200 courses. For the two light tests it checks wheel position and load at the first gate.
2. [compare.mjs](compare.mjs) independently runs the scalar port through the site's codec. The pre-step sequence of all 50 pose coordinates agrees by SHA-256 over **34,365,151** physics steps across 202 runs. There are 17,182,627 control cycles and 552,661,345 instrumented visits. The digest checks the motion. It does not prove that each intermediate value in the two programs is identical.
3. The browser hashes each batch of up to 512 physics steps and hashes the concatenated binary digests. Only a matching digest and step count unlock the offline referee result. A different trajectory receives no score. The original Python referee does not run in the page.

## Reproduce

Use Python 3.12 with MuJoCo 4.2.0 and NumPy 2.6.0, a C++17 compiler, Node 26, [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35), [MuJoCo source](https://github.com/google-deepmind/mujoco/tree/de0e1b204e988a2a014e24dcf17883f272fc119c) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8). Set `HLROBOT` to the pinned [source checkout](https://github.com/requiemk0612/hlrobot/tree/e3145d9c40cba6f816ebc8ba5dbe560c63146397). Set `WASI35`, `MUJOCO` and `CCD` to the corresponding SDK and source directories. Run from the gallery root in a clean worktree. The scripts regenerate site files and the CSV. Use a fresh scratch directory to avoid reusing previous reference output.

```sh
TOOL="$PWD/tools/g1trail"
WORK=$(mktemp -d)
python3 "$TOOL/build.py" "$WASI35" "$HLROBOT" "$WORK/objects" "$WORK" \
  --mujoco "$MUJOCO" --libccd "$CCD"
(
  cd "$HLROBOT" || exit 1
  if [ "$(uname)" = Darwin ]; then
    MJ=$(python3 -c 'import pathlib,mujoco;print(pathlib.Path(mujoco.__file__).parent)')
    for f in hl/core trail/sim; do
      clang++ -std=c++17 -fPIC -O3 -shared -I"$MJ/include" "$f.cpp" \
        "$MJ/libmujoco.4.2.0.dylib" -o "$f.so" || exit 1
    done
  fi
  python3 "$TOOL/prepare.py" "$WORK"
  python3 "$TOOL/render_assets.py"
  python3 "$TOOL/reference.py" "$WORK"
)
node "$TOOL/compare.mjs" "$WORK"
python3 "$TOOL/report.py" "$WORK"
```

For a short check, pass `t11 t02 a00 a01` after `"$WORK"` to both `reference.py` and `compare.mjs` and skip `report.py`. To check the interface on an existing build, serve `docs/` at localhost and run `HP_BROWSER=chrome node tools/g1trail/ui.mjs http://localhost:4322/` with Playwright available.

The rider geometry comes from the [Unitree assets](https://github.com/requiemk0612/hlrobot/tree/e3145d9c40cba6f816ebc8ba5dbe560c63146397/assets/g1). The site includes the [Unitree](../../docs/lab/g1trail/UNITREE-LICENSE.txt), [MuJoCo](../../docs/lab/g1trail/MuJoCo-LICENSE.txt) and [libccd](../../docs/lab/g1trail/libccd-LICENSE.txt) notices.
