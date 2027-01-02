# G1 Track C whole-body tracking

[Open the browser experiment](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ding-g1) · [Python policy](https://github.com/Darkness-hy/hl-g1-wbc/blob/5327b0c0a971a0cc40e0279ab3590469a31da609/hl_g1_wbc/tracks/track_c_real_inspire/policy_mimic_s0_real_v2.py) · [Simulation and evaluation](https://github.com/Darkness-hy/hl-g1-wbc/tree/5327b0c0a971a0cc40e0279ab3590469a31da609/hl_g1_wbc/tracks/track_c_real_inspire/benchmark) · [Numerical comparison](verified.json)

The left G1 shows the reference motion at 50 Hz. The right G1 runs the author's 586-line Python policy at 250 Hz. Each call reads the reference, encoder and IMU signals and sends 29 target positions, velocities, proportional gains, derivative gains and feedforward torques. The motor loop computes torque every millisecond in MuJoCo 4.2. Each Inspire hand is a rigid 0.705 kg attachment. This experiment covers simulated tracking only. It has no connection to hardware and uses no trained policy or RL checkpoint.

Select **Mid-wave** or **Kick** to stop at a new command. **Motors** opens its five vectors before the environment clamps them. The colored circles mark the right shoulder for the wave and the right knee for C2. The percentages show the controller's requested share of vertical load on each foot. The encoder and motor measurements can lag the setpoint. **By line** and **Step** let you follow that delay and each of the four physics updates. **Calls** reports instrumented paths between selected statements. The initialization path list aggregates calls during planning.

## Two reference motions

* **Wave** starts with the author's MIT-licensed synthetic motion for offline tests. It has 150 frames and lasts three seconds.
* **C2** uses the original 958-frame reference for the two consecutive movements in Track C. See the [author's motion terms](https://github.com/Darkness-hy/hl-g1-wbc/blob/5327b0c0a971a0cc40e0279ab3590469a31da609/THIRD_PARTY_NOTICES.md#2-motion-clip-provenance) for the research and non-commercial reference evaluation restriction. For eligible use, select **C2 · local file** and choose either the [v0.1.0 models and clips archive](https://github.com/Darkness-hy/hl-g1-wbc/releases/download/v0.1.0/hl-g1-wbc-v0.1.0-models-and-clips.tar.gz) or its `assets/clips/combo_c2_shanshenbu_langzi.npz`. The browser checks the SHA-256 digest before opening the file and keeps it in memory. C2 trajectories and per-frame outputs stay outside this repository.

## Observed tracking error

Mean per-joint position error (MPJPE) averages 29 link position errors relative to the pelvis after yaw alignment, then averages over the completed control ticks. It does not measure the robot's absolute path. Lower values indicate closer tracking. The noise settings and impulses come from the upstream evaluation grid.

| Motion | Condition | Duration | Mean MPJPE | Termination |
| --- | --- | ---: | ---: | --- |
| Wave | Nominal | 3.00 s | 0.640 mm | End |
| Wave | 10 ms latency | 3.00 s | 0.718 mm | End |
| Wave | Friction 0.6 | 3.00 s | 0.643 mm | End |
| Wave | Sensor noise | 3.00 s | 3.386 mm | End |
| C2 | Nominal | 19.16 s | 14.467 mm | End |
| C2 | 10 ms latency | 19.16 s | 14.778 mm | End |
| C2 | Friction 0.6 | 19.16 s | 14.587 mm | End |
| C2 | Two pushes and sensor noise | 14.70 s | 16.915 mm | Tilt limit |

The last test applies 25 N for 150 ms at 5.5 and 13.5 s. Both runtimes stop early with `tilt_err`. Its mean covers only the executed portion. These eight single runs are a subset of the available simulation tests. They provide no estimate of hardware success rates.

## How to reproduce

Run the commands below from the gallery root with Python, MuJoCo 4.2.0, NumPy and SciPy. The browser checks require Node.js, Playwright and Chrome. Use a private working directory outside this repository. For the original MuJoCo model, save the author's archive linked above and set `ARCHIVE` to its absolute path.

```sh
work=$(mktemp -d)
repo="$work/source"
git clone --filter=blob:none --no-checkout https://github.com/Darkness-hy/hl-g1-wbc.git "$repo"
git -C "$repo" sparse-checkout set --no-cone '/hl_g1_wbc/' '/assets/clips/demo_synth_stand_step.npz' '/LICENSE' '/THIRD_PARTY_NOTICES.md'
git -C "$repo" checkout --detach 5327b0c0a971a0cc40e0279ab3590469a31da609
tar -xzf "$ARCHIVE" -C "$repo" assets/models/unitree_g1
python3 -B tools/ding-g1/pack.py "$repo"
python3 -B tools/ding-g1/native.py "$repo" "$work/runs"
```

Serve the gallery with `python3 -m http.server 8000 --directory docs` in another terminal. Then run the browser comparisons.

```sh
node tools/ding-g1/verify.cjs "$work/runs" http://127.0.0.1:8000/
node tools/ding-g1/ui.cjs "$work/runs" http://127.0.0.1:8000/
```

For the full C2 comparison under the motion terms, use the same private directory.

```sh
tar -xzf "$ARCHIVE" -C "$repo" assets/clips/combo_c2_shanshenbu_langzi.npz
python3 -B tools/ding-g1/native.py "$repo" "$work/runs" --c2
node tools/ding-g1/verify.cjs "$work/runs" http://127.0.0.1:8000/ "$ARCHIVE"
node tools/ding-g1/ui.cjs "$work/runs" http://127.0.0.1:8000/ "$ARCHIVE"
```

The native check runs the original Python controller and uninstrumented simulator. The browser runs the same source in Pyodide with a bridge to MuJoCo WebAssembly. The bridge supplies the prebuilt nominal model, maps the required MuJoCo operations to the WebAssembly runtime and keeps separate simulation and drawing states. Trace probes suspend selected statements after they execute. Display speed is independent of the simulated clock.

The comparison checks all 134 planning values per motion frame, all 145 command fields, 36 generalized positions, 29 measured torques and three tracking metrics every control tick. It also checks timing, four integration calls per tick, delayed command arrivals and termination. Across 21,045 paired ticks and 84,180 physics steps, the largest absolute difference in the checked per-tick fields was below 6 × 10⁻¹⁰. Runtime versions and errors by field are in [verified.json](verified.json). The UI checks cover both languages, phone and desktop widths, raw source, call paths, forward and backward stepping, the 29-row motor readout, clip rejection and episode completion.

## Packaging and attribution

[pack.py](pack.py) runs the upstream SLOC validator. It removes noncolliding zero-density mesh visuals, then compares model dynamics and collision parameters to the original. It reuses 22 byte-identical Unitree meshes from the existing walking experiment and packages three additional meshes. The display reuses the gallery's G1 shell with rigid Inspire hand geometry from this model. The rendering surfaces have no effect on physics.

* [Darkness-hy, MIT](../../docs/lab/ding-g1/LICENSE.txt) covers the original Python controller, benchmark code and synthetic reference.
* [Yuxi Liu, MIT](../../docs/lab/ding-g1/SUPERMIMIC-LICENSE.txt) covers the gravity helper extracted from the upstream SuperMimic compatibility module.
* [Unitree Robotics, BSD-3-Clause](../../docs/lab/ding-g1/UNITREE-LICENSE.txt) covers the G1 model and meshes. See the [upstream notices](https://github.com/Darkness-hy/hl-g1-wbc/blob/5327b0c0a971a0cc40e0279ab3590469a31da609/THIRD_PARTY_NOTICES.md).
