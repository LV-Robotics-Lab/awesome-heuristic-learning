# MonoBow

This browser port adapts [Fan Zhou’s MonoBow](https://github.com/fanchou/MonoBow/tree/0a5773319307a4c73debd2081b6f732fec3de8ec) for a single open A4 string. Copyright © 2026 Fan Zhou (fanchou), [MIT](LICENSE.txt). The files in `upstream/` are source snapshots at that revision. The browser uses the original MJCF, parameters from the frozen evaluation and JavaScript translations of the arm controller, waveguide, microphone and listening tests.

The shared [MuJoCo](../vendor/mujoco-LICENSE.txt) runtime integrates the dynamics. [Three.js](../vendor/three-LICENSE.txt) draws the scene. The housing, wood finish, fasteners and contact ring are visual additions. The optional sound comes from the simulated bridge load for the selected stroke.

本演示移植Fan Zhou（fanchou）的 MonoBow 单弦 A4 测试。原项目采用 MIT 许可。仿真使用原始 MJCF 与冻结参数，关节外壳、木纹、螺栓和接触标记仅用于展示。试听信号由当前一弓的模拟琴桥受力生成。
