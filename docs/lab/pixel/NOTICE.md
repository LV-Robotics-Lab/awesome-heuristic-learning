# Pixel Code Policy · Push-T

## Release

[Pixel Code Policy](https://github.com/Jianghanxiao/PixelCodePolicy/tree/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f) © 2026 Hanxiao Jiang. [MIT license](PixelCodePolicy-LICENSE.txt). [Release file hashes](release.json).

The [eight Push-T files](https://github.com/Jianghanxiao/PixelCodePolicy/tree/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f/sim_tasks/push_t/policy), [shared runtime and observation interface](https://github.com/Jianghanxiao/PixelCodePolicy/tree/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f/claude_exploration_setup/common), [evaluator and task configuration](https://github.com/Jianghanxiao/PixelCodePolicy/tree/5ff98aa107f3326cef1c5fc96ab97d45a1784c9f/claude_exploration_setup/push_t) retain their release bytes. The site serves Python sources as plain text and restores original paths in the worker. The interactive adapter supplies the environment and adds four suspension points in the evaluator in memory. The policy and fitted files run unchanged.

## Simulation and presentation

- [gym-pusht 0.1.5](https://pypi.org/project/gym-pusht/0.1.5/) © 2024 The Hugging Face team, [Apache-2.0](licenses/Gym-PushT.txt). The gallery adapts reset, geometry, absolute-position control, termination and RGB observations in [evaluate.py](evaluate.py), [engine.js](engine.js), [world.c](../../../tools/pixel/world.c) and [camera.c](../../../tools/pixel/camera.c). The two-part T uses convex polygon clipping for overlap. This adapter covers the pixels and agent position mode of PushT-v0.
- The physics binary contains the Chipmunk2D C sources shipped in [Pymunk 6.11.1](https://pypi.org/project/pymunk/6.11.1/). [Chipmunk2D license](licenses/Chipmunk2D.txt) © 2007–2015 Scott Lembcke and Howling Moon Software. [Pymunk license](licenses/Pymunk.txt) © 2007–2025 Victor Blomqvist. The camera follows the environment's [Pymunk drawing helper](licenses/Pymunk-draw.txt) © 2007–2016 Victor Blomqvist. All three use MIT terms.
- [Build script](../../../tools/pixel/build.py) with [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) and [runtime notices](../../../tools/go/notices). The camera implements the required integer drawing primitives and fixed-size linear sampling independently. Pygame and Shapely are used in native comparisons only. The larger canvas and path overlays are original gallery artwork.
- The page shares [Pyodide 314.0.8](../pybot/LICENSE-Pyodide.txt) and [CPython](../pybot/LICENSE-Python.txt) with PyBot. It loads the gallery's [unmodified wheels](../hlimage/wheels/) for NumPy, SciPy, OpenCV, Pillow and imageio. Their distributions contain their own notices. The [package lock](../pybot/python/pyodide-lock.json) supplies the integrity checks.

The [authors' website](https://jianghanxiao.github.io/pixel-code-policy/) and [RoboTwin viewer](https://jianghanxiao.github.io/pixel-code-policy/robotwin/index.html) remain separate from the interactive example. No original video or demonstration trajectory is included in this module.

## 中文说明

本例使用 Hanxiao Jiang 团队公开的 Pixel Code Policy 程序和拟合参数，具体版权署名以 [MIT 许可](PixelCodePolicy-LICENSE.txt) 为准。源码以文本文件保存，进入浏览器后按上游路径恢复。策略原样执行，交互适配器仅在评测循环中添加暂停点并接入环境。

物理求解器来自 Pymunk 6.11.1 随包提供的 Chipmunk2D。依据 gym-pusht 0.1.5 实现了本任务用到的观测、接触、控制和计分规则。相机用独立编写的光栅化代码生成图像。场景大图、轨迹线和预测轮廓由本站绘制。原作视频仍指向作者的公开资源。详见[复现方法和逐种子核对](../../../tools/pixel/README.md)。
