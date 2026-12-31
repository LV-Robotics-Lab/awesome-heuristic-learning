# Can the gripper call the job done?

Open [T001 with the original supervisor](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?fixture=T001&rule=B#retry). Watch the gripper miss, then retry. In the clear view B says it has finished at 13.320 s. The last corner of the block has to stay inside the bin long enough for the judge to accept delivery at 13.404 s. Switch to **B-timer** and the same retry ends with a claim at 14.320 s. The one-second delay changes the answer without changing the grasp.

[Try the same start with an intermittent obstruction](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&fixture=T001&rule=B&sight=partial#retry). B asks for help even with the timer. Compare its actual readings to **Delayed**, which can accept one clear observation after a wait.

## What counts as success

[Marc Puig’s timing study](https://github.com/mpuig/gw-robotlab-exp-002/blob/3d72560856f995cd3e156a28f2f759b825978ed8/timed-v1/REPORT.md) tests when a supervisor can safely report a delivery. It follows an [earlier experiment](https://github.com/mpuig/gw-robotlab-exp-002/tree/3d72560856f995cd3e156a28f2f759b825978ed8) in which some supervisors responded before the block had settled. The five frozen rules here run locally. The earlier online model condition is outside this comparison.

The physical judge checks all eight corners every 2 ms. A delivery requires a full second inside the bin. A rule can request up to four sensor reads and one retry. The sensor can report an empty zone, an obstruction or a center perturbed by up to 2 mm per axis. The judge’s private record and the 3D observer view stay outside the rule. The simulation continues to the 24 s limit even when the program has already returned. All 1,000 runs eventually delivered the block.

| Rule | Clear · verified / early / help | Partial · verified / early / help |
| --- | --- | --- |
| B | 42 / 58 / 0 | 42 / 15 / 43 |
| B-timer | 100 / 0 / 0 | 57 / 0 / 43 |
| Immediate | 42 / 58 / 0 | 42 / 58 / 0 |
| Delayed | 100 / 0 / 0 | 100 / 0 / 0 |
| Two-read | 100 / 0 / 0 | 24 / 0 / 76 |

The same 100 starts occur in every column and every row. The first number counts claims made after acceptance. “Early” means the block qualifies later. “Help” means the program declined to certify delivery. The timer removes the early reports in B. It leaves all 43 requests for help in place.

## Run the comparison

Serve the gallery with `node tools/preview.mjs 4294`. Use a checkout of [the pinned source](https://github.com/mpuig/gw-robotlab-exp-002/tree/3d72560856f995cd3e156a28f2f759b825978ed8) as `SRC`. The native check used Python 3.12.11, NumPy 2.6.0 and MuJoCo 4.2.0. The browser check needs Chrome and `playwright-core` accessible to Node. Use fresh result paths for a new run.

```sh
export SRC=/path/to/gw-robotlab-exp-002
export HP_BROWSER=chrome
python tools/retry/native.py "$SRC" native.jsonl
node tools/retry/browser.mjs http://127.0.0.1:4294/ browser.jsonl
python tools/retry/compare.py "$SRC/timed-v1" native.jsonl browser.jsonl trials.csv
node tools/retry/ui.mjs http://127.0.0.1:4294/
```

[The browser bridge](../../docs/lab/retry/bridge.py) loads the Python supervisors from [verified source files](../../docs/lab/retry/manifest.js), inserts suspension points at the requests and passes the resulting actions to the [physics adapter](../../docs/lab/retry/world.js). Every start is simulated. The call view and the scene use the same run. The checks compare the full reports including 5,858 history records, the requested retries, sensor replies, physical events and stop times across the published results, native Python and Chrome. All matched. [Per-run values and report digests](trials.csv) allow a second run to be checked without storing the complete histories here.

## 抓到了，什么时候能说完成？

在同一个开局里，夹爪补抓到的方块最后都进了箱。评测还要求八个角在箱内连续保持一秒。T001 的原版提前 84 毫秒报完工，加计时器就能等到判定通过。切到遮挡视角，读数不足时计时器依然帮不上忙。原版和计时版各有 43 次求助，允许等一秒再采信一次清晰读数的 Delayed 则通过了 100 次。每版使用同样的 100 个开局，两种视野共核对 1,000 次。这些数字衡量仿真中的完工判断，不能外推到真机。
