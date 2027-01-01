# Dyno G1 race

- [Dyno and the race entries](https://github.com/dyno-lang/dyno/tree/1d92bdd3140999bc4d7a92c251a03970dccdb419/experiments/g1-race) come from the Dyno authors under the [MIT license](source/Dyno-LICENSE.txt). The four `.dy` files, their shared interface and `arena.py.txt` preserve upstream source. The four small binary files contain WebAssembly compiled from those entries with browser callbacks and instrumentation. The JavaScript arena adapts the upstream evaluation logic.
- [G1](https://github.com/google-deepmind/mujoco_menagerie/tree/c78175e250ba36b0c131b8886bdce64eb77bb22a/unitree_g1) comes from Unitree Robotics via MuJoCo Menagerie under the [Unitree license](source/Unitree-LICENSE.txt). The compressed scene pack contains the original XML and 35 meshes.
- Runtime components use the existing notices for [WASI SDK 35.0](../solve/vendor/WASI-LICENSE.txt), [MuJoCo](../vendor/mujoco-LICENSE.txt) and [Three.js](../vendor/three-LICENSE.txt).
- [Build, verification and simulation limitations](../../../tools/dyno/README.md)
