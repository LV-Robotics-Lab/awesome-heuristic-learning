# Driving · sources and notices

The benchmark and the 996-byte controller are described in [ziangit’s release](https://github.com/ziangit/beating-driving-nns-with-1kb/tree/10c87b66fed2b8c02708f4b889f26abbb7154330). The pinned tree does not declare a license for redistributing its files. This gallery supplies an independent mathematical implementation, instrumented execution and original vector artwork. It does not bundle the release’s Python files, neural models, data tables, figures or video.

- [996-byte Python rule](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/policies/carracing.py) · [Readable version](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/policies/readable/carracing_readable.py) · [Scoring harness](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/evaluate.py#L144-L172)
- [Development history](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/hl_iterations.json) · [Published held-out runs](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/results/carracing100.csv) · [File digests](source.js)
- [Gymnasium 1.4.0](https://github.com/Farama-Foundation/Gymnasium/tree/v1.4.0/gymnasium/envs/box2d), © 2016 OpenAI and © 2022 Farama Foundation, [MIT](../classic/Gymnasium-LICENSE.txt). The gallery adapts the procedural track, physics, sensor projection and scoring rules in [car_racing.py](https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/box2d/car_racing.py) and [car_dynamics.py](https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/gymnasium/envs/box2d/car_dynamics.py).
- [pybox2d 2.3.10](https://github.com/pybox2d/pybox2d/tree/ed9d7b04f7099a15984c727dbce46c13abd64409), Erin Catto and Ken Lauer, [zlib](../classic/box/Box2D-LICENSE.txt). The modified WASI build uses a [new vehicle and contact bridge](../../../tools/drive/bridge.cc), omits Python exceptions and uses the gallery’s [ARM64 arithmetic profile](../../../tools/koriwalker/build.py). [WASI SDK 35](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35) · [Standard library and runtime notices](../../../tools/go/notices)
- The seed expansion and PCG64 draws use [random.js](../air-hockey/random.js) and the gallery’s [NumPy notices](../ant/NumPy-LICENSE.txt).
- The optical reference is [pygame-ce 2.5.7](https://github.com/pygame-community/pygame-ce/tree/2895f7aed85ca8fdff2704c42b286cefcf6a6344), including its SDL_gfx primitives by A. Schiffler and smoothscale operations by the pygame contributors. The native comparator uses the installed package. The [standalone camera](../../../tools/drive/camera.cc) independently computes sparse green-channel samples from geometry using antialiased edges, span fills and separable integer area resampling. Neither pygame nor SDL_gfx is linked or shipped here.

**Original** follows the executing JavaScript. Choosing a GitHub entry requests a plain-text file directly from the pinned release with credentials omitted and caching disabled. The viewer verifies its SHA-256 before display. The response never enters the simulation or the JavaScript evaluator. An unverified response is discarded. [Reproduction and tests](../../../tools/drive/README.md)

## 中文说明

此处依据 ziangit 公布的 996 字节驾驶规则独立编写 JavaScript 实现。固定版本未声明文件再分发许可，本站未打包原项目的 Python 文件、神经网络模型、数据表、图片或视频。俯视赛道和车辆为独立绘制的教学视图。

物理环节采用 Gymnasium 1.4.0 公开的道路、车辆和计分规则，底层为改编的 pybox2d 2.3.10。稀疏相机直接对当前场景投影采样。原生核对使用 pygame-ce 2.5.7，浏览器没有链接或分发 pygame 和 SDL_gfx。各部分许可证和修改说明见上方链接。

“原始代码”默认跟随实时 JavaScript。主动选择 GitHub 项后，才会向上游固定版本请求 Python 文本，核对 SHA-256 后仅供阅读。页面不执行或缓存所取文件。
