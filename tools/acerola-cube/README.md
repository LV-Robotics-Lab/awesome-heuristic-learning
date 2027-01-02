# Two Wuji hands turn a cube

[Run three moves](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?turnSeed=10210#acerola-cube) · [Apply a 2 N push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?turnSeed=10213&turnCase=push2#acerola-cube) · [Original experiment](https://github.com/Acerola-OvO/Heuristic-Dexterous-Manipulation/tree/67db7d272b929d6bcb2652b4460b838d6b64b88d/cube)

Start with **B R F**. The right hand can twist only the face at the top of the tilted task frame. Watch it roll the whole cube into position, let the left hand catch it and turn a single layer. **To twist** runs to the next such grasp. Drag to orbit, scroll to zoom, and use **Step** and **Calls** to inspect one 10 ms control cycle. The seek bar revisits computations already carried out by this tab.

## What the program does

Acerola-OvO's [810-byte Python generator](https://github.com/Acerola-OvO/Heuristic-Dexterous-Manipulation/blob/67db7d272b929d6bcb2652b4460b838d6b64b88d/cube/810b.py) gets an ordered list of turns. The 128 unsigned bytes encode grasp frames, retreat offsets, closed finger angles and opening increments. **Explain** shows the packed string. An agent revised the movement rules after simulation failures, and a numerical search tuned the grasps. [Development details](https://acerola-ovo.github.io/Heuristic-Dexterous-Manipulation/details.html)

- Each 100 Hz tick provides the true 4 × 4 cube transform and six accumulated face angles, measured in quarter turns. The delayed variant supplies these readings five ticks late. No camera or color inference is involved.
- The controller emits two wrist transforms and 40 finger angles. The environment limits wrist speed to 1 m/s and 4.8 rad/s, clamps finger targets, and interpolates actuator commands over ten 1 ms MuJoCo steps. Both hands have floating wrists.
- The environment supports the cube for 250 ms. From tick 41 onward, a center more than 60 mm from the origin counts as a drop. The program must finish without a drop and keep the largest wrapped face error below 15°.
- Each of the 44 seeds from 10200 through 10243 specifies three moves from a solved cube. A double move expands to two clockwise quarter turns and an inverse move to three. **No push**, **50 ms delay**, **1 N** and **2 N** use the corresponding published conditions. Pulses begin at tick 61, last 150 ms and recur every 1–2 s.
- The author's separate 44 full-cube tests begin with a scramble and supplied solution moves. This browser experiment covers the [three-move tests](https://github.com/Acerola-OvO/Heuristic-Dexterous-Manipulation/blob/67db7d272b929d6bcb2652b4460b838d6b64b88d/cube/results/disturbed.json) only. Passing a trial measures execution of instructions. Planning a solution from colors would be a different task.

## Verification

[All 176 closed-loop trials](suite.json) use the same 44 starts for each condition. Each column counts successful three-move sequences. The last column counts starts on which the two local runs disagreed.

| Condition | Published | Native MuJoCo | WebAssembly in Node | Different verdicts |
| --- | ---: | ---: | ---: | ---: |
| No push | 44 | 43 | 44 | 1 |
| 50 ms delay | 44 | 43 | 44 | 1 |
| 1 N | 38 | 36 | 34 | 12 |
| 2 N | 9 | 7 | 9 | 10 |

Native and WebAssembly agreed on 152 of 176 verdicts. Equal totals can hide differences. Under 2 N pushes the author and WebAssembly each passed nine trials, but they disagreed on six seeds. Matching commands on shared observations does not guarantee the same contacts when each run advances its own physics.

[Five paired trials and numerical errors](checks.json) compare the pinned author results, native Python with MuJoCo 4.1.0 and NumPy 2.5.5 on macOS arm64, and the browser code running the shared MuJoCo 4.1.0 WebAssembly build under Node. Each closed loop sees only its own physics. The last column gives the largest face error in the WebAssembly run.

| Seed | Condition | Author | Native | WebAssembly | Worst error |
| --- | --- | --- | --- | --- | ---: |
| 10210 | No push | Pass | Pass | Pass | 2.64° |
| 10210 | 50 ms delay | Pass | Pass | Pass | 3.26° |
| 10210 | 1 N | Pass | Pass | Pass | 2.94° |
| 10210 | 2 N | Drop | Drop | Pass | 2.94° |
| 10213 | 2 N | Drop | Drop | Drop | 179.71° |

In a separate controller check, both implementations received the same native observations. Across 10,296 paired commands the 40 finger targets matched exactly and the maximum absolute wrist-matrix difference was 6.67 × 10⁻¹⁶ or less. This isolates the controller before the wrist transform, speed limiter and simulator. For runs interrupted by a drop, the generator never reaches its return, so the stop comparison is null.

Independent simulation can diverge. On seed 10210 with a 2 N pulse the native run dropped the cube, while the WebAssembly run completed. The browser uses a polar iteration to project a wrist frame onto a rotation in place of NumPy's SVD. Arithmetic, contact integration and the platform can all affect a later grasp. Paired control accuracy does not imply identical outcomes. A Chromium check on seed 10210 gave 2.6° without a push and 1.8° with a 2 N push. Seed 10213 dropped after 3.70 s with a 2 N push.

## Run and inspect

Use a checkout of [the upstream repository at 67db7d2](https://github.com/Acerola-OvO/Heuristic-Dexterous-Manipulation/tree/67db7d272b929d6bcb2652b4460b838d6b64b88d) and Python 3.12 with its pinned cube requirements. Use a recent Node.js release with ES modules. From the root of this gallery run the commands below. The first command prepares the data and the second verifies the paired cases. The last command runs the four test conditions for every seed. It appends one line per completed pair to a scratch journal and resumes from that file.

```sh
CUBE=/path/to/Heuristic-Dexterous-Manipulation/cube
python tools/acerola-cube/prepare.py "$CUBE"
python tools/acerola-cube/compare.py "$CUBE"
python tools/acerola-cube/suite.py "$CUBE" /tmp/acerola-trials.jsonl
```

- [prepare.py](prepare.py) builds the geometry archive, model indices, decoded input bytes, initial offsets, turn lists and external force draws. No trace, success label, actuator stream or predicted state is bundled. If rebuilding changes an input hash, inspect the inputs before updating [worker.js](../../docs/lab/acerola-cube/worker.js).
- [control.js](../../docs/lab/acerola-cube/control.js) and [pose.js](../../docs/lab/acerola-cube/pose.js) implement the control arithmetic. [world.js](../../docs/lab/acerola-cube/world.js) constructs the physical trial, including the contact and joint settings in the author's world. A separate kinematics buffer supplies rendering transforms after each ten-step interval.
- Live trace shows short descriptions of actual calculations with the corresponding Python line numbers. Continuous playback samples those calculations at grasp changes and inside the active phase. Step visits every logged operation. Calls reports selected helper entries, including all ten physics calls. Original requests pinned upstream files as inert text, checks each SHA-256 and falls back to the upstream link if unavailable.
- [Model credits and changes](../../docs/lab/acerola-cube/NOTICE.md) describe the geometry and licenses.
