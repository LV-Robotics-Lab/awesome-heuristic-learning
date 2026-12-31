# When does a second look change a grasp?

[Move the earbud](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#jepa4plus1) while the arm approaches. Press **Inspect shift** to stop at the next target calculation. Open the inset to inspect the 400 × 240 image the controller used. Finish the reach, switch to **First only** and finish the same scene again. The two verdicts appear together once both runs finish.

All three interventions use seed 73 in [PzMNo1's reconstructed dual-arm tasks](https://github.com/PzMNo1/solved-jepa-4plus1-hl/tree/36d5a14f5e2b179c3fca016814e3d980f3f99f90). The [test script](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/36d5a14f5e2b179c3fca016814e3d980f3f99f90/aoi/disturbance.py) changes the first free object before one specified control call. In the earbud scene that object is the loose earbud, despite the description of a case shift in the upstream README. The case stays fixed. In the cube test the script sets an absolute heading of 2°.

| Scene | Intervention | First image only in Chrome | Rescan every 650 ms in Chrome |
| --- | --- | --- | --- |
| [Earbud](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=pods&revision=first#jepa4plus1) | +16 mm on call 80 | Fails to settle | Seats within 0.214 mm of the physical socket. The estimate gives 0.219 mm. |
| [Markers](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=marker&revision=aoi&seed=73&draw=kick#jepa4plus1) | +16 mm on call 500 | 6.229 mm maximum error | 2.172 mm. Both pens are upright inside the 5 mm tolerance. |
| [Cube](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=cube&revision=aoi&seed=73&draw=kick#jepa4plus1) | Set yaw on call 2 | 90.527°, 0 loaded steps | 90.527°, 650 loaded steps |

A turn needs at least 540 simulation steps with both grippers under load. A quarter turn alone can hide a missed grasp. Three paired examples say little about the frequency of such misses in new scenes.

## What reaches the policy

The [RGB program](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/36d5a14f5e2b179c3fca016814e3d980f3f99f90/aoi/__init__.py) measures the objects. The [motion program](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/36d5a14f5e2b179c3fca016814e3d980f3f99f90/v3/sim/policy_aoi.py) uses the estimate, 16 joint positions, the task, the word and fixed mount geometry. The 4,391 bytes include both files and the 52-byte package initializer. The 20 Hz camera hides the arms. The program reads one in thirteen frames. The first-image control uses the published subclass to inhibit subsequent measurements in the same program. Its byte count excludes this test harness. The earlier 3,979-byte revision is a different file.

The [state program](https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/36d5a14f5e2b179c3fca016814e3d980f3f99f90/v3/sim/policy.py) reads simulated poses directly. Try [BANANA](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?revision=state&task=jepa&draw=BANANA&seed=410#jepa4plus1) or [a displaced letter](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?revision=state&task=disturb&seed=20002#jepa4plus1). The arms use closed-form inverse kinematics. Before another pickup the program revisits the slots, so it can notice a displaced block. Its 1,449 bytes exclude the simulator, geometry, scoring and display. The two [earlier controllers](../jepa4plus1/) remain separate choices in the same menu.

## Independent runs

The [paired results](results.csv) give the published, native and browser values for each case. A case names a controller, task, seed, word and test condition. Empty fields indicate quantities absent from the corresponding record. The state and RGB programs have different test sets.

| Controller | Conditions | Published | Native | Chrome |
| --- | --- | ---: | ---: | ---: |
| State | Five tasks on 100 fresh and 20 wider starts each, 100 development pushes and four words on five starts each | 720/720 | 720/720 | 720/720 |
| RGB | Five tasks on seeds 40–44, 70–79 and wider 1100–1109 | 125/125 | 125/125 | 125/125 |
| RGB with rescans | Three interventions | 3/3 | 3/3 | 3/3 |
| First frame | Same interventions | 0/3 | 0/3 | 0/3 |

All 851 verdicts and stopping times agree across the three records. The browser took 8,707,951 physics steps. All 147 dual-grip counts matched. On the 850 trials with position errors, 694 browser errors matched the native values at the reported precision and 668 matched the published values. The largest differences were 0.114 mm and 0.125 mm respectively, both for the earbud on wide seed 1107. The first-frame earbud stopped before a final position error could be recorded.

The camera renderer projects MuJoCo geometry at four samples per pixel. A synthetic grayscale chart checked float32 averaging and rounding against the native renderer. All 16,384 edge samples matched. On 60 initial images from four scene types and 15 seeds, 82 of 5,760,000 pixels differed, at most four in a frame. Fourteen frames matched byte for byte. This checks the sensor at reset only. The live program receives RGB without object identities. The yellow marks overlay the measured poses after inference.

The worker runs the pinned Python in Pyodide and advances MuJoCo at 500 Hz. Python monitoring records function entries, generator resumes, line positions and returns. The right pane groups work into operations. A Python call can finish computing the current control vector before the visitor steps through those events. The vector reaches the simulator at the control write. Only the physics step advances time. A scripted shift includes a forward update at the same time. The gallery stores XML, initial draws and disturbance inputs. Neither the evaluation CSV nor the author's clips supply actions or frames to the demonstration.

## Reproduction

Use Python 3.12 with `mujoco==4.2.0` and `numpy==2.6.0` for native execution, and Node with Playwright and Chrome for the browser. The native camera needs a graphics context. The comparison here used an Apple M5 Pro with Python 3.12.15 and Chrome 159.0.8154.113. Browser Python was 3.14.2 with NumPy 2.4.6. Both environments used MuJoCo 4.2.0. Run from the gallery repository root with an empty temporary directory. Use a fresh log path for each run as both runners resume by case key.

```sh
work=$(mktemp -d)
git clone https://github.com/PzMNo1/solved-jepa-4plus1-hl "$work/source"
git -C "$work/source" checkout --detach 36d5a14f5e2b179c3fca016814e3d980f3f99f90
python tools/pz3/prepare.py "$work/source"
python tools/pz3/native.py "$work/source" "$work/native.jsonl"
python tools/pz3/resolve.py
python tools/pz3/camera.py "$work/source" "$work/frames" --seed 40 41 42 43 44 70 71 72 73 74 75 76 77 78 79
node tools/pz3/frame.mjs "$work/frames"
node tools/preview.mjs 4292 &
preview=$!
node tools/pz3/browser.mjs "$work/web.jsonl" http://127.0.0.1:4292/ all
python tools/pz3/report.py "$work/source" "$work/native.jsonl" "$work/web.jsonl" --output "$work/results.csv"
node tools/pz3/screen.mjs http://127.0.0.1:4292/
kill "$preview"
```

The source check uses [pinned hashes](pins.json). The browser checks one write per physics tick and verifies the timing of measurements and interventions. Use `sample` for a short check, or `camera` and `state` for disjoint logs. The screen test checks both languages, the original Python cursor, changes of program and layout, images, final measurements and the six-letter scene.

See the [license](../../docs/lab/pz3/LICENSE) and [third-party notices](../../docs/lab/pz3/THIRD_PARTY_NOTICES.md) for the policy and reconstructed scenes. The meshes are shared with the [Copula Lab reproduction](../copula/).
