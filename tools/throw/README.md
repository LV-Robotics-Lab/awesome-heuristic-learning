# Can the Panda learn when to let go?

[Watch the lesson](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#one-miss) · [Original project](https://github.com/Misakago/make-it-miss/tree/9b6485bdd100982ba7b9d05c27e6cce05d2014c9) · [Every trial](results.csv)

The cup is moving sideways. A 100 Hz program reads the current pose, velocity and acceleration from the simulator, estimates how far the cup will travel before the ball reaches the rim and chooses when to start a swing. The hand opens 19 ticks into the swing. Contact with the fingers gives the ball its launch speed.

On the first attempt the ball passes the rim 122.4 mm from the cup center. The [learner](https://github.com/Misakago/make-it-miss/blob/9b6485bdd100982ba7b9d05c27e6cce05d2014c9/src/sim/learn.ts) estimates the release height and vertical speed from the first 80 ms of flight. It estimates the cup's travel from 171 earlier observations, then scores six forecasts over 120 windows from the same trajectory. The fourth-order forecast reduces the prediction error from 67.216 to 3.836 mm RMS. This is a forecast score. A catch also requires the ball to settle inside the cup for half a second.

The browser runs six paired checks in a separate MuJoCo instance. The original catches five, the new rule catches all six. On the retry the arm starts at 3.69 s instead of 3.55 s and the ball crosses 5.6 mm from center. Simply waiting 140 ms after the original trigger gives exactly the same catch here.

## Does a fixed wait transfer?

Try the same two-ball mission with the [fixed wait](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pair&revision=wait&layout=12#one-miss) and the [fitted rule](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pair&revision=after&layout=12#one-miss). Use **At release** to inspect the instant the fingers open. The fitted arm starts its swing 10 ms *earlier* than the original on this input. Its red ball crosses 0.9 mm from center. The delayed arm misses by 130.3 mm.

| Separate test starts | Original | Wait 140 ms | Fitted | Handwritten |
| --- | ---: | ---: | ---: | ---: |
| Single throw | 86/96 | 88/96 | 96/96 | 96/96 |
| Both balls retained | 98/120 | 97/120 | 105/120 | 105/120 |

Nine paired missions time out before the orange ball is released. They count as failures and have no red swing, opening or crossing. The [fixed wait](https://github.com/Misakago/make-it-miss/tree/9b6485bdd100982ba7b9d05c27e6cce05d2014c9/tools/fixed-wait) preserves the original trigger and shifts the swing by 14 ticks. The author added this comparison after scoring the two sets. The [handwritten forecast](https://github.com/Misakago/make-it-miss/blob/9b6485bdd100982ba7b9d05c27e6cce05d2014c9/src/policy/toss.ts) uses a separately calibrated launch speed and height.

## Browser reproduction

The local build uses the author's Panda geometry, renderer, MuJoCo 4.2.0 model, control programs, training example and scenario inputs. The program receives current simulated state without access to the future drive schedule. No video, stored decisions or expected scores enter the simulation. The live listing shows the active policy expressions with shorter labels for simulator calls. Instrumentation suspends the program at those calls and evaluates the same expressions in their original order. The learner runs again when you choose **Learn & retry**. The fitted comparison uses the practice flight alone and never trains on the selected test scene.

Across 864 tests Chrome matched every published outcome, swing tick, opening tick, terminal tick and failure reason. In 7 of the 828 red crossings, the offset differed at 0.001 mm precision. The largest gap was 0.459 mm in the [original program on single throw 076](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=single&revision=before&layout=76#one-miss). To isolate any effect of the trace, we compiled the author's unmodified control and simulation code separately. In the same browser it matched all 864 gallery tests and the five lesson modes exactly, including unrounded offsets. The CSV reports 100 Hz ticks. The batch also steps through each visible operation for every practice variant and both test suites' twelfth start, reading the scene and metrics at every pause. It checks those results against uninterrupted execution.

Use Python 3.10+, Node with Playwright and Chrome. Run the commands from the collection root. The build checks the [file hashes](source.json) before bundling and reuses the shared MuJoCo binary.

```sh
git clone https://github.com/Misakago/make-it-miss.git /tmp/make-it-miss
git -C /tmp/make-it-miss checkout 9b6485bdd100982ba7b9d05c27e6cce05d2014c9
npm install --prefix /tmp/throw-build --ignore-scripts --save-exact three@0.188.0 esbuild@0.27.3
python3 tools/throw/prepare.py /tmp/make-it-miss /tmp/throw-build
node tools/preview.mjs 4291
```

From a second terminal at the same root run

```sh
HP_BROWSER=chrome node tools/throw/ui.mjs http://127.0.0.1:4291/
HP_BROWSER=chrome node tools/throw/batch.mjs http://127.0.0.1:4291/ all > /tmp/throw.jsonl
python3 tools/throw/report.py /tmp/make-it-miss /tmp/throw.jsonl
python3 tools/throw/prepare.py /tmp/make-it-miss /tmp/throw-build /tmp/plain-throw.mjs
HP_BROWSER=chrome node tools/throw/reference.mjs /tmp/plain-throw.mjs /tmp/throw.jsonl
```

The [original notices and license](../../docs/lab/throw/) accompany the adapted source, model and renderer.
