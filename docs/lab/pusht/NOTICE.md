# Chorispora · Push-T

The public [2,032-byte controller](https://github.com/Chorispora/pusht-2kb/blob/9b5017e0ac0fa9cf8ccd01a7db40249783275dad/policy.py) and [evaluation loop](https://github.com/Chorispora/pusht-2kb/blob/9b5017e0ac0fa9cf8ccd01a7db40249783275dad/evaluate.py) belong to their authors. This revision has no repository license file. The browser reads both sources on demand from the pinned public revision, checks file sizes and SHA-256 digests, and loads them in a worker. The gallery does not distribute copies of either file. The [author video](https://x.com/Chorispto/status/2138340203630833729) and original result tables remain upstream.

The [Python bridge](bridge.py) adapts the RGB observation, randomized reset, action limits, timeout and scoring of [gym-pusht 0.1.8](https://pypi.org/project/gym-pusht/0.1.8/) © 2024 The Hugging Face team, [Apache-2.0](../pixel/licenses/Gym-PushT.txt). It runs the policy unchanged and inserts pauses in the evaluator in memory. The [shared WebAssembly engine](../pixel/engine.js) uses [Chipmunk2D](../pixel/licenses/Chipmunk2D.txt) from [Pymunk](../pixel/licenses/Pymunk.txt) 6.11.1. The [shared notices](../pixel/NOTICE.md) cover the camera, runtime and libraries. This variant uses only NumPy from the gallery wheel set.

[Reproduction method and limits](../../../tools/pusht/README.md)

## 中文

浏览器按需从作者的固定版本读取原策略与评测程序，校验长度和 SHA-256 后运行。本站没有打包这两份文件。策略保持原样，交互暂停点只加入内存里的评测循环。仿真复用现有的二维物理和相机模块，按 gym-pusht 0.1.8 实现随机开局、纯图像观测和计分。
