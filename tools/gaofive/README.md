# Five on CPU and Tang’s RGB approach probe

Both tabletop programs read images and compute their commands in the browser. Gao’s runner checks physical outcomes. Tang’s runner checks where the gripper first approaches a shifted target. A tracking percentage from the second experiment cannot be compared to a task success rate from the first.

## Gao Yipeng · Five on CPU

[Original release](https://github.com/gaoypeng/gaoypeng.github.io/tree/4ee6d1f71594b4ecb7c70d24855195ea0638d203/code-solve-jepa) · [Published test logs](https://github.com/gaoypeng/gaoypeng.github.io/blob/4ee6d1f71594b4ecb7c70d24855195ea0638d203/code-solve-jepa/results/test.csv) · [Per-start comparison](gao.csv)

The program sees the task name and a 600 × 400 RGB camera. It calibrates that view, finds contours and uses shape and position to plan a sequence for two Cartesian grippers. The disturbance task looks again to find the displaced J. The simulator applies each command across ten 2 ms MuJoCo steps. After motion, the simulator checks the score six times during 30 settling commands. Every check must pass. The inset shows the latest camera array, including the corrected image once calibration is applied.

Each cell gives the number of successful trials out of 100 on the same ordered starts.

| Task | Author, Linux | Native, macOS arm64 | Chrome 159, macOS arm64 |
| --- | ---: | ---: | ---: |
| Arrange JEPA | 100 | 100 | 100 |
| Recover from four pushes | 100 | 100 | 100 |
| Rotate one cube face | 100 | 100 | 100 |
| Put two markers in a cup | 100 | 100 | 100 |
| Insert an earbud and close the case | 99 | 98 | 98 |
| **All 500** | **499** | **498** | **498** |

All 500 command counts match across the three runs, totalling 254,900 commands. Native macOS and Chrome agree on the times of 3,900 camera reads and on 3,898 raw image hashes. Tracking trial 63, seed 2666601365, differs at commands 528 and 747. Both runs passed. These checks do not establish bitwise equality of action vectors or joint trajectories.

The lid must stay below 4° at all six checks. The maximum absolute hinge readings below explain why the two 498 totals have different failures. Indexing starts at 1 as in the page menu.

| Trial | Seed | Linux ° | macOS ° | Chrome ° |
| ---: | ---: | ---: | ---: | ---: |
| 15 | 2768369891 | 5.426531 | 0.004403 | 0.088230 |
| 25 | 2990536196 | 0.029174 | 64.839091 | 0.021518 |
| 50 | 2189204927 | 0.056527 | 0.115330 | 299.551647 |
| 67 | 2167789945 | 0.013539 | 91.140479 | 0.014573 |
| 96 | 2382849656 | 0.029503 | 0.020477 | 129.263955 |

The browser loads a MuJoCo 3.3.7 reactor, OpenCV.js 4.12.0, an independent JavaScript implementation of the controller and the selected initial scene. Each scene package contains compiled initial environments, light and camera parameters, and the force schedule. There are no policy commands, scored poses or outcomes in those packages. Only the evaluator receives simulator state for scoring.

## Zenghao Tang · First approach

[Original post](https://x.com/ZenghaoTang/status/2137949095679443322) · [YQ’s probe](https://github.com/jiayaoqijia/jepa-rgb/blob/4133fbb22bf748aa8a85bb4fb6faa271e5bf0c44/peers/probes.py) · [Per-pair results](tang.csv)

The browser renders 320 × 240 synthetic images from YQ’s input specifications, solves the analytic arm geometry and steps the queue with ideal joint tracking. A and B start from the same joint vector. A target shifts by 10 mm between inputs. The wrist-loss task removes the blue patch to trigger cancellation, a return home and a fresh head-camera observation. The test stops at the first approach height for each target. The residual is the distance between the actual change in gripper position and the known displacement. A point within the green circle has residual at most 2.5 mm.

The instrumented JavaScript probe in Chrome reproduced all 1,000 planar endpoints of the original Python policy to within 3 × 10⁻¹³ mm. Node reproduced them to within 4 × 10⁻¹³ mm. Both agreed on every tracking decision. The 500 pairs use synthetic observations and the public comparison protocol. Only the measured arm is drawn. All 16 joint coordinates remain in the calculation. This experiment cannot establish contact, a successful grasp, insertion or complete task execution.

| Target | Within tolerance / 100 |
| --- | ---: |
| Letter J | 90 |
| J after wrist loss | 87 |
| Cube | 100 |
| Marker | 83 |
| Case lid | 100 |
| **All 500** | **460** |

## Reproduction

Serve the repository over loopback HTTP, for example with `python3 -m http.server 8000 --bind 127.0.0.1` from its root. Open [Gao trial 50](http://127.0.0.1:8000/docs/?task=airpods&layout=50&calls=1#jepa-fivecpu) or [Tang pair 16](http://127.0.0.1:8000/docs/?task=jepa&layout=16&calls=1#jepa4868) to inspect failures. Each task has 100 selectable starts. Run, pause, step, finish and reset operate on the same program. Explain describes the operations. Original retrieves the source on demand and verifies SHA-256. For Gao, it joins the 4,149-byte policy and 769-byte calibration file in this order. For Tang, a worker verifies the JPEG, reads the fixed glyph grid, decodes Base85 and LZMA, and checks the 4,868-byte output. Both programs run independently of external source access. The original text view requires access to the source or a verified local copy.

The browser tests below use Chrome and `playwright-core` in the test environment. The checks ran under Node 26 and Chrome 159.0.8154.113. Use the site root URL as the first argument. The browser sweep writes its per-trial log outside the served files.

```sh
node tools/gaofive/test_runner.mjs
node tools/gaofive/browser.mjs http://127.0.0.1:8000/docs/
node tools/gaofive/browser.mjs http://127.0.0.1:8000/docs/ --sweep /tmp/five-chrome.jsonl
node tools/gaofive/benchmark.mjs > /tmp/five-node.jsonl
```

Set `GAO` to the pinned release’s code-solve-jepa directory and `PEERS` to the peers directory of YQ’s pinned checkout. Keep the original files outside this collection. Use a separate Python 3.12 environment with Gao’s requirements for the native comparison. For the Tang reference set `PROBE_PY` to a Python environment with NumPy 2.6.0 and Pillow, and `JPEG` to the [original image](https://pbs.twimg.com/media/HauFWRlXIAAGQ3F.jpg?name=orig). The pinned YQ extractor and both input digests are checked before the local reference is used.

```sh
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python tools/gaofive/compile_cases.py "$GAO" --reference /tmp/five-native.jsonl
python tools/gaofive/check_results.py /tmp/five-native.jsonl /tmp/five-chrome.jsonl
"$PROBE_PY" tools/gaofive/read_tang.py "$PEERS/fetch.py" "$JPEG" /tmp/tang-source.py
"$PROBE_PY" tools/gaofive/tang_reference.py /tmp/tang-source.py "$PEERS/probes.py" /tmp/tang-reference.jsonl
node tools/gaofive/check_tang.mjs /tmp/tang-reference.jsonl /tmp/tang-checked.jsonl
python tools/gaofive/evidence.py /tmp/five-native.jsonl /tmp/five-chrome.jsonl /tmp/tang-checked.jsonl
```

Regenerating the last column of tang.csv with Node can change sub-picometre roundoff. To rebuild the runtime, use WASI SDK 35, git checkouts of MuJoCo and libccd containing the revisions pinned in build_engine.py, and extracted npm packages `@techstark/opencv-js@4.12.0-release.1` and `lzma@2.3.2`. Run the following after generating pairs.json with tang_reference.py.

```sh
python tools/gaofive/build_engine.py "$WASI_SDK" "$MUJOCO" "$LIBCCD"
python tools/gaofive/pack_cv.py "$OPENCV_PACKAGE"
python tools/gaofive/pack_lzma.py "$LZMA_PACKAGE"
python tools/gaofive/compile_cases.py "$GAO"
```

MuJoCo and OpenCV carry Apache 2.0 notices, libccd a BSD notice, and LZMA and YQ’s comparison code MIT notices. The corresponding notices are in [the runtime directory](../../docs/lab/gaofive). The original controller text remains at its authors’ sources.
