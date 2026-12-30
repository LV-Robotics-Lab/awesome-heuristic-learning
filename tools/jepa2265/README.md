# Two PiPER programs on identical starts

The browser compares [Brian’s 2,265-byte program](https://github.com/brian-muen/2265/blob/3887a7df8eb57c78dc201614e3feb0b73075d23f/main.py) and [Jiayaoqijia’s 1,593-byte release](https://github.com/jiayaoqijia/jepa-rgb/tree/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44) in the same [MuJoCo benchmark](https://github.com/brian-muen/2265/blob/3887a7df8eb57c78dc201614e3feb0b73075d23f/benchmark/scene.py). The reference is the [paired 2,100-start study](https://github.com/jiayaoqijia/jepa-rgb/tree/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/results/match). Its published scores are 2,096/2,100 and 2,100/2,100. Browser checks cover a deliberately selected subset.

## What executes

Select a program, task and case number. Switching programs retains the same start. The numbers are zero-based indices in the paired manifest. Its full integer seeds stay decimal strings until Python reads them.

- **Original** shows the plaintext Python actually executed. Submission size counts the respective compressed format. Brian’s 4,050-byte Python body comes from his pinned upstream file. The worker reads the known literal as data, checks the 2,265-byte input, bounds decompression and verifies the SHA-256 of the manually reviewed output. It never runs a decompression wrapper. The release uses its [2,949-byte compact.py](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/compact.py), the same body as its 1,593-byte Latin-1 entry and its 1,837-byte UTF-8 submission.
- **Live trace** stops at real generator yields and environment operations. L gives the line of the suspended Python generator, including a nested generator. The Calls view uses Python frame entries and worker function calls. Internal NumPy operations run between those stops. The two send lines describe the two possible types returned by a single resume.
- An integer asks for a 320 × 240 color image from the head or either wrist. The inset shows the exact noisy frame passed to Python. Lighting and noise follow the seeded random streams. The controller has no direct access to the label, task, score or physical measurements. Between observations, it emits commands without additional sensory feedback.
- A 14-value vector advances the live PiPER simulation by 2 ms after the worker writes it to the actuators. Camera requests consume no physics time. During recovery, the benchmark’s simulated human hand can move one letter twice. Triggers depend on the actual grippers and letter positions. The only externally prescribed motion is this disturbance.
- The environment checks heights and cube contacts every ten steps. Once Python stops, the evaluator recomputes transforms and checks each task’s terminal conditions, arm clearance, velocity, finite state and MuJoCo warnings. There are hard limits of 100 images and 30,000 controls. Terminal results exist only after scoring or timeout.

## Evidence

[Per-trial comparisons](verification.json) include input identifiers, published records, observed camera requests, timing, operation counts and browser measurements. There are 17 starts across five tasks, with standard and shifted examples, extra earbud and disturbance cases and all four published disagreements. The gallery includes misses and cannot estimate success rates.

| Check | Chrome compared with paired records |
| --- | ---: |
| Outcome | 34/34 |
| Counts per camera | 34/34 |
| Exact command count | 15/34 |
| Largest command difference | 4 steps, 8 ms |
| Total commands checked | 322,360 |
| Actual images delivered | 234 |

The browser check asserted the active line at every stop, verified no advance outside physics, checked image arrival and score timing, and compared 240 events across a reset. All four disagreeing cases reproduced Brian’s miss and the release’s pass. A separate local native run on cube case 0 reproduced both command counts, camera requests and successful bimanual turns.

Both paths use MuJoCo 4.2.0. Models preserve the original collision geometry, masses, inertias, gains, calibration, randomized friction and initial poses. The desktop builder separates display-only meshes and checks bit-identical body state, geometry and camera transforms after 100 native steps. For the spectator, the surrounding booth walls are hidden to allow orbiting. They remain in the sensor scene. An independent visual forward pass cannot change the next controller observation.

WebGL approximates the original off-screen OpenGL renderer. Antialiasing, surface normals, shadows, hardware floating point and NumPy versions can change edge pixels and subsequent commands. These measurements do not establish bit-identical trajectories. Chrome used Pyodide with NumPy 2.4.6. The separate native check used Python 3.12, NumPy 2.6.0 and the original off-screen renderer.

## Reproduce

Check out the two linked upstream commits in separate folders. Use their pinned dependencies and a local HTTP server rooted at `docs/`. Install Playwright and Chrome for the browser check. From the repository root, run the following with the source paths set locally.

```sh
python tools/jepa2265/pack.py "$BRIAN" "$RGB"
python tools/jepa2265/native.py "$BRIAN" "$RGB" 0
node tools/jepa2265/browser.mjs http://127.0.0.1:8080/ > /tmp/paired.jsonl
python tools/jepa2265/compare.py "$RGB" /tmp/paired.jsonl
```

The browser fetches the fixed Brian file on demand and refuses unrecognized bytes. A first-party cache for local testing may serve that exact file as `media/sources/2265-main.py` on loopback. The release plaintext and PiPER display triangles are accompanied by the upstream MIT notices. No Brian source, prerecorded camera frames, action arrays or verdicts are distributed with the runtime. Compiled scene starts contain only the simulator input and seeded state. Verification records are separate from runtime assets.
