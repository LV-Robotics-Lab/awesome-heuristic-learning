# HeDO cloth dynamics

[Two pins](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#hedo) · [Sphere contact](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?cloth=sphere#hedo) · [Miaowei Wang’s source](https://github.com/wangmiaowei/cloth-simulator/tree/cb88cce524efeb30e4745c81e8b0b16449cbf0de) · [Checkpoints](verified.json)

Drag the scene to orbit, zoom with a wheel or pinch, and select a point on the sheet. Yellow links mark the immediate neighbors of the selected vertex. Edge change is the largest absolute fractional change in incident edge length since rest. The blue woven pattern follows the material coordinates. It has no effect on the physics.

**Mesh** toggles the simulated graph. **By line** replays the sampled statements individually. **Step** advances a single recorded statement while paused. The worker computes one time step at a time and sends the recorded coordinates and solver calls together. The playback clock shows committed simulation time. Wall time depends on the browser.

## Two pins

The browser runs [example.py](https://github.com/wangmiaowei/cloth-simulator/blob/cb88cce524efeb30e4745c81e8b0b16449cbf0de/example.py) and the 4,885-byte [rule.py](https://github.com/wangmiaowei/cloth-simulator/blob/cb88cce524efeb30e4745c81e8b0b16449cbf0de/rule.py) with NumPy under Pyodide. A 40 cm square starts flat. Two corners stay fixed. Its 576 vertices have 2,162 springs along the two thread directions and both diagonals. The thin rod and hanging wires indicate the constraints. This experiment has no physical floor, sphere or self-contact.

The rule receives the current and previous energy gradients, the previous move, pinned vertices, a neighborhood averaging function and persistent state. It fits local response matrices and three shared coefficients as it solves. Every physical step makes ten corrections. Each correction is one cycle in **Calls**. The [observer](../../docs/lab/hedo/observe.py) wraps the example loop in a generator named `drive` and collects named Python calls between selected statements. The mesh changes at the prediction and after each actual position update. Every 30 steps the example reports the gradient norm remaining relative to its initial value.

## Sphere

The original [index.html](https://github.com/wangmiaowei/cloth-simulator/blob/cb88cce524efeb30e4745c81e8b0b16449cbf0de/index.html#L80) supplies the contact scene. The worker extracts its DOM-free simulation script and embedded WebAssembly SIMD module. The released drape setup uses a 39 cm sheet, 1,600 vertices, 3,042 triangles and a 9 cm radius sphere. The driver uses the initial material settings and fixed level 0 at 300 Hz for 150 steps. The adaptive wall-clock scheduler and the original page's mouse forces are omitted. Dragging here changes the view only.

**Contact** makes the cloth translucent. Orange dots mark vertices with positive sphere load on the last committed step. Floor loads do not enter that count. The [observer](../../docs/lab/hedo/contact.js) records JavaScript calls and Wasm boundaries, including each update and gradient evaluation. The binary has no line-level source map. The displayed code is taken from the relevant JavaScript statements. Repeated line 252 covers the correction loop and its separate convergence report.

## Reproduction checks

The browser fetches pinned source files at runtime and checks [SHA-256](../../docs/lab/hedo/source.js) before execution. The host must reach GitHub or its CDN. Only generated display buffers use Float32. Those buffers never feed back into either solver.

Serve the repository root with `python3 -m http.server 8000 --bind 127.0.0.1` and open [the browser check](http://127.0.0.1:8000/tools/hedo/verify.html). The check runs the original Python files separately with a print hook, then compares all displayed vertex coordinates and printed results at the five report points. It also compares the contact worker with the same fixed-step driver without trace instrumentation, checking the displayed vertices and sphere-load count every step.

For the native Python check, provide a local checkout of the pinned upstream commit, install NumPy and run `python3 -B tools/hedo/verify.py /path/to/cloth-simulator`. This verifies the two source hashes and compares the original and observed runs under the same interpreter.

| Execution | Checks | Result at 0.5 s |
| --- | --- | --- |
| Two pins, Pyodide and NumPy 2.4.6 | 5 of 5 checkpoints matched the original | Lowest point −0.17905 m, relative residual 0.0083 |
| Two pins, macOS and NumPy 2.3.5 | 5 of 5 checkpoints matched the original | Lowest point −0.17721 m, relative residual 0.0062 |
| Sphere, browser WebAssembly | 150 of 150 steps matched the original driver | 218 vertices pressing on the sphere, 1,769 corrections over the run |

The two Python environments differed by approximately 1.84 mm at the final lowest point. The checks establish agreement within each runtime. They do not repeat the author's separate eight-scene comparison with NeDO.
