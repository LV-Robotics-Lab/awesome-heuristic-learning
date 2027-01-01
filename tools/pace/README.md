# G1 on uneven ground

[Run Pace24](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pace17) · [Compare Pace17](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pacePolicy=17&pacePair=1&paceTick=200&paceOp=140#pace17) · [Authors’ article](https://rpm-lab-umn.github.io/perceptive-locomotion/) · [Source](https://github.com/sri299792458/perceptive-humanoid-locomotion/tree/57a7d97c226472e2dc4ef34117583c04e8915de9) · [Asset and license notes](../../docs/lab/pace/NOTICE.md)

Srinivas Kantha Reddy, Avinash Siravuru and Karthik Desingh report that coding agents used simulation feedback to tune their G1 controllers. Pace17 has 44 tunable settings and appears in the article. Pace24 has 39 and powers the authors’ interactive demo. Both controllers take fresh observations every 20 ms. The two versions differ in how they handle descending steps, unexpected rotation and arm clearance.

## Three walks worth inspecting

- [One push, two controllers](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pacePolicy=17&pacePair=1&paceTick=200&paceOp=140#pace17). At 4.000 s on the stairs, the seed-5 push changes the base velocity. Both controllers have already sent their orders for this cycle. Pace17 requests about 101 N of vertical support on the left and 588 N on the right. Pace24 requests 0 N and 354 N. These are desired loads. The display does not measure ground reaction forces.
- [With and without that push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pacePolicy=17&pacePair=calm&paceTick=200&paceOp=140#pace17). Both G1s now use Pace17. The mint figure has the same starting pose and no shove. Press **Play** to see the response. Click the mint label to inspect the other run at the same time. At a missing shove, the matching stop is the torque calculation immediately before the next integration step.
- [A missed landing](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?paceLane=stones&pacePolicy=17&pacePair=1&paceTick=400&paceOp=140#pace17). Skip to the second push on the stepping stones. In the Chrome reference run, Pace17 falls at 8.778 s. Pace24 crosses at 12.018 s. Swap to the mint run to continue beyond the fall.

## What the controller can see

The simulator sends 70 numbers. They describe the torso velocity, angular rate, gravity direction, requested motion and the positions and speeds of 29 joints. `look` chooses two areas of ground in local coordinates. Each area has 7 × 7 cells spaced 5 cm apart. Orange dots mark a landing check and teal dots mark a sweep ahead. Shared grid cells get a single ray and a single reading. Click a dot to pause at that sample. The readout gives the world height z, the local x and y and the height h that reaches the policy. The same array element appears on line 131. [Inspect a stair sample](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pacePolicy=17&paceCam=feet&paceTick=200&paceOp=131&paceCell=20#pace17) to see why a 0.750 m surface can give a reading of −0.0157 m. The policy receives local coordinates and relative heights. It has no direct view of the full course.

`act` updates a map and chooses the next foot placement. It returns 29 targets, 29 stiffnesses, 29 damping gains and 29 feedforward torques. Open **Motors** to see all 116 values or select a joint to follow through the servo loop. Open **Settings** for the exact parameter declarations. The simulator computes the command for each motor as `kp × (target − position) − kd × velocity + ff` every 2 ms. The first order spans nine physics ticks. Later orders span ten.

**Live trace** maps the JavaScript lane runner to the corresponding statements of [`demo.py`](https://github.com/sri299792458/perceptive-humanoid-locomotion/blob/57a7d97c226472e2dc4ef34117583c04e8915de9/demo.py#L87-L147). The policy runs as compiled C++. The displayed Python is a source reference. The worker records operations as it executes them, including the individual physics ticks, conditional shoves and final lane decision. The left scene shows the body poses at the selected operation. **Step** advances one operation and **By line** plays them in order. **Calls** includes the ordered MuJoCo calls issued by the [controller bridge](https://github.com/sri299792458/perceptive-humanoid-locomotion/blob/57a7d97c226472e2dc4ef34117583c04e8915de9/web/bridge.mjs), with the actual source locations. Each terrain-ray batch appears as one operation with a count.

## What we compared

Both sides run the authors’ automatic lane follower with a target speed of 1 m/s in MuJoCo 3.16.0. The browser uses [the released Pace24 module](https://github.com/sri299792458/perceptive-humanoid-locomotion/blob/57a7d97c226472e2dc4ef34117583c04e8915de9/web/pace24.sha256) or builds Pace17 locally from the public headers. The policies run against their own sensor estimates. A separate physical G1 interacts with the terrain. The gallery drives the same eight lanes as the headless example. The authors’ interactive site uses manual steering and MuJoCo 3.14.0. The article’s Isaac Lab result measures progress over a separate set of short corridors.

Every combination of eight lanes, seeds 5, 0, 17 and 24, and four disturbance settings ran once per controller and engine. The settings are calm, push, noise and both. Seed 0 puts the robot at the nominal start. Pushes add six velocity increments every four seconds. Noise changes sensor values, probe positions and scan heights. For each seed, the browser reproduced the NumPy start, drift, sensor, cell and push sequences byte for byte over the maximum horizon.

| Controller | Native crossings | Chrome crossings | Same final decision | Same stop time |
| --- | ---: | ---: | ---: | ---: |
| Pace24 | 127/128 | 126/128 | 127/128 | 87/128 |
| Pace17 | 125/128 | 123/128 | 126/128 | 81/128 |

A run ends at the first fall, lane departure, line crossing or timeout. No post-crossing balance check is made. All results concern simulation.

**Identical policy inputs.** Each WebAssembly controller reads the native run’s observations and terrain patches in order from a fresh reset. Across 184,455 updates, the largest absolute difference in a scan centre was 6.17 × 10⁻¹⁴ m or less. The 21,396,780 motor-order values differed by at most 6.57 × 10⁻⁹. The largest differences in target angle, stiffness, damping and feedforward were 4.20 × 10⁻¹², 6.43 × 10⁻¹², 3.91 × 10⁻¹³ and 6.57 × 10⁻⁹, respectively, rounded up.

One diagnostic value deserves care. Pace17 conditionally writes [`dbg[56]`](https://github.com/sri299792458/perceptive-humanoid-locomotion/blob/57a7d97c226472e2dc4ef34117583c04e8915de9/pace17/drive.h#L267-L294) during the pelvis correction. It can retain an earlier value when the calculation returns early. That entry differed by over 10⁻⁶ on 1,713 same-input updates, with a peak gap of 77.01. In all 1,713 cases the larger absolute value matched its previous value exactly, 822 times on the native side and 891 times in Chrome. The other engine reported a magnitude below 2.14 × 10⁻¹⁴. In run 019 at update 179, the native value changed from −2.103 to approximately zero while the browser retained −2.103. This diagnostic does not enter the motor command or the displayed support forces.

**Independent physics.** After another reset, Chrome simulates both the controller and the course from the seed. It performs 1,842,664 physics steps, casts 15,781,337 terrain rays and makes 32,170,087 MuJoCo calls inside the controller bridge. The terminal decisions agree in 253/256 runs. At the 183,987 shared update times, the pelvis positions differ by over 1 cm at least once in 105/256 runs and by over 10 cm in 38/256. Matching outcomes allow different trajectories.

All three changed decisions occurred on the obstacle lane. The timestamps link to the first sampled separation above each threshold. Each link opens the browser run. The second figure, if enabled through **Overlay**, always comes from a separate browser simulation.

| Run | Controller and condition | First >1 cm | First >10 cm | Native | Chrome |
| --- | --- | ---: | ---: | --- | --- |
| 173 | Pace17, seed 17, noise | [14.678 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pacePolicy=17&paceLane=obstacles&paceSeed=17&paceMode=noise&paceTick=734&paceOp=129#pace17) | [15.398 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pacePolicy=17&paceLane=obstacles&paceSeed=17&paceMode=noise&paceTick=770&paceOp=129#pace17) | Crossed at 17.778 s | Fell at 15.518 s |
| 220 | Pace24, seed 24, push | [11.358 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?paceLane=obstacles&paceSeed=24&paceTick=568&paceOp=129#pace17) | [12.858 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?paceLane=obstacles&paceSeed=24&paceTick=643&paceOp=129#pace17) | Crossed at 19.058 s | Timed out at 22.598 s |
| 253 | Pace17, seed 24, both | [12.778 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pacePolicy=17&paceLane=obstacles&paceSeed=24&paceMode=stress&paceTick=639&paceOp=129#pace17) | [13.478 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?pacePolicy=17&paceLane=obstacles&paceSeed=24&paceMode=stress&paceTick=674&paceOp=129#pace17) | Crossed at 19.138 s | Left lane at 18.318 s |

[Per-run results](trials.csv) · [Aggregates and SHA-256 fingerprints](summary.json) · [Source and asset pins](../../docs/lab/pace/pins.json)

## Repeat the comparison

The reference used ARM64 macOS, Apple Clang 21.0.0, Python 3.12.15, NumPy 2.5.4, MuJoCo 3.16.0, Node 26.15.0, Playwright Core 1.56.1 and Chrome 159.0.8154.113. Use an empty temporary directory and allow about 1.5 GiB for numerical probes and build files in addition to the dependencies. From the gallery repository root, run the following in a POSIX shell with a C++17 compiler. Set `CHROME` to a local Chrome executable. The first build needs access to the hosts in the [asset notes](../../docs/lab/pace/NOTICE.md).

```sh
work=$(mktemp -d)
python3.12 -m venv "$work/venv"
. "$work/venv/bin/activate"
python -m pip install numpy==2.5.4 mujoco==3.16.0
npm install --prefix "$work" playwright-core@1.56.1
export NODE_PATH="$work/node_modules"
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python tools/pace/fetch.py "$work/src"
python tools/pace/build.py "$work/src"
nice -n 12 python tools/pace/native.py "$work/src" "$work/probes"
python tools/pace/streams.py "$work/src" "$work/probes"
nice -n 12 node tools/pace/browser.cjs "$work/src" "$work/probes"
python tools/pace/report.py "$work/probes" "$work/results"
```

`fetch.py` verifies the original files. `build.py` generates the settings interface, builds both native controllers and runs the six upstream tests. `native.py` records the state and first servo command at each update while the original runner performs the walk. `browser.cjs` serves the checked files on loopback and uses the gallery’s browser physics module. It verifies the original input sequences, checks the same-input outputs, and then runs independent simulations. It also checks the 9/10-tick schedule and the sequence of repeated servo and integration operations. Set `PACE_COMPARE=1` to repeat the browser run and check the previous per-run metrics. Results can depend on the platform and floating-point math.

To test the interactive page too, serve `docs/` on loopback from a second shell with `python -m http.server 8000 --bind 127.0.0.1 --directory docs`. In the original shell run `nice -n 12 node tools/pace/ui.cjs http://127.0.0.1:8000/ "$work/src"`. Omit the final argument to exercise live asset requests. The test checks both languages, 23 viewport widths, both kinds of overlay, clickable terrain samples, motor selection, source links, cache use and three walks.

Each `sha256` in the CSV covers that run’s uncompressed native matrix, stored as little-endian float64 rows. Each row contains `qpos[36]`, `qvel[35]`, `ctrl[29]`, `obs[70]`, `centres[4]`, two patches of `x[49], y[49], h[49]`, `order[116]` and `debug[64]`. `same_*` compares policy outputs given the same input. `closed_*` compares independently generated states, readings and commands over the common prefix. An `over` column counts updates with a maximum absolute difference above 10⁻⁶. The `first` fields and `drift_cm`, `drift_dm` and `drift_peakAt` are zero-based control update indices. Empty cells mean the threshold was never reached. `drift_peak` measures the largest 3D pelvis separation in metres. `log56_native` and `log56_browser` count discrepant updates where that engine held the larger absolute diagnostic and exactly retained its previous value.
