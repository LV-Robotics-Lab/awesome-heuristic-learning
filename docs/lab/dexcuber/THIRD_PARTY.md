# DexCuber licensing and third-party notices

The [MIT license](LICENSE) covers DexCuber’s original software, including its original JavaScript and Python code. Keep that license and copyright notice with redistributed copies or substantial portions. Third-party code, data, and models retain their respective licenses. The software license does not cover media, logos, trademarks, or personal footage.

## Browser release

| Component | Upstream | What changed here |
| --- | --- | --- |
| WUJI Hand 2.3 | [Wuji Technology, MIT](https://github.com/wuji-technology/wuji-description/tree/21af8a041ede95e8e8c9993db85a2dd7c4646e72/hand2/hand2_3/body) | Left and right hand models adapted for simulated wrists, contact pads and reduced collision geometry. Visual meshes are packed into the page. |
| Cube | [MuJoCo cube model, Apache-2.0](https://github.com/google-deepmind/mujoco/tree/ecf86b6ba86381ff198e9fd12c91db9da798847e/model/cube) | The combined model uses adjusted contact, inertia and passive-layer parameters. The renderer draws its own rounded pieces and stickers. |
| MuJoCo 3.17.0 | [Google DeepMind, Apache-2.0](https://github.com/google-deepmind/mujoco) | WebAssembly physics. The offline build adapts the JS loader to use embedded data. |
| Three.js 0.182.0 | [Three.js authors, MIT](https://github.com/mrdoob/three.js/tree/r182) | Bundled with the renderer and pose math. |
| PyCuber | [Adrian Liaw, MIT](https://github.com/adrianliaw/PyCuber/blob/version2/LICENSE) | Cube notation, reference algorithms and checks used in development. |

The full notices, including the notices supplied with MuJoCo, are reproduced in [NOTICES.txt](NOTICES.txt) and in the license viewer in the web and offline editions. Asset changes apply to the generated scene and the contents of `hand.xml.gz`. Names are provided for attribution and do not imply endorsement.

## Python downloads

Python dependencies are installed separately. In particular, the Python reference code imports [kociemba](https://github.com/muodov/kociemba) 1.2.1, whose package metadata lists GPLv2. Its implementation is not bundled in the static site. Review the dependency terms if distributing a combined program. The browser does not run Python. Each reference archive includes its dependency list.
