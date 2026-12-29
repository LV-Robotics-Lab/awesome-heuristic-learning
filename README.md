# Awesome Heuristic Learning [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)

Explore how code can replace neural networks. Browse the research, run the programs and see how they were discovered.

**[Explore the gallery](https://lv-robotics-lab.github.io/awesome-heuristic-learning/) · [Read the essay](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/) · [Reproduction notes](REPRODUCTIONS.md) · [简体中文](README.zh-CN.md) · [Suggest a project](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/issues/new?template=suggest.yml) · [Contribute](CONTRIBUTING.md)**

<table>
<tr>
  <td width="25%" align="center"><a href="https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pen"><img width="240" src=".github/showcase/pen.svg" alt="Pen spinning"><br><b>Pen spinning</b></a><br><sub>8 poses · 365 B</sub></td>
  <td width="25%" align="center"><a href="https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ball"><img width="240" src=".github/showcase/ball.svg" alt="Sphere rotation"><br><b>Sphere rotation</b></a><br><sub>21 joints · 103 B</sub></td>
  <td width="25%" align="center"><a href="https://lv-robotics-lab.github.io/awesome-heuristic-learning/#mnist"><img width="240" src=".github/showcase/mnist.svg" alt="MNIST"><br><b>MNIST</b></a><br><sub>3 classifiers</sub></td>
  <td width="25%" align="center"><a href="https://lv-robotics-lab.github.io/awesome-heuristic-learning/#tanks"><img width="240" src=".github/showcase/tanks.svg" alt="Cascaded tanks"><br><b>Cascaded tanks</b></a><br><sub>80 B of weights</sub></td>
</tr>
</table>

In [Heuristic Learning](https://trinkle23897.github.io/learning-beyond-gradients/), feedback from running a program helps its author improve it. A *policy* is the rule the program uses to choose an action. For example, a missed catch can tell a coding agent that its paddle controller forgot to account for a bounce.

A neural network can help write a program that then runs on its own. A robot picks actions over time. A classifier picks a label in one step. Score a correct label as 1 and a mistake as 0, and average reward equals accuracy. The list also covers models that predict the effect of an action and methods that discover these programs.

## Contents

[Start here](#start-here) · [Robot control](#robot-control) · [Recognition](#recognition) · [Dynamics models](#dynamics-models) · [Game playing](#game-playing) · [Program discovery](#program-discovery) · [Contributing](#contributing)

## Start here

- **[Beating Neural Nets with Code](https://trinkle23897.github.io/beating-neural-nets/#en)** – Jiayi Weng shows how coding agents revise programs after inspecting trajectories, errors and win rates. <sub>2026</sub> · [Video](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#bnn) · [中文](https://trinkle23897.github.io/beating-neural-nets/#zh) · [Code](https://github.com/Trinkle23897/beating-neural-nets) · [X](https://x.com/Trinkle23897/status/2136741783677829219)
- **[Learning Beyond Gradients](https://trinkle23897.github.io/learning-beyond-gradients/)** – Follow a Breakout controller from a repeating ball path to a perfect score, one rule change at a time. <sub>Jiayi Weng · 2026</sub> · [Code](https://github.com/Trinkle23897/learning-beyond-gradients)

## Robot control

- **[Unitree Dex5-S · Pen spinning](https://github.com/Trinkle23897/beating-neural-nets/tree/main/unitree)** – The pen’s height and direction at release set the starting tick of a 960 ms cycle. Eight hand poses then repeat. <sub>Jiayi Weng · 2026</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pen) · [48 starting ticks](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/#phase-sweep) · [Video](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-pen) · [Method](https://trinkle23897.github.io/beating-neural-nets/#en-appendix-unitree) · [Task](https://github.com/Trinkle23897/beating-neural-nets/blob/main/prompts/unitree/TASK.md) · [X](https://x.com/Trinkle23897/status/2137789994047852852)
- **[BrainCo Revo3 · Sphere rotation](https://github.com/DavidLXu/revo3-heuristic-learning)** – A shared sine wave and its phase shifts coordinate 21 joints, with one byte of weights per joint. <sub>Lixin Xu · 2026</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ball) · [Video](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-ball) · [Loop](https://github.com/DavidLXu/revo3-heuristic-learning/blob/02a6f6889383f280f6ab8ff1b3fbbaef496f2983/minimal.py) · [X](https://x.com/davidxulixin/status/2137312305897746728)
- **[MuJoCo Ant](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/mujoco/ant)** – A gait supplies the nominal action. Short-horizon planning tests corrections before the simulated quadruped takes its next step. <sub>Jiayi Weng · 2026</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#ant) · [Video](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-ant) · [Essay](https://trinkle23897.github.io/learning-beyond-gradients/)
- **[EnvPool heuristic policies](https://github.com/sail-sg/envpool/blob/v1.4.0/envpool/mujoco/gym/heuristic.py)** – Task-specific policies for Atari and MuJoCo. Read the implementation next to returns from matched initial conditions on eleven MuJoCo tasks. <sub>EnvPool · 2026</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#envpool) · [Atari](https://github.com/sail-sg/envpool/blob/v1.4.0/envpool/atari/heuristic.py) · [Scores](https://github.com/Trinkle23897/beating-neural-nets/blob/main/results/mujoco11.csv)
- **[RHO](https://rho-robotics.github.io/)** – HELIX edits a robot policy repository using simulation traces. The CaP-Bench setting executes the resulting code without a language model at run time. <sub>Elmaaroufi et al. · 2026</sub> · [Paper](https://arxiv.org/abs/2606.16458) · [Optimizer](https://github.com/KE7/helix)
- **[Code as Policies](https://code-as-policies.github.io/)** – A language model composes perception and motion APIs into Python programs that generate waypoints or respond to observations. <sub>Liang et al. · 2022</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#cap) · [Paper](https://arxiv.org/abs/2209.07753) · [Notebook](https://github.com/google-research/google-research/blob/master/code_as_policies/Interactive_Demo.ipynb)
- **[Deep Symbolic Policy](https://proceedings.mlr.press/v139/landajuela21a.html)** – A recurrent neural network searches mathematical expressions for control. The resulting formulas map observations directly to actions. <sub>Landajuela et al. · 2021</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#dsp) · [Code](https://github.com/dso-org/deep-symbolic-optimization)

Both hands run in MuJoCo. Byte counts include controller code and encoded weights. In the [interactive demos](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?view=guide#pen), choose **Explain** to inspect inputs and variables or select a single line to see its value.

## Recognition

- **[MNIST classification](https://paperpaper886.github.io/mnist-byte-golf-bench/)** – Two NumPy programs disagree on 453 of 10,000 test digits. Inspect individual predictions in the gallery. <sub>Miles Cranmer · aiusecaneverything · 2026</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#mnist) · [Video](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-mnist) · [Rules](https://x.com/MilesCranmer/status/2137489204334506114) · [Scores](https://github.com/paperpaper886/mnist-byte-golf-bench/blob/c3ba9f390b811a86a77c479929c320d5ca96d34e/results.json) · [Verification](tools/MNIST.md)
- **[ImageNet classification](https://github.com/Trinkle23897/beating-neural-nets/tree/main/imagenet)** – A learned visual vocabulary and a fitted classifier reach a reported 66.0% top-1 accuracy. The implementation includes parameter files and a refitting pipeline. <sub>Jiayi Weng · 2026</sub> · [Essay](https://trinkle23897.github.io/beating-neural-nets/#en) · [Other tasks](https://github.com/Trinkle23897/beating-neural-nets/tree/main/four-cv-tasks)

| MNIST demo | Author | Language | Test accuracy |
| --- | --- | --- | ---: |
| [154 B](https://x.com/MilesCranmer/status/2137236204248764563) | Miles Cranmer | Python + NumPy | 95.11% |
| [147 B](https://x.com/SolsticeEm73365/status/2137307196853739661) | aiusecaneverything | Python + NumPy | 95.26% |
| [130 B](https://x.com/SolsticeEm73365/status/2137352725448818863) | aiusecaneverything | Jelly | 96.66% |

Our [JavaScript implementations](tools/compact/README.md) reproduced all three scores on the full test set. Jelly uses its own single-byte encoding and falls outside the Python rules.

## Dynamics models

- **[Cascaded tanks · small_ctsubnet](https://github.com/xchraf/small_ctsubnet/blob/747cfe1dd04c9c17ab8b3fc1e3379c224911162d/small_ctsubnet.ipynb)** – Forty half-precision values parameterize a two-state model of connected tanks. The notebook reports 0.2189 V RMSE from sample 50 onward. <sub>xchraf · 2026</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#tanks) · [Plot](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-tanks) · [Code](https://github.com/xchraf/small_ctsubnet)
- **[SINDy](https://doi.org/10.1073/pnas.1517384113)** – Sparse regression selects a few functions from a library to describe how the state of a dynamical system changes over time. <sub>Brunton et al. · 2016</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#sindy) · [PySINDy](https://github.com/dynamicslab/pysindy)

## Game playing

- **[Breakout](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/atari/breakout)** – The controller predicts where a descending ball will land after wall bounces. Compare its decisions on the 294-frame essay clip with the four original runs from 387 to 864 points. <sub>Jiayi Weng · 2026</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#breakout) · [Video](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#notes-breakout) · [Essay](https://trinkle23897.github.io/learning-beyond-gradients/) · [Control](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/atari/_paddle.py#L169)
- **[Pong interception](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/atari/pong/heuristic_pong.py)** – Vary the incoming angle to see how a paddle controller predicts the next wall bounce. The live probe uses synthetic coordinates and the EnvPool v1.4.0 raw-screen rule. <sub>Jiayi Weng · EnvPool · 2026</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pong) · [Control](https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/atari/_paddle.py#L129) · [Scores](https://github.com/Trinkle23897/beating-neural-nets/blob/e474aa969ba603e232554e2f2ac97b1f5824fb5d/results/atari-openings.csv)
- **[ViZDoom](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/vizdoom)** – Image processing guides movement and supply collection. The two replays show ten parallel starts for each task. <sub>Jiayi Weng · 2026</sub> · [Video](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#doom) · [Essay](https://trinkle23897.github.io/learning-beyond-gradients/)
- **[Montezuma’s Revenge](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/atari/montezuma)** – A 400-point trajectory illustrates the challenge of carrying progress across a long sequence of platforming decisions. <sub>Jiayi Weng · 2026</sub> · [Video](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#montezuma) · [Essay](https://trinkle23897.github.io/learning-beyond-gradients/)
- **[19×19 Go](https://github.com/Trinkle23897/beating-neural-nets/tree/main/go)** – Play the final 6.3 C++ program in your browser. It won 384 of 512 held-out games against Pachi 500 in Jiayi Weng’s evaluation. Compare its tree search with the 6.2 starter. <sub>Jiayi Weng · 2026</sub> · [Play 6.3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go63) · [6.2 opening](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#go) · [Essay](https://trinkle23897.github.io/beating-neural-nets/#en) · [Prompt](https://github.com/Trinkle23897/beating-neural-nets/tree/main/prompts/go)

## Program discovery

- **[PySR](https://arxiv.org/abs/2305.01582)** – Evolutionary search and constant optimization fit compact equations to data. Xu used PySR to identify a rhythm for the Revo3 controller. <sub>Miles Cranmer · 2023</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#pysr) · [Code](https://github.com/astroautomata/PySR)
- **[FunSearch](https://doi.org/10.1038/s41586-023-06924-6)** – A language model proposes functions and an evaluator selects promising ones. In online bin packing, the function scores candidate bins for each arriving item. <sub>Romera-Paredes et al. · 2023</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#funsearch) · [Full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC10794145/) · [Code](https://github.com/google-deepmind/funsearch/tree/main/bin_packing)
- **[Evolution of Heuristics](https://proceedings.mlr.press/v235/liu24bs.html)** – The search evolves a written idea alongside its implementation. Examples include routing, scheduling and bin packing. <sub>Liu et al. · 2024</sub> · [Run](https://lv-robotics-lab.github.io/awesome-heuristic-learning/#eoh) · [Code](https://github.com/FeiLiu36/EoH)

## Contributing

Know a policy worth reading? [Suggest it](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/issues/new?template=suggest.yml) with a primary source and a short explanation of the decision rule. See the [contribution guide](CONTRIBUTING.md) for pull requests.
