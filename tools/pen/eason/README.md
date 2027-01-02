# Replanning a pen spin

[Watch a passing run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=eason&seed=870035#pen) · [A full minute short of ten turns](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=eason&seed=870001#pen) · [A dropped pen](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?grip=eason&seed=870000#pen)

The falling pen tilts and slides as it meets the fingers. Which motion should the hand try next? [Eason1201’s planner](https://github.com/Eason1201/heuristic-learning/blob/59cc22d934c52df60714bfa1db133eea01adaf20/control.py) answers by trying 18 alternatives from the same state. The bright square marks the best score so far. **First choice** pauses before the hand acts. Open **Explain** to inspect a joint’s coefficients, target and measured angle.

## What runs

The program reads the hand and pen state directly from MuJoCo. It needs the joint angles and velocities, the free pen’s pose and motion, and solver state. A single camera reading at release would not supply these inputs.

1. Start with a wave found by [searching the finger motions](https://github.com/Eason1201/heuristic-learning/blob/59cc22d934c52df60714bfa1db133eea01adaf20/evolve.py). One period length and three coefficients per joint give 67 numbers. Run the wave for three periods from a level release. The second period supplies reference positions and shaft directions.
2. Every 0.54 seconds, take a fresh snapshot. Test the base wave, the previous choice and 16 random variations of the base. A separate MuJoCo instance simulates each candidate for two periods. It rewards positive rotation and penalizes drift from the reference. A floor strike carries a separate penalty.
3. Apply the winning wave for 27 commands. Each command sends 22 joint angles at 50 Hz. The simulator updates finger friction and integrates contacts every 5 ms. A decision costs 3,888 prediction steps for 108 live physics steps. The hand waits while the browser computes.
4. After the last command, run all selected waves again from the same release and compare every recorded position. The initial conditions come from the published trial design. The browser calculates the choices, contacts and final score locally.

The program view groups operations by real calls in the JavaScript port. **Original** displays the pinned Python sources when available. The browser verifies the [oscillator file](https://github.com/Eason1201/heuristic-learning/blob/59cc22d934c52df60714bfa1db133eea01adaf20/selected.npz) and source files by SHA-256. It reads the 67 numbers from the former and treats the latter as text. Only the local NumPy helper runs in Pyodide. This helper computes sine and cosine and draws the same sequence of scales and Gaussian offsets as the native candidate generator.

## What counts as a turn?

The [original test](https://github.com/Eason1201/heuristic-learning/blob/59cc22d934c52df60714bfa1db133eea01adaf20/verify.py) sums the vertical components of cross products of successive unit shaft directions, then takes the absolute value and divides by 2π. Opposite directions of rotation cancel. A conical sweep can contribute even when the pen’s net yaw stays small.

A pass needs 60 seconds, at least ten effective turns, over one in the last ten seconds, hand contact, positive clearance, no floor contacts, no solver warnings and a maximum replay error below 1e−7. Each release can run at most 112 decisions. The recording ends at step 12,000, partway through the final wave. Earlier drops end the run at the end of the current wave.

## Cross-platform checks

[Published trials](https://github.com/Eason1201/heuristic-learning/blob/59cc22d934c52df60714bfa1db133eea01adaf20/HL100/trials100.csv) · [Browser comparisons](checks.json) · [100 CPU trials with browser arithmetic](trials.csv)

The author reported **54 of 100** passes on Windows. On the same 100 releases the CPU comparison with browser phase and friction math passed **1 of 100**. Although 63 runs reached 60 seconds, just one met every success condition. The [full results](trials.csv) include failures. Seed 870035 is the sole pass on this setup.

| Release range | Published passes | Shared-math CPU passes | Reached 60 s on this CPU |
|---|---|---|---|
| ±15° | 48 / 67 | 0 / 67 | 56 / 67 |
| ±90° | 6 / 33 | 1 / 33 | 7 / 33 |

The same source files and input poses give different outcomes here. Small differences in the nominal reference motion can change the score ordering before the first command. A changed command then affects every subsequent contact. The default example was chosen for a successful local run.

| Seed | Published Windows | Native macOS | CPU with shared math | Browser engine |
|---|---|---|---|---|
| 870035 | Dropped at 57.24 s | 4.823 turns | 10.124 turns | 10.124 turns |
| 870001 | 22.079 turns | 5.264 turns | 9.355 turns | 9.355 turns |
| 870000 | Dropped at 5.94 s | Dropped at 15.66 s | Dropped at 35.10 s | Dropped at 35.10 s |

In a complete Chromium run on seed 870035 the display read 10.124 effective turns and a pass. The browser-engine check recorded 1.807 turns in the last ten seconds, 16.56 mm minimum clearance and 10,199 contact steps. Replaying the commands gave zero position error. This is a simulation with privileged state. It provides no evidence about a hardware hand or a camera-only controller.

Native macOS uses the release’s Python functions with NumPy 2.2.6 and MuJoCo 3.15.0 on arm64. The comparison harness schedules the same candidates sequentially. The shared-math variant uses the browser’s 27 phase pairs and friction exponential. Both CPU paths use the complete upstream XML, the released prediction score and the independent replay test. The three direct browser-engine checks run the gallery module in Node with MuJoCo WebAssembly and Pyodide NumPy 2.4.6. All choices matched the shared-math CPU calculation. The largest winning-score difference was below 2e−14.

The live and prediction worlds keep separate state. For this time-invariant scene the predictor copies position, velocity and constraint warm-start variables. Each candidate replaces all controls before stepping. There are no external forces, plugins or activation states. The native model’s visual-only group has zero density and no collisions. The browser loads its full vertices and triangles separately to fit the two physics worlds into memory. Collision shapes, transforms and inertial parameters are retained. The Dex5s hand derives from [Unitree’s model](https://github.com/unitreerobotics/unitree_dex5s_pen_spin/tree/3f11f6ecd60caf33df4acaa15f22f1a0933143ef) under the [included license](../../../docs/lab/pen/eason/UNITREE-LICENSE.txt).

## Repeat the checks

Use the pinned [release](https://github.com/Eason1201/heuristic-learning/tree/59cc22d934c52df60714bfa1db133eea01adaf20) with the original file bytes. The reference harness verifies every digest in its manifest. Run these commands from this repository with Python 3.12, NumPy 2.2.6, MuJoCo 3.15.0, a C compiler and Node 22 or newer. The checked-in scene files suffice for testing. To rebuild them, run `python tools/pen/eason/prepare.py "$release"` on the pinned source first.

```sh
release=/path/to/heuristic-learning
tools=tools/pen/eason
work=$(mktemp -d)
node "$tools/check.mjs" "$release" --phases "$work/phases.json"
python "$tools/reference.py" "$release" "$work/native.json" 870035 870001 870000
python "$tools/reference.py" "$release" "$work/shared.json" 870035 870001 870000 --align "$work/phases.json"
node "$tools/check.mjs" "$release" "$work/checks.json" "$work/shared.json" "$work/native.json"
python "$tools/reference.py" "$release" "$work/all.json" $(seq 870000 870099) --align "$work/phases.json"
python "$tools/report.py" "$release" "$work/trials.csv" "$work/all.json"
```

Different CPU builds may give other trajectories. Check the decision sequence and replay error before interpreting a difference in success rates.
