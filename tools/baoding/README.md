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
