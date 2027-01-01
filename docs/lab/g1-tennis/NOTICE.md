# G1 tennis

[Chenxu Bai’s Heuristic Humanoid Tennis](https://github.com/a1henu/heuristic-humanoid-tennis/tree/eb0b15fa1c0ed0fd7bb21a96f6fd289a5b1b544f), © 2027 Chenxu Bai, is distributed under the [MIT license](source/LICENSE-Chenxu-Bai.txt). The five Python files in [source](source/) are the three submitted controllers and the two environments, with a transport suffix. The gallery loads these files in a worker. The [bridge](bridge.py.txt) adds observation points to the referee in memory and connects it to a WebAssembly build of MuJoCo. The controls, line inspector, court, camera and measurements in [results.json](results.json) are gallery additions.

The G1 model, including the racket, comes from [LATENT](https://github.com/GalaxyGeneralRobotics/LATENT/tree/a931da5a70320ba3f07d38debcf71458a005530d/storage/assets/unitree_g1). See [Unitree’s copyright, redistribution terms and disclaimer](source/LICENSE-Unitree.txt). The viewer uses reduced triangle meshes. The binary physics models use the original contact geometry and small placeholders for the display meshes.

The engine uses [MuJoCo 3.6.0](https://github.com/google-deepmind/mujoco/tree/3cada28be775682d226d5cfcb5a12e0def56e6a5) under the [Apache License](MuJoCo-LICENSE.txt), [third-party notices](../vendor/mj36/LICENSES_THIRD_PARTY.md) and [libccd](../vendor/mj36/libccd-LICENSE.txt). The gallery supplies a Wasm interface, scalar and SIMD builds and math support. The viewer uses [Three.js](../vendor/three-LICENSE.txt). The interpreter uses [Pyodide](../pybot/LICENSE-Pyodide.txt), [CPython](../pybot/LICENSE-Python.txt) and [NumPy](https://github.com/numpy/numpy/blob/v2.4.6/LICENSE.txt). The NumPy wheel contains its distribution notices.

[How to build and compare the runs](../../../tools/g1-tennis/README.md)
