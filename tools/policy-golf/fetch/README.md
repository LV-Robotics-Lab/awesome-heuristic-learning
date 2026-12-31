# Fetch and Shadow Hand

[Pick up a cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#golf-robot) · [Push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=push&seed=300237#golf-robot) · [Slide](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=slide&seed=300029#golf-robot) · [Turn a cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=hand&seed=300016#golf-robot) · [All 26 tasks](../)

Take one [start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=reach&seed=300049#golf-robot) and change **26 B** to **30 B**. The first program subtracts the current gripper position from the target. The second multiplies that displacement by nine before the environment clips the action. The extra fourth coordinate has no effect on the locked fingers. Across 500 resets both reach the goal by the deadline, yet the median first arrival changes from 33 decisions to four. A final success flag alone misses that difference.

**What the hand sees.** It gets the cube pose and the target pose as numbers, together with hand positions and velocities. It compares two quaternion components from each pose to choose the direction of rotation. Open **Gait bytes** while it turns. Each 60-byte string holds three rows of 20 values. The highlighted column supplies one actuator's bias, cosine and sine terms. After the turn the program can switch to a wrist correction. Try [start 300072](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=hand&seed=300072#golf-robot). The first alignment comes on step 58 and the cube spends six decisions in range, but the final orientation misses. Six of the 500 starts had a transient hit and a final miss.

## Paired tests

Each row uses the same 500 public starts, seeds 300000–300499. The criterion is the last Gymnasium-Robotics success flag. The gripper or object must be within 5 cm after 50 actions on Fetch. Shadow Hand has 100 actions to bring the orientation error below 0.1 rad. The browser applies the same signed quaternion convention as the environment.

| [Original program][source] | Bytes | Native passes | Chrome passes | Final verdicts in common | First hits in common |
|---|---:|---:|---:|---:|---:|
| FetchReach | 26 | 500 | 500 | 500 | 500 |
| FetchPush | 101 | 500 | 500 | 500 | 500 |
| FetchPickAndPlace | 66 | 500 | 500 | 500 | 500 |
| FetchSlide | 319 | 480 | 475 | 477 | 402 |
| HandManipulateBlockRotateZ | 340 | 449 | 449 | 500 | 500 |
| [Faster reach][fast] | 30 | 500 | 500 | 500 | 500 |

The first five give **2,477 matching final outcomes out of 2,500**. The last row is a separate size comparison. [Per-seed results](results.csv) use 1-based decision numbers and −1 for no hit. The upstream [benchmark][score] reports 479 slides. Our local 480 and Chrome's 475 include 14 native-only and nine Chrome-only passes. On [300144](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=slide&seed=300144#golf-robot) both reach on the same step, then disagree on the final step. The browser re-evaluates the Python rule from its own observation after every decision. Contact trajectories can diverge even between builds of the same engine. Matching a verdict alone gives no bound on the position error.

## What runs in the browser

[pack.py](pack.py) exports the initial goal and simulator state, including velocity and solver warm start. It also records the hashes and byte ranges of the original [asset files][gym] in the 1.4.3 wheel. The worker verifies them at load time and compiles the XML with [MuJoCo 3.3.0](../../mj330/). All subsequent observations, actions, contacts and scores are computed in the tab. The visual model uses a separate render state.

[trace.py](../../../docs/lab/fetch/golf/trace.py) inserts suspension points at evaluated expressions in the pinned Python source. A skipped branch produces no event. The returned vector is cast to float32 and clipped, the action is applied, and [world.js](../../../docs/lab/fetch/golf/world.js) advances 20 steps of 2 ms before observing again. The unmodified return and the traced return agreed on **175,000 identical inputs** across all six programs. [The worker test](probe.mjs) checks the actual call paths and counts while stepping the browser on its own observations.

Shadow Hand uses Pyodide 0.26.4 with NumPy 1.26.4 because it indexes a Python tuple with a NumPy boolean. For the other tasks the default browser runs used NumPy 2.4.6. Repeating those arms with 1.26.4 gave the same final verdicts, first hits and hit counts. Append `&golfPy=312` to a query before the hash to use the older runtime on Fetch.

## Repeat locally

Use the pinned [checkout and environment](../#repeat-the-check), Chrome, Node with Playwright and the [official wheel][whl]. Run these commands in this directory. `pack.py` checks the exported inputs by default. Add `--write` only to regenerate them.

```sh
python -m pip download --no-deps gymnasium-robotics==1.4.3 -d /tmp
wheel=/tmp/gymnasium_robotics-1.4.3-py3-none-any.whl
nice -n 12 python -IB native.py /tmp/policy-golf /tmp/robot-ref --resume
nice -n 12 python -IB native.py /tmp/policy-golf /tmp/robot-ref --resume --tasks reach --reach-bytes 30
python -IB pack.py /tmp/policy-golf "$wheel" /tmp/robot-ref
nice -n 12 python -IB trace_check.py /tmp/robot-ref
python -IB ../../fetch/serve.py "$wheel" --port 4393
```

Keep the server running. Use a second terminal with the same environment and working directory.

```sh
OUT=/tmp/robot-web nice -n 12 node browser.cjs reach reach30 pick push slide
OUT=/tmp/robot-web LEGACY=1 nice -n 12 node browser.cjs
python -IB report.py /tmp/robot-ref /tmp/robot-web /tmp/paired.csv
python -IB report.py /tmp/robot-ref /tmp/robot-web /tmp/older.csv --legacy
diff -u results.csv /tmp/paired.csv
diff -u /tmp/paired.csv /tmp/older.csv
```

Use [the loopback route](http://127.0.0.1:4393/docs/?fetchAssets=local&task=hand#golf-robot) to serve the verified wheel locally. The live gallery loads its assets from the original package hosts. Check the [upstream terms](https://robotics.farama.org/) before redistributing robot meshes.

## 中文

[机械臂](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#golf-robot)和[灵巧手](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=hand&seed=300016#golf-robot)在每次动作后都读取新观测。页面只保存初始条件和目标。点击「逐行」能看到本次实际执行的分支、动作裁剪、20 次物理仿真和新误差。转块时打开「动作字节」，每一列对应一个执行器，三行分别给出常数项、余弦项和正弦项。

同一个目标，伸手程序把位移乘以 9，首次到达的中位用时就从 1.32 秒降到 0.16 秒。两版在第 50 步都是 500/500。反过来，转块有 6 局曾经转到目标角度，最后又偏了。[第 300072 局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=hand&seed=300072#golf-robot)适合检查末步判定。五项主程序的 2,500 局里，浏览器和本机有 23 局结论不同，都出现在滑盘任务。上表的加速伸手版单列，未重复计入。

[source]: https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks
[fast]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/frontier/fetch-reach_30.py
[score]: https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/verified.json
[gym]: https://github.com/Farama-Foundation/Gymnasium-Robotics/tree/054fb72466c4cbcd3478be7d169c4bfb021f5342/gymnasium_robotics/envs/assets
[whl]: https://pypi.org/project/gymnasium-robotics/1.4.3/#files
