# AgiBot X2 Ultra

The [CBWBT release](https://github.com/fxxie2/cbwbt_blog/tree/c9f1f516afe6f3689a7bcc1bd84315aacfdc99d6/code) by Fengze Xie and Yuyang Wang supplies the controller, evaluation code and two programmatically authored reference motions. Their [MIT license](LICENSE-cbwbt.txt) is included. The published [squat generator](https://github.com/fxxie2/cbwbt_blog/blob/c9f1f516afe6f3689a7bcc1bd84315aacfdc99d6/code/tools/make_example.py) and [dance choreography](https://github.com/fxxie2/cbwbt_blog/blob/c9f1f516afe6f3689a7bcc1bd84315aacfdc99d6/code/demos/choreography.py) document the two inputs. No recorded human motion files, trained policy, film or audio are included.

The AgiBot X2 robot and surfaces come from the release’s [assets](https://github.com/fxxie2/cbwbt_blog/tree/c9f1f516afe6f3689a7bcc1bd84315aacfdc99d6/code/assets). The distribution preserves both the [x2_description package declaration](x2_description.xml) and [AgiBot license supplied by the project](LICENSE-AgiBot.txt). The model is compiled from the release’s physics-only plant. Visual vertices are expressed in their original body frames. The blue reference tint, lighting and floor are local rendering choices.

The reactor includes [MuJoCo 3.11.0](https://github.com/google-deepmind/mujoco/tree/b85fdca54f0e0038b804af146a0b4e94199e00d0) ([Apache 2.0](../vendor/mj311/MuJoCo-LICENSE.txt)), [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) ([BSD](../vendor/mj311/libccd-LICENSE.txt)) and [WASI SDK 35.0 runtime components](LICENSE-WASI.txt). The gallery provides Pyodide, NumPy and Three.js.

[Build and verification](../../../tools/x2/README.md) describe the Clang adaptations, call instrumentation, separate clocks and numerical differences.

## 中文说明

本演示使用 Xie 与 Wang 发布的 Python 与 C 控制器、原版评测器，以及作者按公式编写的下蹲挥手和舞蹈动作。机器人模型与网格来自智元 X2 资源包，保留了原软件包声明和项目提供的许可证。控制器根据传感器数据实时计算电机指令。蓝色机器人仅用于显示参考动作。两段动作均按评测器的 10 秒上限运行，实机与真人动作捕捉数据集不在本次复现范围内。
