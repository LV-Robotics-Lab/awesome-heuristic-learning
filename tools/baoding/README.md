# Unitree Dex5-S · two wooden balls

[Controller](https://github.com/abenoharukas/heuristic-dexhand/blob/6e837972484fa42f2a102599fedc9b19871c5134/src/baoding_policy.py#L491) · [Feedback](https://github.com/abenoharukas/heuristic-dexhand/blob/6e837972484fa42f2a102599fedc9b19871c5134/src/baoding_feedback.py#L65) · [Evaluation](https://github.com/abenoharukas/heuristic-dexhand/blob/6e837972484fa42f2a102599fedc9b19871c5134/scripts/eval_baoding_feedback.py) · [Paired results](native.csv)

A 40 mm ball and a 50 mm ball share the palm of a fixed right hand. The [plan](https://github.com/abenoharukas/heuristic-dexhand/blob/6e837972484fa42f2a102599fedc9b19871c5134/assets/baoding/40x50.json) stores 97 poses, each with 22 finger targets. Contact and gravity determine the ball paths. A rehearsal records the position, velocity and finger contacts of each ball and the local sensitivity of the contact points to finger motion.

At 50 Hz the feedback controller compares the current observations with the rehearsal. It projects the error 40 ms forward. When that error exceeds 2.5 mm the hand can abandon the orbit and stabilize the balls where they are. A nearby interception can delay this decision. A missed command leaves the previous motor targets in effect for 20 ms as physics continues at 500 Hz.

## What counts as success

| Condition | Open loop retained | Feedback retained | Open loop two turns | Feedback two turns |
|---|---:|---:|---:|---:|
| Nominal | 1/1 | 1/1 | 1/1 | 1/1 |
| One missed command at 2, 4, 6, 8, 8.7 or 9.3 s | 1/6 | 6/6 | 1/6 | 1/6 |
| Initial X offset of ball A by ±0.1 or ±0.5 mm | 0/4 | 4/4 | 0/4 | 0/4 |
| Total | **2/11** | **11/11** | **2/11** | **2/11** |

These are eleven prescribed conditions. No distributional success rate follows from this small set. Each version completed the nominal case at 747.011° and passed the 9.3 s miss. When the 2 s command was withheld, the open loop lost one ball. The feedback controller began to protect its grip at 2.1 s and ended at 155.934°. The evaluator requires two complete laps, no drop, warnings, invalid forces, joint violations or stacking pauses, and penetration under 2 mm.

## Recheck

Use a clean checkout of [the pinned upstream project](https://github.com/abenoharukas/heuristic-dexhand/tree/6e837972484fa42f2a102599fedc9b19871c5134). [inputs.json](inputs.json) lists the specific model, motion and source files needed. Only the right hand and its Baoding program enter the test. The native run used macOS arm64, Python 3.12.15, NumPy 2.6.0 and MuJoCo 4.2.0.

```sh
python3 -m venv /tmp/dex5s-test
/tmp/dex5s-test/bin/python -m pip install numpy==2.6.0 mujoco==4.2.0
/tmp/dex5s-test/bin/python -IB tools/baoding/native.py /path/to/heuristic-dexhand
```

The comparison checks the input hashes, runs the original rehearsal and evaluator, and omits wall-clock speed. A failed rehearsal stops the check before any new plan can be searched. Add `--record /tmp/baoding.csv` to save a separate local run. Floating-point differences can affect these contacts.

## 双球留在手里和完成两圈

原生 MuJoCo 逐一跑了 11 组固定条件，每组开环、反馈各一次。反馈版保住双球 11 次，开环保住 2 次。两版都只在无扰动和第 9.3 秒漏一拍时完成两圈。第 2 秒漏掉指令后，开环掉球。反馈版从 2.1 秒开始护球，最终净转 155.934°。这解释了为什么两个指标必须分开。

## Try it in a browser

[Recomputed plan](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#dex5s-pair) · [Miss one command](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?slip=2#dex5s-pair) · [Published poses](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?orbit=published#dex5s-pair) · [Chrome results](browser.json)

Replaying all 97 poses in Chrome loses a ball after 161.81° of travel. The scene compiles from XML in the WebAssembly build. The contact trajectories separate despite identical commands. The failed rehearsal leaves the published path available in open loop. It cannot supply a full feedback reference.

We used the author's fallback of searching again with the target simulator. [search.py](search.py) runs the same proposal, pruning and replay code with the physics operations delegated to [MuJoCo in WebAssembly](search.mjs). Seed 79 and a beam width of 10 give [135 poses](../../docs/lab/baoding/wasm.json). They contain 22 joint angles each. No ball path is stored. Each page load runs a fresh rehearsal. This one reaches 740.497° in 14.7 seconds, with 1.124 mm maximum penetration.

| Chrome runs on the 135 poses | Both balls retained | Two turns and all checks |
| --- | ---: | ---: |
| Clock | 1/11 | 1/11 |
| Feedback | 9/11 | 1/11 |

Try a missed command at 2 s. The clock loses a ball at 21.36°. Feedback begins protecting the grip at 2.14 s and finishes with both balls in hand at 81.63°. The native and browser tables use different plans. The 9.3 s fault, for instance, strikes at a different part of each orbit.

[The bridge](../../docs/lab/baoding/bridge.py) runs the pinned Python policy and records the branches and function entries it actually takes. The left pane advances ten 2 ms steps per command. Open **22 joints** to compare the nominal plan, the controller's request and the targets on the actuators. Applied targets are commands in radians. The physical fingers can lag behind them.

To rebuild, use the Python environment above, Node with WebAssembly support and a Playwright install with Chrome. Run the preview server in another terminal using `node tools/preview.mjs 4292`. These commands expect the same pinned upstream checkout as the native check.

```sh
/tmp/dex5s-test/bin/python -B tools/baoding/pack.py /path/to/heuristic-dexhand
/tmp/dex5s-test/bin/python -B tools/baoding/search.py /path/to/heuristic-dexhand --out /tmp/poses.json
HP_BROWSER=chrome node tools/baoding/browser.mjs http://127.0.0.1:4292/ /tmp/baoding.json
HP_BROWSER=chrome node tools/baoding/ui.mjs http://127.0.0.1:4292/
```

The [packed mesh](../../docs/lab/baoding/hand.bin) preserves the source triangles and vertex order. The [Unitree](../../docs/lab/baoding/LICENSE.unitree.txt) and [Unitree ROS](../../docs/lab/baoding/LICENSE.unitree_ros.txt) notices accompany it. The page reads the source XML, original poses and policy modules at the pinned revision and checks their digests before execution.

浏览器可切换「原动作」「定时」「反馈」。原动作在这里转到 161.81° 时掉球，预演没有产生完整的参考轨迹。后两项用同一搜索程序在网页仿真中重算出的 135 个姿势。固定 11 种条件，定时和反馈分别保住双球 1 次与 9 次，两版各有一次转满两圈。可以暂停后点开 22 个关节，查看计划角、反馈调整后的指令和电机实际收到的目标角。它们都是目标值，实测手指角度可能滞后。
