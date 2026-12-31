# NERO · a 24-byte contact score

[Moving desk](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=film#nerone) · [Inspect the 13th attempt](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=film&cue=13#nerone) · [Scissors](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=handle-8#nerone) · [Same scissors, counts only](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=handle-8&rule=2#nerone) · [First collision](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=impact&cue=contact#nerone) · [Why the arm retreated](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=impact&cue=replan#nerone) · [Earlier simulation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=impact#nero)

In [YusenTheBot's experiment](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/ONE.md), two scoring rules both put a pair of scissors in a bin. One grips a handle. The other presses on the blade. Select **See score** to stop at the first wrist scan, then switch the rule to run the same physical setup again. Tap the point cloud to enlarge the two counting windows. The orange grip marker in the 3D view follows the current proposal.

The [Python controller](../../docs/lab/nerone/one.py.txt) is **8,717 bytes**. Its [standalone candidate search](../../docs/lab/nerone/one_kernel.py.txt) is 992 bytes. Both sizes include the same 24-byte scoring line, counted without its newline. The simulator, numerical packages, arm model and renderer are separate. The author's [real NERO system](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/docs/hardware.md) uses a different RGB-D pipeline with [377 KB of grasp rules](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/docs/heuristic-learning.md). All measurements here are from simulation.

## Why the grip moves

```python
s=lambda n,r:min(r*r/~n)
```

Each side of a proposed grasp has a point count `n` and a distance `r` in millimetres. For signed integer NumPy arrays, `~n` equals `−(n+1)`. The controller maximizes the negative of the larger side cost, so a smaller **max(r²/(n+1))** wins.

The wrist camera produces a noisy 960 × 540 depth image. The program projects pixels into 3D, excludes the table and bin, and groups the remaining points. For each group it rotates the axes through 45 orientations, takes 17 offsets and splits strips at gaps over 12 mm. Each 6 × 20 mm window counts points above 68% of the 98th-percentile height. The reference center weights each point by height cubed. The planner checks at most 48 ranked proposals for reach, intrusion by neighboring points and a route to the bin.

**Rule 2** changes only the scoring assignment to `s=lambda n,r:min(n)`, giving an 8,712-byte comparison controller. This implements the author's [count-only loss](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/results/search.csv) within the same compact program. The earlier 14,098-byte simulation uses a different controller.

| First choice in handle-8 | Support A / B | Distance A / B (mm) | Larger side cost | Native blade contact | Chrome blade contact |
|---|---:|---:|---:|---:|---:|
| Rule 13, handle | 89 / 33 | 34.83 / 21.30 | 13.48 | 0 ms | 0 ms |
| Rule 2, blade | 56 / 50 | 49.01 / 49.42 | 47.89 | 2,860 ms | 2,861 ms |

The distances and costs in the table are the author's rounded values. [The measured pairs](verification.json) preserve browser precision. The [independent blade check](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/blade.py) uses actual pad and shank contacts above 0.0001 N in the moving tool leaf's frame. It counts each millisecond once. A zero reading in this model cannot establish hardware safety. The scissors run is separate from the moving desk.

## Inside the browser

The [adapter](../../docs/lab/nerone/bridge.py) inserts pauses in the verified Python source. Each camera sample, ranking pass, proposed grip, reach test, movement and finger check runs in the current episode. **Calls** groups the actual invocations of the score for a cloud. **Original** highlights their expression in the compact program. Joint targets advance MuJoCo 4.2.0 at 1 kHz. Constant holds are displayed in batches of up to 20 ms. The camera rechecks the grip before descent and the controller withdraws when the 55th percentile of the retained depth residuals exceeds 6 mm.

The [point view](../../docs/lab/nerone/projection.js) rotates the actual input cloud into the grip axes. The white ring marks the weighted center. A and B are the two endpoints, independent of which direction the arm approaches. Object names come from an evaluation-only pixel vote. Neither object identities nor the contact readings enter the policy. The shared WebGL wrist renderer stores depth in micrometres before NumPy adds noise. The independent orbit camera does not feed that renderer.

**Run to end** exposes per-object scores. A numbered object recomputes from reset through the matching attempt. A link with `cue=13` stops at the thirteenth registration, so the object can differ if an earlier decision changed. The [scene files](../../docs/lab/nerone/scenes) contain initial MuJoCo models. Each trajectory is computed locally from fresh sensing and contact forces.

## Why the arm retreats

Try the [first collision](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=impact&cue=contact#nerone) and the [decision to retreat](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=impact&cue=replan#nerone). Both links recompute the same [published four-object setup](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/cases.py#L172) from reset, seed 12 with 0.3 mm of wrist depth noise. The orange marks identify the proposed grip. The scheduled disturbance acts on the nut. It has no direct connection to the controller.

| Clock | Physical input or measured response |
|---|---|
| 0.700 s | The first scan targets the 19 g eraser. |
| 1.580 s | A 24 ms pulse applies (2.795, 0.0065, 0.40625) N and 0.38078 mN·m about z to a 39 g nut. |
| 1.836–1.841 s | MuJoCo records six loaded steps between the nut and the eraser. The peak sum of normal forces is 38.916 N. |
| 2.771 s | The eraser has moved 46.890 mm in the plane since launch. The arm cancels the grasp, returns home and scans again. |

[contact.py](contact.py) observes the unmodified native controller in a separate run. The [browser observer](../../docs/lab/nerone/contact.js) measures the same loads directly. Times label the end of each 1 ms integration step. Both platforms agree to the precision shown. The arm sees neither the contact labels nor the eraser position.

The [new controller](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/one.py#L91-L94) projects points within 41 mm of the pinch point into a second wrist image. It keeps the measured depth minus the projected depth when this difference exceeds −6 mm. More than 40 values are required. In Chrome, 1,010 of the 1,190 retained values exceeded 6 mm. The 55th percentile reached **12.053 mm** and triggered the retreat. Native Python reported 12.06 mm. Tap the image to inspect individual pixels or press the arrow keys. The highlighted sample is close to the interpolated percentile. **Full frame** restores the complete camera view.

The [earlier program](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/policy.py#L108-L112) uses a different quantity. It measures 3D nearest-neighbor distances on a subsample of the visible cloud. At 2.785 s its native 55th percentile reached 31.77 mm against a 16 mm limit. Both programs delivered all four objects. Their reported mismatch values have different meanings.

## Results

[Initial conditions and launch forces](parameters.csv) · [218 paired tests](trials.csv) · [8 shared starts](earlier.csv) · [Wrist rechecks](inspections.csv) · [Every registration](attempts.csv) · [Moving desk, attempt by attempt](film.csv) · [Camera and dynamics](sensitivity.json) · [Summary and checks](verification.json) · [Author's 15-object result](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/results/one.json) · [Author's 120 tests](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/results/fresh.csv)

Three objects start on the desk. Twelve scheduled 24 ms force-and-torque pulses launch the remaining parts. Before each pulse, the simulator balances that part’s weight. A waiting part may be visible beyond the edge of the desk. The author used this demonstration when comparing rules. It took 15 closures and zero replans on each platform.

| Moving desk, seed 29 | First placements | Inside at rest | Bilateral samples / carry samples | Physics steps |
|---|---:|---:|---:|---:|
| Published run | 15/15 | 15/15 | 40,968/40,968 | 140,800 |
| Native macOS | 14/15 | 14/15 | 41,118/41,118 | 140,920 |
| Chrome | 15/15 | 15/15 | 41,023/41,023 | 140,880 |

The same object order can produce different contact histories. The first pinch points were 0.0023 mm apart. The first change in selected rank came at the seventh registration, ClipRail, where native Python picked candidate 4 and Chrome picked candidate 5. On attempt 13 both local runs chose the sixth candidate for the anvil. The pinch points differed by 1.288 mm. The native anvil extended 3.246 mm beyond an allowed boundary. Chrome retained 26.314 mm of clearance. Native `sim.verify` re-integrated the recorded commands with zero maximum error in every tracked array. The native run has a different state archive hash from the published run. The native macOS renderer reported that ARB_clip_control was unavailable. GPU depth rasterization, numerical libraries and the physics build can each affect later decisions. This comparison does not isolate a single cause.

| Separate test starts | Published first / in bin | Native first / in bin | Chrome first / in bin |
|---|---:|---:|---:|
| 72 rigid objects | 71 / 71 | 71 / 71 | 71 / 71 |
| 24 tools | 23 / 23 | 23 / 23 | 23 / 23 |
| 24 flexible objects | 23 / 24 | 23 / 24 | 24 / 24 |
| Total, 120 | 117 / 118 | 117 / 118 | 118 / 118 |

The [triangular frame](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=fresh-63#nerone) lost bilateral support in both local runs. The [ribbon](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=fresh-98#nerone) took three closures in the published test, four natively and one in Chrome. For the [scissors at 100](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=fresh-100#nerone) Chrome missed the final containment test by reaching −1.269 mm of clearance. At [104](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=fresh-104#nerone) the native run reached −11.662 mm. Both maintained pad support through release. All 24 tool starts had zero blade-contact steps in both local runs.

The [placement audit](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/audit.py) requires bilateral contact for at least 99% of the carry, contact on the final tick, no gap over 5 ms, lift greater than 75 mm, and deliberate release above the opening. Across 26 samples in the last 0.5 s, the full shape must remain inside a 0.5 mm tolerance with drift under 4 mm. Hinged tools include both leaves. Flexible objects use every simulated vertex. The in-bin column counts geometric containment separately from successful delivery.

[Parameters](parameters.csv) lists the 240 object definitions and 26 scheduled pulses across the 177 starts. The geometry columns reproduce the source `Part` fields. The simulator converts dimensions from millimetres and angles from degrees, accounting for the individual shape and scale. Velocities are in m/s and spin in rad/s. Each launch row includes the prelaunch support in N, pulse force in N and moment in N·m. The program receives neither these rows nor the launch times.

The [registration table](attempts.csv) shows the start, close, release and end of each attempt in milliseconds. A blank registration means that the program never targeted that object. Grip checks apply to a single closure. Clearance, drift, first delivery and final containment apply to the object over the whole episode. Replans occur before closure and remain separate. Use a Chrome registration number in the `cue` parameter to recompute to that decision. A different machine may diverge earlier in the episode.

## Why two solves can diverge

The [diagnostics](sensitivity.json) separate a single sensing decision from the consequences of many physics steps. They have no role in the interactive controller or in scoring.

- **One image at a time.** For each of the 15 registrations [optics.py](optics.py) gives the native program its browser observation history. It replaces just that wrist image with a native render from the same pre-integration pose and noise sequence, then stops at the choice. Nine of 131,344 pixels labeled as objects by the native renderer differed by over 0.3 mm, with a maximum of 25.842 mm. Among the 6,151 pixels submitted for an object vote by the browser, the largest difference was 0.08214 mm. The only change in rank was [ClipRail, attempt 7](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=film&cue=7#nerone), from candidate 5 to candidate 4. Its pinch point moved only 0.00548 mm. The [anvil, attempt 13](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=film&cue=13#nerone) kept rank 6 and moved 0.00272 mm.
- **Two closed loops.** [dynamics.py](dynamics.py) measures object positions during a second unmodified native run. When the two controllers chose the anvil, the scans were already 68 ms apart in their respective episodes. The anvil positions differed by 0.792 mm and the orientations by 0.586°. The 1.288 mm grip difference reflects accumulated differences across the runs. Changing only the wrist image at that step did not reproduce it.
- **Same commands, fresh integration.** An offline experiment sends all 140,880 recorded Chrome actuator targets to a new instance of the author's native simulator. It applies the original launch forces without reading any later wrist feedback. Of the 7,045 positions sampled at 50 Hz, the first with a part over 0.1 mm from the Chrome position was at 42.820 s. The centers of Serpentine were 0.123 mm apart. The largest difference over the whole run was 92.610 mm for Caliper. This measures the sensitivity of the physics to the implementation. It does not score another attempt at the task.

## Development controls and the earlier program

The author evaluated 20 formulas on a common set of 48 development starts, including the group named `unseen`. We ran two of those formulas, each on all 48 starts plus the dynamic desk. Rule 13 also ran on the separate 120 starts. That gives **169 distinct starts and 218 paired native/Chrome tests**. In the development table a clean first placement is 1, a miss is 0 and any detected blade contact is −1.

| Formula | Published clean first | Native | Chrome | Published / native / Chrome starts with blade contact |
|---|---:|---:|---:|---:|
| Rule 13 | 42/48 | 42/48 | 41/48 | 0 / 0 / 0 |
| Rule 2 | 38/48 | 38/48 | 38/48 | 3 / 3 / 3 |

For each rule, all 48 native development cells agree with the individual published outcomes. The author reports that rule 4 reached 45/48 on these starts but only 14/15 in the moving demo. The [pulley](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=aperture-8#nerone) failed in Chrome under rule 13. It lost support before release. On the 15-object desk the published count-only variant scored 15 first placements, compared with 13 here in native Python and 14 in Chrome.

The [previous simulation](../nero/README.md) has eight starts of its own. Its `policy.py` is byte-identical in both revisions. We also put that 14,098-byte program through the new trial harness on the 15-object desk and on `handle-8`. With 24 closures on the dynamic desk, it delivered 3 objects on the first try and 3 after retries natively. In Chrome it delivered 2 on the first try and 4 after retries. Eight objects ended inside the bin in each run. On the scissors it closed four times on each platform and delivered none. These are additional cross-tests of an earlier simulation controller on different scenes. The author also reports 70/72 first placements and 72/72 final placements for a prior distance-normalized controller. The comparison here uses the pinned `sim.policy` program and makes no attribution of that separate rigid-object result.

The [eight earlier layouts](earlier.csv) add **57 objects and 8 more paired starts**, kept separate from the 218 runs on the new layouts. Both Python programs use the same `sim.trials.execute` harness with a limit of min(24, 2 × object count + 2) passes. For `dev` and `test` the loader uses the original seed-42 generator. The other six use seed 12. Each [browser model](../nero/README.md) agrees with a new native compilation on 496 numerical arrays and 31 solver settings, including a separate calibration model. The [input check](inputs.py) also compares names, initial joint values, noise levels, launch times and complete wrenches.

The earlier Chrome column comes from the [earlier gallery test](../nero/verification.json) with its own previous limit of min(18, 2 × object count + 2). The other three columns were computed here. The two trials that compare the earlier controller on new layouts also use the 24-pass ceiling. The eight new native runs of the earlier controller match all eight archived native totals for time, deliveries, first placements, in-bin counts, closures, replans and bilateral contact counts.

| Earlier layouts | First placements | Inside | Closures |
|---|---:|---:|---:|
| 8,717 B, native | 54/57 | 54 | 60 |
| 8,717 B, Chrome | 54/57 | 54 | 57 |
| 14,098 B, native | 57/57 | 57 | 57 |
| 14,098 B, archived Chrome | 56/57 | 56 | 57 |

The two 54s conceal different failures. With the compact program, native Python missed Spoon in [Mixed](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=live#nerone), then Spoon and Clip in [Tight](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=tight#nerone). Chrome missed Punnet in Mixed, Tight and [Desk](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=desk&cue=1#nerone). For all three Chrome misses the target had bilateral support through release but extended beyond the bin by 5.366, 3.426 and 5.435 mm respectively. The result depends on both the tested layouts and the controller.

## Independent checks

Native runs used the [published dependencies](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/requirements.txt), including NumPy 2.6.0 and SciPy 1.18.1. Chrome 159 used the gallery's Pyodide wheels for NumPy 2.4.6 and SciPy 1.18.0. Both physics engines report MuJoCo 4.2.0.

1. [native.py](native.py) invokes the published `sim.trials.execute`, verifies motion on the dynamic desk with `sim.verify`, and runs `sim.blade` on recorded static tool trials.
2. [check.mjs](check.mjs) drives the live browser entry point and `Runner`. It checks source spans, the number of real score calls, the two highlighted point sets, candidate geometry, actuator timing and the final audit. Across the 226 paired runs the browser made 170,182 score calls. It evaluated 331 close-range depth checks, one of which canceled a grasp.
3. [witness.mjs](witness.mjs) makes separate synchronous runs using [a plain depth port](direct.py). The compact source runs without inserted trace stops. The tool records the actual browser camera packets, joint measurements, target commands, and 50 Hz position samples in local scratch files. Its contact check uses MuJoCo's wrench API alongside the player's elliptic-constraint row.
4. [witness.py](witness.py) gives native Python those same browser depth and joint readings and checks the commands it computes. It also reconstructs the observed poses in the native model and calls the original `sim.audit.analyze`. This isolates code and scoring equivalence from the independent closed-loop results above. Across ten runs including the two earlier-controller checks, these tests cover 140 camera packets, 455,413 control steps, 463 phase starts, 54 exact pixel selections and 24,035 poses at 50 Hz. The largest command differences on the same observations were 1.08 × 10⁻¹³ rad on an arm joint and 9.72 × 10⁻¹⁷ m on a finger. The native audit agreed on every verdict and on the reported margins and drifts. The eight runs with trace support also had identical browser events and scores with and without the inserted pauses. The [wrist rechecks](inspections.csv) use the actual residual arrays and quantiles from the compact code.
5. [kernel.py](kernel.py) uses 53 measured browser scans from seven starts to reconstruct 55 clouds containing 128,715 points. All 2,640 candidates returned by the standalone search match the compact controller and the [readable implementation](https://github.com/yusenthebot/GraspByCode/blob/4a94215ba64ddbe16759282a9296203275457b80/sim/one_readable.py#L317) element for element on those native Python inputs. This checks the search in isolation.

## Repeat locally

Use a checkout of [GraspByCode at 4a94215](https://github.com/yusenthebot/GraspByCode/tree/4a94215ba64ddbe16759282a9296203275457b80), Python with its simulation dependencies, Chrome and `playwright-core`. Run the commands from the gallery root. Set `UP` to that checkout. A fresh directory keeps local observations separate from the static site. Use `python -m http.server 4314 --bind 127.0.0.1 --directory docs` in a second terminal.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
RESULTS=$(mktemp -d)
SITE=http://127.0.0.1:4314/
python tools/nerone/pack.py "$UP" --out "$RESULTS/models"
python tools/nerone/native.py "$UP" "$RESULTS/native"
python tools/nerone/inputs.py "$UP" "$RESULTS/native"
python tools/nerone/earlier.py "$UP" "$RESULTS/native"
python tools/nerone/contact.py "$UP" "$RESULTS/native"
node tools/nerone/check.mjs "$SITE" "$RESULTS/chrome"
set -- handle-8 count.handle-8 fresh-63 fresh-98 fresh-100 fresh-104 film legacy.handle-8 legacy.film impact
node tools/nerone/witness.mjs "$SITE" "$RESULTS/observed" "$@"
python tools/nerone/witness.py "$UP" "$RESULTS/observed" "$@"
python tools/nerone/kernel.py "$UP" "$RESULTS/observed" impact handle-8 film fresh-63 fresh-98 fresh-100 fresh-104
python tools/nerone/optics.py "$UP" "$RESULTS/observed"
python tools/nerone/dynamics.py "$UP" "$RESULTS/observed" "$RESULTS/native"
python tools/nerone/compare.py "$UP" "$RESULTS/native" "$RESULTS/chrome" "$RESULTS/observed" --out "$RESULTS"
node tools/nerone/ui.mjs "$SITE" "$RESULTS/screens" handle-8,count.handle-8,impact@contact,impact@replan,fresh-100,fresh-98 en
node tools/nerone/ui.mjs "$SITE" "$RESULTS/screens" film@13,handle-8,count.handle-8,impact@contact,impact@replan zh
```

The packaged models already come with the gallery. [pack.py](pack.py) can rebuild them independently using relative mesh paths and the arm-only model in `docs/lab/nero`. Each model is checked by SHA-256 at load. For a short check, give `native.py` and `check.mjs` the extra arguments `handle-8 count.handle-8`. The full comparison reads all rows. Use `--current` and `--earlier` as the optional third argument to `check.mjs` to divide the 226 browser runs into two sets. The checks skip files already in the chosen output directory. Keep the test-only camera packets and state samples outside the public files.

## 中文导读

在[剪刀场景](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=handle-8#nerone)点击「查看评分」，再点下方点云放大两个框。白圈为按高度三次方加权的中心。规则 13 分别计算每侧距离平方除以支撑点数加一，取较大代价，越小越好。切换规则 2 会从相同初始状态重算，只按点数选择。两种方法均能把剪刀放进箱子，但 Chrome 中规则 2 的刃部受力累计 2,861 毫秒，规则 13 为零。这个诊断不能证明实机安全。

[动态桌面](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=film#nerone)用种子 29。最初有三件物体，随后十二次脉冲投放新物体。桌边可能看到尚待投放的物体，此时外力平衡了重力。全部开局、力与力矩见[参数表](parameters.csv)。作者和 Chrome 首次成功 15 件，本机原生成功 14 件。可[从头算到第 13 次登记](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=film&cue=13#nerone)查看砧块这一抓。该场景参与过公式选择。另有 120 个独立开局，作者与原生首次成功 117 件，Chrome 为 118 件，三组最终均有 118 件入箱。第 100 和 104 号剪刀在两端的判定正好相反，逐局数据见[对照表](trials.csv)。

另在作者的 48 个开发开局中交叉测试两条公式。规则 13 原生首次成功且未检出刃部受力为 42 次，Chrome 为 41 次。规则 2 在两端均为 38 次，各有 3 局检出刃部受力。另在[八个共用开局](earlier.csv)对比两条程序。新版两端均为首次成功 54/57，但失手对象不同。原生在混合和紧凑桌面漏了两次勺子、一次夹子。Chrome 在混合、紧凑和[普通桌面](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=desk&cue=1#nerone)三次都未能把托盘完整放入箱内。旧程序本次原生测试为 57/57，旧版归档的浏览器结果为 56/57。

十组同输入复核覆盖 455,413 个控制步，另用 53 张腕部深度图验证了独立搜索、紧凑程序和可读版本输出的 2,640 个候选。

[定位碰撞](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=impact&cue=contact#nerone)和[定位重规划](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=impact&cue=replan#nerone)都从种子 12 的同一开局重新计算。1.580 秒起，原场景对 39 克螺母施加 24 毫秒的力和力矩。1.836 秒起连续 6 个物理步发生接触，各接触点法向力之和的峰值为 38.916 牛。到 2.771 秒，橡皮已在桌面平移 46.890 毫米。程序只用腕部观测复核抓取。Chrome 中 1,190 个有效投影点的深度差第 55 百分位为 12.053 毫米，越过 6 毫米阈值，手臂随即撤回。点按复核图可逐个查看实测与投影深度。[旧程序](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=impact#nero)检查的是三维最近邻间距，阈值为 16 毫米。两项数值含义不同。

[误差对照](sensitivity.json)把相机与物理分开检查。逐次保持观测历史和随机噪声相同，只替换本次相机渲染，15 次决定中仅[第 7 次](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=film&cue=7#nerone)的候选名次改变。第 13 次夹取点仅变化 0.00272 毫米，而两条完整闭环在此之前已经产生了差别，砧块位置相差 0.792 毫米、姿态相差 0.586°。另用原生引擎离线积分浏览器发出的 140,880 组控制指令，记录到的物体平移差最大为 92.610 毫米。该离线对照只分析数值敏感性，不计入成绩。

24 字节只计算评分赋值这一行。完整仿真控制器是 8,717 字节。真实机械臂使用单独的 RGB-D 管线。此页所有测试均为仿真。

## License

The controller, scene models, test material and adaptations retain [MITNC-1.0](LICENSE), including the Section 2 restrictions. The [third-party model notices](../../docs/lab/nerone/THIRD_PARTY.md) cover the separately licensed arm and gripper.
