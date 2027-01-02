# Five Tasks, No Demos

[Try the controller](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=disturb&condition=normal&layout=4#five3887) · [Source](https://github.com/hty17330658526/five-tasks-no-demos/tree/017e518bc6548a469f471aa888095fc5b5f278e8) · [Trial comparisons](checks.json)

Two PiPER arms take measurements from MuJoCo every 2 ms. The [3,887-byte program](https://github.com/hty17330658526/five-tasks-no-demos/blob/017e518bc6548a469f471aa888095fc5b5f278e8/sim/policy.py) receives joint angles, joint velocities and object poses. The simulator also gives it fixed goals and arm mounts. It has no camera input. Its analytic elbow solution, smooth joint trajectories and tracking gains all fit in the submitted Python file.

## Where to pause

- **Push, normal #4.** When the first approach ends, the target has moved more than 3 mm. Choose **Find response** to see the decision to withdraw and try again.
- **Push, normal #1.** A letter already in its slot gets pushed away. The next full-row check detects its new pose. The arm goes back for that letter.
- **Cube, 5 mm #1.** The grippers move the cube part of the way to the center before turning the right layer. The program limits this shift to 3.3 mm and finishes centering after the turn.
- **Earbud.** Just above the case, the policy reads the held object again. The landing point changes by the observed horizontal error.
- **Letters and markers.** Pause at the first transfer to compare a pinch along a letter stroke with turning a marker upright.

## What runs

The browser retrieves the source by pinned commit and verifies its byte count and SHA-256 before execution in Pyodide. The shared PiPER renderer uses the [Copula Lab](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45) meshes and the corresponding MuJoCo 4.2.0 scene. The live trace summarizes CPython calls, source lines, generator yields and returns in execution order. One Python step produces an event buffer before the simulator applies its 14 commands. Stepping through that buffer leaves the physics state unchanged until the displayed MuJoCo step. The original view links these events to the source. Evaluator rows cover the separate simulator, contact checks and 175-step stability window.

Each task offers 2,000 normal and 2,000 displaced starts in [the author's 4.2.0 plan](https://github.com/hty17330658526/five-tasks-no-demos/blob/017e518bc6548a469f471aa888095fc5b5f278e8/results/upstream/plan.json) order. The two groups have different seeds. The compressed inputs hold only static scene text, goals, mounts, initial object poses and disturbance draws. Each shifted object moves independently by 5 mm before the model is compiled. The author uses a dedicated random stream for these offsets. The preparation script reconstructs and checks all 20,000 XML strings against the author's own scene builder. Disturbance timing depends on the live controller phase.

## Results and limits

The [published MuJoCo 4.2.0 audit](https://github.com/hty17330658526/five-tasks-no-demos/blob/017e518bc6548a469f471aa888095fc5b5f278e8/results/upstream/summary.json) reports 20,000 successes. The [separate main experiment](https://github.com/hty17330658526/five-tasks-no-demos/blob/017e518bc6548a469f471aa888095fc5b5f278e8/results/summary.json) used different seeds and a different simulator release.

We reran 12 starts, covering both groups for each task plus both push targets in each group. Standalone Python 3.12.15 with NumPy 2.5.5 and MuJoCo 4.2.0 matched every published score field on these starts. The same web modules under Node with Pyodide Python 3.14.2 and NumPy 2.4.6 matched all 12 verdicts and all 12 end times. Ten score records matched in every field. For the two cube trials the largest absolute differences were 0.010 mm in final position error, 0.081° in angle and four dual-grip steps. Contact dynamics can amplify floating-point differences. The other 19,988 scores remain author-reported.

## Repeat the comparison

Use Python 3.12 with NumPy 2.5.5 and MuJoCo 4.2.0, plus Node 24 or later. Run from the gallery checkout root.

```sh
git clone https://github.com/hty17330658526/five-tasks-no-demos ../five-input
git -C ../five-input checkout 017e518bc6548a469f471aa888095fc5b5f278e8
python tools/five3887/prepare.py ../five-input
python tools/five3887/native.py ../five-input
node tools/five3887/check.mjs ../five-input > /tmp/five3887.json
diff -u tools/five3887/checks.json /tmp/five3887.json
```

The preparation command validates the saved inputs. Add `--write` to regenerate the five compressed packs and manifest. The Node check reads local files instead of requesting them over HTTP and uses the same policy, event tracer, Runner and physics binary as the website. It checks that commands and joint poses change only on their corresponding rows.

The bundled scene and model use the existing [Copula Lab license](../../docs/lab/five4564/LICENSE.txt) and [PiPER license](../../docs/lab/five4564/PiPER-LICENSE.txt). Both match the upstream files byte for byte.
