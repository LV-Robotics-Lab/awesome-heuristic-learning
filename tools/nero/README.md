# GraspByCode on NERO

[Try a moving target](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=impact#nero) · [Try the desk](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?task=desk#nero) · [Measurements](verification.json) · [Original program and environment](https://github.com/yusenthebot/GraspByCode/tree/87fed3d84505bce26dd6544172fc068b691a1d6f/sim)

The eraser moves between two wrist views. Choose **Find replan** to stop at the cancellation. Compare the orange grip marker with the eraser, then open **Original** to see the branch that rejected the plan. Resume to see how the program finds a new grasp.

This runs the author's 14,098-byte simulation policy in Pyodide. The [hardware implementation](https://github.com/yusenthebot/GraspByCode/tree/87fed3d84505bce26dd6544172fc068b691a1d6f) has its own perception and control stack. The measurements below concern only the simulation.

## What the controller can observe

The [adapter](../../docs/lab/nero/bridge.py) reads the compact Python source, inserts pauses at calls and yields control for the simulator. Its calibration model includes nine robot joints, table and bin geometry. A [WebGL depth pass](../../docs/lab/nero/camera.js) renders the current view from the moving wrist. The sensor adds depth noise before the program groups points, scores grasps and checks its next path. Object identity and finger loads stay on the evaluation side. A display camera change has no effect on the depth image.

MuJoCo 4.2.0 advances one millisecond per step. The model files store initial conditions and geometry. The arm sees the consequences of its own commands, including missed grasps and displaced objects. The [inspection view](../../docs/lab/nero/trace.js) follows calls in the current run. Faster playback can skip the display of intermediate frames.

## What counts as a delivery

The [browser scorer](../../docs/lab/nero/audit.js) requires both finger pads to support the object on at least 99% of the carry samples and at the end of the carry. A gap may last at most 5 ms. The object must rise over 75 mm and be released above the bin opening. The final half-second checks the whole object against the walls and floor with a 0.5 mm tolerance and requires less than 4 mm of drift. A successful lift alone earns no delivery.

## Results

| Scene | Seed | Native deliveries | Chrome deliveries |
| --- | ---: | ---: | ---: |
| Impact | 12 | 4/4 | 4/4 |
| Test | 42 | 5/5 | 5/5 |
| Difficult | 12 | 7/7 | 7/7 |
| Stream | 12 | 12/12 | 12/12 |
| Live | 12 | 8/8 | 8/8 |
| Desk | 12 | 8/8 | 7/8 |
| Tight | 12 | 8/8 | 8/8 |
| Dev | 42 | 5/5 | 5/5 |

These eight starts give a paired test of the ports. Each column counts items delivered on the first closure. Both runs made 57 closures in the same order, with one replan before closing in **Impact**. Native MuJoCo delivered all 57. Chrome delivered 56.

In **Desk**, both arms gripped the tray (`Punnet`) at 13.482 s, maintained contact at all 3,337 carry ticks and opened at 16.819 s. In Chrome, part of the tray ended 22.22 mm outside the box. This fails the final placement check. In **Live**, Chrome registered two-pad support at 22,339 of 22,343 samples and still passed the support rule.

The first **Impact** depth image at 0.7 s had 518,400 pixels. Before sensor noise, object labels agreed at every pixel. The maximum depth difference on 2,888 foreground pixels was 0.064 mm. One background pixel differed by more than 0.3 mm. A single view cannot establish equivalence for every frame.

Reintegrating each native run from its saved commands gave zero maximum reported error. The native **Live** state archive has a different digest from the one in the upstream reference. Reproducing the outcome on this seed does not establish identical trajectories or robustness over random starts. The [comparison file](verification.json) contains both digests, per-scene totals and the mismatched placement.

## Repeat the measurements

Use a clean [GraspByCode checkout](https://github.com/yusenthebot/GraspByCode/tree/87fed3d84505bce26dd6544172fc068b691a1d6f) at the linked commit. The following shell commands start in this repository. Python 3.12, OpenGL, Chrome with WebGL 2, Node and `playwright-core` are needed. Set `PLAYWRIGHT_CORE` to its absolute module path if installed elsewhere. Use a fresh directory for each run.

```sh
export SRC=/path/to/GraspByCode
export RUN="$(mktemp -d)"
python3.12 -m venv "$RUN/venv"
export PY="$RUN/venv/bin/python"
"$PY" -m pip install -r "$SRC/sim/requirements.txt"
"$PY" tools/nero/pack.py "$SRC" --out "$RUN/models"
(
  set -e
  cd "$SRC"
  for name in impact test difficult stream live desk tight dev
  do
    seed=12
    if [ "$name" = test ] || [ "$name" = dev ]
    then
      seed=42
    fi
    "$PY" -m sim --scene "$name" --seed "$seed" --out "$RUN/$name"
    "$PY" -m sim.verify "$RUN/$name"
  done
)
```

In another terminal run `node tools/preview.mjs 4216` to serve the checked-in browser files. Use the original terminal for the comparison.

```sh
BASE=http://127.0.0.1:4216/
node tools/nero/depth.mjs "$BASE" impact "$RUN"
node tools/nero/ui.mjs "$BASE" "$RUN/ui" impact,test,difficult,stream,live,desk,tight,dev
node tools/nero/ui.mjs "$BASE" "$RUN/zh" impact zh
"$PY" tools/nero/compare.py "$SRC" "$RUN" --output "$RUN/verification.json"
```

The packer compiles the same robot across eight initial scenes. On other systems the compiled files may differ. Omit `--out` to update the fixtures served from this checkout. Preserve the [author's license](LICENSE), [source notices](../../docs/lab/nero/NOTICE.md) and [third-party terms](../../docs/lab/nero/THIRD_PARTY.md) with the corresponding files.
