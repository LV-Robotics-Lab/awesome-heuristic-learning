# Four EnvPool policies in MuJoCo

The [MuJoCo tab](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#envpool) runs a JavaScript port of the [released NumPy methods](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L131-L221). The controller, solver and reward loop run in a browser worker. Each episode loads only its initial position and velocity from the reset table. The three-dimensional scene uses the simulated geometry poses. The code cursor advances when the corresponding calculation executes.

| Task | Decision interval | Action limit | Mean return | Exact episodes in Chrome |
| --- | ---: | ---: | ---: | ---: |
| [Reacher](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=reach#envpool) | 20 ms | 50 | −3.28962 | 256 / 256 |
| [Swimmer](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=swim#envpool) | 40 ms | 1,000 | 378.98526 | 256 / 256 |
| [Single pendulum](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=pole#envpool) | 40 ms | 1,000 | 1,000 | 256 / 256 |
| [Double pendulum](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#envpool) | 50 ms | 1,000 | 9,359.87509 | 256 / 256 |

The [worker check](browser.txt) used Chrome 159 on Apple silicon. All 780,800 decisions ran with the original horizons. For every seed from 60040000 through 60040255 the unrounded **episode return, length and outcome** matched [Weng’s CSV](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/mujoco-episodes.csv). The CSV contains final results only. It cannot establish bitwise equality of the authors’ intermediate states.

Reacher rewards distance and motor effort separately. Its final XY tolerance is 2 cm. The visual target ring helps locate the target when the fingertip covers it. Swimmer uses the model's fluid forces. The water markings stay fixed in world coordinates. In the balance tasks a push applies an external force for one control interval, alternating direction. Reset to return to the benchmark conditions.

## Why the double pendulum has two results

The [native check](../lbg/mujoco.txt) runs the original EnvPool wheel directly. On this Mac it scored 9,359.87172, with zero exact double pendulum episodes. The [environment](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/inverted_double_pendulum.h#L100-L110) draws three uniform positions and three normal velocities. libc++ and libstdc++ can return each accepted pair of normal draws in opposite orders.

[The reset function](resets.py) uses the same MT19937 seed and consumes the three position draws. It verifies the local stream, then emits the second, first and fourth normal values from the first two accepted pairs for every seed. It has no access to evaluation scores. The NumPy policy runs against native MuJoCo 3.15.0 with the same observation and reward formulas. On one untouched reset per batch we also compare this loop to EnvPool directly. Switching only the initial velocities recovers the published results on every seed.

## Reproduce the checks

Use Python 3.12 and a checkout of [the evaluation repository](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d) at the revision above. Run these commands from the root of this collection.

```sh
python3 -m venv /tmp/pool-env
/tmp/pool-env/bin/pip install envpool==1.4.0 numpy==2.2.6 gymnasium==1.2.3 mujoco==3.15.0
/tmp/pool-env/bin/python tools/envpool/record.py ../beating-neural-nets /tmp/pool-traces
node tools/envpool/check.mjs /tmp/pool-traces
```

[record.py](record.py) checks the packaged model and policy hashes. Its optional `--publish-inputs` flag writes the scene, reset tables and Python excerpts after comparison with the reference CSV. [check.mjs](check.mjs) runs the shipped MuJoCo WASM module and verifies every command, reward and observation against newly generated native traces. The [Node 26 check](numeric.txt) compared 1,049,600 motor commands and 5,504,000 observation components. Maximum absolute differences were below 2.14 × 10⁻¹³ and 3.42 × 10⁻¹³ respectively. Only the final reward for Reacher seed 60040220 differed, by 1.78 × 10⁻¹⁵. This also affected the total in Node. JavaScript math libraries can round differently across runtimes.

For the full browser check, install Playwright and Chrome, start `node tools/preview.mjs 4198`, then run the following command in a second terminal. The checker sends the site worker just a scene key, seed and playback commands. It reads and compares the archived returns outside the browser.

```sh
node tools/envpool/browser.mjs ../beating-neural-nets http://127.0.0.1:4198/
```

The script reports the number of exact matches independently and fails on any difference in outcome or step count, or on an absolute score error of 10⁻¹¹ or more. The [Apache 2.0 license](../../docs/lab/envpool/LICENSE.txt) covers the EnvPool source. The [Ant gait](../ball/GYM.md) shares the selector and follows the earlier essay's separate experiment.
