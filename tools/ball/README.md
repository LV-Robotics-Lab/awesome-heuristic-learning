# Revo3 sphere rotation

[Lixin Xu’s controller](https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/minimal.py) uses the simulation clock to coordinate 21 actuators. The browser runs a [JavaScript translation](../../docs/lab/ball/index.js) in MuJoCo WebAssembly. The compact Python view contains 18 bytes for the import, one newline and 84 bytes for the assignment. The expanded view exposes the computation and the simulator step. The scene, loop and runtime are outside the 103 bytes.

Each character in the 21-byte literal supplies one joint’s three coefficients. Raising each byte to powers 15, 16 and 17 overflows signed 64-bit integers in NumPy. The browser reproduces that wraparound with `BigInt.asIntN`, converts the coefficients to double precision and multiplies by the constant, sine and cosine terms. The ball’s motion is measured only for display. It does not influence the commands.

## Where the script stops

The [original loop](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ball) calls `mj_step` 5,000 times at 2 ms per step. The [20-second run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?duration=20#ball) keeps the same controller and initial grasp and makes 5,000 additional calls. Both choices start from a fresh `MjData`.

| Run | Steps | Signed turns | Steps in contact |
| --- | ---: | ---: | ---: |
| Original script | 5,000 | 2.78869 | 4,974 |
| Extended run | 10,000 | 5.75509 | 9,974 |
| One thumb bit | 5,000 | 0.13259 | 4,974 |

The [author reports 5.74 turns](https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/README.md) in 20 s. Neither `minimal.py` nor [viewer.py](https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/viewer.py) specifies a turn counter. We rotate the local angular velocity into world coordinates with the rotation matrix available after each `mj_step` and integrate its signed vertical component divided by 2π. We count a touch when MuJoCo reports a ball–hand contact with nonpositive separation. First contact is step 27. The sphere stays in contact for every remaining step. This test covers the default grasp only.

## What changes if you flip a bit?

[Chandan Kumar](https://x.com/CmlCodes/status/2137641353094082644) changed the sixth character from a comma (44) to a period (46). Their XOR is 2. The altered bit changes all three coefficients of the `thumb_CMR` actuator because of the powers and integer overflow. The other 20 command streams stay fixed.

[Try the change](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?thumb=dot#ball) and compare it with the 10 s original. Both begin from the same grasp, touch the sphere for 4,974 steps and keep it in the hand. The net rotation drops to 0.13259 turns under our vertical-axis measurement. Kumar reports 0.12 turns. The Original tab always preserves Xu’s source.

## Verification

[native.py](native.py) checks the source digest, observes the original loop and continues the exact assignment for the extension. [check.mjs](check.mjs) checks all seven line events, the two stopping conditions, reset and contact. The [browser](browser.mjs) and both [WebAssembly solver builds](../mj315/) matched Python on all 210,000 commands and all 10,000 samples of time, 28 positions and 27 velocities. On the arm64 reference system the SHA-256 of these 10,000 rows of 77 little-endian doubles is `89f963d6291b7670304f3183eaaf6a2db0ab4fd4dc2ea478f179105d705cda6a`. Other math libraries may round the same expression differently.

From the repository root, use Node 22.18+, Python 3.12, MuJoCo 3.15.0 and NumPy 2.2.6.

~~~sh
git clone https://github.com/DavidLXu/revo3-heuristic-learning.git
git -C revo3-heuristic-learning checkout 02a6f6889383f280f6ab8ff1b3fbbaef496f2983
python3 tools/ball/native.py revo3-heuristic-learning /tmp/ball.f64
python3 tools/ball/native.py revo3-heuristic-learning /tmp/ball-dot.f64 --dot
node tools/ball/check.mjs - /tmp/ball.f64
node tools/ball/check.mjs - /tmp/ball.f64 --scalar
python3 tools/ball/check_numpy.py
~~~

With Playwright installed and `node tools/preview.mjs 4198` running in a second terminal, run `node tools/ball/browser.mjs`. Give it an HTTPS site root ending in `/` to check a deployment. The test exercises both durations on English desktop and Chinese mobile layouts, then recomputes the trajectory digest inside Chromium.

## Rebuild the scene

~~~sh
python3 tools/ball/pack_scene.py revo3-heuristic-learning
python3 tools/ball/model.py revo3-heuristic-learning /path/to/wasi-sdk --write
~~~

[pack_scene.py](pack_scene.py) archives the unchanged MJCF, 147 meshes, texture and policy text. [model.py](model.py) uses this archive to verify the inputs before compiling them with Python MuJoCo. The [lossless decoder](../../docs/lab/ball/model.js) reconstructs all 52,867,902 bytes of the binary scene, including every mesh bounding box, then verifies the model digest. The archive and the packed scene contain no trajectory or action log. [wave.c](wave.c) uses WASI SDK 35.0 to reproduce the reference scalar sine, cosine and three-term dot product. Only the model, controller and solver are fetched for simulation.
