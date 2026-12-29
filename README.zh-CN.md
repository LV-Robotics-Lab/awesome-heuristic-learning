# Awesome Heuristic Learning [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)

探索如何用代码替代神经网络。这里收录可运行的程序、相关实验和自动发现这些程序的方法。

**[打开演示页](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh) · [英文解读](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/) · [复现说明](REPRODUCTIONS.md) · [English](README.md) · [推荐项目](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/issues/new?template=suggest.yml) · [参与贡献](CONTRIBUTING.md)**

<table>
<tr>
  <td width="25%" align="center"><a href="https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pen"><img width="240" src=".github/showcase/pen.svg" alt="灵巧手转笔"><br><b>灵巧手转笔</b></a><br><sub>8 个手势 · 365 B</sub></td>
  <td width="25%" align="center"><a href="https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ball"><img width="240" src=".github/showcase/ball.svg" alt="掌内转球"><br><b>掌内转球</b></a><br><sub>21 个关节 · 103 B</sub></td>
  <td width="25%" align="center"><a href="https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#mnist"><img width="240" src=".github/showcase/mnist.svg" alt="手写数字识别"><br><b>手写数字识别</b></a><br><sub>3 个分类器</sub></td>
  <td width="25%" align="center"><a href="https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#tanks"><img width="240" src=".github/showcase/tanks.svg" alt="级联水箱"><br><b>级联水箱</b></a><br><sub>80 B 参数</sub></td>
</tr>
</table>

在[启发式学习](https://trinkle23897.github.io/learning-beyond-gradients/)中，作者根据运行反馈改进程序。*策略*是程序选择动作的规则。比如，漏接一次球，可能会让编程智能体发现接球规则漏算了一次反弹。

神经网络可以参与编写程序，写好的程序可以独立运行。机器人连续选择动作，分类器只需选择一次标签。答对得 1 分，答错得 0 分，平均回报就等于准确率。这里也收录预测动作后果的动力学模型，以及自动发现这些程序的方法。

## 目录

[从这里读起](#从这里读起) · [机器人控制](#机器人控制) · [图像识别](#图像识别) · [动力学模型](#动力学模型) · [游戏决策](#游戏决策) · [程序发现](#程序发现) · [参与贡献](#参与贡献)

## 从这里读起

- **[Beating Neural Nets with Code](https://trinkle23897.github.io/beating-neural-nets/#zh)** – Jiayi Weng 用转笔、图像识别和围棋展示编程智能体如何根据轨迹、错误和胜率修改程序。 <sub>2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#bnn) · [原文](https://trinkle23897.github.io/beating-neural-nets/#en) · [代码](https://github.com/Trinkle23897/beating-neural-nets) · [原帖](https://x.com/Trinkle23897/status/2136741783677829219)
- **[Learning Beyond Gradients](https://trinkle23897.github.io/learning-beyond-gradients/)** – 跟着打砖块控制器逐次修改规则，看它如何打破球路循环，最终拿到满分。 <sub>Jiayi Weng · 2026</sub> · [代码](https://github.com/Trinkle23897/learning-beyond-gradients)

## 机器人控制

- **[Unitree Dex5-S · 灵巧手转笔](https://github.com/Trinkle23897/beating-neural-nets/tree/main/unitree)** – 根据落笔时的高度和朝向选定起始拍，之后每 960 毫秒循环八个手势。 <sub>Jiayi Weng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pen) · [48 个起点对照](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zhessay/#phase-sweep) · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pen) · [方法](https://trinkle23897.github.io/beating-neural-nets/#zh-appendix-unitree) · [任务](https://github.com/Trinkle23897/beating-neural-nets/blob/main/prompts/unitree/TASK.md) · [原帖](https://x.com/Trinkle23897/status/2137789994047852852)
- **[BrainCo Revo3 · 掌内转球](https://github.com/DavidLXu/revo3-heuristic-learning)** – 共享的正弦波配合相位偏移驱动 21 个关节，每个关节的权重编码为一个字节。 <sub>Lixin Xu · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ball) · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-ball) · [控制循环](https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/minimal.py) · [原帖](https://x.com/davidxulixin/status/2137312305897746728)
- **[MuJoCo 四足行走](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/mujoco/ant)** – 先由步态程序给出候选动作，再通过短时域规划测试修正量，决定仿真四足机器人的下一步。 <sub>Jiayi Weng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ant) · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-ant) · [原文](https://trinkle23897.github.io/learning-beyond-gradients/)
- **[EnvPool 启发式策略](https://github.com/sail-sg/envpool/blob/v1.4.0/envpool/mujoco/gym/heuristic.py)** – 面向 Atari 和 MuJoCo 的分任务策略。可对照源码与 11 项 MuJoCo 任务在配对初始条件下的回报。 <sub>EnvPool · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#envpool) · [Atari](https://github.com/sail-sg/envpool/blob/v1.4.0/envpool/atari/heuristic.py) · [评测](https://github.com/Trinkle23897/beating-neural-nets/blob/main/results/mujoco11.csv)
- **[RHO](https://rho-robotics.github.io/)** – HELIX 根据仿真轨迹修改机器人策略仓库。CaP-Bench 配置在执行阶段直接运行生成的代码，无需调用语言模型。 <sub>Elmaaroufi et al. · 2026</sub> · [论文](https://arxiv.org/abs/2606.16458) · [优化器](https://github.com/KE7/helix)
- **[Code as Policies](https://code-as-policies.github.io/)** – 语言模型组合感知和运动接口，写出生成路径点或根据观测做反馈控制的 Python 程序。 <sub>Liang et al. · 2022</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#cap) · [论文](https://arxiv.org/abs/2209.07753) · [笔记本](https://github.com/google-research/google-research/blob/master/code_as_policies/Interactive_Demo.ipynb)
- **[Deep Symbolic Policy](https://proceedings.mlr.press/v139/landajuela21a.html)** – 循环神经网络搜索适合控制的数学表达式，得到的公式将观测直接映射到动作。 <sub>Landajuela et al. · 2021</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#dsp) · [代码](https://github.com/dso-org/deep-symbolic-optimization)

两段灵巧手演示都在 MuJoCo 中运行。字节数包括控制代码和编码权重。在[浏览器演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&view=guide#pen)里可选择「讲解」查看输入和变量，也可点击单行查看注释和当前值。

## 图像识别

- **[MNIST 手写数字识别](https://paperpaper886.github.io/mnist-byte-golf-bench/)** – 两个 NumPy 程序对 10,000 张测试图中的 453 张给出了不同答案。可以在演示页逐张对照。 <sub>Miles Cranmer · aiusecaneverything · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#mnist) · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-mnist) · [规则](https://x.com/MilesCranmer/status/2137489204334506114) · [评测](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/results.json) · [复算方法](tools/MNIST.md)
- **[ImageNet 图像分类](https://github.com/Trinkle23897/beating-neural-nets/tree/main/imagenet)** – 视觉词典和分类器通过训练数据拟合，作者报告 Top-1 准确率为 66.0%。项目提供参数文件和重新拟合流程。 <sub>Jiayi Weng · 2026</sub> · [原文](https://trinkle23897.github.io/beating-neural-nets/#zh) · [其他任务](https://github.com/Trinkle23897/beating-neural-nets/tree/main/four-cv-tasks)

| MNIST 原帖 | 作者 | 语言 | 测试准确率 |
| --- | --- | --- | ---: |
| [154 B](https://x.com/MilesCranmer/status/2137236204248764563) | Miles Cranmer | Python + NumPy | 95.11% |
| [147 B](https://x.com/SolsticeEm73365/status/2137307196853739661) | aiusecaneverything | Python + NumPy | 95.26% |
| [130 B](https://x.com/SolsticeEm73365/status/2137352725448818863) | aiusecaneverything | Jelly | 96.66% |

三个成绩均用[网页的 JavaScript 实现](tools/compact/README.md)在完整测试集上独立复算。Jelly 采用自己的单字节码页，不属于 Python 规则组。

## 动力学模型

- **[级联水箱预测 · small_ctsubnet](https://github.com/xchraf/small_ctsubnet/blob/747cfe1dd04c9c17ab8b3fc1e3379c224911162d/small_ctsubnet.ipynb)** – 40 个半精度参数描述串联水箱的双状态模型。作者报告从样本索引 50 起，输出电压的均方根误差为 0.2189 V。 <sub>xchraf · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#tanks) · [原图](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-tanks) · [代码](https://github.com/xchraf/small_ctsubnet)
- **[SINDy 系统辨识](https://doi.org/10.1073/pnas.1517384113)** – 通过稀疏回归从候选函数库中选出少量项，描述动力系统的状态怎样随时间变化。 <sub>Brunton et al. · 2016</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#sindy) · [PySINDy](https://github.com/dynamicslab/pysindy)

## 游戏决策

- **[打砖块](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/atari/breakout)** – 控制器考虑撞墙后的折返，估计球的落点。对照文章短片的 294 帧逐步检查策略，也可以查看 387 到 864 分的四段原始录像。 <sub>Jiayi Weng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#breakout) · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-breakout) · [原文](https://trinkle23897.github.io/learning-beyond-gradients/) · [控制代码](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/atari/_paddle.py#L169)
- **[乒乓球接球预测](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/atari/pong/heuristic_pong.py)** – 改变来球方向，观察挡板控制器如何预测撞墙后的落点。浏览器用合成坐标测试 EnvPool v1.4.0 的原始画面规则。 <sub>Jiayi Weng · EnvPool · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pong) · [控制代码](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/atari/_paddle.py#L129) · [评测](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/atari-openings.csv)
- **[ViZDoom](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/vizdoom)** – 屏幕图像处理指导移动和补给。两段回放分别展示两个任务各十个初始条件的运行情况。 <sub>Jiayi Weng · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#doom) · [原文](https://trinkle23897.github.io/learning-beyond-gradients/)
- **[Montezuma’s Revenge](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/atari/montezuma)** – 一段 400 分的通关尝试，展示连续多次跳跃和攀爬中，前面的决策如何影响后续进度。 <sub>Jiayi Weng · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#montezuma) · [原文](https://trinkle23897.github.io/learning-beyond-gradients/)
- **[十九路围棋](https://github.com/Trinkle23897/beating-neural-nets/tree/main/go)** – 在浏览器中和 6.3 终版直接下棋。在 Jiayi Weng 的留出评测中，它对 Pachi 500 的 512 局胜了 384 局。可对照 6.2 初始版，看看树搜索如何影响落子。 <sub>Jiayi Weng · 2026</sub> · [对弈 6.3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#go63) · [6.2 开局](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#go) · [原文](https://trinkle23897.github.io/beating-neural-nets/#zh) · [提示词](https://github.com/Trinkle23897/beating-neural-nets/tree/main/prompts/go)

## 程序发现

- **[PySR 符号回归](https://arxiv.org/abs/2305.01582)** – 进化搜索与常数优化从数据拟合紧凑公式。Xu 用 PySR 提取了 Revo3 控制器的周期运动规律。 <sub>Miles Cranmer · 2023</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pysr) · [代码](https://github.com/astroautomata/PySR)
- **[FunSearch](https://doi.org/10.1038/s41586-023-06924-6)** – 语言模型提出函数，评测器筛选得分高的版本。在线装箱时，函数为每件新物品的候选箱子打分。 <sub>Romera-Paredes et al. · 2023</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#funsearch) · [全文](https://pmc.ncbi.nlm.nih.gov/articles/PMC10794145/) · [代码](https://github.com/google-deepmind/funsearch/tree/main/bin_packing)
- **[Evolution of Heuristics](https://proceedings.mlr.press/v235/liu24bs.html)** – 搜索同时修改文字描述和代码实现，覆盖路径规划、任务调度与装箱。 <sub>Liu et al. · 2024</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#eoh) · [代码](https://github.com/FeiLiu36/EoH)

## 参与贡献

遇到了值得一读的策略？欢迎[推荐项目](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/issues/new?template=suggest.yml)，附上原始来源和一句决策机制说明。提交修改前请参阅[贡献指南](CONTRIBUTING.md)。
