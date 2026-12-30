# Two YAM arms, one overhead RGB camera

[DemoParty](https://github.com/cheng-haha/DemoParty/tree/1d80b1c23427e8443a91773499082eaf0ce0288f) uses the same 26,071-byte [Python controller](https://github.com/cheng-haha/DemoParty/blob/1d80b1c23427e8443a91773499082eaf0ce0288f/policy.py) for letters, cube turning, a marker and an earbud. The browser follows the native [run.py loop](https://github.com/cheng-haha/DemoParty/blob/1d80b1c23427e8443a91773499082eaf0ce0288f/run.py). Choose a task and a starting layout, then step through the camera request, observations, motor targets, physics and [judge](https://github.com/cheng-haha/DemoParty/blob/1d80b1c23427e8443a91773499082eaf0ce0288f/judge.py). The [author’s separate player](https://cheng-haha.github.io/DemoParty/#play) supports dragging and resizing objects.

## What drives the arms

After a 100 ms settling interval, every 20 ms cycle supplies 14 read-only joint positions. Each arm has six rotary encoders and one measured finger. When the policy requests an image, the calibrated top camera supplies a live 1280 × 960 RGB array. The inset shows that exact image and its time. On other cycles the image argument is absent (`None`). The controller knows its task name. It receives no body poses, contacts, success flag or future images.

The 14 motor targets drive 16 actuators because both fingers in each gripper share a target. Ten 2 ms MuJoCo steps apply the command. The separate judge sees the resulting contact pairs, body poses and any hinge angle. It checks lifts, placement, release, stability and task-specific manipulation. Passing takes 20 consecutive qualifying samples and the controller’s solved phase. The loop also stops at three retries or 5,400 cycles for letters and 2,600 for other tasks.

**Default** uses the unshifted scene. **Seed 42** and **README seed** use NumPy’s default generator with 42 and 1037858385120418 respectively. **New seed** creates another reproducible URL. The `layout` parameter also accepts a nonnegative integer of up to 18 digits. Each group moves by at most 12 mm in X and Y. The two loose pens move with the cup. Reset repeats the selected start.

**Calls** records CPython function entries, generator resumes and calls into OpenCV. The trace rows summarize host operations. Internal line events come from CPython monitoring, with positive numbers in `policy.py` and negative numbers in `judge.py`. Joint and object poses in the viewer come from a separate forward pass on the current joint positions, translated together for the spectator lights. Orbiting the viewer leaves the controller’s camera unchanged.

## Comparison

The [measurements](verification.json) compare three layouts for each of four tasks against the local native runner. They include camera timing, phase transitions and command differences at equal cycle indices up to the shorter length. Angular differences are in radians, finger differences in metres. A one-cycle shift can increase pointwise differences for the rest of a motion.

| Measurement | Result |
| --- | ---: |
| Native and browser outcomes agree | 12/12 |
| Browser passes | 12/12 |
| Image counts and phase order agree | 12/12 |
| Every camera request and phase change on the same cycle | 11/12 |
| Browser images | 385 |
| Browser control cycles | 12,342 |
| Browser trace rows | 86,791 |

The marker with seed 42 took 662 cycles in Chrome and 661 natively. These checks cover selected starts. The [reported 1,172/1,200](https://github.com/cheng-haha/DemoParty/blob/1d80b1c23427e8443a91773499082eaf0ce0288f/README.md#validation-results) covers random starts, disturbances and geometry changes in a separate RTX 3090 evaluation. The browser measurements do not establish that aggregate.

Both tests used MuJoCo 4.0.1 and NumPy 2.4.6. The local reference used Python 3.12, OpenCV 4.14 and desktop OpenGL. Chrome used Python 3.14 in Pyodide, OpenCV 4.11 and WebGL 2 with four samples. The sensor uses MuJoCo’s calibrated off-axis frustum, original meshes, vertex normals, scene lights and a 2048 × 2048 shadow map. Tessellation, raster samples, depth and floating point differ across graphics implementations. Verify results on your device.

## Reproduce

With Chrome and the Playwright Node package available, clone the pinned source outside this repository. Run the following from the repository root. Keep the HTTP server in a second terminal while running the browser check.

```sh
git clone https://github.com/cheng-haha/DemoParty.git ../DemoParty
git -C ../DemoParty checkout --detach 1d80b1c23427e8443a91773499082eaf0ce0288f
python3.12 -m venv ../yam-env
. ../yam-env/bin/activate
python -m pip install -r ../DemoParty/requirements.txt
python tools/demoparty/pack.py ../DemoParty
YAM_TRACES=../yam-native python tools/demoparty/native.py ../DemoParty > ../yam-native.jsonl
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

```sh
YAM_TRACES=../yam-browser node tools/demoparty/browser.mjs http://127.0.0.1:8080/ > ../yam-browser.jsonl
../yam-env/bin/python tools/demoparty/compare.py ../yam-native.jsonl ../yam-browser.jsonl ../yam-native ../yam-browser
```

The native checker observes the unchanged `run.run()` return and commands through Python monitoring. The Chrome checker verifies the first 82 operations after reset, timing of every camera read and integration, real OpenCV calls and the first appearance of the verdict. The command files are optional test outputs. The running site never reads them.

## Assets and source

The [eleven YAM meshes](https://github.com/cheng-haha/DemoParty/tree/1d80b1c23427e8443a91773499082eaf0ce0288f/scenes/meshes) are distributed with the [I2RT Robotics MIT license](../../docs/lab/demoparty/LICENSE-YAM.txt). The browser uses the existing MuJoCo, Pyodide, NumPy and OpenCV distributions in the lab. The original policy, judge and scene XML are requested on demand from the pinned commit via GitHub or jsDelivr. They must match the audited byte counts and SHA-256 values in [files.json](../../docs/lab/demoparty/files.json) before use. A missing or changed source prevents the trial. The browser runs the checked Python in a dedicated worker and loads no scripts from the upstream web player.
