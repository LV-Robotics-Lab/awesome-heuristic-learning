# How much friction does a finger need?

On [release 845230 at ×1](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=1.0&seed=845230#pen), the pen makes 30.74 effective turns in a minute. [At ×0.2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845230#pen) it hits the floor at 16.390 s. Both runs begin at tick 36 and send identical joint targets up to the drop.

[Jiayi Weng's 365-byte program](https://github.com/Trinkle23897/beating-neural-nets/tree/main/unitree) reads the release once. A clock takes over after that. [NanguangChou's experiment](https://github.com/NanguangChou/unitree-pen-spin-reproduction/tree/a21b32908e93a34159a15c2d13cbba803dfc066d) scales static and kinetic friction loss inside all 22 finger joints. The pen's surface, 16 mm diameter, controller and release distribution stay fixed. A pass requires contact with the hand, a full 60 s off the floor and at least 10 effective turns.

## Matched releases

Each row uses the same 128 seeds from 845230 through 845357. Each link opens a fresh simulation. The final two columns show every disagreement in the two runs recorded here. The browser, hardware and numerical path can affect a long contact sequence.

<!-- paired-runs -->

| Joint loss | Native passes | Chrome passes | Only native passed | Only Chrome passed |
| --- | ---: | ---: | --- | --- |
| [×1.0](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=1.0&seed=845230#pen) | 111 | 111 | — | — |
| [×0.9](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.9&seed=845230#pen) | 114 | 114 | — | — |
| [×0.8](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.8&seed=845230#pen) | 112 | 112 | — | — |
| [×0.7](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.7&seed=845230#pen) | 110 | 110 | — | — |
| [×0.6](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.6&seed=845230#pen) | 99 | 102 | — | [845249](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.6&seed=845249#pen) · [845268](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.6&seed=845268#pen) · [845324](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.6&seed=845324#pen) |
| [×0.5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.5&seed=845230#pen) | 87 | 90 | — | [845233](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.5&seed=845233#pen) · [845338](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.5&seed=845338#pen) · [845347](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.5&seed=845347#pen) |
| [×0.4](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.4&seed=845230#pen) | 73 | 71 | [845272](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.4&seed=845272#pen) · [845283](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.4&seed=845283#pen) · [845305](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.4&seed=845305#pen) · [845334](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.4&seed=845334#pen) | [845268](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.4&seed=845268#pen) · [845325](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.4&seed=845325#pen) |
| [×0.3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.3&seed=845230#pen) | 48 | 53 | [845289](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.3&seed=845289#pen) | [845269](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.3&seed=845269#pen) · [845320](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.3&seed=845320#pen) · [845326](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.3&seed=845326#pen) · [845335](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.3&seed=845335#pen) · [845341](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.3&seed=845341#pen) · [845346](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.3&seed=845346#pen) |
| [×0.2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845230#pen) | 40 | 41 | [845240](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845240#pen) · [845277](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845277#pen) · [845311](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845311#pen) | [845295](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845295#pen) · [845305](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845305#pen) · [845324](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845324#pen) · [845344](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.2&seed=845344#pen) |

<!-- end-paired-runs -->

[Release 845249 at ×0.6](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?jointDrag=0.6&seed=845249#pen) illustrates the difference. Both start at tick 8. Native MuJoCo registers a floor hit at control tick 2866 after 29.43 turns. Chrome finishes with 30.82 turns. [Compare individual trials](pairs.csv) before relying on rounded averages.

## Reproduce

Both runs use MuJoCo 3.15.0. The [reference simulator](https://github.com/NanguangChou/unitree-pen-spin-reproduction/blob/a21b32908e93a34159a15c2d13cbba803dfc066d/tools/sim.py#L40-L98) promotes the friction limits to float64 before taking the difference. The gallery follows this convention for all nine multipliers, including ×1. The ordinary pen demo keeps the original float32 subtraction. A control tick spans four 5 ms physics steps.

From the repository root, install NumPy 2.2.6 and mujoco 3.15.0 in an isolated Python environment. Start the preview with `node tools/preview.mjs 4292`. Use Chrome and Playwright in a second terminal. The recorded Chrome run used 159.0.8154.113 with fused arithmetic.

```sh
git clone https://github.com/NanguangChou/unitree-pen-spin-reproduction.git /tmp/pen-friction
git -C /tmp/pen-friction checkout a21b32908e93a34159a15c2d13cbba803dfc066d
cd tools/pen/drag
python native.py /tmp/pen-friction > native.csv
node browser.cjs http://127.0.0.1:4292/ > chrome.csv
python compare.py /tmp/pen-friction/report/results.json
node ui.mjs
```

[Native logs](native.csv) record `end_tick` as the index of the first floor sample divided by four and rounded down, or 3000 for a full run. [Chrome logs](chrome.csv) record `seconds` at termination and `start_tick` as the controller's offset in its 48-tick cycle. [The upstream report](https://github.com/NanguangChou/unitree-pen-spin-reproduction/blob/a21b32908e93a34159a15c2d13cbba803dfc066d/report/results.json) supplies totals for all nine settings and individual results for ×1 to ×0.6. The comparison checks all nine native totals and those 640 individual outcomes, including turn counts to published precision. For ×0.5 through ×0.2 only the upstream totals are available. Run `python compare.py` to compare the two saved CSVs offline.
