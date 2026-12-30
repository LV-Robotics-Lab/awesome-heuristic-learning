# AirHockeyArm-v0 · Sources and attribution

The benchmark and its three evaluated policies come from [study-overflow / Robotics-Final-HeuristicAirhockey](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/tree/2bd51cd08927dbf120f606d974861609e8b5ed28). This project reports a Tsinghua University course experiment. The [pinned source tree](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/tree/2bd51cd08927dbf120f606d974861609e8b5ed28) and [package metadata](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/pyproject.toml) contain no declared license for redistributing the release.

- [Controllers](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/policies/air_hockey.py) · [Random baseline](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/policies/base.py#L19-L30)
- [Simulator](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/air_hockey_env.py) · [Seed splits](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/envs.py#L11-L17) · [Evaluator](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/evaluate.py)
- [Reproduction and tests](../../../tools/air-hockey/README.md) · [Source digests](upstream.js)

The gallery supplies an independent JavaScript implementation of the equations, an original Canvas renderer and live instrumentation. This distribution omits the authors’ Python modules, model, recordings, report and conversation data. Opening a GitHub option in **Original** requests a plain-text reference directly from the pinned upstream URL, checks its SHA-256 and displays it read-only. The application requests no such file during a run, does not cache a copy for later use and never executes the response. The direct GitHub link remains available if verification fails. The optional Python verifier runs against a separate local checkout.

The integer-seed generator in [random.js](random.js) uses the gallery’s [Hopper implementation](../hopper/random.js) of one-word NumPy SeedSequence and PCG64. The gallery includes the [NumPy license and notices](../ant/NumPy-LICENSE.txt). The link geometry, rail markings, colors and motion guides in [arena.js](arena.js) are gallery artwork.

## 中文说明

此实验依据 study-overflow 发布的清华大学课程项目，在 JavaScript 中独立实现三种控制器和单臂气垫球的方程。固定版本未列出允许再分发的许可证。本站提供自行绘制的球台、机械臂和执行跟踪，未打包上游 Python 文件、模型、录像、报告或对话资料。

选择“原始代码”里的 GitHub 选项后，浏览器才从原仓库读取对应 Python 文本并核对 SHA-256。文本仅供查看，不参与执行。核对失败时仍可打开固定版本的 GitHub 链接。复现测试使用本地另备的上游源码。整数种子生成器沿用站内 Hopper 的 NumPy 随机数实现，许可与来源见上方链接。
