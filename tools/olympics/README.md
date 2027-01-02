# Unitree G1 sprint

[Open the race](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#olympics) · [Original experiment](https://github.com/ZaclingChang/Heuristic-Olympics/blob/bd4a1040b128849f55e93d8064da3abf6da20858/docs/sprint.md) · [OlympicBench event](https://github.com/AgentExams/OlympicBench/blob/1f10033e32ef99e62a90f5f45a544833839161df/src/olympics/events/sprint_100m/event.py) · [All paired results](sprints.csv)

Two Python programs race from the same randomized start. OlympicBench calls the event `sprint_100m` and scales the finish line to **25 m** for the G1. Both runners read the start flag, pelvis position, orientation and velocities at 50 Hz. Each sets 43 joint targets for up to ten 2 ms MuJoCo steps. Both run in simulation.

The earlier [A436](https://github.com/ZaclingChang/Heuristic-Olympics/blob/bd4a1040b128849f55e93d8064da3abf6da20858/evidence/sprint/a436.py) starts blending into its cruising gait after 65 ticks. After a fall, the coding agent added the onset and duration of the blend to the [launch search](https://github.com/ZaclingChang/Heuristic-Olympics/blob/bd4a1040b128849f55e93d8064da3abf6da20858/evidence/sprint/launch.py). The search explored 360 candidates, also varying launch coefficients. The [selected C321 program](https://github.com/ZaclingChang/Heuristic-Olympics/blob/bd4a1040b128849f55e93d8064da3abf6da20858/controllers/sprint_100m.py) starts the blend around tick 42. Multiple parameters changed, so the experiment cannot isolate the contribution of timing.

Choose **Dev · 62055** to inspect that known failure. A436's right knee contacts the track near 6.843 m. C321 finishes. This case was used in development. The numbered options select the separate 32-start comparison. A436 was evaluated retrospectively on these starts. On #7 C321 steps outside the lane. On #31 it falls.

## Execution and trace

* The gallery runs both pinned programs in Pyodide and loads the original Python event, sensor, integrity and scoring code. It uses the standard sensor mode and public seeds without a private salt. The browser uses in-process evaluation. It does not implement the benchmark's process isolation or host timing limits.
* Each runner has independent MuJoCo 4.1.0 state. The ground and substrate have identical friction in both simulations. Both start at the same randomized pose. The renderer shifts C321 by one lane for visibility, duplicates the relevant track markings and colors the shoes and shoulders. The simulations cannot interact. The spectator camera and the display meshes never supply observations.
* Each source row maps to a statement in the selected file. CPython monitoring records direct calls, the gait blend, leg phases and stance weights. Rows group left and right legs and repeated calls within a control interval. The displayed pose advances at the physics row. Scoring still runs after **each** physics step, including a possible early exit. The replay slider retains both programs' executed operations.
* Select a runner to restart with its automatic trace in focus. The other runner continues if the selected one finishes early. **Gaits** shows all 42 launch and cruise coefficients, their current interpolation, transition timing and the extra filter parameter. **Joints** shows all 43 clipped targets in actuator order. The original code contains the full-precision constants.
* The crossing time is interpolated between two torso samples. The event continues for 350 ms after crossing, so simulation time includes the starting delay and follow-through.

## Verification

The original `reproduce.py` matched both published development runs and all 96 locked evaluations, including the authors' third reference program. The interactive comparison uses the two revisions A436 and C321.

| Controller | Native finishes | Chrome finishes | Same finish or foul | Largest shared finish time difference |
| --- | ---: | ---: | ---: | ---: |
| A436 | 32/32 | 32/32 | 32/32 | 0.037 s |
| C321 | 30/32 | 30/32 | 32/32 | 0.060 s |

On the development start the browser timed C321 at 9.9887 s, compared with 10.0045 s natively. Independent integrations can diverge after repeated contacts. The [verification report](verified.json) keeps this difference separate from a paired policy check. Native CPython received the actual browser observations from all 66 runs. Across 35,372 actions and 1,520,996 scalar targets the maximum absolute difference was approximately 2.22 × 10⁻¹⁶. There were 353,414 physics steps. The runtime loads no trial results.

## Rebuild and test

Use Python 3.12, MuJoCo 4.1.0, NumPy 2.6.0, SciPy 1.18.1 and the benchmark dependencies. The mesh export also uses `fast-simplification==0.2.0`. Set `GAME` and `SIM` to local checkouts of the two pinned repositories. Run these commands from the gallery root with its preview server already listening on port 4325. The browser checks require Playwright and Chrome.

```sh
git -C "$GAME" checkout bd4a1040b128849f55e93d8064da3abf6da20858
git -C "$SIM" checkout 1f10033e32ef99e62a90f5f45a544833839161df
export PYTHONPATH="$SIM/src"
python "$GAME/reproduce.py" sprint-pair
python "$GAME/reproduce.py" sprint-32
python tools/olympics/build.py "$GAME" "$SIM"
export HP_BASE=http://127.0.0.1:4325/
export HP_BROWSER=chrome
runs="$(mktemp -d)"
node tools/olympics/verify.cjs "$runs"
python tools/olympics/compare.py "$GAME" "$SIM" "$runs"
node tools/olympics/ui.cjs
```

The build preserves the full G1 XML precision and adds the stadium, contact surfaces, sensor sites and keyframe corrections from the event. `athlete.bin` stores the original STL vertices and triangle order with duplicate vertices indexed. MuJoCo reconstructs face normals. The builder compares the recompiled mesh, convex hull, collision tree and dynamics arrays against the original model. `shell.bin` contains separately reduced surfaces for drawing.

[Heuristic Olympics](../../docs/lab/olympics/src/LICENSE.txt) and [OlympicBench](../../docs/lab/olympics/src/OlympicBench-LICENSE.txt) use Apache 2.0. [Unitree Robotics' G1](../../docs/lab/olympics/src/licenses/Unitree-G1.txt) uses BSD 3-Clause. The [upstream notice](../../docs/lab/olympics/src/NOTICE.md.txt) and unmodified Python files are included alongside the local adapters. The local model assembly, mesh packing and spectator presentation are gallery adaptations. The authors' film is excluded.
