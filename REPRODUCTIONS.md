# What runs in the browser

[Open the demos](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#showcase) · [Read the essay](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/) · [Browse the collection](README.md)

Scroll the experiment names sideways, or use the arrows at either end. Select any instruction to show its meaning and last value. **Explain** opens the input description and all notes. Pause the program and press **Step line**. The highlighted statement shows the operation that just finished. Its value comes from the current run. **Line by line** shows every operation slowly. At playback speed the simulator can make many decisions between screen updates, so the display samples completed operations.

**Live trace** uses expanded, Python-style notation. The [runner](docs/lab/runner.js) executes local JavaScript implementations. Byte counts describe the authors’ compact programs or weights only. They exclude the expanded trace, simulator and viewer. **Original** displays source text for comparison, **Excerpt** displays a section of a longer program and **Formula** shows the mathematical rule. **Source** links to the upstream work. Author videos and plots open separately.

## Experiments

| Experiment | What the program reads and does | Reproduction and scope |
| --- | --- | --- |
| [Pen spinning](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pen) | A [six-number reading](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?view=guide#pen) describes the pen at release. Its encoded height and two direction components set the starting tick. The hand repeats eight poses from [176 packed characters](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?line=4#pen) without further observation. | [111 of 128 drops passed](tools/pen/results.csv) using the 16 mm scene in MuJoCo WASM. Seed 845230 reached 30.74 effective turns in 60 s. Seed 845239 hit the floor at 0.97 s. |
| [Sphere rotation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ball) | A 103 B oscillator reads simulation time alone. [Inspect any of the 21 commands](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?view=guide#ball) over one cycle. | [5.73563 turns](tools/ball/README.md) about the world Z axis in 20 s. The maximum absolute difference from NumPy across 210,000 control values was 4.44 × 10⁻¹⁶. |
| [Tabletop](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods&layout=376298603#fivedemos) | A gripper repeatedly measures noisy poses before lifting and releasing objects. Try sorting letters with [two unexpected pushes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb#fivedemos), rotating a cube with two grippers, inserting a marker or returning two earbuds to a case. | [Five Demos](tools/fivedemos/) runs the published MuJoCo scenes in 4.2.0. **Compare** reruns policies from the same initial layout. The two intermediate earbud variants are our controls. |
| [MNIST](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#mnist) | A 28 × 28 image supplies the features. The [stored bytes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?line=7#mnist) generate ten rows of weights. Draw a digit or choose one of 15 examples. | On [all 10,000 test images](tools/compact/README.md#mnist), 154 B, 147 B and 130 B scored 95.11%, 95.26% and 96.66%. The last uses the Jelly code page. All three checks used the browser arithmetic in Node. |
| [CIFAR-100](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=wasm42&example=0&rule=42#cifar100) | Select a photo, compare five programs and inspect the class mask behind each vote. A local image is center-cropped and resized to 32 × 32 in the browser. | [All five decision streams](tools/cifar100/) match the published test predictions. The 42-rule option checks each step against the original Wasm when available. |
| [Cascaded tanks](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#tanks) | A pump feeds two tanks in series. Compare the reading of the lower sensor with [the prediction](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=759&line=9#tanks). Seeking recomputes the trajectory from initialization. | [0.218923 V RMSE](tools/compact/README.md#cascaded-tanks) over samples 50–1023. The 80 B store [40 float16 coefficients](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=759&line=2#tanks). The upper tank and flow arrows are schematic. Only the lower sensor has a recorded output. |
| [Ant](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ant) | Heading and joint measurements adjust a repeating leg rhythm. | The [published rhythmic gait](tools/ball/GYM.md#ant-walking) reaches x = 28.50 m from a fixed start in 15 s. The original recording also uses a planner. |
| [Double pendulum](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#envpool) | The controller reads cart position and speed, two hinge angles and two rates every 50 ms. | The [EnvPool feedback rule](tools/ball/GYM.md#double-pendulum-balance) keeps the tip at least 1.173 m high in a fixed 15 s run. Push the cart to test recovery. |
| [Symbolic control](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#dsp) | The pole angle and angular velocity determine the next push every 20 ms. | Both [published CartPole formulas](tools/compact/README.md#deep-symbolic-policy) complete 1,000 steps from the chosen initial state. The uncontrolled pole crosses the limit on step 27. |
| [Play Go · 6.3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go63) | Choose either color. The released C++ program evaluates your current position and searches for its reply in a Web Worker. Inspect the initial weights, final counts and simulations. | [Build and verification](tools/go/README.md). With the original 36.5 MB model and recorded opponent moves, Chrome [matched all 105,412 decisions](tools/go/verification.csv). The 384 wins in 512 games against Pachi 500 are from the [author’s evaluation](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/go.csv). |
| [Breakout](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?frame=138#breakout) | Estimate where the ball will land before it hits a wall. The white trace comes from Weng’s video and the orange trace comes from the running controller. | The browser runs the raw-screen rule on measurements of all 294 frames. The [comparison](tools/paddle/) checks the commands and four internal signals against the published Python controller. The demo never runs an Atari ROM. |
| [Pong](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pong) | Change the height and slope of an incoming ball and observe the controller’s target. | A coordinate probe for the [EnvPool v1.4.0 policy](tools/paddle/). The Python and browser controllers agree on 7,230 synthetic observations. |
| [Pong · 100 rounds](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?game=0&round=1&frame=58#pong100) | Scrub the 100 archives or jump to the next code change. Replay any rule on the same recorded ball and paddle state as the final policy. | [19 distinct programs](tools/pong100/) across 171,386 steps. Actions are recomputed locally. Future observations and match margins are from the original logs. |
| [Go · 6.2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go) | The current board, liberties and seeded noise determine the next move. [See why White picks F17](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?move=24&line=8#go). | The [6.2 starter](tools/go/README.md) plays the first 24 moves. All 96 moves and 34,656 intersection counts across four seeds agree with C++. The essay’s tournament results belong to a different, fitted player. |
| [Code as Policies](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#cap) | Shape and size commands generate a sequence of waypoints. | The [released drawing programs](tools/cap/README.md) produce a hexagon, its bisector and scaled copies. The check covers waypoint geometry. Model generation and physical arm motion are outside the demo. |
| [FunSearch](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#funsearch) | The item size and free capacities determine a score from a table of gap ranges. | The [released rule](tools/packing/README.md) used 204 bins on the OR3 stream. Every placement agrees with Python. |
| [EoH](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#eoh) | A formula scores how much room each placement would leave. | The [released rule](tools/packing/README.md) used 217 bins on the same stream. Every placement agrees with Python. Both demos run the resulting rules independently of the original search. |
| [SINDy](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#sindy) | Identify the equations from a trajectory and then predict from a different starting point. | The browser generates 5,000 Lorenz samples at 2 ms intervals and fits a quadratic library to central differences. Thresholded regression with a final least-squares fit recovers all seven terms within 0.008 of the true coefficients. A new initial state tests the fit. [PySINDy example](https://github.com/dynamicslab/pysindy/blob/c4421fcec275c8f4cc5c1e93bebb961b212067ae/examples/1_feature_overview/example.py) |
| [PySR](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pysr) | Two inputs feed each candidate expression. A separate option refits coefficients. | Evaluate [tutorial expressions](https://github.com/astroautomata/PySR/blob/a306393b1888d72fefab6c44b8ba3246a7c8fa67/README.md) on 401 points. The final option fits three coefficients to 128 generated examples, recovering 1, 2.5382 and −0.5. The Julia search is outside this example. |

## How much does the pen reading help?

[Read the pen once](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845230#pen) or [start at tick 13](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=845230&phase=13#pen). The hand moves immediately in both runs. Only the initial offset in its 48-tick cycle changes.

| Paired 16 mm drops | Read once | Fixed at tick 13 | Difference |
| --- | ---: | ---: | ---: |
| [Selection](tools/pen/selection.csv) | 111/128 (86.72%) | 61/128 (47.66%) | 39.06 points |
| [Fresh validation](tools/pen/validation.csv) | 894/1,024 (87.30%) | 417/1,024 (40.72%) | 46.58 points |

We selected tick 13 by trying [all 48 starts](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/#phase-sweep) on identical drops and then held it fixed for validation. All 1,216,512 first-cycle target angles matched Python across the two sets. In the [native CPU check](tools/pen/README.md#native-cross-check), the original passed one extra validation seed, 1845776. All other pass flags agreed. The table reports the site’s MuJoCo WebAssembly build running in Node. [Weng’s 1,024-drop result](https://trinkle23897.github.io/beating-neural-nets/#en-appendix-unitree) comes from a separate experiment. Contact dynamics can vary across builds.

## Reference material

Two essays describe the research question and the experiments. The collection links to both original texts. [Breakout, Montezuma’s Revenge and ViZDoom](README.md#game-playing) retain their original recordings and code references. Running those environments also requires game engines and assets. The [released ImageNet system](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/imagenet/6.3/model/model.py#L169-L221) uses PyTorch, CUDA and a separate model file. The [RHO project](https://rho-robotics.github.io/) links to an optimizer. We could not verify a released, fixed policy for the specific CaP-Bench task.

## Run the checks

Use Node.js 22.18 or later. Run the following from the repository root. The compact verification downloads the [source inputs and full test set](tools/compact/README.md) unless you give it a directory containing those files.

~~~sh
node tools/pen/check.mjs
node tools/pen/evaluate.mjs
node tools/pen/evaluate.mjs --tick=13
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

- [MuJoCo 4.2.0](https://www.npmjs.com/package/@mujoco/mujoco/v/4.2.0) · [Apache 2.0](docs/lab/vendor/mujoco-LICENSE.txt). The tabletop worker uses this version with the [MIT-licensed worlds and policy](docs/lab/fivedemos/LICENSE.txt).
- [MuJoCo 3.15.0](https://www.npmjs.com/package/@mujoco/mujoco/v/3.15.0) · [Apache 2.0](docs/lab/vendor/mujoco-LICENSE.txt). The WASM binary is gzip-compressed for transfer.
- [Three.js r180](https://www.npmjs.com/package/three/v/0.180.0) · [MIT](docs/lab/vendor/three-LICENSE.txt). OrbitControls imports the local module.
- [Unitree scene](docs/lab/pen/LICENSE.txt) · [Revo3 scene](docs/lab/ball/LICENSE.txt) · [Ant](docs/lab/ant/LICENSE.txt) · [Double pendulum](docs/lab/envpool/LICENSE.txt) · [Packing rules](docs/lab/packing/NOTICE.txt) · [Tank measurements](tools/compact/README.md#cascaded-tanks) · [MNIST credits](tools/MNIST.md)
