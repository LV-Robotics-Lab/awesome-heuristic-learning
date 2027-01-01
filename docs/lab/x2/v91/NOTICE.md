# AgiBot X2 Ultra · 91,074 B

[Fengze Xie and Yuyang Wang’s CBWBT release](https://github.com/fxxie2/cbwbt_blog/tree/1ea3412d004e88407d7dc9efed5748ae3e58a94d/code) supplies the Python control loop, C estimator and planner, controller data, motion files and evaluation code. The [MIT license](../LICENSE-cbwbt.txt) covers the controller. The two reference motions are the authors’ scripted squat and dance. The simulation uses their X2 physics model and the same AgiBot surfaces as the [earlier release](../NOTICE.md). See the [robot package declaration](../x2_description.xml) and [bundled AgiBot terms](../LICENSE-AgiBot.txt).

The browser build moves GCC nested functions to file scope, instruments call paths and provides a MuJoCo bridge for Pyodide. The **Original** panel retains the upstream source text. [Build instructions and numerical checks](../../../../tools/x2/v91/README.md) cover these changes.

The reactor links [MuJoCo 3.11.0](https://github.com/google-deepmind/mujoco/tree/b85fdca54f0e0038b804af146a0b4e94199e00d0) under [Apache 2.0](../../vendor/mj311/MuJoCo-LICENSE.txt), [libccd](https://github.com/danfis/libccd/tree/7931e764a19ef6b21b443376c699bbc9c6d4fba8) under [BSD](../../vendor/mj311/libccd-LICENSE.txt) and the [WASI SDK 35.0 runtime](../LICENSE-WASI.txt).

## 中文说明

这两段参考动作由作者编写。蓝色机器人按参考动作显示，银色机器人由控制器根据模拟传感器读数驱动。硬件扰动选项在仿真内模拟坡度、滞后、丢包和推扰。网页保留原版程序和参数，构建时增加调用记录以及浏览器所需的接口。原生与浏览器结果存在数值差异，详见[复现说明](../../../../tools/x2/v91/README.md)。
