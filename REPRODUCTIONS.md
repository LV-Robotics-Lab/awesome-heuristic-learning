# What runs in the browser

[Open the demos](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#showcase) · [Read the essay](https://lv-robotics-lab.github.io/awesome-heuristic-policy/essay/) · [Browse the collection](README.md)

Select a program, pause it and press **Step line**. The highlighted statement shows the operation that just finished. Its value comes from the current run. **Line by line** shows every operation slowly. At playback speed the simulator can make many decisions between screen updates, so the display samples completed operations.

**Live trace** uses expanded, Python-style notation. The [runner](docs/lab/runner.js) executes local JavaScript implementations. Byte counts describe the authors’ compact programs or weights only. They exclude the expanded trace, simulator and viewer. **Original** displays source text for comparison, **Excerpt** displays a section of a longer program and **Formula** shows the mathematical rule. **Source** links to the upstream work. Author videos and plots open separately.

## Four starting points

| Experiment | What changes on screen | Independent check |
| --- | --- | --- |
| [Pen spinning](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#pen) | A release observation sets the phase of eight poses. Try seeds 845230 and 845239 with the same 365 B policy. | [111 of 128 drops passed](tools/pen/results.csv) using the 16 mm scene in MuJoCo WASM. Seed 845230 reached 30.74 effective turns in 60 s. Seed 845239 hit the floor at 0.97 s. |
| [Sphere rotation](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#ball) | A 103 B oscillator drives 21 joints without reading sphere motion. | [5.73563 turns](tools/ball/README.md) about the world Z axis in 20 s. The maximum absolute difference from NumPy across 210,000 control values was 4.44 × 10⁻¹⁶. |
| [MNIST](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#mnist) | Draw a digit or choose one of 15 examples. Switch programs to recompute ten class scores. | On [all 10,000 test images](tools/compact/README.md#mnist), 154 B, 147 B and 130 B scored 95.11%, 95.26% and 96.66%. The last uses the Jelly code page. All three checks used the browser arithmetic in Node. |
| [Cascaded tanks](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#tanks) | A pump feeds two tanks in series. Compare measured and predicted lower-tank voltages. Seeking recomputes the trajectory from initialization. | [0.218923 V RMSE](tools/compact/README.md#cascaded-tanks) over samples 50–1023. The 80 B are 40 float16 coefficients. The upper tank and flow arrows are schematic. Only the lower sensor has a recorded output. |

The [pen checks](tools/pen/README.md) compare all 135,168 target angles over the first cycle of the 128 CPU seeds with the Python policy. We ran all 128 drops in Node with the same WebAssembly module as the site. Two terminal outcomes were also checked against the native CPU evaluator. [Jiayi Weng’s 1,024-drop experiment](https://trinkle23897.github.io/beating-neural-nets/#en-appendix-unitree) uses a separate evaluation setup. Contact dynamics can vary across builds.

[Choose the phase at release](https://lv-robotics-lab.github.io/awesome-heuristic-policy/?seed=845231#pen) or [fix it to the first drop](https://lv-robotics-lab.github.io/awesome-heuristic-policy/?seed=845231&phase=fixed#pen). Our [paired experiment](tools/pen/fixed-phase.csv) found 111 passes with the original observation and 28 with this one untuned phase. The [robotics section](https://lv-robotics-lab.github.io/awesome-heuristic-policy/essay/#robotics) explores why the same motion can succeed or fail depending on where it starts.

## More demos

| Experiment | Runnable scope and check |
| --- | --- |
| [Ant](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#ant) | The [published rhythmic gait](tools/ball/GYM.md#ant-walking) reaches x = 28.50 m from a fixed start in 15 s. The original recording also uses a planner. |
| [Double pendulum](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#envpool) | The [EnvPool feedback rule](tools/ball/GYM.md#double-pendulum-balance) keeps the tip at least 1.173 m high in a fixed 15 s run. Push the cart to test recovery. |
| [Symbolic control](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#dsp) | Both [published CartPole formulas](tools/compact/README.md#deep-symbolic-policy) complete 1,000 steps from the chosen initial state. The uncontrolled pole crosses the limit on step 27. |
| [Go](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#go) | The [6.2 starter](tools/go/README.md) plays the first 24 moves. All 96 moves and 34,656 intersection counts across four seeds agree with C++. The essay’s tournament results belong to a different, fitted player. |
| [Code as Policies](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#cap) | The [released drawing programs](tools/cap/README.md) produce a hexagon, its bisector and scaled copies. The check covers waypoint geometry. Model generation and physical arm motion are outside the demo. |
| [FunSearch](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#funsearch) and [EoH](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#eoh) | The [two published rules](tools/packing/README.md) use 204 and 217 bins respectively on the same OR3 stream. Every placement agrees with the corresponding Python rule. The search that discovered each rule is separate. |
| [SINDy](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#sindy) | The browser generates 5,000 Lorenz samples at 2 ms intervals and fits a quadratic library to central differences. Thresholded regression with a final least-squares fit recovers all seven terms within 0.008 of the true coefficients. A new initial state tests the fit. [PySINDy example](https://github.com/dynamicslab/pysindy/blob/c4421fcec275c8f4cc5c1e93bebb961b212067ae/examples/1_feature_overview/example.py) |
| [PySR](https://lv-robotics-lab.github.io/awesome-heuristic-policy/#pysr) | Evaluate [tutorial expressions](https://github.com/astroautomata/PySR/blob/a306393b1888d72fefab6c44b8ba3246a7c8fa67/README.md) on 401 points. The final option fits three coefficients to 128 generated examples, recovering 1, 2.5382 and −0.5. The Julia search is outside this example. |

## Reference material

Two essays describe the research question and the experiments. The collection links to both original texts. [Breakout, Montezuma’s Revenge and ViZDoom](README.md#game-playing) retain their original recordings and code references. Running those environments also requires game engines and assets. The [released ImageNet system](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/imagenet/6.3/model/model.py#L169-L221) uses PyTorch, CUDA and a separate model file. The [RHO project](https://rho-robotics.github.io/) links to an optimizer. We could not verify a released, fixed policy for the specific CaP-Bench task.

## Run the checks

Use Node.js 22.18 or later. Run the following from the repository root. The compact verification downloads the [source inputs and full test set](tools/compact/README.md) unless you give it a directory containing those files.

~~~sh
node tools/pen/check.mjs
node tools/pen/evaluate.mjs
node tools/pen/fixed-phase.mjs
node tools/ball/check.mjs
node tools/ball/check_gym.mjs
node tools/compact/verify.mjs
node tools/go/check.mjs
node tools/cap/check.mjs
node tools/packing/check.mjs
node tools/equations/check.mjs
~~~

To open the site locally, run `node tools/preview.mjs` and visit [localhost](http://127.0.0.1:4176/). The 3D scenes require WebGL 2. The MNIST and tank viewers read pinned source files from GitHub to obtain the packed parameters. They validate the inputs and treat the remote files as data. Some other demos also retrieve optional original text. The public gallery uses [author-hosted media](data/media.json).

## Rendering and credits

The [RoboUI hand viewer](https://roboagentlab.github.io/blog/roboui/hand/) informed the separation of simulation and rendering. Our [worker](docs/lab/worker.js) steps MuJoCo and sends geometry poses to the [Three.js scene](docs/lab/studio.js). The viewer sets its own cameras, colors, hinge markers and lighting.

- [MuJoCo 3.15.0](https://www.npmjs.com/package/@mujoco/mujoco/v/3.15.0) · [Apache 2.0](docs/lab/vendor/mujoco-LICENSE.txt). The WASM binary is gzip-compressed for transfer.
- [Three.js r180](https://www.npmjs.com/package/three/v/0.180.0) · [MIT](docs/lab/vendor/three-LICENSE.txt). OrbitControls imports the local module.
- [Unitree scene](docs/lab/pen/LICENSE.txt) · [Revo3 scene](docs/lab/ball/LICENSE.txt) · [Ant](docs/lab/ant/LICENSE.txt) · [Double pendulum](docs/lab/envpool/LICENSE.txt) · [Packing rules](docs/lab/packing/NOTICE.txt) · [Tank measurements](tools/compact/README.md#cascaded-tanks) · [MNIST credits](tools/MNIST.md)
