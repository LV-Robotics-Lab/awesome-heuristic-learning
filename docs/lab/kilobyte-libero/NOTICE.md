# Kilobyte LIBERO

The two policies, sensors, scoring sources and matched RGB input come from [619lyz and Kilobyte LIBERO contributors](https://github.com/619lyz/kilobyte-libero/tree/3174d98521c9d61bc97204ae9ce9a33129ebab68) under the [MIT license](src/LICENSE).

The task geometry, robot setup, initial state data and scoring region come from [LIBERO](https://github.com/Lifelong-Robot-Learning/LIBERO/tree/8f1084e3132a39270c3a13ebe37270a43ece2a01) under its [MIT license](src/LICENSE-LIBERO.txt). The gallery rendered one input image per initial layout using this scene. The 3D viewer uses shared [Panda meshes](../rs-golf/NOTICE.md). Controller, transform and observable code comes from [robosuite 1.4.0](https://github.com/ARISE-Initiative/robosuite/tree/v1.4.0), under the [robosuite license](../rs-golf/LICENSE-robosuite.txt).

The single-threaded WebAssembly runtime includes [MuJoCo 2.3.7](https://github.com/google-deepmind/mujoco/tree/c9246e1f5006379d599e0bcddf159a8616d31441) under [Apache 2.0](src/LICENSE-MuJoCo.txt) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) under the [BSD license](src/LICENSE-CCD.txt). In the MuJoCo collision driver the gallery build sizes each stack record by its two integer fields to accommodate 32-bit pointers. See the [rebuild and verification instructions](../../../tools/kilobyte-libero/README.md).
