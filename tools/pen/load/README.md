# When should the hand smooth the motion?

[17.5 g](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?mass=17.5&seed=23660003#kori-load) · [70 g](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?mass=70&seed=23660003#kori-load) · [Study](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/extensions/pen_load) · [Base policy](https://github.com/Trinkle23897/beating-neural-nets/tree/e474aa969ba603e232554e2f2ac97b1f5824fb5d/unitree)

Follow seed **23660003** and change only the mass. At 17.5 g the pen slips out with **Always slow** and stays in with **Always smooth**. At 70 g the choice reverses. Use **Run to end** to check the outcome. These two examples illustrate the decision. The table below includes every release, including the drops.

## What the hand can sense

The base program reads a release vector once. The pen’s height and orientation set the phase of an eight-pose cycle. Each pose contains 22 joint targets. The first 48 commands span 0.96 s. Each command advances four 5 ms MuJoCo steps with speed-dependent friction.

Both alternatives then stretch a pose from 120 to 140 ms. Smooth also averages each new command with the *previous unaveraged* one. To choose between them, the controller compares the fingers to an empty hand following the same motion. It takes the median absolute difference across 22 joint angles at times 10 through 47, a total of 836 readings. Below 0.00250 rad it chooses Smooth. Otherwise it chooses Slow. The controller never reads the mass. It makes this decision once.

- **Recorded sensor** uses the median published for that release and mass. Only the scalar observation comes from the measurements. The hand, contacts, choice and outcome run locally.
- **Live sensor** simulates a second hand with the pen placed out of reach. It measures both states before each command and adds independent Gaussian noise with a standard deviation of 0.0015 rad to the loaded hand. The original noise draws are unavailable. For repeatable comparisons each release uses the same new noise at all three masses. The stream comes from NumPy `default_rng([seed, 50])`.
- **Always slow** and **Always smooth** force one alternative without using either reading. The packed positions, release and physics stay fixed.

## Matched trials

A pass needs contact, at least ten net effective rotations in either direction over 60 s, no drop and no simulator warning. The three masses share 64 starts. The first three rows reproduce the [published measurements](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/pen_load/measurements.csv).

| Motion | 17.5 g | 35 g | 70 g | Total |
| --- | ---: | ---: | ---: | ---: |
| Slow | 46 | 60 | 57 | 163 / 192 |
| Smooth | 55 | 59 | 47 | 161 / 192 |
| Recorded | 53 | 59 | 56 | 168 / 192 |
| Live sensor, new noise | 53 | 60 | 57 | 170 / 192 |

The archived selector gains five successes over always choosing Slow, all from its performance on the lighter pen. The data leave open whether the gain generalizes. These are paired starts across masses. The 192 combinations do not represent 192 independent releases.

In Chrome, all 768 runs matched Python on the full command digest, first touch, first contact with the floor and pass or fail. The largest absolute difference in signed turns was 0.02126 revolutions or less. With the new noise, the two implementations agreed on all 192 choices and their medians differed by less than 1.49 × 10⁻¹⁴ rad. The 768 checks reuse the same 64 releases, including both possible settings of the decision.

[Per-trial results](results.csv) · [Summary](checks.json)

The reference uses the upstream Python policy, release generator and evaluator. Of the 64 release observation digests, 51 match the archive byte for byte. All 384 forced trials agree with the archive on first contact, drop time and verdict. The maximum absolute difference in signed turns is below 10⁻¹². The web version changes the pen mass and principal inertia together, using byte differences between recompiled MuJoCo models. Each model is verified against its own SHA-256. Only the inputs and sensor draws go into the simulation. The stored trial results are for comparison.

## Repeat the comparison

Use Python 3.12, NumPy 2.2.6, MuJoCo 3.15.0, Node, Playwright and Chrome. From the gallery repository, set `UNITREE` to the upstream `unitree` directory and `LOAD` to `extensions/pen_load` at the two pinned revisions above. Serve `docs/` at the URL below. The preparation step is optional when using the checked-in inputs.

```sh
mkdir -p /tmp/pen-load
python tools/pen/load/prepare_mass.py "$UNITREE" "$LOAD"
python tools/pen/load/native.py "$UNITREE" "$LOAD" > /tmp/pen-load/native.csv
python tools/pen/load/sensor.py "$UNITREE" "$LOAD" > /tmp/pen-load/sensor.csv
node tools/pen/load/check.mjs http://127.0.0.1:4291/ > /tmp/pen-load/chrome.csv
python tools/pen/load/report.py /tmp/pen-load "$LOAD/measurements.csv" --out /tmp/pen-load
HP_BROWSER=chrome node tools/pen/load/screen.mjs http://127.0.0.1:4291/
```

The headless comparison runs the gallery module without the renderer. It hashes 3,000 × 22 command values as little-endian float64 and checks both decision paths and both forced schedules. The screen test separately exercises the gallery worker, buttons, trace and scene in both languages. It includes the light and heavy counterexamples.
