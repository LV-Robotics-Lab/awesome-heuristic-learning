# Booster T2 motion tracking

The controller, evaluator and authored squat-and-reach motion come from [CBWBT, revision 2f02b58](https://github.com/fxxie2/cbwbt_blog/tree/2f02b5846564d38eb3c8d71ca83a524c323ab2f4/code_t2) under the [project MIT license](LICENSE-cbwbt.txt). The source view exposes the original tracking code and the table of joint settings. The [BoosterRobotics meshes and T2 model](https://github.com/BoosterRobotics/booster_assets) retain their [BSD 3-Clause license](LICENSE-Booster.txt).

The browser package contains a compiled model, mesh data in body coordinates, a WebAssembly reactor and the source archive. The adaptation uses Clang-compatible controller functions, a WebAssembly binding in place of the Linux build step, a selectable clock and measurement hooks. See [Build and verification](../../../../tools/x2/booster/README.md).

The reactor includes [MuJoCo 3.11.0](https://github.com/google-deepmind/mujoco/tree/b85fdca54f0e0038b804af146a0b4e94199e00d0) ([Apache 2.0](../../vendor/mj311/MuJoCo-LICENSE.txt)), [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) ([BSD](../../vendor/mj311/libccd-LICENSE.txt)) and [WASI SDK 35.0 runtime components](../LICENSE-WASI.txt). The viewer uses Pyodide, NumPy and Three.js.

## 中文说明

此处运行的是加速进化 T2 专用程序和作者随仓库发布的下蹲伸手样例。仿真环境采用原模型，显示网格转换到各自的刚体坐标系。浏览器适配了编译和链接、时钟、函数追踪以及物理引擎接口。上方列出各部分的来源及许可。
