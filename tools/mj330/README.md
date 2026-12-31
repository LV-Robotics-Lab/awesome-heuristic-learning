# MuJoCo 3.3.0 for the gallery

The [worker](../../docs/lab/vendor/mj330/index.js) compiles MJCF and advances the CPU physics engine in the tab. [world.c](world.c) keeps separate simulation and display data. A camera change or a render call must leave solver state untouched. Each worker owns its model and both data objects. This build uses double precision, one thread and no floating-point contraction. The model files and Python runtime are supplied separately by each experiment.

## Build and check

Use Emscripten 4.0.23 with its normal SDK environment. Give [build.py](build.py) the directory containing `emcc` and a parent directory of local Git checkouts named as below. It extracts the exact commits listed in `PINS` and [the shared build helper](../mj315/build.py) with `git archive`. A shallow clone must include the pinned object.

| Directory | Source |
|---|---|
| `mj` | [google-deepmind/mujoco](https://github.com/google-deepmind/mujoco/tree/8de9b4e4e373caf01035c6c13efd363347d89032) |
| `ccd` | [danfis/libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) |
| `lodepng` | [lvandeve/lodepng](https://github.com/lvandeve/lodepng/tree/b4ed2cd7ecf61d29076169b49199371456d4f90b) |
| `tinyxml2` | [leethomason/tinyxml2](https://github.com/leethomason/tinyxml2/tree/9a89766acc42ddfa9e7133c7d81a5bda108a0ade) |
| `tinyobjloader` | [tinyobjloader/tinyobjloader](https://github.com/tinyobjloader/tinyobjloader/tree/1421a10d6ed9742f5b2c1766d22faa6cfbc56248) |
| `qhull` | [qhull/qhull](https://github.com/qhull/qhull/tree/0c8fc90d2037588024d9964515c1e684f6007ecc) |
| `MarchingCubeCpp` | [aparis69/MarchingCubeCpp](https://github.com/aparis69/MarchingCubeCpp/tree/f03a1b3ec29b1d7d865691ca8aea4f1eb2c2873d) |

```sh
nice -n 12 python3 -IB build.py "$EMSDK/upstream/emscripten" /tmp/mj-sources
```

The default check compares the decompressed Wasm, JavaScript, notices and manifest. Use `--write` to regenerate the package. [build.js](../../docs/lab/vendor/mj330/build.js) pins the uncompressed byte count and SHA-256 used when loading it. This build also exposes `mj_step1` and `mj_step2` so the [Panda controller](../rs-golf/) can apply feedback between kinematics and integration. The loader pins `e1890acd` in the JavaScript URLs and the full digest in the binary URL. After changing the engine, check [Fetch and Shadow Hand](../policy-golf/fetch/), [Sawyer](../mw-golf/) and [Panda](../rs-golf/). The [compatibility test](../rs-golf/compat.mjs) also compares complete sampled state sequences with the preceding build.

## Attribution

This software includes Qhull from C.B. Barber and The Geometry Center. [Original source and documentation](http://www.qhull.org/). MarchingCubeCpp is used under its [public domain option](https://github.com/aparis69/MarchingCubeCpp/blob/f03a1b3ec29b1d7d865691ca8aea4f1eb2c2873d/README.md). The [distribution](../../docs/lab/vendor/mj330/) includes the license texts of the engine, dependencies and Emscripten runtime.
