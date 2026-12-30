# JEPA letters

[Ken Wu](https://github.com/KenWuqianghao/jepa-letters/tree/6cfcd3618db84fabcf90656a986b2e806506cc4f) released the [1,746-byte controller](policy.py.txt) and [formatted source](readable.py.txt) under the [MIT license](LICENSE-KenWu.txt). Both files are byte-for-byte copies. The player checks their syntax trees before instrumenting the controller for single stepping. Choosing **Unmodified** bypasses that instrumentation and still records CPython events.

[Foreloop Lab](https://github.com/Foreloop-Lab/INTACT-zero-reproduce/tree/cd96ed3ccd8d9ee9adedebad657a0eefb8f1c61b) provides the task, simulation, cameras, interventions and evaluation. The [manifest](files.json) identifies eight source files by size and SHA-256. The worker fetches the scene, URDF, simulator modules and three shaders directly at that revision. Those files remain upstream. The renderer adapts their GLSL declarations to WebGL 2 and uses the same panel lighting. The renderer’s local triangle positions and normals in `geometry.bin` come from the numerical output of [Foreloop’s geometry routine](https://github.com/Foreloop-Lab/INTACT-zero-reproduce/blob/cd96ed3ccd8d9ee9adedebad657a0eefb8f1c61b/simulation/optics.py). The full vertex stream is checked after expansion.

The [AgileX PiPER](https://github.com/agilexrobotics/piper_ros/tree/ac41fcbcdda598f01b51cf6175ed9a24d0dacadc/src/piper_description) robot meshes supplied by Foreloop are bundled in `piper.bin`. [MIT notice for RosenYin](LICENSE-PiPER.txt). [MuJoCo 4.1.0](https://www.npmjs.com/package/@mujoco/mujoco/v/4.1.0) uses the single-threaded WebAssembly build, gzip packaging and JavaScript loader with trailing whitespace normalized. See the [Apache 2.0 license](../vendor/mj41/LICENSE.txt) and [third-party notices](../vendor/mj41/LICENSES_THIRD_PARTY.md).

The player shares the gallery’s existing Pyodide, NumPy, Pillow and Three.js runtimes. [Build and verification](../../../tools/letters/README.md) describe the native reference, browser differences and tests.

## 来源

控制器与可读源码均来自 Ken Wu 发布的 MIT 版本。单步模式核对两份源码的语法树后加入暂停点。原版直接执行 1,746 字节文件，同时记录 CPython 原生事件。Foreloop Lab 提供仿真、三台相机、干扰规则和评分。播放器从指定提交读取八份源文件，校验长度和 SHA-256。随播放器提供的两份几何数据仅存放机器人网格和静态三角形，来源与许可见上方链接。物理由单线程 MuJoCo 4.1.0 WebAssembly 执行。
