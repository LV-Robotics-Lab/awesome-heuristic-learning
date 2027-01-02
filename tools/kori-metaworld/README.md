# Holding a result in Meta-World

[Open the first successful push](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kmTask=stick-push&kmVersion=v1&kmSeed=10000&kmCue=first#kori-metaworld) · [Compare the scripted expert](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?kmTask=stick-push&kmVersion=expert&kmSeed=10000&kmCue=end#kori-metaworld) · [Source and protocol](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/metaworld/USAGE.md)

The expert and V1 first succeed on step 73 of seed 10000. The expert keeps pushing. V1 waits until the cup gets within 45 mm of the goal along X, saves the hand position and aims 23 mm back and 15 mm up. It damps that correction using the hand’s change in position. Across all 32 starts the expert succeeds at least once but fails at the end. V1 maintains success over the last 50 actions on all 32 starts.

## Run the comparison

Choose a task, a controller and a start. **First hit** jumps to the first successful check, or to the end if the controller never succeeds. **Last 50** jumps to step 451. The strip turns green on successful steps. The last counter shows the current streak within steps 451–500. A trial can pass on the last step even after breaking that streak.

The virtual hand target moves up to 1 cm per axis per action. The numbers below the scene are the controller's four raw commands. The bars show their range after clipping to ±1. Positive grip closes the fingers. The green ring marks the world-space goal. The distance display uses the task's own tracked point and may be only one part of its success test.

**By line** advances through actual decisions, calls, simulator updates and checks. The arm moves when MuJoCo advances. **Calls** lists visits in order, including nested calls and repeated source lines. Choose one to see that instant. **Original** shows the associated Python source or the browser environment code. A stick policy can delegate to the expert while the gripper approaches the tool.

Use `kmTask`, `kmSeed` and `kmVersion` before `#kori-metaworld`. Optional `kmStep=1` through `kmStep=500` opens a completed action. It takes precedence over `kmCue=first` or `kmCue=end`. Add `lang=zh` for Chinese.

| Task | Seeds | Controllers | Default |
| --- | --- | --- | --- |
| `stick-push` | 10000–10031 | expert, v1 | v1 |
| `stick-pull` | 60000–60063 | expert, v3, v5 | v5 |
| `box-close` | 30000–30047 | expert, v3 | v3 |
| `pick-place-wall` | 10000–10031 | expert, v1 | v1 |
| `shelf-place` | 10000–10031 | expert, v1 | v1 |
| `peg-insert-side` | 10000–10031 | expert, v1, v2 | v2 |
| `assembly` | 10000–10031 | expert, v1, v2 | v2 |
| `disassemble` | 11000–11031 | expert, v1, v2, v3 | v3 |
| `peg-depth` | 60000–60031 | expert, v1, v2 | v2 |

The last group uses a second set of starts for side insertion. Its expert is the stock Meta-World controller. The published comparison called `push` continues at full force and is only available as scores.

## What runs

[The four project controllers](https://github.com/koriyoshi2041/heuristic-learning-experiments/tree/1eee18e784b768a96a762386da5f245502f4fa72/extensions/metaworld) and [eight Meta-World experts](https://github.com/Farama-Foundation/Metaworld/tree/7ea2b501c4a698c8533cdc55a396fe2734e2649d/metaworld/policies) are included as [Python source](../../docs/lab/kori-metaworld/source/). [translate.py](translate.py) emits executable JavaScript from their Python syntax trees with line numbers, preserving the source branches and action precision. The port specializes the small set of NumPy operations used here. It inlines the experts' proportional move operation and the four slots of the Action container. [actor.js](../../docs/lab/kori-metaworld/actor.js) initializes the selected controller and resolves inherited methods.

The worker receives a goal-observable reset from Meta-World 3.1.1. Each binary reset includes the initial 39-element observation, time, stick height, joint state, solver warm start, actuator controls, virtual hand pose and per-reset model fields. The controller reads current and previous state plus the goal. It computes four new commands at 80 Hz. [environment.js](../../docs/lab/kori-metaworld/environment.js) advances MuJoCo 3.3.0 in WebAssembly by five 2.5 ms steps, builds the next observation and evaluates the task. No actions, future states or scores ship with a start.

The simulation uses the original models and meshes. Texture references are removed and the Three.js view supplies its own materials, lighting, cameras and goal markers. A separate MuJoCo data instance derives visual transforms. The stick-push check reads both pads' contact forces. Its WebAssembly layout comes from [abi.c](abi.c) and must be rechecked if the shared `mj330` runtime changes.

## Verification

[verified.json](verified.json) records per-controller counts and individual disagreements. Each episode runs all 500 actions. `ever` requires any successful action, `first` records its one-based index or zero, `final` checks step 500, and `last50` requires every step from 451 through 500.

- The native rerun matched all four metrics in 704 published rows. The remaining 240 of [944 rows](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/metaworld/scores.csv) describe `hold`, `upstream` or `push` comparisons without corresponding runnable implementations in the pinned directory. They are omitted from the controls. Running the released policies on additional starts and versions contributes 192 more trials.
- On identical native observations, all 448,000 four-component actions across 896 trials matched exactly. Initial observations also matched. Independent closed-loop runs agreed on the three binary outcomes in 892 trials and the first successful step in 894. Across all steps, 1,787 success flags differed. Small state differences can grow substantially after contact. The report includes maximum hand, object and command differences for each version.
- All 336 starts under the default versions agreed on every success flag and held for all final 50 actions. Poses can still differ. These are the published starts, with no claim about new seeds or hardware.

| Controller | Seed | Native | Chrome |
| --- | --- | --- | --- |
| Pull, expert | 60015 | First hit on step 373 | No hit |
| Pull, expert | 60038 | Last 50 successful | Finished successfully with a broken streak |
| Pull, expert | 60051 | First hit on step 122 | First hit on step 121 |
| Pull, v3 | 60047 | Finished and held | Lost the target |
| Close box, expert | 30047 | Finished and held | Lost the target |

[trace.json](trace.json) covers the first start of all 24 task and controller combinations plus the five cases above. The [worker check](trace.mjs) compares all 14,500 decisions against a separate browser simulation, including all rendered transforms, decoded inputs, actions and grades. It also checks call ownership, source lines and the absence of premature frame or score changes over 378,542 stops. [The page check](ui.mjs) exercises the same 29 trials through the gallery, both languages, jump controls, source navigation, camera selection, reset and narrow screens.

## Rebuild

From the repository root, set `KORI` to a Git checkout containing commit `1eee18e784b768a96a762386da5f245502f4fa72` of [heuristic-learning-experiments](https://github.com/koriyoshi2041/heuristic-learning-experiments). Use a temporary directory for native trajectories. The scripts regenerate the distributed files in this checkout.

```sh
work="$(mktemp -d)"
tools="$PWD/tools/kori-metaworld"
python3.12 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install metaworld==3.1.1 mujoco==3.3.0 numpy==2.6.0 scipy==1.18.1 gymnasium==1.4.0
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
mkdir "$work/data"
(cd "$work/data" && nice -n 12 "$py" -B "$tools/native.py" "$KORI")
"$py" -B "$tools/pack.py"
"$py" -B "$tools/translate.py"
```

Serve `docs` at `http://127.0.0.1:4325/` in a separate terminal with `python3 -m http.server 4325 --directory docs`. For a different address set `BASE` including its trailing slash. Install Chrome and make `playwright-core` available to Node. Then run the checks in the original terminal.

```sh
nice -n 12 node "$tools/compare.mjs" "$work/data"
nice -n 12 node "$tools/trace.mjs" "$work/trace.json"
nice -n 12 node "$tools/ui.mjs"
```

The browser loads only the gallery files. During the comparison, Playwright also serves the native observations and actions from the temporary directory to a separate comparison page. The native data never enter the gallery worker.

[Project license](../../docs/lab/kori-metaworld/LICENSE.txt) · [Meta-World license](../../docs/lab/kori-metaworld/LICENSE-MetaWorld.txt)
