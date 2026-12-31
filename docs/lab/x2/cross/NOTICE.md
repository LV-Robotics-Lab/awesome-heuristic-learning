# Cross-robot tracking

The release by Fengze Xie, Yuyang Wang and Yisong Yue describes [one controller for fourteen robots](https://fxxie2.github.io/cbwbt_blog/cross.html). The authors credit Yuyang Wang for leading the extension. The [program, simulator and generated references](https://github.com/fxxie2/cbwbt_blog/tree/94e310af0566c157805ee3ba2387d6d2121e8142/code_cross) carry the [project's MIT license](../LICENSE-cbwbt.txt). The browser compiles the controller's two C files with call counters and hoists three local functions for Clang. Python instrumentation suspends execution at selected statements. See the [comparison and build instructions](../../../../tools/x2/cross/).

The physical models come from the [six released robot folders](https://github.com/fxxie2/cbwbt_blog/tree/94e310af0566c157805ee3ba2387d6d2121e8142/code_cross/robots). To keep the actuators and contacts unchanged, the drawing layer is built separately.

- [Unitree G1](LICENSE-unitree_g1.txt), [Unitree H1](LICENSE-unitree_h1.txt), [Booster T1 29DoF](LICENSE-booster_t1_29dof.txt) and [EngineAI PM01](LICENSE-engineai_pm01.txt) use the corresponding [GMR mesh sets](https://github.com/YanjieZe/GMR/tree/25f56db79ac411258b377b6d4ccba0c8ff3372ac/assets). The T1 components use [Apache 2.0](Apache-2.0.txt). The other three use BSD 3-Clause.
- [Booster T2](LICENSE-t2.txt) uses [the accompanying T2 surfaces](https://github.com/fxxie2/cbwbt_blog/tree/94e310af0566c157805ee3ba2387d6d2121e8142/code_t2/assets). The five sets above have been converted into local coordinates, simplified and recolored for display. The mesh conversion checks the rigid transforms against the 501 reference poses of each robot before simplification.
- [AgiBot X2 Ultra](LICENSE-x2_ultra.txt) shares the [original X2 drawing](../NOTICE.md) and [AgiBot terms](../LICENSE-AgiBot.txt).

Runtime components include [MuJoCo 3.11.0](../../vendor/mj311/MuJoCo-LICENSE.txt), [libccd](../../vendor/mj311/libccd-LICENSE.txt), [WASI SDK 35.0](../LICENSE-WASI.txt), Pyodide, NumPy and Three.js. The six programs run in simulation. No motion capture dataset, film or audio is packaged here.
