# Walker2d-v5 · travisergodic

[Run in the browser](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-run&seed=1000#envpool) · [中文演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&control=walker&policy=cpg-walk&seed=1000&walkerCue=touch#envpool) · [Original project](https://github.com/travisergodic/mojoco-heuristic-learning/tree/adcd17a3662230efa7108d950cb9a1beccc01262) · [Per-seed results](trials.csv) · [Summary](summary.json)

## Does a foot strike change the next step?

Start with [Walk at the first touchdown](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-walk&seed=1000&walkerCue=touch#envpool). At 0.056 s, the controller estimates that the right foot has landed. It shifts the gait clock by **+0.1722 rad**. In [Run on the same start](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-run&seed=1000&walkerCue=touch#envpool) the left foot lands first, at 0.064 s. The same line executes, but its gain is zero. Run still adjusts its rhythm from speed and changes the hip target in response to estimated support.

Both legs use a central pattern generator (CPG). One clock drives both, half a cycle apart. Every 8 ms the controller sees torso height and pitch, six joint angles and nine velocities clipped to ±10. It infers ground contact from the heel and toe heights. There is no foot switch in the observation. The six outputs control the right hip, knee and ankle, then the same three joints on the orange left leg. **Original** includes the complete configuration alongside the Python modules.

The [development notes](https://github.com/travisergodic/mojoco-heuristic-learning/blob/adcd17a3662230efa7108d950cb9a1beccc01262/docs/iteration_notes.md) describe how the task shaped the code. Optimizing speed alone yielded short steps and repeated strikes on the same foot. The author changed the walking objective to account for flight, repeated strikes and effort. [CMA-ES](https://github.com/travisergodic/mojoco-heuristic-learning/blob/adcd17a3662230efa7108d950cb9a1beccc01262/hl_walker/search.py) tuned the scalars on development seeds. The site evaluates the six published holdout configurations with those scalars fixed.

## What happens before the planner moves?

Open [the first decision](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-mpc&seed=1000&walkerCue=plan#envpool). The planner has already tested twelve possible futures. The live walker is still at 0.000 s. Pick any of the twelve end poses, then move the slider or step through the forecast in 8 ms increments. Three columns show the gait output, the proposed change, and the command after clipping to ±1. For example, [the first command of candidate 5](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-mpc&seed=1000&walkerCue=plan-5-1#envpool) adds about 0.361 to a right hip command of 1.000. The motor receives 1.000. [Step 8](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-mpc&seed=1000&walkerCue=plan-5-8#envpool) ends the adjustments. The next step uses the gait alone.

The [planner](https://github.com/travisergodic/mojoco-heuristic-learning/blob/adcd17a3662230efa7108d950cb9a1beccc01262/hl_walker/policies/mpc.py) reconstructs a second walker from the same observation, setting horizontal position to zero. When an angular speed or vertical speed saturates, the change in position helps recover its magnitude. The planner tries the shifted previous plan, a zero correction and ten random changes to the best plan so far. Each candidate applies corrections for eight steps and runs the gait for up to another 100. A fall ends that forecast and costs 500 points. A survivor earns a bonus of eight times its terminal forward speed.

For seed 1000 the first decision favors candidate 5 with a forecast score of **278.31**. The live controller applies only its first command before planning again. Forecast scores include the planner's terminal term. The live episode return accumulates only the environment reward. A full episode can take several minutes in Chrome.

## Same starts, different trajectories

Each row uses the author's [50 holdout seeds](https://github.com/travisergodic/mojoco-heuristic-learning/blob/adcd17a3662230efa7108d950cb9a1beccc01262/results/trials.jsonl) from 1000 through 1049 with fixed body mass. Each cell gives mean episode return and falls out of 50. Return rewards forward speed and staying upright, less a cost for squared motor commands. A fall ends the run. The episode limit is 1,000 decisions or 8 s. Walk targets a gentler gait around 1.3 m/s.

| Controller | Log trial | Author | Native Python | Chrome |
| --- | ---: | ---: | ---: | ---: |
| [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-run&seed=1000#envpool) | 53 | 5,908.58 · 0 | 5,908.58 · 0 | 5,908.58 · 0 |
| [Walk](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-walk&seed=1000#envpool) | 54 | 2,375.53 · 0 | 2,375.53 · 0 | 2,375.53 · 0 |
| [Run + MPC](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-mpc&seed=1000#envpool) | 65 | 6,125.40 · 0 | 6,123.88 · 0 | 6,123.16 · 0 |
| [Touchdown reset](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-reset&seed=1000#envpool) | 55 | 5,470.62 · 0 | 5,470.62 · 0 | 5,470.62 · 0 |
| [Basic](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-basic&seed=1000#envpool) | 56 | 1,955.12 · 0 | 1,962.65 · 0 | 1,986.75 · 0 |
| [State machine](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-fsm&seed=1000#envpool) | 57 | 3,220.82 · 28 | 3,220.82 · 28 | 3,221.04 · 28 |

**Compare** shows three separate results for the selected seed. [The discarded state machine on seed 1046](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-fsm&seed=1046#envpool) fell at step 612 in Chrome.

### Where did the two runs separate?

On **Basic, seed 1004**, the author recorded 2,010.68 points. Native Python scored 1,800.72 here and Chrome scored 2,020.07. Choose **Why can scores differ?** under **Compare** to inspect this start. The left figure comes from four [native samples](../../docs/lab/envpool/cpg/checkpoints.js). Your browser computes the right figure from the original seed each time. The scene underneath stays at the selected step when you close the comparison.

| Moment in the Chrome test | What changed |
| --- | --- |
| [Step 3 · 0.024 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-basic&seed=1004&walkerCue=drift-state#envpool) | The right knee speed differed by 8.88 × 10⁻¹⁵ rad/s. All six motor commands agreed. |
| [Step 192 · 1.536 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-basic&seed=1004&walkerCue=drift-action#envpool) | The first motor difference appeared at the left knee, just 3.73 × 10⁻⁹. |
| [Step 270 · 2.160 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-basic&seed=1004&walkerCue=drift-threshold#envpool) | The largest absolute motor difference reached 2.07 × 10⁻⁵, the first time it exceeded 10⁻⁵. |
| [Step 1,000 · 8 s](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?control=walker&policy=cpg-basic&seed=1004&walkerCue=drift-end#envpool) | Both stayed up. Their horizontal positions were 6.4316 m and 8.1883 m, a gap of 1.7567 m. |

Which part introduced the difference? Feeding both controllers the same readings produced exactly the same 6,000 float32 commands in this episode. The five controllers without private planning matched across **1,475,844 action components** under this check. In a separate test the browser started from the exact native state and took the native commands. Even then, at step 390 on this seed, a state component differed by more than 10⁻⁵. Slight changes in contact dynamics can grow over time, especially when each controller reacts to its own observations.

These tests cover Walker2d-v5 in simulation. They do not assess hardware transfer.

## Verification

- The native run imports the original [rollout](https://github.com/travisergodic/mojoco-heuristic-learning/blob/adcd17a3662230efa7108d950cb9a1beccc01262/hl_walker/envs.py) and checks the published parameters and software versions. The 19 tests in the pinned project also passed in this environment. The browser runs Python through Pyodide and steps MuJoCo 4.2.0 in WebAssembly, four 2 ms steps per action. Gymnasium's reset, observation, reward and termination methods run with a small adapter for the environment base class and simulator bindings.
- The original controller methods remain callable. Their trace counterparts pause after selected statements in Python. **Calls** groups actual invocations, including the gait and physics calls inside each private forecast. Across all 250 non-planning episodes and MPC seeds 1000 and 1008, the instrumented and uninstrumented Chrome executions matched byte for byte on commands and states and produced identical episode summaries.
- The MPC evaluator checked 600,000 candidate scores and 384,929,478 motor values over 64,154,913 simulated control intervals. The maximum absolute score discrepancy was 0. With identical observations, all 12,000 float32 motor values from MPC seeds 1000 and 1008 matched native Python. On the first decision of seeds 1000 and 1008, a separate MuJoCo instance reconstructed all 24 forecasts (2,516 control intervals) from the stored commands. Every checked coordinate matched, and the forecast drawings matched the capsule endpoints with a maximum discrepancy of 4.4409e-16 m.
- [The interface checks](ui.json) cover both languages, six controller choices, the exact configuration text, touchdown jumps, comparison links, layouts from 320 to 1,440 pixels and a forecast review. Closing the review and stepping the live simulation produces the same first command, reward and rendered position as a clean restart.

### Reading the evidence

In [trials.csv](trials.csv), each row identifies a controller, its log trial and seed. The author records per-seed scores to two decimals and reports falls in aggregate. The two independent runs also record termination steps and mean forward speed. Stream fingerprints cover post-step positions and velocities as 18 little-endian float64 values and the six applied commands as little-endian float32 values per decision.

The `action` and `state` columns compare closed-loop runs up to the shorter episode. `same_input` compares commands when Chrome receives the native state sequence through the original 17-value observation mapping. `same_action` compares states after forcing the native start and commands in Chrome. The forced-action check covers all 300 episodes. The forced-observation check covers all non-planning episodes and MPC seeds 1000 and 1008. The first differing decision and the first difference above 1e−5 are one-based, with zero when none occurred. Empty fields mark checks that were not run. State differences combine positions and velocities and have no single physical unit.

### Reproduce

Use Python 3.13.18, Gymnasium 1.4.0, NumPy 2.5.5 and MuJoCo 4.2.0 for the native side. The recorded browser used Chrome 159.0.8154.113, Python 3.14.2 and NumPy 2.4.6. The commands below start at the root of this gallery. Put the upstream checkout and temporary trajectories outside the published site. Install Chrome before running Playwright.

~~~sh
export WORK="$(mktemp -d)"
export WALKER_CHECKOUT="$WORK/upstream"
export TOOLS="$PWD/tools/walker2d-cpg"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
git clone --filter=blob:none --no-checkout https://github.com/travisergodic/mojoco-heuristic-learning.git "$WALKER_CHECKOUT"
git -C "$WALKER_CHECKOUT" checkout --detach adcd17a3662230efa7108d950cb9a1beccc01262
python3.13 -m venv "$WORK/env"
"$WORK/env/bin/python" -m pip install gymnasium==1.4.0 numpy==2.5.5 mujoco==4.2.0 pytest==9.2.0
PYTHONPATH="$WALKER_CHECKOUT" nice -n 12 "$WORK/env/bin/python" -m pytest -q -p no:cacheprovider "$WALKER_CHECKOUT/tests"
nice -n 12 "$WORK/env/bin/python" "$TOOLS/native.py" "$WALKER_CHECKOUT" "$WORK/native.jsonl" --witness "$WORK/runs"
npm install --prefix "$WORK" playwright-core@1.56.1
export NODE_PATH="$WORK/node_modules"
node tools/preview.mjs 4308 &
server=$!
export LOCAL=http://127.0.0.1:4308/
nice -n 12 node "$TOOLS/browser.mjs" "$LOCAL" "$WORK"
nice -n 12 node "$TOOLS/ui.mjs" "$LOCAL" "$WORK/ui.json"
kill "$server"
python3 "$TOOLS/summarize.py" "$WALKER_CHECKOUT" "$WORK" --output "$WORK/checked" --site "$WORK/results.json"
~~~

Both evaluators resume completed controller and seed pairs from the specified output files. Start a new work directory when changing code or dependencies. For a short check, append `--modes cpg_warpfb --seeds 1000` to the native command and run the browser check on that directory. The summary requires the full set of 300 pairs.

### Sources

The [upstream snapshot](https://github.com/travisergodic/mojoco-heuristic-learning/tree/adcd17a3662230efa7108d950cb9a1beccc01262) has no repository license file. The deployed browser retrieves the original modules and settings by commit and checks [digests](files.json) before importing them. The verification scripts serve the private checkout only to their own browser context. The [Walker2d-v5 class](https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/mujoco/walker2d_v5.py) and [model](https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/mujoco/assets/walker2d_v5.xml) are included with the [Gymnasium license](../../docs/lab/envpool/cpg/LICENSE.Gymnasium.txt).
