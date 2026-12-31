# XHand grasps a mug on a table, conveyor and bowl

Choose [Table](#table), [Conveyor or Bowl](#conveyor-and-bowl) or jump to [reproduction commands](#reproduce).

## Table

[Run placement 20000](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#agendex) · [Try placement 20001](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=20001#agendex) · [Published example](https://github.com/ForthgoerGa/AgenDexGrasp/blob/d0ca3214d900e2d0169bf88c6ff218debdd81a1c/experiments/cross_embodiment/README.md) · [Controller](https://github.com/ForthgoerGa/AgenDexGrasp/blob/d0ca3214d900e2d0169bf88c6ff218debdd81a1c/experiments/cross_embodiment/cloud_grasp/policy.py#L733-L777)

Select **Inspect grip**. The browser runs a fresh simulation up to the grip adjustment at tick 222, 1.85 seconds into the trial. Under line 3, compare the blend between a pinch and a wrap. On placement 20000, Chrome reduced the gain from 0.6605 to 0.6286. On 20001 the gain stayed at 0.6605, and the arm corrected its reach by about 6.4 mm at that tick. The controller checks both lateral motion and how far the fingers lag behind their targets.

**Arm** shows the full robot. **Grip** follows the palm and mug. **Cloud** swaps the solid tabletop and mug for their sampled surfaces at the displayed pose. The orange mug is the authors’ simplified mesh resting on its side. Drag to orbit and scroll to zoom.

### What runs

Xin Fei and colleagues describe how a coding agent used simulation feedback to revise policies in [AgenDexGrasp](https://github.com/ForthgoerGa/AgenDexGrasp/tree/d0ca3214d900e2d0169bf88c6ff218debdd81a1c). This demo runs the frozen shared profile on their seen configuration `XHand.xArm7.Table.Vertical`. Index 20000 comes from the authors’ quickstart. We added the next deterministic index, 20001. The index changes the initial pose and the surface samples.

- The native scene builder reads the URDFs once. We export its XML, collision masks, kinematic constants, tabletop points, mug samples in object coordinates and visual meshes. The browser loads no action sequence or rollout states.
- A dedicated worker compiles the XML with MuJoCo 4.0.1 and settles the scene for 960 steps. It calibrates the hand with the original Python functions, computes each observation and runs the unmodified [controller](../../docs/lab/agendex/cloud_grasp/policy.py) in Pyodide with [tri.json](../../docs/lab/agendex/cloud_grasp/tri.json).
- The policy receives a tick number, 8,192 current mug surface points, 32,768 table points and 19 measured joint angles. The simulator uses the body pose to transform points. The observation includes hidden surfaces and excludes exact pose fields, camera images and contact forces. The policy plans at tick 0, examines drift at ticks 199 and 222 and uses joint feedback while closing. The optional preview branch never ran on these two examples.
- [The browser loop](../../docs/lab/agendex/run.js) follows [the upstream rollout](https://github.com/ForthgoerGa/AgenDexGrasp/blob/d0ca3214d900e2d0169bf88c6ff218debdd81a1c/experiments/cross_embodiment/simulation/rollout.py). It makes 481 calls to `Controller.step` and applies 480 commands. Each command spans four 480 Hz physics steps. The final sample at 4 seconds contributes only to evaluation. The [Python bridge](../../docs/lab/agendex/bridge.py) compiles the exact `world_object` function from the supplied source independently of its offline mesh-sampling imports.
- **Step line** advances one outer loop operation. The displayed loop summarizes the browser adapter. Each policy call completes on line 3. Expand that line to inspect Python line visits in execution order, including repeated visits. **Calls** shows monitored entries in the policy and arm modules, including nested inverse and forward kinematics. It omits internal NumPy, SciPy and MuJoCo implementation calls. **Original** includes the upstream controller, helper modules and both JSON files. When `Controller.step` returns, its executed Python lines light up in `policy.py`, with the last line in orange. The marks persist until the next point cloud arrives.

### What matched

The [native development criterion](../../docs/lab/agendex/criterion.py) requires at least 100 mm of lift above the settled height and a normal hand-contact force greater than 0.00001 N for 121 consecutive samples. At 120 Hz that spans one second. Both placements passed in native Python and in Chrome, without solver warnings.

| Placement | Native / Chrome longest streak | First pass tick | Final lift, native / Chrome | Max mug position gap | Max joint target gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| 20000 | 161 / 161 | 440 | 166.61 / 166.75 mm | 9.568 mm | 0.128081 rad |
| 20001 | 166 / 166 | 435 | 178.95 / 178.74 mm | 0.745 mm | 0.018340 rad |

The browser and native runs agreed on every thresholded contact decision and streak count across 962 samples, all 8,520 ordered line visits inside `Controller.step`, and 2,233 monitored function entries including `step` itself. Native and browser trajectories differ. The [comparison](comparison.json) includes the maximum measured angle gap of 0.218912 rad, pose and cloud-centroid differences, independent joint-history digests and runtime versions. The two table placements check this MuJoCo development loop.

## Conveyor and bowl

[Inspect the conveyor](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?graspScene=belt#agendex) · [Inspect the bowl](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?graspScene=bowl&seed=20001#agendex) · [Published instructions](https://github.com/ForthgoerGa/AgenDexGrasp/tree/d0ca3214d900e2d0169bf88c6ff218debdd81a1c/experiments/cross_embodiment/dynamic_grasping) · [Results and differences](motion.json)

Use the scene selector to keep the same mug index while changing its support. The dynamic trials run the original [candidate4 controller](../../docs/lab/agendex/dynamic_grasping/candidate4.py) with its [XHand profile](../../docs/lab/agendex/dynamic_grasping/candidate4.json). The evaluator’s default layout seeds are 202632200 and 202632201. Only the first conveyor placement appears in the authors’ quickstart. The other three combinations use the same evaluation entry point.

- **Conveyor** begins moving immediately. **Inspect speed** stops at control tick 30 when the controller estimates speed from the mug centres at ticks 10–30. The two estimates were 117.108 and 121.000 mm/s in Chrome. Compare them with the 116 and 121 mm/s drive settings. Only the simulator receives those settings. The stripe movement follows the slide joint’s accumulated travel before each position reset.
- **Bowl** begins at release. The controller scans every fourth control interval at 30 Hz. It needs ten ordered scans spanning 300 ms to test translation, rotation and motion between scans. The 10-second readiness limit was never reached in these trials. After readiness, the policy plans at tick 12 and sets closure for tick 199. The bowl branch of `Dynamic._mode` sets both values directly. **Inspect alignment** stops at the rigid point fit at tick 145. In these two Chrome runs the fit passed with very little movement left, about 0.060 and 3.439 µm.
- **Step line** advances the displayed outer loop. Line 2 checks readiness and line 6 computes one joint target vector. Each finishes its Python call before pausing. Select the line to inspect actual values and ordered Python visits. **Original** follows the executed lines in `candidate4.py` and the nested `Controller.step` in `policy.py`. **Calls** records monitored Python entries and generator resumes, along with the adapter’s instrumented operations. It omits library internals. During the wait, **Cloud** holds the most recent reading while the physical mug can move between scans.

The [browser loop](../../docs/lab/agendex/motion.js) follows the original [episode](../../docs/lab/agendex/dynamic_grasping/episode.py) and [scene](../../docs/lab/agendex/dynamic_grasping/scene.py). The browser builds the exported MuJoCo model and generates every observation and command afresh. Inputs include a fixed cloud of 32,768 support points, 8,192 ordered mug points including hidden surfaces and, during control, the tick and 19 measured joint angles. Each of the 480 applied commands spans four 480 Hz substeps. Tick 480 supplies the final measurement and an unused command. The evaluator looks for at least 100 mm of lift above the **release height**, including the descent into the bowl, with hand contact above 0.00001 N for 121 consecutive samples. Conveyor contact does not count.

### Independent simulations

The uninstrumented upstream evaluator and the observed native loop agreed on every reported outcome, wait length and longest streak. All four trials passed independently in Chrome and native Python with zero solver warnings. Pairs below show **native / Chrome**. Waiting uses 120 Hz ticks from release. The first pass tick is relative to each run’s own start of control.

| Scene | Mug | Wait ticks | Longest hold | First pass tick | Final lift (mm) | Peak position gap (mm) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Conveyor | 20000 | 0 / 0 | 165 / 165 | 436 / 436 | 174.64 / 174.52 | 0.778 |
| Conveyor | 20001 | 0 / 0 | 166 / 166 | 435 / 435 | 176.78 / 176.13 | 1.239 |
| Bowl | 20000 | 352 / 476 | 160 / 160 | 441 / 441 | 187.22 / 187.87 | 33.204 |
| Bowl | 20001 | 400 / 384 | 160 / 161 | 441 / 440 | 184.06 / 186.26 | 19.472 |

Contacts and settling differ across runtimes. Comparing by control tick after each wait, the monitored line sequences agreed on 1,924 of 1,924 control calls and the call paths agreed on 1,922. The largest target difference was 0.599 rad. The [per-trial report](motion.json) includes separate position, target, contact and streak comparisons.

### Identical observations

A separate test sent the browser’s observations back through the pinned Python controller on the CPU. It reconstructed all 2,143 mug clouds from measured poses and ordered local samples, then checked their SHA-256 digests and all four support-cloud digests against Chrome. All 219 readiness decisions and all 2,143 monitored line sequences and call paths matched. Across 1,924 control calls, the maximum difference among 36,556 joint targets was 2.446 × 10⁻⁹ rad or less. This comparison isolates policy arithmetic by holding the observations fixed.

These examples use one sample mug, one hand and one arm. The paper’s [72,366 dynamic trials](https://github.com/ForthgoerGa/AgenDexGrasp/blob/d0ca3214d900e2d0169bf88c6ff218debdd81a1c/results/table3_single_embodiment/dynamic_grasping_results.csv), the Isaac Sim benchmark and physical robot tests have separate protocols.

## Reproduce

Use a scratch directory, CPython 3.12, Node.js and Playwright with Chrome. The recorded comparison used Apple silicon, native CPython 3.12.15, Pyodide 314.0.8 with CPython 3.14.2, NumPy 2.4.6 and SciPy 1.18.0 in the browser, and Chrome 159.0.8154.113. The [native dependencies](requirements.txt) include NumPy 2.5.5 and SciPy 1.18.1. Other builds can change floating-point results and contact trajectories.

~~~sh
work=$(mktemp -d)
git clone --filter=blob:none --no-checkout https://github.com/ForthgoerGa/AgenDexGrasp.git "$work/upstream"
git -C "$work/upstream" sparse-checkout set experiments/cross_embodiment assets/robots assets/sample_objects
git -C "$work/upstream" checkout d0ca3214d900e2d0169bf88c6ff218debdd81a1c
python3.12 -m venv "$work/venv"
. "$work/venv/bin/activate"
python -m pip install -r tools/agendex/requirements.txt
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
nice -n 12 python -B tools/agendex/reference.py "$work/upstream" "$work" --export "$work/build"
nice -n 12 python -B tools/agendex/dynamic.py "$work/upstream" "$work" --export "$work/build"
nice -n 12 python -B tools/agendex/vendor.py "$work/build"
nice -n 12 python -B tools/agendex/verify.py --source "$work/upstream" --rebuilt "$work/build"
node tools/preview.mjs 4276 &
server=$!
HP_BROWSER=chrome nice -n 12 node tools/agendex/check.mjs http://127.0.0.1:4276/ "$work"
nice -n 12 python -B tools/agendex/compare.py "$work"
HP_BROWSER=chrome nice -n 12 node tools/agendex/motion.mjs http://127.0.0.1:4276/ "$work"
nice -n 12 python -B tools/agendex/compare_motion.py "$work/upstream" "$work"
HP_BROWSER=chrome nice -n 12 node tools/agendex/motion_ui.mjs http://127.0.0.1:4276/ "$work"
kill "$server"
cat "$work/comparison.json" "$work/motion.json"
~~~

[reference.py](reference.py) records native observations and calls. It also runs the authors’ unmodified `simulate.py --save` separately and checks every measured angle, command, object-cloud centroid, joint name and table point for exact equality with the instrumented native run. [check.mjs](check.mjs) executes the deployed module in a fresh Chrome worker and tests the interactive page in both languages. Set `HP_SCREENSHOTS=1` to capture the views. [compare.py](compare.py) reads the two sets of measurements only after execution.

[dynamic.py](dynamic.py) runs the upstream dynamic evaluator in a separate process, instruments the same scenes on the CPU and exports their initial inputs. [motion.mjs](motion.mjs) checks the real browser worker’s observation and physics order, sensor readings, decision checkpoints, timing, score visibility and reset. [compare_motion.py](compare_motion.py) performs the independent and identical-input comparisons. [motion_ui.mjs](motion_ui.mjs) uses the worker records to check the controls, pause behaviour, live source highlights, view switching, English and Chinese labels and layouts from 320 to 1,440 CSS pixels.

[File digests](files.json) · [Attribution and licenses](../../docs/lab/agendex/ATTRIBUTION.md)
