# Skydio X2 · Four forward flips

[Start at 10 cm](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#skydio) · [Hover keyframe](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?height=30#skydio) · [Start at 1 m](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?height=100#skydio) · [Randy Chen’s post](https://x.com/RandytheReal/status/2138573108189507783) · [Verification data](verified.json)

Chen publishes an eight-line controller and a flight with four consecutive flips. The 236 UTF-8 bytes include the final line feed. The size covers only the decision rule. MuJoCo supplies the clock, position, quaternion, velocity, angular velocity, rotor limits and rigid body dynamics. The post credits Jiayi Weng’s pen spinner among its inspirations. The author does not give a randomized test protocol or a record of the revisions made during development.

## Watch one flip

With the 10 cm start, select **Kick**. At 0.40 s the program adds 9 N to each rear motor request and subtracts 9 N from each front request. After the next 10 ms the display reads 11.65 N at the rear. The front pair requested −6.35 N each and delivered zero. **Inverted** jumps to 0.66 s. The drone turns on momentum as height and pitch correction pause. Roll and yaw feedback remain active. **Brake** shows the front motors at their 13 N limit in the first step after 0.80 s. **Settle** lands on the three-second boundary.

Each **Step line** resumes the actual [controller generator](../../docs/lab/skydio/controller.js). Only one of three pitch branches runs in a tick. Selecting an operation in **Calls** returns to the sensor readings and rotor command at that point. The pose changes at `mj_step`. Scrubbing forward integrates every intermediate step. Going back resets the model and runs it to the selected time. The browser draws the model, pose, motor forces and centre path directly from the simulation. The original rotor texture is rendered translucent for visibility.

## What we checked

The browser and native Python both use MuJoCo 4.2.0, the [Menagerie X2 model at fb36886b](https://github.com/google-deepmind/mujoco_menagerie/tree/fb36886b3023db08c198264e1e9956ab202c3e3b/skydio_x2) and its 0.01 s timestep. The XML, OBJ, texture, [license](../../docs/lab/skydio/model/LICENSE.txt) and changelog match the release. The loader verifies [four digests](../../docs/lab/skydio/pin.js) before constructing the scene.

We chose three deterministic starts and 1,200 decisions per run. There is no warm-up. Our checks after each three seconds require an additional forward rotation with cumulative error below 0.02 turns, a height within 5 cm of one metre, a tilt below 5 degrees and zero contacts since launch. The turn counter unwraps the projected body axis about the pitch direction. It is specific to these near-planar flips. The policy does not read this counter.

| Start | Turns at 3 s | 6 s | 9 s | 12 s | Matching four-motor requests |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 cm, XML default | 0.9965 | 1.9996 | 2.9995 | 3.9995 | 1,200 / 1,200 |
| 30 cm, hover keyframe | 0.9970 | 1.9996 | 2.9995 | 3.9995 | 1,200 / 1,200 |
| 100 cm, reset and change only z | 0.9995 | 1.9995 | 2.9995 | 3.9995 | 1,200 / 1,200 |

All runs passed our checks. Every native command also matched an independent expansion of the author's Python. All 14,400 requested forces and all 14,400 applied forces matched between native MuJoCo and Chrome 159. Across all 37 recorded fields, the largest absolute difference was below 5 × 10⁻¹⁶. These checks measure implementation agreement under the stated setup. They do not estimate reliability under disturbances or on hardware.

## Repeat the comparison

Start the preview from the repository root with `node tools/preview.mjs 4293`. The comparison uses Python 3.12, NumPy 2.6.0, MuJoCo 4.2.0 and Node with Playwright and Chrome. Our native check used the unmodified eight lines from the linked post, from the first assignment through the motor command. Save those lines as UTF-8 with LF endings and a trailing newline. The optional file must match the published fragment digest in [native.py](native.py) before execution. Without `--source`, the native run uses only the independent Python expansion and records that distinction.

```sh
cd tools/skydio
work=$(mktemp -d)
python3 native.py "$work/native" --source /path/to/policy.py
node browser.cjs http://127.0.0.1:4293/ "$work/browser"
python3 compare.py "$work/native" "$work/browser" "$work/comparison.json"
node ui.cjs http://127.0.0.1:4293/
```

Each binary row contains the input time, seven pose and six velocity values, four requests, four applied forces, the updated pose and velocity, cumulative forward turns and contact count for that step. The browser test also checks the 60 kick, 100 coast and 1,040 feedback decisions per run, and compares stepping one operation at a time with ordinary execution across phase boundaries. The interface test exercises both languages, the three launch heights, the call list, all four jumps, return navigation and widths from 320 to 1,440 px.
