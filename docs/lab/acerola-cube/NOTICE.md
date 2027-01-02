# Model sources and changes

- Wuji Hand 2 models by Wuji Technology, [wuji-description](https://github.com/wuji-technology/wuji-description), © 2025 Wuji Technology. See [MIT license](wuji-description_MIT.txt).
- Cube physics from Google DeepMind's [MuJoCo model collection](https://github.com/google-deepmind/mujoco/tree/main/model/cube), [Apache License 2.0](Apache-2.0.txt).
- Both come through the [two-hand scene distributed by Acerola-OvO](https://github.com/Acerola-OvO/Heuristic-Dexterous-Manipulation/tree/67db7d272b929d6bcb2652b4460b838d6b64b88d/cube/scene). The compressed archive contains the hand meshes, the cube collision geometry and the scene configuration. The gallery removes texture assets and replaces the unused massless visual cube mesh with a blank placeholder. The browser draws plain cuboids and custom colored tiles from the moving bodies. Contact geometry retains the source dimensions.
- The controller is an independent JavaScript implementation of the published algorithm. Its 128 numerical grasp parameters and test conditions are extracted by [prepare.py](../../../tools/acerola-cube/prepare.py). The original program, readable commentary and Python environment stay at their upstream URLs.
- Shared rendering and simulation libraries use [Three.js](../vendor/three-LICENSE.txt) and [MuJoCo](../vendor/mj41/LICENSE.txt).
