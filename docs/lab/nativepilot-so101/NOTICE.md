# NativePilot SO-101

The C++ and scene snapshots in `source/` are from [NativePilot bbeaa73](https://github.com/hu00yan/nativepilot/tree/bbeaa73ec39a6f04b05d315222262e5495fe7ced). Copyright © 2027 NativePilot Contributors. See the [MIT license](LICENSE.txt) and their [complete notice](NOTICE.txt). The browser build adds observation probes, a coroutine boundary and a MuJoCo bridge. The SO-101 exercise uses the manipulation policy and shared guard. No driving network or weights are included.

The unmodified arm model `so101_new_calib.xml` and 13 original STL meshes are from [TheRobotStudio / SO-ARM100 141aea7](https://github.com/TheRobotStudio/SO-ARM100/tree/141aea7bcac2744d92998e30268c413202a56f96/Simulation/SO101), copyright TheRobotStudio and contributors, [Apache License 2.0](../so101/sim/assets/LICENSE). The meshes are shared with [the SO-101 showcase](../so101/NOTICE).

The browser uses [MuJoCo 4.2.0](../vendor/mujoco-LICENSE.txt) and [Three.js](../vendor/three-LICENSE.txt). The inspection grid, lighting, command marker and target ring are display aids. The ring follows the trial goal supplied to the evaluator.

本演示采用 NativePilot 的机械臂策略和原始场景，编译时增加观测记录、协程暂停点与物理引擎接口。SO-101 描述与网格来自 TheRobotStudio。辅助网格、灯光和目标标记仅用于显示。
