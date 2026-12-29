# MuJoCo 3.15.0 for the hand experiments

The [browser adapter](../../docs/lab/vendor/mj315/index.js) loads a binary model compiled by native MuJoCo. The simulation and the renderer have separate `mjData` instances. Changing the camera, pausing, or drawing extra frames leaves the simulation's warm start alone.

[build.py](build.py) compiles the engine from [MuJoCo 3.15.0](https://github.com/google-deepmind/mujoco/tree/9ea3cdfcae93bf2cc4dc0e1a1627c5a39a1e06e5) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8). It keeps the engine's single-thread dispatch order and uses explicitly fused multiply-adds where the arm64 reference contracts a product and a sum. Hinge rotations use the [shared trigonometric functions](../mj36/trig.c). [friction.c](friction.c) computes the exponential needed for speed-dependent finger friction. The script derives its constants from high-precision arithmetic.

The portable module computes fused operations in software. A small probe tests for a single rounding on the current browser and CPU before choosing the faster SIMD module. Both modules are checked against their SHA-256 digests. The two paths agree on the full [Revo3 test](../ball/) on the reference machine. See the individual experiments for the coverage and precision of comparisons against Python.

## Build

Use WASI SDK 35.0, Python 3.12 and Git clones containing the two commits above. From the repository root, run

~~~sh
python3 tools/mj315/build.py /path/to/wasi-sdk /path/to/mujoco /path/to/libccd
~~~

The default compares the uncompressed WASM, probe and licenses with the checked-in files. Add `--write` to regenerate them. The solver accepts the bundled hand models. External plugins, parallel execution and file I/O are outside this build.

## Pen dynamics

[Six CPU traces](record.py) cover both diameters, both target tables, early drops and 60-second catches. They include the validation release [1845776](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?seed=1845776#pen). The [comparison](cross-check.mjs) checks all 22 commanded joint targets, all 22 idle actuators and each substep’s positions, velocities and accelerations. It runs the scalar and accelerated engines separately.

1. In the independent simulation the hand computes its own velocity-dependent friction. Both engines produced identical state digests to each other for each case. All six outcomes and turn counts agreed with native MuJoCo to two decimal places. A last-bit difference in the friction law can change the subsequent state. The [report](cross-check.json) records the first such substep, counting from zero.
2. The diagnostic run supplies native friction coefficients before each substep to test the integrator in isolation. With this input, positions, velocities and accelerations matched exactly for all 36,484 substeps on both engines. The site and the [phase sweep](../pen/README.md#native-cross-check) always compute friction from simulated velocity.

To repeat with Python 3.12, MuJoCo 3.15.0, NumPy 2.2.6 and Node 26, obtain [the original files](../pen/README.md#rebuild-the-inputs) and run from the repository root.

```sh
python3 tools/mj315/record.py /path/to/unitree /tmp/dex-traces
node tools/mj315/cross-check.mjs /tmp/dex-traces > /tmp/dex-report.json
diff -u tools/mj315/cross-check.json /tmp/dex-report.json
```
