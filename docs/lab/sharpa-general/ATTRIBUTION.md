# Sharpa Wave 01 grasping

[HaoFangHowFun, General Grasp](https://github.com/HaoFangHowFun/heuristic_learning_for_general_grasp/tree/7d0b0d4163f0b98161fc0fea9e5dd1fd96f1b406) supplies the nominal policy, environment and development cases. The Python listings preserve the source. The browser adds execution tracing in memory and adapts the simulator interface for WebAssembly. See [reproduction details](../../../tools/sharpa-general/README.md).

[Sharpa Wave 01 right hand](https://github.com/sharpa-robotics/sharpa-urdf-usd-xml/tree/8007f8aba499373bf6cae0e5c2d8fd10148cae36/wave_01/right_sharpa_wave) © 2025 Sharpa Group. The experiment adds a free wrist and interchangeable objects. See the upstream [license](LICENSE.txt), [notice](NOTICE.txt) and [Apache 2.0 terms](Apache-2.0.txt).

The [ten objects](objects.csv) come from the [ADA Grasp DGN 2k subset](https://github.com/HaoFangHowFun/ada-grasp-ctrl/tree/635096cac31c9c8642dd1f7f040744885c91ea54/examples/assets/object/DGN_2k) of [BODex](https://huggingface.co/datasets/JiayiChenPKU/BODex) by Jiayi Chen and collaborators, distributed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). For this noncommercial demonstration the simplified visual meshes and convex collision parts are compiled into MuJoCo scenes, compressed against a shared hand model and drawn in a uniform color. Keep the object asset attribution and noncommercial terms when reusing these scenes.

[MuJoCo](../vendor/mujoco-LICENSE.txt) · [Third-party notices](../vendor/mj36/LICENSES_THIRD_PARTY.md) · [libccd](../vendor/mj36/libccd-LICENSE.txt)
