# G1 navigation

The 71 source and data files in `program.bin` are the [G1 Code as Policy release](https://github.com/linjiw/g1-code-as-policy/tree/bbb4c14813ee74eff933e6ed7e826fcf060d1727/g1nav), copyright 2026 linjiw. See the [Apache 2.0 license](LICENSE.txt) and [upstream notice](NOTICE-upstream.txt), including the permission notice for the fdlibm adaptation. Unpack the gzip stream as a UTF-8 JSON object with relative paths as keys. The viewer also displays those files directly.

The gallery uses the release's robot adapter on the [Unitree G1 description](https://github.com/unitreerobotics/unitree_ros/tree/dd4fa6866e523ad61324f658d63736e4eda3a6e4/robots/g1_description). The compiled models, their 36 visual meshes and scene data are losslessly split between `meshes.bin` and `layouts.bin`. See [Unitree's BSD license](UNITREE-LICENSE.txt).

`engine.bin` is a gzip-compressed WebAssembly module built from [MuJoCo 3.13.0](https://github.com/google-deepmind/mujoco/tree/3.13.0) ([license](MuJoCo-LICENSE.txt)), [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) ([license](libccd-LICENSE.txt)), two C++ files from the release and the [gallery bridge](../../../tools/g1nav/world.c).

## Browser adaptations

The gallery provides serial dispatch, wrappers for the MuJoCo functions used by this release, a loader for the checked layouts, and import-time instrumentation of selected Python functions. The C++ forecast functions are linked into the module in place of a native dynamic library. Scene rendering, millimetre range images, trace controls and translations are specific to this site. The display reads copies of the state. Camera transforms, trace speed and point markers have no path back to the controller.

[Build and verification](../../../tools/g1nav/README.md)
