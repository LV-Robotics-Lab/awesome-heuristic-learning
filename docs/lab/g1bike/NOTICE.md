# G1 slalom

Sam Padilla, By Crux (2026), [Thinking Faster](https://github.com/By-Crux/thinking-faster/tree/3bc51c4efff2cfc3bd25a9d521d69f2e19c63fdc). The Python in [source](source/) is the released controller and environment code. The filenames have an extra transport suffix. The gallery also adapts the 1 ms physics loop for MuJoCo Wasm, packages the initial conditions and compiles the three course models. The controller and course code carry the [MIT license](source/LICENSE.txt).

The compiled models contain the [Unitree G1 from MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie/tree/cda5236f98383f6fbaa4820c6b18dba892cd087f/unitree_g1), copyright 2016–2023 HangZhou YuShu Technology Co., Ltd. See the [Unitree license and disclaimer](source/unitree-LICENSE.txt). The models share a common binary. The two smaller files contain differences against that binary.

The condition list and published results are drawn from the [released experiment data](https://github.com/By-Crux/thinking-faster/tree/3bc51c4efff2cfc3bd25a9d521d69f2e19c63fdc/data), © 2026 Sam Padilla, By Crux, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The gallery selects the code-based riders and pairs their results by program and condition with new runs. Course markings, camera, colors and visual aids are local additions.

The [MuJoCo runtime](../vendor/mj316/LICENSE) has [third-party notices](../vendor/mj316/LICENSES_THIRD_PARTY.md). The 3D viewer uses [Three.js](../vendor/three-LICENSE.txt).
