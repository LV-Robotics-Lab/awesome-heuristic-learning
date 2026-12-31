# Copula Lab six-face workcell

The [author’s six-face experiment](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/cube) uses a separate controller outside the 5,081-byte tabletop benchmark. [Copula Lab’s MIT license](Copula-LICENSE.txt) covers its source. The unchanged [workcell](original/solve-cell.js), [sticker search](original/facelets.js), [wrist kinematics](original/cube-policy.js), [initialization](original/starts.js), [random generator](original/challenge.js) and [scene template](original/scenes.json) are identified in the [manifest](manifest.js).

The gallery’s [generator](../../../tools/solve/instrument.mjs) inserts suspension points and records calls in [cell.js](cell.js), [search.js](search.js) and [wrist.js](wrist.js). The initial search runs at the first trace event before any physical command. [index.js](index.js) adapts the result to the gallery runner. The renderer reuses the [PiPER meshes](../copula/piper.bin) and the gallery’s [Three.js distribution](../vendor/three-LICENSE.txt). The model and scene template derive from RosenYin’s [AgileX PiPER](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45/assets/agilex_piper) via MuJoCo Menagerie under its [MIT license](PiPER-LICENSE.txt).

The [locked package](https://github.com/copula-lab/intact-zero-hl/blob/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/cube/package-lock.json) is Google DeepMind’s [mujoco-js 0.0.7](https://registry.npmjs.org/mujoco-js/-/mujoco-js-0.0.7.tgz), reporting MuJoCo 3.3.8. [engine.mjs](../../../tools/solve/engine.mjs) extracts and compresses its unaltered WebAssembly bytes. The JavaScript initializer reads those bytes separately. See the [Apache 2.0](vendor/MuJoCo-LICENSE.txt) and [libccd](vendor/libccd-LICENSE.txt) notices.

[trig.js](trig.js) limits five [V8 and fdlibm functions](https://github.com/nodejs/node/blob/v26.15.0/deps/v8/src/base/ieee754.cc) to this controller and its diagnostic readouts. The [build script](../../../tools/solve/trig.mjs) retains the expression-level fused rounding used by the tested Node build. [V8 and Sun notices](vendor/V8-LICENSE.txt) and [WASI runtime licenses](vendor/WASI-LICENSE.txt) accompany the module. If this optional module cannot compile, the task uses native trigonometry and the guide identifies the fallback.

[Measurements and reproducible checks](../../../tools/solve/README.md) include the three failed controls. Results concern a reduced physical model with exact simulated observations. Mechanical interlocks, corner jams, camera recognition and real-world behavior remain outside this experiment.

## 中文

[六面复原](https://github.com/copula-lab/intact-zero-hl/tree/220c9d79ebeed0d71e7586128f36a83a58465a45/experiments/cube)使用独立控制器，未计入 5,081 字节的桌面基准。原版源码、PiPER 模型、MuJoCo 和数学库的许可证及改动说明见上方链接。网页在执行中记录真实调用，保留原有物理参数与判定条件。数学模块不兼容时会使用浏览器内置函数，导读会标明回退。

该实验使用精确仿真状态和简化接触模型，未验证机械互锁、角块卡滞、相机识别或真机表现。[复核说明](../../../tools/solve/README.md)列出逐局数据和三个失败对照。
