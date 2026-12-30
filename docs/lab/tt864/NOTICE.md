# Table tennis sources

This is an independent implementation of meiotoufa’s [two-observation Tiny Return experiment](https://github.com/meiotoufa/tiny-return/tree/bdf2c6ae5a9c967c038fdf976fdf765585b37f12/legacy/864). The scene uses procedural geometry. The program, robot measurements and scoring rules come from that release. **Original** fetches the readable C++ from the pinned revision. Its digest and the match data digest are listed in [engine.js](engine.js).

The match events come from Sony Research, [Outplaying Elite Table Tennis Players with an Autonomous Robot](https://github.com/SonyResearch/ace_public/tree/57ac16a42c25c47bde24cd2a592804f4b800085b/data). They supply the incoming ball states. The simulated robot and its score belong to the Tiny Return experiment. The website fetches the event file at runtime.

The contact module links [MuJoCo 3.3.7](https://github.com/google-deepmind/mujoco/tree/f1d45bd5422c74beddfb0d1deb590a02583d21de) ([Apache 2.0](LICENSE-MuJoCo.txt)) and [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) ([BSD](LICENSE-libccd.txt)). The contact module and arithmetic fallback use [WASI SDK 35 and wasi-libc](../x2/LICENSE-WASI.txt). Rendering uses the gallery’s [Three.js and OrbitControls](../vendor/three-LICENSE.txt).

[WebAssembly build](../../../tools/tt864/build.py) · [Collision model](../../../tools/tt864/model.py) · [Reproduction and comparisons](../../../tools/tt864/README.md)
