# Bimanual lid opening

The control programs, calibration, contact model and compiled assets come from
[Antonio Cao's bimanual_hl](https://github.com/caoandong/bimanual_hl/tree/5ef2e551013834c5b08f0bb1a9411218558f9f1c).
They are distributed under the [MIT license](LICENSE.txt), © 2026 Antonio Cao.
See the author's [third-party notices](THIRD_PARTY_NOTICES.md) for separate credits
and permissions for the arm models.

- MakerMods Metal Arm · [MIT license](Metal-LICENSE.txt), © 2025 MakerMods
- PiPER · [MIT terms](LICENSE.txt), © AgileX Robotics, as credited by the upstream project
- MuJoCo 3.6.0 · [Apache 2.0](MuJoCo-LICENSE.txt), Google DeepMind,
  [third-party notices](../vendor/mj36/LICENSES_THIRD_PARTY.md), [libccd](../vendor/mj36/libccd-LICENSE.txt)
- [Three.js](../vendor/three-LICENSE.txt) for the orbiting observer

This adaptation adds a WebAssembly binding to MuJoCo 3.6.0, a WebGL2 camera renderer
and pause points in the surrounding Python arena and read-only verifier.
The three policy directories are intact. The site uses only the hinged-lid task.
The optional Trial 14 check reads ten photos and three log inputs from the pinned
release or matching local files. In the optional full-folder check the Rust
log and 250 images stay on the user's device. This distribution excludes the original photos,
device logs and hardware adapters.

仿真使用原仓库的机械臂模型、接触场景、相机标定和三份原始策略。
这里新增 MuJoCo 3.6.0 的 WebAssembly 接口、WebGL2 相机和运行停点。
范围仅限铰接盒盖。真机记录核验按需读取上游十幅照片和三份输入，
也可从本机选择摘要相同的文件。可选的完整核验只从本机读取 Rust 日志与 250 幅照片。本包不收录真机照片、设备日志或硬件控制接口。

By default the browser uses the rotating calipers from
[OpenCV 4.13.0](https://github.com/opencv/opencv/blob/4.13.0/modules/imgproc/src/rotcalipers.cpp)
under the [project license](OpenCV-LICENSE.txt) and [source terms](OpenCV-rotcalipers.txt).
This build replaces the matrix wrapper with flat storage for an already computed hull,
adds WebAssembly exports and preserves the original caliper logic and angle convention.
Other OpenCV operations remain in the gallery's Pyodide package.
The page also allows the same two rectangle calculations to be compared in simulation.

The Trial 14 decoder uses [libjpeg-turbo 3.1.3](https://github.com/libjpeg-turbo/libjpeg-turbo/releases/tag/3.1.3)
through its static libjpeg API. This software is based in part on the work of
the Independent JPEG Group. See the [license](libjpeg-turbo-LICENSE.md) and
[IJG README](README.ijg.txt). The [adapter](../../../tools/bimanual-hl/decode.c)
exposes only an in-memory JPEG input and raw RGB output. The browser checks
each file against the pinned source before decoding it. The simulation does
not use this decoder.

在第 14 次试验核验中，默认用 libjpeg-turbo 3.1.3 解码，并用 OpenCV 4.13.0 的
旋转卡壳算法计算最小外接矩形。核验面板可以独立切换上述两项。原始程序、
观测顺序、严格判定和摘要校验算法均保持不变。
