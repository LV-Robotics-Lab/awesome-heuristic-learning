# Grasping ten objects with one Sharpa Wave 01 hand

[Run the duck lift](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?sgSlot=D08&sgPose=1#sharpa-general) · [Frozen policy](https://github.com/HaoFangHowFun/heuristic_learning_for_general_grasp/blob/7d0b0d4163f0b98161fc0fea9e5dd1fd96f1b406/freeze/nominal/policy.py) · [Development poses](development.csv) · [Per-trial results](verification.json) · [Asset credits](../../docs/lab/sharpa-general/ATTRIBUTION.md)

Choose an object and a pose. **Nominal** starts at the reference pose. Each numbered group offers a translation, a yaw rotation and the two changes together. **Pinch** follows the object up close. Green points show hand contacts. The ruler measures how far the center of mass has risen since reset.

## What the controller sees

The 2,826-byte Python policy reads the initial body pose, center of mass and collision vertices directly from the simulator. It projects the shape along 180 horizontal axes. A small turn penalty favors a nearby orientation when two widths are close. That choice fixes the approach, grip and lifting path for the trial.

Every 10 ms the program reads the time and wrist reference pose. During closure it also checks the actual finger angles and caps the commanded lead of six joints. Its command contains three linear velocities, three angular velocities and 22 finger targets. The servo and MuJoCo run up to ten 1 ms steps for each command. The object remains free. Its subsequent motion affects the fingers through contact. The controller never estimates a fresh grasp from the moving object's pose.

[Live trace](../../docs/lab/sharpa-general/bridge.py) instruments selected statements in the frozen Python policy in Pyodide. Step through the first decision to see the geometry calculations. They disappear on later calls. The six-joint limit appears during closure. The environment rows correspond to [Lift.step](https://github.com/HaoFangHowFun/heuristic_learning_for_general_grasp/blob/7d0b0d4163f0b98161fc0fea9e5dd1fd96f1b406/lift.py#L169), implemented with the browser servo and MuJoCo 3.6.0 in WebAssembly. The trace slows the presentation of the first decision without changing the physics clock.

## What was checked

The upstream evaluator requests `review` at the first millisecond when the center of mass has risen at least 200 mm, the object is off the table and the hand supplies positive vertical force. The time limit is 15 s. Both the native Python run and the Chrome run using fused arithmetic reached this point on **250 of 250 public development trials** (10 nominal, 80 translation, 80 rotation, 80 combined). Stopping times matched to the millisecond in all cases. Every off-table sample had at least one hand contact. Peak absolute differences at the stop were below 1e−8 mm for height and 6e−8 N for vertical force.

At 0, 10, 100, 500, 1,000 and 1,500 ms the comparison also checks every joint and object position coordinate and all 28 command components. Maximum absolute differences were below 2e−15 and 9e−14, respectively. A separate scalar WebAssembly smoke test reached review on each of the ten nominal poses. The [author's report](https://github.com/HaoFangHowFun/heuristic_learning_for_general_grasp/blob/7d0b0d4163f0b98161fc0fea9e5dd1fd96f1b406/REPORT.md) describes their own additional visual review. Our results cover the numerical gate. Held-out objects and real hardware remain untested here.

## Reproduce the comparison

Use Python 3.12, Chrome, Node and `playwright-core`. Run from the gallery repository root. Set `PLAYWRIGHT_CORE` to the absolute module directory if needed. In one terminal, serve the existing gallery with `node tools/preview.mjs 4322`. In another, run the following commands.

```sh
work=$(mktemp -d)
git clone https://github.com/HaoFangHowFun/heuristic_learning_for_general_grasp "$work/source"
git -C "$work/source" checkout --detach 7d0b0d4163f0b98161fc0fea9e5dd1fd96f1b406
python3.12 -m venv "$work/venv"
py="$work/venv/bin/python"
"$py" -m pip install mujoco==3.6.0 numpy==1.26.4 scipy==1.16.2
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export BASE=http://127.0.0.1:4322/
"$py" -B tools/sharpa-general/reference.py "$work/source" > "$work/native.jsonl"
OUT="$work/browser.jsonl" node tools/sharpa-general/browser.mjs
"$py" -B tools/sharpa-general/compare.py "$work/native.jsonl" "$work/browser.jsonl" > "$work/results.json"
SCALAR=1 POSES=1 OUT="$work/scalar.jsonl" node tools/sharpa-general/browser.mjs
node tools/sharpa-general/ui.mjs
```

[pack.py](pack.py) checks upstream environment and policy hashes. For each object it saves the 25 starting poses, the collision points seen by the controller and the differences from the [shared Wave model](../../docs/lab/sharpa/scene.bin). The browser reconstructs each complete MuJoCo model losslessly and checks its SHA-256 before simulation. No recorded motion is loaded. To rebuild the assets, use the [same WASI SDK 35.0, MuJoCo and libccd revisions](../mj36/README.md) as the other Wave demos. When compiling with a different toolchain, verify and update the WebAssembly hashes in [world.js](../../docs/lab/sharpa-general/world.js) before running the comparison.

```sh
"$py" -B tools/sharpa-general/pack.py "$work/source"
"$py" -B tools/sharpa-general/build.py --cc /path/to/wasi-sdk/bin/clang \
  --mujoco /path/to/mujoco --ccd /path/to/libccd
```
