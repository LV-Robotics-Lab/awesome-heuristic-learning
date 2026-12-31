# Policy Golf · Push-T

The original Python controllers belong to **tantansir**. [MIT license](LICENSE) © 2026 tantansir. The [pinned repository](https://github.com/tantansir/policy-golf/tree/27be6f38f7f6bae18d95d5cf1020db3eb769c311) publishes the compact files and the evaluator. These local copies retain every release byte. [Sizes and SHA-256 digests](release.json) also identify the evaluation records used for comparison.

| Site file | Original file |
|---|---|
| [pusht-pixels.py.txt](pusht-pixels.py.txt) | [tasks/pusht-pixels.py](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/pusht-pixels.py) |
| [pusht.py.txt](pusht.py.txt) | [tasks/pusht.py](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/pusht.py) |
| [extra-pusht_hold.py.txt](extra-pusht_hold.py.txt) | [tasks/extra/pusht_hold.py](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/extra/pusht_hold.py) |
| [common.py.txt](common.py.txt) | [common.py](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/common.py) |
| [readable-pusht-pixels.py.txt](readable-pusht-pixels.py.txt) | [tasks/readable/pusht-pixels.py](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/readable/pusht-pixels.py) |
| [readable-pusht.py.txt](readable-pusht.py.txt) | [tasks/readable/pusht.py](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/readable/pusht.py) |

The [gallery adapter](bridge.py) selects the Push-T branch of `common.py` in memory and pauses the evaluator at the observation, command and simulation boundaries. The smaller programs execute directly. The annotated versions are reading aids. [hold.py](hold.py) is the gallery’s implementation of the author’s [final-step test](https://github.com/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/results/agents/pusht_min.json#L30-L70). [try-target.py](try-target.py) runs a local, unscored comparison.

## Simulation and runtime

- [gym-pusht 0.1.8](https://pypi.org/project/gym-pusht/0.1.8/) © 2024 The Hugging Face team, [Apache-2.0](../pixel/licenses/Gym-PushT.txt). The browser implements its state and pixels-plus-disc modes. It shares the gallery’s [position controller](../pixel/engine.js), [Chipmunk world](../../../tools/pixel/world.c) and [camera source](../../../tools/pixel/camera.c). The [separate build](../../../tools/push-golf/build.py) handles off-screen edges and contact anti-aliasing for this example.
- The solver is compiled from the Chipmunk2D sources included in [Pymunk 6.11.1](https://pypi.org/project/pymunk/6.11.1/). [Chipmunk2D](../pixel/licenses/Chipmunk2D.txt) © 2007–2015 Scott Lembcke and Howling Moon Software. [Pymunk](../pixel/licenses/Pymunk.txt) © 2007–2025 Victor Blomqvist. [Pymunk drawing helper](../pixel/licenses/Pymunk-draw.txt) © 2007–2016 Victor Blomqvist. All three are under MIT terms.
- Other notices cover [WASI](../../../tools/go/notices), [Pyodide](../pybot/LICENSE-Pyodide.txt), [CPython](../pybot/LICENSE-Python.txt) and the [NumPy wheel](../hlimage/wheels/). The [Pyodide lock file](../pybot/python/pyodide-lock.json) pins its package digest. Native verification uses Pygame, OpenCV and Shapely separately.

## 中文说明

三份短程序均来自 tantansir 的 Policy Golf，按 [MIT 许可](LICENSE) 保留原始字节和署名。可读版用于查阅。浏览器使用原始短程序决策，在评测环节加入观测、指令和物理推进的暂停点。保持版的原评测脚本未随仓库发布，本站按公开记录实现第 300 步验收。试推使用独立仿真，不写入成绩。

仿真器采用 Pymunk 6.11.1 的 Chipmunk2D 源码，遵循 gym-pusht 0.1.8 的两种输入规则。本例单独编译了修正画外边线裁切和接触点抗锯齿的相机。详见[复现方法、差异与逐局证据](../../../tools/push-golf/README.md)。
