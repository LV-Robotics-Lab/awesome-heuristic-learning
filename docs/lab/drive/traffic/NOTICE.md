# Highway and roundabout · sources and notices

[ziangit’s driving benchmark](https://github.com/ziangit/beating-driving-nns-with-1kb/tree/10c87b66fed2b8c02708f4b889f26abbb7154330) provides two 998-byte control programs. The pinned tree has no declared redistribution license for its files. This gallery uses independent mathematical implementations, original Canvas vector drawings and newly measured comparison results. No upstream controller files, pretrained models, evaluation tables, images or videos are bundled.

- The [highway policy](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/policies/highway.py) and [roundabout policy](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/policies/roundabout.py) run in Python only during the native comparison. The browser runs [highway.js](highway.js) or [roundabout.js](roundabout.js).
- The [evaluation loop](https://github.com/ziangit/beating-driving-nns-with-1kb/blob/10c87b66fed2b8c02708f4b889f26abbb7154330/evaluate.py#L45-L73) defines the held-out protocol. In **Original**, choosing a GitHub entry explicitly requests that file from the fixed commit, without credentials or response caching. The viewer checks the [SHA-256](../source.js) before displaying plain text. The downloaded text never enters the simulation or an evaluator.
- [HighwayEnv 1.12.2](https://pypi.org/project/highway-env/1.12.2/), © 2018 Edouard Leurent, [MIT](HighwayEnv-LICENSE.txt). The two default road networks in [networks.js](networks.js) are generated from the installed package’s lane configuration. [roads.js](roads.js) and [dynamics.js](dynamics.js) adapt the reset, lane geometry, kinematics, traffic, collisions, observations and reward rules for these tasks. [Upstream project](https://github.com/Farama-Foundation/HighwayEnv)
- The [random generator](random.js) adapts the gallery’s [PCG64 implementation](../../air-hockey/random.js) and uses the [NumPy Ziggurat tables](../../ant/normal-tables.js) under the gallery’s [NumPy notices](../../ant/NumPy-LICENSE.txt). The [native comparison](../../../../tools/drive/traffic/README.md) uses the installed [Gymnasium 1.4.0](https://pypi.org/project/gymnasium/1.4.0/) package.

## 中文说明

两项驾驶规则来自 ziangit 的固定版本，各为 998 字节。上游未声明其文件的再分发许可。本页依据算法独立编写 JavaScript，车辆、道路和图示均独立绘制。对照数据来自本次实测。本站未打包上游程序、训练模型、评测表、图片或视频。

“原始代码”默认跟随正在执行的 JavaScript。主动选择 GitHub 项时，浏览器才从上游请求固定版本的 Python 文本。请求不携带凭据，禁用缓存，按 SHA-256 核对后仅供阅读。页面不会执行该文本。原始 Python 仅在独立的原生核对工具中运行。

车道几何与环境逻辑改编自 MIT 许可的 HighwayEnv 1.12.2。随机数生成复用本站 PCG64 算法与 NumPy 正态采样表。许可证、改编说明和核对方法见上方链接。
