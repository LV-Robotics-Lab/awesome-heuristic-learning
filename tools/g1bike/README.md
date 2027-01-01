# A G1 on a bicycle

[Ride the course][play] · [420 paired trials](compare.csv) · [Shared observations](commands.csv) · [Summary](summary.json) · [Sam Padilla’s experiment][paper] · [Source and licenses][notice]

At the first gate, select **Joints**. Astra's pedal program supplies 27 target angles on that tick. The environment keeps the other two. **Step line** shows which joint is being written. The robot stays at the input pose until the physics step. A [side push five seconds in][post] makes another rider graze a post. Run to the end to see why the ride still counts as a finish.

## What the controller sees

The robot starts at 3 m/s. A call to `control(state)` receives speed, lean, steering, joint positions and rates, the previous targets, torso motion and the direction and range to the next waypoint. The published programs know the course. They receive no camera image or announcement of the next push. The free mounts include touch information. The pedal bike also exposes crank angle and cadence.

On one electric bicycle the pelvis is bolted down. On the other, the rider sits freely and can lose its grip or come off the saddle. The electric drive coasts when the free rider lets go of the right grip. On the pedal bike, a one-way chain transmits leg power to the rear wheel. The throttle field is present in the interface for all three bikes.

The [released finish rule][finish] requires crossing the three gates in order and passing between the finish posts. A post contact sets a separate flag. The ride can end by falling, leaving the saddle, or reaching 40 s. Neither touching a post alone nor merely reaching the end of the road decides the result.

## What matched

The [published table][trials] contains 672 rides. We ran the 420 Python rides with solid gates, covering five programs on each of three bicycles and all 28 disturbances or baseline conditions. The 252 PPO rows serve as published comparisons. We ran the frozen rider programs, without repeating their development or measuring real-time inference deadlines.

| Mount | Native finishes | Chrome finishes | Same finish flag | Same stop tick |
| --- | ---: | ---: | ---: | ---: |
| Bolted e-bike | 126/140 | 126/140 | 140/140 | 140/140 |
| Free e-bike | 94/140 | 94/140 | 140/140 | 140/140 |
| Free pedal bike | 108/140 | 109/140 | 135/140 | 98/140 |
| Total | 328/420 | 329/420 | 415/420 | 378/420 |

Native MuJoCo matched all 420 released result strings, including stop time. Chrome matched 414 three-way outcomes (finish, fall, timeout), 376 sets of gate-crossing ticks and 417 post-contact flags. Every pair differed in at least one bit of the full position history. On the two e-bikes the stop ticks still agreed in all 280 runs. Other browsers and CPUs can give different results.

The study’s headline comparison uses just the nine Opus programs and the 14 in-range tests per program. They finished 122/126 versus PPO’s 95/126. Across the other 14 conditions per program, the corresponding figures were 67/126 and 55/126. The larger table above includes Astra and Fable as well.

### Inspect the six changed outcomes

The links run each condition locally. Jump to the first push, a release or the end, then scrub through the states already computed. A test with no matching event stops at the end.

| Program | Condition | Native | Chrome |
| --- | --- | --- | --- |
| Opus 1 | [200 N left at 5 s][one] | Fell at 6.10 s | Finished in 14.25 s |
| Opus 2 | [300 N right at 5 s][two] | Fell at 7.80 s | Finished in 14.75 s |
| Opus 2 | [Tire friction 0.5][grip] | Fell at 9.25 s | Finished in 14.50 s |
| Opus 3 | [200 N left at 5 s][three] | Finished in 16.85 s | Fell at 6.00 s |
| Fable | [16 kg pack][pack] | Finished in 14.85 s | Fell at 6.00 s |
| Astra | [300 N left at 5 s][astra] | Fell at 5.80 s | Timed out at 40.00 s |

For Astra the binary finish flag stayed false. The other five changed sides. All six are pedal rides.

### Check the controller separately

To test the same inputs in both interpreters we saved each native observation, started a fresh instance of the corresponding original rider in Chrome, and sent the observations in order. The native commands stayed outside the interpreter. We compared the returned joint dictionary, its keys and the optional throttle. These comparisons happen only in the test harness. The gallery never loads the recorded inputs, scores or action sequences.

We compared all 420 trials on shared inputs. Across 109,502 calls and 1,666,531 numeric outputs, 1,051,750 matched exactly. The largest absolute difference was 6.94 × 10⁻¹⁰. The test bounds the observed controller differences on these inputs. It cannot identify the first contact or arithmetic difference responsible for a change in a closed-loop ride.

## Code, physics and trace

- [build.py](build.py) builds each initial state and MJB using the pinned experiment and Menagerie model. All three models share mesh data. The two free bikes download a small binary difference. The worker checks the SHA-256 of the reconstructed model, the Wasm engine and the released files.
- [bridge.py](../../docs/lab/g1bike/bridge.py) exposes a MuJoCo data view to the original Python observer, rider, command application and outcome code. [world.js](../../docs/lab/g1bike/world.js) implements the 1 ms loop over MuJoCo 3.16.0 Wasm, including chain torque, drag, lateral pushes, solid post contacts and grip and pedal constraints. Each controller tick advances 50 steps. The viewer draws the actual simulated body poses, plus a local track surface, lighting and a route inset.
- [trace.py](../../docs/lab/g1bike/trace.py) records Python line events in `control` and `_control`. It samples available local assignments at the next event. **Calls** groups starts of Python functions in the rider and environment by caller, source line and callee. It also shows the observed number of physics steps. Compiled library internals are outside this trace. A full-speed frame shows a completed tick. When stepping inside that tick the pose stays at its input until physics advances.
- [chrome.mjs](chrome.mjs) exercises the same engine with tracing enabled. It checks the real call sites, valid source lines, joint count, substep count and clock. [compare.py](compare.py) joins the three sets of results by controller and condition. The digests cover little-endian float64 `qpos` after each control step. Neither the model nor the controller receives the comparison file.

## Reproduce

Run in this repository with Python 3.12, MuJoCo 3.16.0, NumPy 2.5.4, SciPy 1.18.1, Node, Playwright and Chrome. The machines used here ran Chrome 159.0.8154.113. Set `D` to an empty scratch directory. For the same Python ordering, keep BLAS single-threaded. The first page load fetches the shared Python runtime and the 35.5 MiB course model.

```sh
D=$(mktemp -d)
git clone https://github.com/By-Crux/thinking-faster "$D/source"
git -C "$D/source" checkout 3bc51c4efff2cfc3bd25a9d521d69f2e19c63fdc
G="$D/source/code/third_party/mujoco_menagerie"
git clone --filter=blob:none --sparse https://github.com/google-deepmind/mujoco_menagerie "$G"
git -C "$G" sparse-checkout set unitree_g1
git -C "$G" checkout cda5236f98383f6fbaa4820c6b18dba892cd087f
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
B=tools/g1bike
python "$B/build.py" "$D/source" --output "$D/models"
python "$B/native.py" "$D/source" "$D/native.jsonl" --capture "$D/captures"
```

In another terminal start `node tools/preview.mjs 4295` at the repository root. With the server running, continue in the first terminal. The browser test resumes an existing result file. Use a new directory for an independent run.

```sh
base=http://127.0.0.1:4295/
node "$B/chrome.mjs" "$base" "$D/browser.jsonl"
node "$B/replay.mjs" "$base" "$D/captures" "$D/commands.json"
python "$B/compare.py" "$D/source" "$D/native.jsonl" "$D/browser.jsonl" "$D/commands.json" --out "$D/paired"
```

## 中文

在「G1 → 骑行」中选脚踏车、自由坐姿电动车或固定坐姿电动车。脚踏车靠腿驱动，自由坐姿电动车松开右手后会滑行。点「关节」查看实测角、程序目标与限位后的指令。点「逐行」时，控制器读的是左侧显示的输入姿态。执行到物理步进后再显示新姿态。碰杆单独记，只有按顺序穿过三道门和终点才算完赛。

原生 Python 复现了 420 局的结局及时间。Chrome 是否完赛与原生一致的有 415 局。把失败分成摔倒和超时后，有 414 局一致。上表列出全部 6 局差异，点击即可重跑。把原生 420 局的观测按原顺序喂给浏览器中的控制器，共比对 1,666,531 个输出，最大绝对差为 6.94 × 10⁻¹⁰。这项核对单独检验控制器，不能用它推断闭环中的接触和轨迹会完全对齐。

[play]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/#g1bike
[post]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?bike=bolted&rider=1&ride=shove-left-150N-at-5s&bikeAt=post#g1bike
[one]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rider=1&ride=shove-left-200N-at-5s&bikeAt=end#g1bike
[two]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rider=2&ride=shove-right-300N-at-5s&bikeAt=end#g1bike
[grip]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rider=2&ride=grip-0.5&bikeAt=end#g1bike
[three]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rider=3&ride=shove-left-200N-at-5s&bikeAt=end#g1bike
[pack]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rider=fable&ride=backpack-16kg&bikeAt=end#g1bike
[astra]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?rider=astra&ride=shove-left-300N-at-5s&bikeAt=end#g1bike
[paper]: https://by-crux.github.io/thinking-faster/
[notice]: ../../docs/lab/g1bike/NOTICE.md
[finish]: https://github.com/By-Crux/thinking-faster/blob/3bc51c4efff2cfc3bd25a9d521d69f2e19c63fdc/code/src/thinking_faster/env.py#L314-L337
[trials]: https://github.com/By-Crux/thinking-faster/blob/3bc51c4efff2cfc3bd25a9d521d69f2e19c63fdc/data/results.csv
