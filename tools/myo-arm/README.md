# MyoArm · 50 muscles and a moving fingertip target

[Live feedback][live] · [Rehearsed open loop][practice] · [Rehearsed with noise][noise] · [All runs](episodes.csv) · [Comparison](summary.json) · [Interface checks](ui.json)

Try **Eight #24**. A clean run with nine practice attempts reduces the worst error to **2.63 mm**. Injecting noise after warm-up raises this to **12.69 mm**, enough to miss the moving target. Feedback on the same path has a slightly larger clean error of **3.88 mm** yet still passes with noise at **4.91 mm**. For a counterexample, try **Eight #19** with feedback. There the particular noise draw helps.

试试「八字 #24」。先选预演开环，再点「噪声」对照，随后在相同条件下改成实时反馈。点「跟踪」会算完准备动作和所选的九次预演，停在计分起点。点「249 个增益」可查看每行特征与三个肌群的精确系数。点「单步」能看到控制器读取指尖、更新速度、给肌群脉冲加修正的实际调用。直接开环和预演开环在计分时都不再根据指尖位置改动作。浅蓝为目标路径，青色为实测轨迹，金色线是选中的预演。左下角是平面投影，判分始终用同一时刻的**三维**距离。下方 30 格按时间分段，每格内有一拍越界就标橙。

[The author’s protocol][protocol] uses 96 paths across lines, circles and figure eights, with 32 examples per family from seed 963421. Three additional [demonstrations][demos] run clean only and do not count toward those 96. Times vary from 3.6 to 5.8 s in the sample generator. Each target and measured tip is compared at 20 ms intervals. The 150 setup steps and the starting point are excluded. **Every scored sample must be strictly below 12.5 mm.** This task is separate from the fixed-goal, final-15-step reach tests.

| Paths | Program | Author | Native | Chrome |
| --- | --- | ---: | ---: | ---: |
| 96 clean | Direct | 21 | 21 | 21 |
| 96 clean | Feedback | 78 | 78 | 78 |
| 96 clean | Rehearsed | 79 | 79 | 79 |
| 96 noisy | Direct | 14 | 14 | 14 |
| 96 noisy | Feedback | 77 | 77 | 77 |
| 96 noisy | Rehearsed | 71 | 71 | 71 |
| 3 demos | Direct | 1 | 1 | 1 |
| 3 demos | Feedback | 2 | 2 | 2 |
| 3 demos | Rehearsed | 3 | 3 | 3 |

## What changes between controllers

- **Direct** starts with the complete target path. The [published motor program][motor] constructs 83 reference features. A fixed 83 × 3 matrix maps them to three pulse groups. Ten of the 50 command channels vary before noise. [Calibration][calibration] used a separate development seed 31401 on 96 paths. The **249 gains** button reads the verified gain file. Select a cell for its full precision. This experiment runs the released values without fitting them again.
- **Feedback** starts from the same feedforward plan. The next correction depends on fingertip position and an estimate of its velocity. From the second measurement, the velocity estimate weights the latest difference at 0.68 and the previous estimate at 0.32.
- **Rehearsed** begins with zero group pulses above the holding command. Nine complete feedback trials refine the specific path being tested. The smoothed correction is shifted 60 ms earlier and scaled by 0.85. The program keeps the complete pulse sequence with the smallest RMSE plus one quarter of peak error. The browser then resets and executes those commands open loop. This method uses a larger planning budget.
- The [official scorer][scorer] adds independent Gaussian noise of standard deviation 0.01 to all 50 normalized commands, clips to [−1, 1], and uses the same stream for the same index across shape families and programs. The seed is 91000 plus the zero-based path index. Practice and warm-up are always clean. Each condition scores a fresh physical run.

## Reproduction boundaries

[Original source and adapter](../../docs/lab/myo-arm/) · [Digests](source.json) · [Notices](../../docs/lab/myo-arm/NOTICE.txt) · [Published results][benchmark]

- The browser verifies the pinned MIT source and gain file. The worker downloads the official [myo-sim 0.3.0 wheel](https://pypi.org/project/myo-sim/0.3.0/) on demand, verifies its size and SHA-256, and reads the XML and assets. It does not install or execute code from the wheel. If that request fails, loading stops. See the notices for the underlying anatomical model credits.
- The arm uses MyoSuite 3.2.0 `myoArmReachFixed-v0`, a fixed scaffold, 18 retained joints and 50 muscle actuators. The native check compares **457 arrays**, all solver options and the ordered physics names with the composed browser input. The renderer uses the actual bone geometry, muscle wrapping points and activations. Lighting, line widths and the projected path view are for inspection. The selected muscle is yellow. Bar height and the white marker encode the square roots of measured activation and command magnitude.
- A Python adapter exposes only the Gym fields and reset, step and termination path used here. Ten MuJoCo 3.11.0 integration steps of 2 ms advance each control interval. The [practice arm][arm] calls `mj_kinematics` and reads the solver’s last site sample. The scored Gym path calls `mj_forward` before observing the fingertip. The rehearsal anchor preserves both the integration state and the last visible site and wrapping samples. An extra forward call there changes the controller input.
- The worker executes the original Python with generator pauses inserted in memory at measured operations. The former constructor is entered explicitly so execution can pause during its 150 setup calls. CLI imports and the unselected modes and noise conditions are omitted. The Original view follows the actual file and statement. Trace paths come from suspended Python frames and the physics calls they dispatch.
- All **585** verdicts agree across the author, local Gymnasium 1.2.3 and Chrome 159.0.8154.113. In **134,580** scored samples, **0** inside/outside decisions differed between local and browser runs. Chrome physically advanced **655,320** control intervals, including **403,740** rehearsal samples and all setup steps. Compared against native Python 3.12.15 with NumPy 2.5.4, browser NumPy 2.4.6 gave 0 changed vectors out of 222,330 in the same-input check. The largest command component difference in independent scored runs was 1.375e-06. The largest fingertip separation was 0.00008 mm during scoring and 0.00006 mm during rehearsal.
- Input comparisons have different meanings. The same-input check supplies unmodified Python with the native fingertip samples. For rehearsed execution it supplies the native selected pulses as well. The separate physical comparison runs all nine practice rounds again, with their own sensor values. In a further check, ordinary browser Python was given the live measurements from its instrumented run. The test requires exact equality of the scored commands and of every practice command, excluding the fixed warm-up of the practice model.

## Run locally

Use Python 3.12 and a current Node.js with `playwright-core` and Chrome. Run from this directory. Set `PLAYWRIGHT` to an existing Playwright module if needed. The first two commands below only create an isolated work directory and environment. A local checkout at [the pinned revision][source] can replace the `--download` option by setting `--source` to that checkout.

```sh
WORK=$(mktemp -d)
python3.12 -m venv "$WORK/env"
PY="$WORK/env/bin/python"
"$PY" -m pip install --no-deps -r requirements.txt
nice -n 12 "$PY" -IB native.py --source "$WORK/source" --download --out "$WORK/native"
nice -n 12 "$PY" -IB model_check.py --source "$WORK/source"
"$PY" -IB package.py --check --settings "$WORK/native/settings.json"
nice -n 12 node projection.mjs "$WORK/native"
nice -n 12 node compare.mjs "$WORK/native" "$WORK/browser"
nice -n 12 node ui.mjs "$WORK/ui"
```

Add `--quick` to `native.py` for all nine demo combinations and 18 benchmark combinations including the reversal on Eight #24. Temporary binary comparisons stay outside the gallery. For an interrupted run with identical sources and environment, `--resume` reuses complete native groups after checking file hashes. `RESUME=1` on the comparison command reuses finished browser rows matching the native payload hash and browser version.

[live]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoTask=arm&myoPath=eight&myoSample=24&myoPolicy=feedback&myoNoise=1#myo-reach
[practice]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoTask=arm&myoPath=eight&myoSample=24&myoPolicy=rehearsed#myo-reach
[noise]: https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoTask=arm&myoPath=eight&myoSample=24&myoPolicy=rehearsed&myoNoise=1#myo-reach
[source]: https://github.com/Siyuan-Liu99/heuristic_muscle_control/tree/7c8f7c55e55b8bbab479c88e44971f556128e394
[protocol]: https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/results/tracking/README.md
[benchmark]: https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/results/tracking/benchmark.csv
[demos]: https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/results/tracking/demos.csv
[motor]: https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/myo_reach_hl/tracking/motor.py
[arm]: https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/myo_reach_hl/tracking/arm.py
[scorer]: https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/myo_reach_hl/tracking/track.py
[calibration]: https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/myo_reach_hl/tracking/calibrate.py
