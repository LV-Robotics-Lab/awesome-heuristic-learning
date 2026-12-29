# What runs in the browser

[Open the demos](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#showcase) · [Read the essay](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/) · [Browse the collection](README.md)

Scroll the experiment names sideways, or use the arrows at either end. Select any instruction to show its meaning and last value. **Explain** opens the input description and all notes. Pause the program and press **Step line**. The highlighted statement shows the operation that just finished. Its value comes from the current run. **Line by line** shows every operation slowly. At playback speed the simulator can make many decisions between screen updates, so the display samples completed operations.

**Live trace** uses expanded, Python-style notation. The [runner](docs/lab/runner.js) executes local JavaScript implementations. Byte counts describe the authors’ compact programs or weights only. They exclude the expanded trace, simulator and viewer. **Original** displays source text for comparison. **Excerpt** displays a section of a longer program. **Source** links to the upstream work. Author videos and plots open separately.

## Experiments

| Experiment | What the program reads and does | Reproduction and scope |
| --- | --- | --- |
| [Pen spinning](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pen) | A [six-number reading](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?view=guide#pen) describes the pen at release. Its encoded height and two direction components set the starting tick. The hand repeats eight poses from [176 packed characters](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?line=4#pen) without further observation. | [111 of 128 drops passed](tools/pen/results.csv) using the 16 mm scene in MuJoCo WASM. Seed 845230 reached 30.74 effective turns in 60 s. Seed 845239 hit the floor at 0.97 s. |
| [Sphere rotation](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ball) | A 103 B oscillator reads simulation time alone. [Inspect any of the 21 commands](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?view=guide#ball) over one cycle. | [2.78869 turns](tools/ball/README.md) in the original 10 s loop. [Extending it to 20 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?duration=20#ball) gave 5.75509. All 210,000 controls and all 10,000 position and velocity vectors matched native Python exactly. |
| [Tabletop](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods&layout=376298603#fivedemos) | A gripper repeatedly measures noisy poses before lifting and releasing objects. Try sorting letters with [two unexpected pushes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb#fivedemos), rotating a cube with two grippers, inserting a marker or returning two earbuds to a case. | [Five Demos](tools/fivedemos/) runs the published MuJoCo scenes in 4.2.0. **Compare** reruns the two published programs from the same initial layout. |
| [MNIST](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#mnist) | A 28 × 28 image supplies the features. The [stored bytes](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?line=7#mnist) generate ten rows of weights. Draw a digit or choose one of 15 examples. | On [all 10,000 test images](tools/compact/README.md#mnist), 154 and 147 B scored 95.11% and 95.26%. The 130, 128 and 96 B Jelly programs scored 96.66%, 96.66% and 95.13%. The browser arithmetic in Node matches the original Jelly interpreter on all 30,000 decisions. |
| [Language ID](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#langid) | Enter text, check which patterns fire and select one of 20 languages to inspect its votes. | [The two original programs and the viewer](tools/compact/README.md#language-id) agree on all 2,368 rows, 2,212 correct. |
| [Speech Commands](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#commands) | Listen to one second of speech or open a local WAV. The model predicts one of twelve labels. | [NumPy and Chrome](tools/compact/README.md#speech-commands) agree on [all 6,835 spoken clips](tools/compact/speech-list.csv) in the specified test list. Both reproduce 74.7% on the ten-way test and 33.7% recall for other words. The additional noise offsets are unknown. |
| [CIFAR-100](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=wasm42&example=0&rule=42#cifar100) | Select a photo, compare eleven programs and inspect each vote. Try the same skunk with [fixed columns](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=columns1024&example=11&rule=1024#cifar100) and [distributed pairs](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?model=pairs1024&example=11&rule=1024#cifar100). A local image is center-cropped and resized to 32 × 32 in the browser. | [All eleven programs](tools/cifar100/) match the published predictions on all 10,000 test images. The Python and Wasm versions share 42 rules. The 42-rule option checks each step against the original Wasm when available. |
| [Classic control](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#classic) | [BipedalWalker](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=walker&start=1025#classic) senses foot contact, [LunarLander](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=lunar&start=1009#classic) reads pose, velocities and leg contact. Both run live Box2D at 50 Hz. The car, pole and [swing-up arm](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?env=acro&start=1033#classic) respond to simulated state. | [All 400 walker and lander runs](tools/lbg/box2d) match the published returns and lengths. Chrome and native Python agree on 287,049 steps, including all observations after each action and each reward. [MountainCar and CartPole](tools/lbg/README.md) agree with Python on all 61,281 actions and rewards. Chrome matches all 150 [Acrobot](tools/lbg/README.md#acrobot) results. Three differ in local Python. |
| [Cascaded tanks](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#tanks) | A pump feeds two tanks in series. Compare the reading of the lower sensor with [the prediction](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=759&line=9#tanks). Seeking recomputes the trajectory from initialization. The white edge and orange ring use the sensor voltage scale. The upper level is unmeasured. [Largest error](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=197#tanks) occurs at 788 seconds. | [0.218923 V RMSE](tools/compact/README.md#cascaded-tanks) over samples 50–1023. All 974 outputs and 3,896 derivatives agree with the notebook. The 80 B store [40 float16 coefficients](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sample=759&line=2#tanks). The upper tank and flow arrows are schematic. Only the lower sensor has a recorded output. |
| [MuJoCo](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#envpool) | [HalfCheetah](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=cheetah&seed=101#envpool) compares two gaits. [Stand up](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=stand#envpool) blends a timed rise with feedback. [Humanoid](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=humanoid#envpool) balances 17 motors. [Reacher](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=reach#envpool) chooses an elbow bend. [Swimmer](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=swim#envpool) steers with a travelling wave. The [single](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=pole#envpool) and double pendulums balance by feedback. | [HalfCheetah](tools/mj36/README.md) matches 10,000 steps across two policies and five starts. For six other tasks, [all 1,536 episodes](tools/envpool/README.md) reach the published step counts and outcomes, including the [fall on step 510](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=humanoid&seed=60040211#envpool). Chrome 159 matches 1,535 unrounded returns. On [one stand-up trial](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=stand&seed=60040142#envpool), Chrome and native EnvPool agree within 0.000031 points of the archive. Pushing a cart starts a separate perturbation test. |
| [19×19 Go](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go63) | Choose either color against any of the four 6.2 and 6.3 players, or let one [play both sides](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?player=63-selected#go). The 6.2 starter assigns weights to legal points. The other three use tree search. | The [four exported games](tools/go/selfplay.csv) match 1,513 native C++ moves and the four final margins. The [6.3 final program](tools/go/README.md) reproduced all 105,412 decisions against recorded Pachi moves. The 384 wins in 512 games belong to [Weng’s evaluation](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/go.csv). |

Inside MuJoCo, [Ant](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ant) compares the original 96-plan controller with [ten gaits](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=gait#ant) reconstructed from the author’s log. All 5,000 MPC decisions, applied commands and cumulative rewards match the original Python program. The browser and Python reconstructions agree on 50,000 gait steps and match the 50 historical scores and distances. [Check the two comparisons](tools/lbg/README.md#ant-planning).

The [line-by-line 6.2 starter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?move=24&line=8#go) shows how White chooses F17. Across four seeds, its 1,507 moves, scores and 545,534 weights agree with the C++ implementation. [Inspect a final board](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?move=end#go) or save the SGF.

## Controller checks outside the gallery

A decision can match the author’s implementation on a recorded observation even when the original environment is unavailable. These checks verify actions only. The gallery keeps this evidence separate from running an environment.

- [Breakout and Pong](tools/paddle/) · Python and JavaScript agree on 294 observations measured from the essay clip and 7,230 controlled Pong inputs. [Author’s recordings](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-breakout).
- [Pong](tools/pong100/) · The [three protocols](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-pong) share one reference entry. The 100-round archive contains 19 distinct policies. All 100 summary rows matched across [570 games](tools/pong100/scores.csv). All 30 final game logs matched byte for byte. A separate test compared 3,256,334 actions on 171,386 recorded observations.

## How much does the pen reading help?

[Try the wider pen](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/#grips) to isolate grip from timing. The [paired runs](tools/pen/README.md#changing-the-grip) compare both 365-byte programs at the same 17.6 mm diameter.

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
node tools/pong100/check.mjs
~~~

To open the site locally, run `node tools/preview.mjs` and visit [localhost](http://127.0.0.1:4176/). The 3D scenes require WebGL 2. The MNIST and tank viewers read pinned source files from GitHub to obtain the packed parameters. They validate the inputs and treat the remote files as data. Some other demos also retrieve optional original text. The public gallery uses [author-hosted media](data/media.json).

## Rendering and credits

The [RoboUI hand viewer](https://roboagentlab.github.io/blog/roboui/hand/) informed the separation of simulation and rendering. Our [worker](docs/lab/worker.js) steps MuJoCo and sends geometry poses to the [Three.js scene](docs/lab/studio.js). The viewer sets its own cameras, colors, hinge markers and lighting.

- [MuJoCo 4.2.0](https://www.npmjs.com/package/@mujoco/mujoco/v/4.2.0) · [Apache 2.0](docs/lab/vendor/mujoco-LICENSE.txt). The tabletop worker uses this version with the [MIT-licensed worlds and policy](docs/lab/fivedemos/LICENSE.txt).
- [MuJoCo 3.6.0](tools/mj36/README.md) · [Apache 2.0](docs/lab/vendor/mujoco-LICENSE.txt) · [libccd](docs/lab/vendor/mj36/libccd-LICENSE.txt) · [Gymnasium](docs/lab/vendor/mj36/Gymnasium-LICENSE.txt).
- [MuJoCo 3.15.0](https://www.npmjs.com/package/@mujoco/mujoco/v/3.15.0) · [Apache 2.0](docs/lab/vendor/mujoco-LICENSE.txt). The [hand solver](tools/mj315/) uses the same upstream version with explicit fused arithmetic. The WASM binaries are gzip-compressed for transfer.
- [Three.js r180](https://www.npmjs.com/package/three/v/0.180.0) · [MIT](docs/lab/vendor/three-LICENSE.txt). OrbitControls imports the local module.
- [Unitree scene](docs/lab/pen/LICENSE.txt) · [Revo3 scene](docs/lab/ball/LICENSE.txt) · [Ant](docs/lab/ant/LICENSE.txt) · [NumPy sampling](docs/lab/ant/NumPy-LICENSE.txt) · [EnvPool controllers](docs/lab/envpool/LICENSE.txt) · [Tank measurements](tools/compact/README.md#cascaded-tanks) · [MNIST credits](tools/MNIST.md)
