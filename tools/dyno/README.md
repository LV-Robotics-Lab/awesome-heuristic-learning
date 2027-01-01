# Four G1 programs on the same track

[Run Sonnet](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?race=sonnet&raceSeed=100#dyno-g1) · [Run Opus](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?race=opus&raceSeed=100#dyno-g1) · [Run Fable](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?race=fable&raceSeed=100#dyno-g1) · [Run Haiku](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?race=haiku&raceSeed=100#dyno-g1)

Keep the seed fixed and switch programs. **Inspect knee** stops after a left knee command during motion. The two columns show the measured angles and drive targets in radians, followed by commanded speeds in rad/s. **Step line** advances through the next real operations. The robot changes pose at `mj_step`, every 2 ms. Open **Calls** for the branches taken in this update and **Original** for the full entry or the scoring code.

## Task and results

In the [Dyno race](https://github.com/dyno-lang/dyno/tree/1d92bdd3140999bc4d7a92c251a03970dccdb419/experiments/g1-race), four agents each had one session to write a controller. They could run development trials up to 4,000 times. [Sonnet's notes](https://github.com/dyno-lang/dyno/blob/1d92bdd3140999bc4d7a92c251a03970dccdb419/experiments/g1-race/notes/sonnet.md) describe how the agent used simulated results to search 28 settings with CMA-ES. The table compares these specific submissions on the 20 reserved starts numbered 100–119. One session per agent gives little evidence about repeatability across sessions.

| Program | Added source | Update | Mean distance in Chrome | Time limit reached | Falls |
|---|---:|---:|---:|---:|---:|
| Sonnet 5.6 | 5,001 B | 10 ms | 47.89 m | 20/20 | 0/20 |
| Opus 5.6 | 11,854 B | 4 ms | 34.72 m | 20/20 | 0/20 |
| Fable 5.2 | 8,031 B | 10 ms | 24.02 m | 20/20 | 0/20 |
| Haiku 5.5 | 1,572 B | 10 ms | 1.02 m | 0/20 | 20/20 |

The score is the pelvis x coordinate at the final step. All starts count, including early falls. The original [arena](https://github.com/dyno-lang/dyno/blob/1d92bdd3140999bc4d7a92c251a03970dccdb419/experiments/g1-race/arena.py#L78-L98) stops when time reaches 20 s, pelvis height drops below 0.45 m, or the absolute lateral offset exceeds 1 m. Accumulated floating-point time reaches the first threshold at 20.002 s in both runs. The simulated ankles and two waist joints allow 50 N·m, above the manufacturer's 35 N·m noted by the authors. These trials cover simulation only.

## What runs

The [four complete entries](../../docs/lab/dyno/source) include the 3,149-byte shared interface. They can read joint angles, actuator targets, pelvis orientation and angular rates. They set speeds on 23 joints, leaving the six wrist actuators at their reset targets. Only the arena uses world coordinates to measure distance and judge the lane.

The Dyno 0.5.0 compiler emits each program's simulator C. The [host adapter](host.h) binds the same clock, sleep, sensor and motor callbacks as the generated Python interface. The browser build omits native process signal handlers. The motor guards and sleep subdivisions run inside the compiled controller. [Probes](hooks.py) capture function entry and exit, and suspend execution after selected statements through Asyncify. Display rows combine excerpts from the active entry and the arena. Each note identifies the original file and line. These are selected observations of execution. **Original** includes the omitted code.

The [browser arena](../../docs/lab/dyno/arena.js) implements the Python harness in JavaScript. It starts the [unmodified G1 scene](https://github.com/google-deepmind/mujoco_menagerie/tree/c78175e250ba36b0c131b8886bdce64eb77bb22a/unitree_g1) in MuJoCo 4.2.0 with 23 seeded joint offsets and one randomized floor friction value, using the same NumPy draws. Contact priority on the foot spheres gives them their own friction. The lane markings, camera and motion trail are display geometry. The worker has no recorded actions, reference poses or outcome files.

## Verification

[All 80 rows](results.csv) pair the author’s recorded distances with native and Chrome measurements. Native matched all fields in the [published logs](https://github.com/dyno-lang/dyno/tree/1d92bdd3140999bc4d7a92c251a03970dccdb419/experiments/g1-race/scores) at their recorded precision. Chrome reproduced the verdict, exact stopping step and rounded distances for every trial. The production worker finished each run with the same state metrics as the independent browser test.

- On identical observations, maximum commanded speed difference was 2.31 × 10⁻¹² rad/s and maximum drive target difference was 4.61 × 10⁻¹⁵ rad.
- During closed-loop simulation, across 617,889 physics steps, the maximum absolute difference on any pelvis axis was 1.33 × 10⁻¹⁰ m, in a joint angle 3.55 × 10⁻¹⁰ rad and in a speed command 6.16 × 10⁻⁸ rad/s.
- Probe-enabled and plain builds received the same live observations. Their requested waits and all 23 speed commands agreed exactly at each of 278,098 sleep boundaries.
- The worker check verifies that stepping away from a knee command leaves the pose unchanged until the next MuJoCo step. The page test covers all programs in both languages, the source selector, seed retention and four viewport widths.

## Repeat the checks

Use the two commits linked above. Set `DY` to the checked-out `experiments/g1-race` folder and `MENAGERIE` to the Menagerie root. Put [Dyno 0.5.0](https://github.com/dyno-lang/dyno/releases/tag/v0.5.0) on PATH. Set `WASI` to the [WASI SDK 35.0](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) root and `OPT` to [Binaryen version_134.a](https://github.com/WebAssembly/binaryen/releases/tag/version_134.a)'s `wasm-opt`. The checked runs used arm64 macOS, Python 3.12.15, NumPy 2.3.5, MuJoCo 4.2.0 and Chrome 159.0.8154.113. Install Node.js and Playwright with Chromium, or point `CHROME` at a test executable. The following commands run from the repository root. Native snapshots require about 600 MiB in the temporary folder.

```sh
export G1_SCENE="$MENAGERIE/unitree_g1/scene.xml"
T="$(mktemp -d)"
python3 tools/dyno/build.py "$DY" "$MENAGERIE" "$WASI" "$OPT" --plain "$T/plain"
python3 tools/dyno/native.py "$DY" "$T/native" >"$T/native.jsonl"
node tools/dyno/compare.mjs "$T/native" "$T/plain" >"$T/browser.jsonl"
node tools/dyno/gallery.mjs >"$T/gallery.jsonl"
python3 tools/dyno/report.py "$DY" "$T/native.jsonl" "$T/browser.jsonl" "$T/gallery.jsonl" "$T/results.csv"
node tools/dyno/ui.mjs
```

[Source hashes](sources.json) pin the policy, model, score and arena inputs. If rebuilding with another compiler produces different binary bytes, review the generated files and update the manifest digest in [index.js](../../docs/lab/dyno/index.js) before running the worker. [License information](../../docs/lab/dyno/NOTICE.md) accompanies the package.
