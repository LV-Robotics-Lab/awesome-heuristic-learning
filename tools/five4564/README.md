# Five MuJoCo tasks in 4,564 bytes

[evildoer798’s v2 submission](https://github.com/evildoer798/heuristic-learning-five-tasks/tree/5a20842e9496fb78fe7e08a869d981a204645059) uses a pair of simulated AgileX PiPER arms. A fixed task name selects one of four controllers. Letter arrangement and recovery share a controller. All five tasks use the same numerical inverse kinematics.

The browser runs the independent program against live MuJoCo 4.2.0 physics. Its inputs are the fixed model, arm bases, goals and task, then read-only joint positions, velocities and object positions and rotations every 2 ms. The evaluator alone knows the push schedule. The program has direct state access, so these results concern simulation with object poses. The author describes this as a later independent reproduction of the challenge.

## Try the original starts

Open Tabletop → Five · 4,564 B. The start numbers follow the [frozen job manifest](https://github.com/evildoer798/heuristic-learning-five-tasks/blob/5a20842e9496fb78fe7e08a869d981a204645059/manifest.json) within each task and condition. Each group contains 100 different seeds. The 5 mm group samples a separate planar displacement for every free item before model compilation. Arm mounts, fixtures, goals and orientations stay fixed. Normal and shifted samples use **disjoint seeds**, so equal start numbers do not make a paired experiment.

| Address suffix | What to inspect |
| --- | --- |
| `#five4564` | Normal push #4. The simulator pushes J during the first approach. Find response pauses where the program starts another approach. |
| `?task=disturb&condition=normal&layout=2#five4564` | J moves after placement. The controller revisits J when it checks the row again. |
| `?seed=3934075752061555#five4564` | Shifted markers #13. Watch the loaded-finger masks as the right arm enters the cup. |
| `?task=jepa&condition=shifted&layout=1#five4564` | The arm uses the measured grasp offset to compute a new placement target. |
| `?task=pods&condition=normal&layout=1#five4564` | The transfer uses a 135 mm midpoint and a rotation obtained with an SVD. The case stays open. |
| `?task=cube&condition=shifted&layout=1#five4564` | Both grippers center the cube before the right wrist turns the one movable face. |

Wide keeps the full workcell in view. Detail returns to the active manipulation. The orbit camera never feeds the policy. The meshes follow forward kinematics on the current simulated joint positions. Collision detection and scoring use the release’s original physical geometries.

## Results

[Machine-readable evidence](checks.json) includes the exact runtime versions, digests, comparison counts and command checks. [Per-start results](results.csv) give independently computed verdicts, times and maximum position errors in millimeters. Import the seed column as text to preserve all digits in spreadsheets.

The author’s [episode records](https://github.com/evildoer798/heuristic-learning-five-tasks/blob/5a20842e9496fb78fe7e08a869d981a204645059/episodes.jsonl) and the native run agree on every verdict. Both passed 500/500 normal starts and 499/500 shifted starts. Native Python exactly reproduced all recorded evaluator fields on 550 starts. Among successful runs, the largest difference in the final position error was 1.054 mm. The comparison excludes input metadata such as displacement draws. It uses the values returned by the evaluator after rounding.

Chrome completed all 1,000 starts in 10,215,329 physics steps. Its verdicts agreed with both the release and native Python, with 500/500 normal and 499/500 shifted passes. Chrome matched every published evaluator field on 547 starts. The largest difference in final position error between Chrome and the release was 0.419 mm. All 200 push times and recorded displacements matched the published data. On 103 starts we also checked each operation for misplaced updates to physical poses, actuator targets and the simulation clock.

On marker seed `3934075752061555`, the release stopped at 17.718 s, the native run at 17.744 s and Chrome at 17.748 s. The two insertions had already been counted in Chrome. The contact mask `[4, 0]` shows that right finger R7 loaded the first marker. One contact above 0.002 N with the other arm’s marker ends the trial.

For an independent controller check, native Python received the exact browser observations in sequence on 13 starts. All phase transitions agreed across **141,858 commands**, 14 actuator targets per command. The largest absolute difference was below 4.23 × 10⁻¹⁴. The largest initial observation difference was below 8.89 × 10⁻¹⁶. Numerical differences can accumulate during independent contact simulations.

## How the trace works

- The [4,564-byte file](https://github.com/evildoer798/heuristic-learning-five-tasks/blob/5a20842e9496fb78fe7e08a869d981a204645059/policy.py) includes a Latin-1 decoder. The worker limits the download by size and SHA-256. It parses the wrapper as a fixed AST and decompresses its single literal as data. The result must match the reviewed [10,333-byte minified source](https://github.com/evildoer798/heuristic-learning-five-tasks/blob/5a20842e9496fb78fe7e08a869d981a204645059/minified_policy.py) before CPython compiles it unchanged. **Original** displays that exact decoded text. The author's longer [readable source](https://github.com/evildoer798/heuristic-learning-five-tasks/blob/5a20842e9496fb78fe7e08a869d981a204645059/readable_policy.py) is a separate reference.
- A small Python adapter exposes the model fields the policy uses and delegates forward kinematics, center-of-mass transforms, Jacobians and matrix-to-quaternion conversion to MuJoCo WASM. Inverse kinematics uses its own data object. NumPy performs the same linear solves and SVD.
- Each CPython call computes one 2 ms command. The trace collects ordered observations of actual function entries, generator resumes and yields, selected calls, lines and returns through `sys.monitoring`. Step walks those observations with physics frozen. Only events through the selected operation are shown. The controller runs once per cycle. The compact trace summarizes operations and the original view marks Python source locations. The simulator writes the 14 targets only on its command row, then advances on `mj_step`.
- The shared [contact evaluator](../../docs/lab/copula/trial.js) checks loaded fingers, lifts, collisions, release, retraction and 175 consecutive settling steps. Each task adds its own placement, insertion or turn requirements. The simulator can reject a trial immediately on contact. The browser receives no actions, episode results or demonstration trajectories from the test suite.
- [Upstream notice](https://github.com/evildoer798/heuristic-learning-five-tasks/blob/5a20842e9496fb78fe7e08a869d981a204645059/NOTICE.md) identifies the [MIT workcell and evaluator](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45) and the PiPER model. The copied notices are [Copula Lab](../../docs/lab/five4564/LICENSE.txt) and [PiPER](../../docs/lab/five4564/PiPER-LICENSE.txt). The author provides the new controller for inspection and reproduction without separate licensing terms. This repository loads its pinned bytes on demand. The 4,564 B excludes the simulator, robot model, Python, NumPy, observation provider, evaluator and inspection tools.

## Reproduce the checks

Run from the repository root. The native checks use Python 3.12, NumPy 2.5.5 and MuJoCo 4.2.0. Browser checks need Node, Playwright and Google Chrome. All commands below use one evaluation worker. Keep the temporary files outside the site.

```sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1
work=$(mktemp -d)
tool=tools/five4564
url=https://raw.githubusercontent.com/evildoer798/heuristic-learning-five-tasks/5a20842e9496fb78fe7e08a869d981a204645059
curl --fail --location "$url/Heuristic-Learning-Five-Tasks.zip" --output "$work/release.zip"
python "$tool/extract.py" "$work/release.zip" "$work/source"
nice -n 12 python "$tool/prepare.py" "$work/source"
nice -n 12 python "$tool/native.py" "$work/source" "$work/native.jsonl"
```

The extraction checks the pinned archive hash, individual inputs, decoded source, simulator and trial manifest. The prepare command verifies the workcell packages. Use `--write` only when regenerating them. The native command runs the release’s evaluator on every manifest job. For a shorter check, `--examples` selects the highlighted starts. A rerun resumes from complete lines in the same output file.

Serve `docs` from a separate terminal with `python -m http.server 4385 --bind 127.0.0.1 --directory docs`. Continue in the first terminal.

```sh
base=http://127.0.0.1:4385/
nice -n 12 node "$tool/source.mjs" "$base" --public
nice -n 12 node "$tool/screen.mjs" "$base"
nice -n 12 node "$tool/batch.mjs" "$work/chrome" full "$base"
nice -n 12 python "$tool/actions.py" "$work/source" "$work/chrome"
nice -n 12 python "$tool/compare.py" "$work/source" "$work/native.jsonl" "$work/chrome" --full
```

The source test checks all 1,000 deep links against their task and start menus and verifies the shift distances. It injects three bad inputs, checks that they fail and retries through the pinned public URL. The screen check opens the real app in both languages, tests widths from 320 to 1,440 px, checks paused pose matrices and source ranges, follows generator resumes and checks both success and failure. Set `SNAPSHOTS` to a private directory for screenshots.

The batch runs through the same simulation and Runner, with drawing disabled. The `examples` mode checks 13 starts, `sample` covers 103 and `full` covers all 1,000. The first 103 in full mode include extra per-operation assertions. Browser runs resume by task, condition and layout. Use a fresh output directory if changing versions. The 13 command checks use temporary gzip captures of the observation and command vectors. The comparison script writes evidence beside the browser outputs by default. Omit `--full` for a subset. With both `--full` and `--write` it refreshes the published results files.
