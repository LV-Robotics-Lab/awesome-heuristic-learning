# PiPER control with a moving RGB camera

The [4,948-byte program](https://github.com/ziangit/5kb-robot/tree/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets) combines [brain.py](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/brain.py) at 4,226 bytes and [eye.py](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/eye.py) at 722 bytes. The moving camera is part of the original submission. The browser loads only those specific program files on demand, with fixed sizes, commit and SHA-256 digests. GitHub and jsDelivr provide alternate routes for the same bytes. The simulator and judge run separately from the program.

## What the camera changes

The program requests a fresh 1280 × 840 RGB image only when one of its two arm generators asks for one. The inset shows the last actual input. The independent spectator camera does not affect the next observation. Python computes the moving camera parameters from the seed and simulation clock. Its controller receives images or no image, with no task identity, body coordinates, force signal or success flag.

OpenCV fits the table edges, solves the camera pose and rectifies the image before the program locates the objects. When placing letters it can inspect a new image during approach and restart a reach. The same program can reorient a cube, place two pens into separate cups and close an earbud case. Observe the Calls view to see which paths executed. The worker records real Python function entries and OpenCV calls. Each controller cycle yields five 16-actuator vectors. Step line advances one operation at a time, including each 4 ms integration. Contact checks run every substep for cube, pen and earbud trials and at 50 Hz for letters.

The [judge](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/certify.py) evaluates lifts, contact, placement, release, stability and warnings. In cube trials the measured turn must occur under continuous dual grip. The [letter evaluator](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/letters.py) applies a 140 ms horizontal force in the push settings and checks displacement of at least 35 mm. The browser uses the same seeded start and force schedule. Neither camera images nor arm movements are replayed.

## Verified scope

[All 17 comparisons](verification.json) use the [published holdout](https://github.com/ziangit/5kb-robot/tree/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/results/holdout). Row numbers begin at zero within each task. The subset includes the first two starts of the five non-cube settings, the first occurrence of each of the six cube faces and push row 145, the runnable missed trial. Push row 440 reports a setup error because no safe force was found. It has no trajectory to reproduce. The author counted both rows as failures in the 6,000-draw holdout. These selected examples do not estimate the full holdout rate.

| Check | Result |
| --- | ---: |
| Browser, native rerun and published outcome agree | 17/17 |
| Browser passes | 16/17 |
| Identical browser and native camera timings | 76/76 |
| Physics substeps checked | 42,510 |
| Scalar actuator targets compared | 680,160 |
| Every target within 10⁻¹² of native | 4/17 runs |
| Maximum angle difference | 0.01131 rad |
| Maximum finger difference | 0 m |

Tests check reset determinism for the first 240 operations, then verify every trace stop, image timing, position advancement, command count, nested calibration call and verdict timing. Live actions are read back from MuJoCo. The native reference uses Python frame-return monitoring to collect the original commands and image timings. The comparison records summaries separately from the runnable assets.

WebGL uses the original mesh triangles, camera pose, pose-dependent headlight, vertical light and four subdivisions per box edge. It approximates native off-screen OpenGL. Differences at the silhouette can affect the perspective transform and subsequent motor targets. Both paths use MuJoCo 4.2.0. Local checks used Python 3.12, NumPy 2.6.0 and OpenCV 5.1.0. Browser checks used Pyodide, NumPy 2.4.6 and OpenCV 4.11.0. Results can vary with hardware and renderer.

## Reproduce

Check out the pinned upstream revision in a separate folder and install its [target requirements](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/targets/requirements.txt). Serve this project’s `docs/` over local HTTP. Use Node with Playwright and Chrome. From this repository’s root, set `ROBOT` to the source checkout, then run the following.

```sh
python tools/jepa4948/pack.py "$ROBOT"
export JEPA_TRACES="$(mktemp -d)"
python tools/jepa4948/native.py "$ROBOT" > "$JEPA_TRACES/native.jsonl"
node tools/jepa4948/browser.mjs http://127.0.0.1:8080/ > "$JEPA_TRACES/web.jsonl"
python tools/jepa4948/compare.py "$ROBOT" "$JEPA_TRACES/web.jsonl" "$JEPA_TRACES/native.jsonl"
```

The builder calls the pinned scene generator and verifies that separating the display triangles preserves the collision model and produces bit-identical geometry, camera and physical state after 100 native steps. The [PiPER asset license](https://github.com/ziangit/5kb-robot/blob/399c40902f9535fe8506730e3f0efdbcb32bf3bb/assets/LICENSE) is included alongside the meshes. The author’s Python programs stay upstream. The source pane shows both unchanged files with a separating comment.
