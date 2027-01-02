# Code2Control by Ropeway

Copyright (c) 2027 Ropeway. [Project](https://github.com/pengwei07/Code2Control) · [Pinned release](https://github.com/pengwei07/Code2Control/tree/61eff7814de4e5d4760f817ad25715b201f464ca)

This simulation adaptation is shared under the [Code2Control Research Licence 1.0](LICENSE) for non-commercial research and teaching. Third-party components retain [their own terms](THIRD_PARTY.md), including the Unitree Dex5-S model.

We bundled selected Python modules and motion data, compiled and compressed eight scenes, and sampled initial poses and cube scrambles offline. The browser supplies the Python–MuJoCo interface, independent physics simulations for evaluation and planning, instrumentation, a renderer and an interactive bilingual guide. The original Python policies and scoring functions run in the worker. We ported the thread release and cube sticker, axis and magnet updates to JavaScript. Our WebAssembly module extends the gallery build of [MuJoCo](../vendor/mj315/MuJoCo-LICENSE.txt) with [libccd](../vendor/mj315/libccd-LICENSE.txt). Details and numerical differences are in the [reproduction notes](../../../tools/code2control/README.md).
