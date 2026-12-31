# MyoFullBody · 354 muscles

[Feedback](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoTask=body&myoSeed=15970075#myo-reach) · [Open loop](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?myoTask=body&myoSeed=15970075&myoPolicy=open#myo-reach) · [Every tested run](episodes.csv) · [Comparison](summary.json) · [UI checks](ui.json)

Siyuan Liu’s [standing reach](https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/myo_reach_hl/whole_body.py) starts on two feet. The right index finger must finish within 25 mm of the target for **all 15 final samples**. The body must stay upright for the full second. The root height must exceed 0.88 m and the head must stay above 1.40 m. The arm target changes with the seed, while the floating base, muscles, contacts and initial pose stay the same.

用于存储实测响应的 `anticipate.npz` 含 3,391 组候选。程序按预测的末段偏差挑选并混合四段脉冲。开环一次算完 100 拍。反馈版每拍修正肌肉激活，从第 66 拍再按指尖漂移调整右臂。浏览器逐拍执行原始程序，调用 MuJoCo 3.11.0，每拍推进五个 2 毫秒物理步。响应表的离线搜索代码没有公开。[作者说明](https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/results/README.md)

| Test set | Policy | Author | Native | Chrome | Chrome peak <20 mm |
| --- | --- | ---: | ---: | ---: | ---: |
| 256 targets | Feedback | 254 | 254 | 254 | 242 |
| 256 targets | Open loop | 251 | 251 | 251 | 241 |
| Fixed | Feedback | 1 | 1 | 1 | 1 |
| Fixed | Open loop | 1 | 1 | 1 | 1 |
| 16 extra targets | Feedback | — | 16 | 16 | 15 |
| 16 extra targets | Open loop | — | 16 | 16 | 15 |

The [upstream table](https://github.com/Siyuan-Liu99/heuristic_muscle_control/blob/7c8f7c55e55b8bbab479c88e44971f556128e394/results/reaches.csv) gives episode results for seeds 15970000–15970255 and the fixed case. Extra seeds are 20271269–20271284. Every published primary and stricter verdict agrees. On the paired example 15970075 Chrome reaches a peak error of 22.43917 mm with feedback and 27.48466 mm open loop. Feedback also turns failures into successes on 15970139 and 15970145. Both versions miss 15970017 and 15970205.

## What the page runs

[Controller and simulator sources](../../docs/lab/myo-body) · [Revisions and SHA-256](source.json) · [Notices](../../docs/lab/myo-body/NOTICE.txt) · [Model provenance](../../docs/lab/myo-body/NOTICE-MuscleMimic.txt)

- The pinned MIT files and table are available in full. The worker checks digests before running them. It loads the [original MuscleMimic 1.0.6 wheel](https://pypi.org/project/musclemimic-models/1.0.6/) from PyPI on demand. It reads only model data, with no installation of wheel code. If that request fails the run cannot start. The original MoBL-ARMS model definition carries a non-commercial condition. Shared OpenSim bone meshes are credited under CC BY 3.0.
- The model follows the CPU MyoSuite 3.2.0 `myoMuscleMimicFullbody-v0` recipe, including the locked fingers and physical floor. `model_check.py` compares 438 model arrays, solver options and ordered physical names on the native host. The visual floor material, lighting and cameras are local choices. The bone meshes and muscle paths follow simulated positions. The closer view magnifies the same instant.
- Python executes the original evaluator and policy in Pyodide. The adapter supplies typed views of the live observations and a seeded NumPy reset. Two source calls dispatch to the WebAssembly engine. The order is five `mj_step` calls then `mj_kinematics`, exactly as in `StandingArm.step`. The fingertip keeps the solver’s last site sample, while the head uses the refreshed pose. An additional `mj_forward` here would change the feedback. Gym registration, command-line multiprocessing and unused interfaces are outside the browser run.
- Step stops are actual Python generator suspensions. The two pulse comprehensions expand to ordered loops so the browser can stop inside `expand`. The original tab joins unchanged files with filename headers. The call path uses the interpreter’s suspended frames. Bar heights and white markers encode √activation and √|provisional command|. A yellow stripe identifies the selected channel. The forecast line is an interpolation of the library samples. Only the measured trajectory is scored.
- The local comparison uses a second uninstrumented instance on each live observation and requires **exact equality of all 54,600 returned action vectors** against the instrumented version. A separate pass feeds the unmodified browser program the **native observation history**. Open-loop commands match exactly. For feedback, 5,700 of 27,300 vectors have a numerical difference, with maximum component error 4.18 × 10⁻⁶ or less. Native NumPy was 2.5.4 and browser NumPy was 2.4.6.
- In independent physical rollouts, all 54,600 inside/outside tests and standing decisions agree. The largest fingertip coordinate difference is 0.01781 mm on the fixed feedback case. Contact counts differ at one sample on feedback seed 15970152. All runs finish without numerical warnings. The 25 mm evaluation uses double precision. The reported peak and strict 20 mm criterion use the float32 observation.

## Recheck

Use Python 3.12, a current Node.js runtime with `playwright-core` and Chrome. From this directory, point `WORK` to a new temporary folder. The optional `PLAYWRIGHT` environment variable can name an existing Playwright module. The first commands fetch pinned code and model data. A clean checkout at the pinned revision can also be passed to `--source` instead of using `--download`.

```sh
WORK=$(mktemp -d)
python3.12 -m venv "$WORK/env"
PY="$WORK/env/bin/python"
"$PY" -m pip install --no-deps -r requirements.txt
nice -n 12 "$PY" -IB native.py --source "$WORK/source" --download --out "$WORK/native"
nice -n 12 "$PY" -IB model_check.py --source "$WORK/source"
"$PY" -IB package.py --check --settings "$WORK/native/settings.json"
nice -n 12 node compare.mjs "$WORK/native" "$WORK/browser"
nice -n 12 node ui.mjs "$WORK/ui"
```

Add `--quick` to `native.py` to test 16 runs, including counterexamples. Test-only input arrays are temporary and never loaded by the public demo. The two JS scripts create a separate browser, use a loopback server, and allow only the pinned PyPI model request outside it.
