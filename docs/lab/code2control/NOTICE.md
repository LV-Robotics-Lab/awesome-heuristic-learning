# Code2Control by Ropeway

Copyright (c) 2027 Ropeway. [Project](https://github.com/pengwei07/Code2Control) · [Pinned release](https://github.com/pengwei07/Code2Control/tree/61eff7814de4e5d4760f817ad25715b201f464ca)

This simulation adaptation is shared under the [Code2Control Research Licence 1.0](LICENSE) for non-commercial research and teaching. Third-party components retain [their own terms](THIRD_PARTY.md), including the Unitree Dex5-S model.

We bundled selected Python modules and motion data, compiled and compressed three scenes, and sampled initial poses offline. The browser supplies the Python–MuJoCo interface, two simulation loops for feedback control, instrumentation, a renderer and an interactive bilingual guide. The original policies and scoring functions run in the worker. Details and numerical differences are in the [reproduction notes](../../../tools/code2control/README.md).
