# <img alt="" src="docs/assets/mark.svg" width="32" align="absmiddle"> Awesome Heuristic Learning [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)

探索如何用代码替代神经网络，收录相关研究、程序与可交互的实验。

[![运行演示](.github/demos-zh.svg)](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh) [![阅读英文文章](.github/essay-zh.svg)](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/) [![BibTeX](.github/bibtex.svg)](#引用) [![English](.github/en.svg)](README.md)

<details>
<summary><b>目录</b></summary>

- [从这里读起](#从这里读起)
- [机器人控制](#机器人控制)
- [识别](#识别)
- [生成](#生成)
- [动力学与控制](#动力学与控制)
- [游戏决策](#游戏决策)
- [权重空间编程](#权重空间编程)
- [学习算法](#学习算法)
- [策略评测](#策略评测)
- [相关资料](#相关资料)
- [收录标准](#收录标准)
- [参与贡献](#参与贡献)

</details>

## 从这里读起

- **[Beating Neural Nets with Code](https://trinkle23897.github.io/beating-neural-nets/#zh)** – Jiayi Weng 用转笔、图像识别和围棋展示编程智能体如何根据轨迹、错误和胜率修改程序。 <sub>2026</sub> · [实验索引](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/?lang=zh) · [代码](https://github.com/Trinkle23897/beating-neural-nets) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-bnn)
- **[Learning Beyond Gradients](https://trinkle23897.github.io/learning-beyond-gradients/)** – 跟着打砖块控制器逐次修改规则，看它如何打破球路循环，最终拿到满分。 <sub>Jiayi Weng · 2026</sub> · [X 上的相关项目](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/?lang=zh#discussion) · [代码](https://github.com/Trinkle23897/learning-beyond-gradients) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-lbg)
- **[启发式学习留下了什么](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/README.md)** – 手还没碰到笔，怎么就知道笔有多滑？改变整只手的摩擦时，两根手指互相碰一下就泄露了答案。 <sub>BIGPINE6000 · koriyoshi2041 · 2026</sub> · [39 项实验](https://lv-robotics-lab.github.io/awesome-heuristic-learning/experiments/?lang=zh) · [论文](https://arxiv.org/abs/2612.48218) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-kori)
- **[启发式学习的应用与拓展](https://github.com/giogio444/heuristic-learning/blob/6172f08db58723af49ecdb24c9fa491bbb4c5415/docs/Heuristic-Learning-EN.pdf)** – 通过相机运动估计、动作重定向、机械臂规划和多目标跟踪，研究哪些决策能交给短程序处理。 <sub>Jiachen Zeng, Xiaoxiao Long · 2026</sub> · [代码](https://github.com/giogio444/heuristic-learning) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-hl-extensions)

## 机器人控制

[对比 JEPA 策略](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jepa/?lang=zh)在五项任务中的表现。比较成功率时，请留意各方案使用的输入和测试条件。

- **[Unitree Dex5-S · 灵巧手转笔](https://github.com/Trinkle23897/beating-neural-nets/tree/main/unitree)** – 根据落笔时的高度和朝向选定起始拍，之后每 960 毫秒循环八个手势。 <sub>Jiayi Weng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pen) · [对比握法](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/?lang=zh#grips) · [48 个起点对照](https://lv-robotics-lab.github.io/awesome-heuristic-learning/essay/#phase-sweep) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pen)
- **[伸指接笔](https://github.com/bingj1e/beating-neural-nets-fork/blob/471f12247e3c43930d56d27bc1a8316595e73304/unitree/1000b.py)** – 松笔时读一次位置，手指先伸向落点，再逐渐收回补偿，进入八个手势的循环。 <sub>bingj1e · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=reach&seed=88000000#pen) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pen-reach)
- **[Rulf 双直径转笔](https://github.com/amingclawdev/rulf-pen/tree/913911375e136894e7c7ccc2053d78e709ed642b/rulf-pen-run-06)** – 第一招接不住时，能否中途换招？控制器先在另一个仿真场景里预演同一次落笔，试出换招的时机，再驱动手指。 <sub>Rulf Pen Lab · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&grip=rulf&seed=4024983466#pen) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-rulf)
- **[BrainCo Revo3 · 掌内转球](https://github.com/DavidLXu/revo3-heuristic-learning)** – 共享的正弦波配合相位偏移驱动 21 个关节，每个关节的权重编码为一个字节。 <sub>Lixin Xu · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ball) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-ball)
- **[CyberDex 手内操作](https://github.com/CyberOrigin2077/CyberStudio/blob/aa0dafb0371ec61d8a6f270029203cae5b74cab1/CyberAgent/tools/physics/inhand.py)** – 21 关节灵巧手转球、滚杆、转方块或拧旋钮。可以在指令不变的情况下，改变摩擦系数、重力方向或物体尺寸。 <sub>CyberOrigin · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#cyberdex) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-cyberdex)
- **[舞肌灵巧手 · 转双球与翻骰子](https://github.com/ImDipsy/heuristic-hands)** – 什么时候换手势？在同一批 512 个 MuJoCo 初始状态中，按时钟切换有 489 次能连续转双球一分钟，加入两个小指关节角度后增至 505 次。 <sub>dipsy · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#wuji) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-wuji)
- **[舞肌灵巧手盘双核桃](https://x.com/meowsu24/status/2138305959101604222)** – 固定手腕，程序从手指初始角度和 81 个压缩编码生成 729 组指令，每组控制 20 个关节。 <sub>起风了 · meowsu24 · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-walnuts)
- **[舞肌二代手抓苹果](https://x.com/lzyang2000/status/2138217762896187463)** – 舞肌二代灵巧手在真机上抓取苹果，输入是从当前视角观测到的局部点云。 <sub>Lizhi (Gary) Yang · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-wuji-apple)
- **[G1 双舞肌手洗盘](https://github.com/Frank-ZY-Dou/Dynamics-Modeling/tree/351f8268fced7d398e2cb597c28ba35295438b3f/PlayGround_Reconstruction/dishwashing)** – 固定基座的 G1 驱动 69 个执行器，两只舞肌手在水槽上方传递盘子。盘子由重力和接触带动。 <sub>Zhiyang Dou · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1-dishes)
- **[宇树 G1 · 行走与转向](https://github.com/DavidLXu/g1-heuristic-learning)** – 用方向键控制仿真里的 G1。即便按键不变，躯干朝向和实测速度也会改变下一步动作。 <sub>Lixin Xu · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#g1walk) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1walk)
- **[宇树 G1 · 后空翻](https://github.com/ZHT1235456/heuristic-learning)** – 仿真 G1 一次起跳完成一至三周后空翻。切换地面，观察双脚何时离地、在哪里落下。 <sub>ZHT1235456 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#g1flip) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1flip)
- **[G1 单板滑雪](https://github.com/kk-wjl/g1-snowboard/tree/6eee3bf96bb6d6d53bae92a89a0b18e22588d968)** – G1 在空中收腿、展体。先看它在 38° 坡上双前翻摔倒，再把坡度提前告知控制器，比较着陆动作。 <sub>Jialan Wu · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#g1-snowboard) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1-snowboard)
- **[G1 全身动作跟踪](https://github.com/cr8br0ze/heuristic-humanoid/tree/5f558cb045074cecb66fefb5e479f73d43122461/G1-Boneseed-tracker)** – G1 跟随一组拳击动作。每 20 毫秒读取十帧目标、关节反馈和重力方向，为 29 个电机计算新的位置指令。 <sub>Zichong Meng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#boneseed) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-boneseed)
- **[一个程序控制 G1 完成多种操作](https://github.com/cr8br0ze/heuristic-humanoid/tree/5f558cb045074cecb66fefb5e479f73d43122461/G1-HumanoidDojo)** – 一份 Python 程序读取指令、躯干相机图像、重力方向与关节角，控制 43 个电机。词语规则和视觉线索来自示范数据。 <sub>Zichong Meng · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1-dojo)
- **[AgenDexGrasp · 抓起马克杯](https://github.com/ForthgoerGa/AgenDexGrasp/tree/d0ca3214d900e2d0169bf88c6ff218debdd81a1c/experiments/cross_embodiment)** – xArm7 和 XHand 在桌上抓杯子、在传送带上拦截移动的杯子，或等杯子沿碗壁滑到停稳再伸手。 <sub>Xin Fei et al. · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#agendex) · [论文](https://arxiv.org/abs/2612.37328) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-agendex)
- **[499 字节双耳归仓](https://github.com/yuefengw/airpods-499b/blob/525fd4095e6bbc0e6113a6e412b72bb547ff8050/docklab/characters/policy499.py)** – 仿真 SCARA 机械臂只在开局获取一次带噪的双耳与充电盒位姿。此后仅凭升降轴高度，判断耳机是否卡住并选择新的落点。 <sub>yuefengw · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#airpods499) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-airpods499)
- **[GraspByCode · NERO 桌面清理](https://github.com/yusenthebot/GraspByCode/blob/87fed3d84505bce26dd6544172fc068b691a1d6f/sim/policy.py)** – 机械臂接近前后各拍一次腕部深度图。物体若被撞开，程序可以放弃这次夹取，退回重新扫描。 <sub>YusenTheBot · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#nero) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-nero)
- **[MuJoCo 四足行走](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/mujoco/ant)** – 每 50 毫秒，步态程序给出八个电机指令。MuJoCo 试走 96 个方案，只执行最优方案的第一步修正。 <sub>Jiayi Weng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ant) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-ant)
- **[EnvPool 启发式策略](https://github.com/sail-sg/envpool/blob/v1.4.0/envpool/mujoco/gym/heuristic.py)** – 11 种 MuJoCo 控制器各有 256 个起点。看七关节机械臂推圆盘、单腿机器人调整落脚，或在两套评测中比较 HalfCheetah 的步态与规划。 <sub>EnvPool · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#envpool) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-envpool)
- **[单腿连续后空翻](https://github.com/ljding94/backflip-hl/blob/246784b86fe5e134da53671ef436b5a848d010c1/policy_golf.py)** – 69 个字符编码了 23 组髋、膝和踝指令。跳跃之间靠倾角和速度保持平衡。223 字节的程序在 100 个留出起点上都完成了三次后空翻。 <sub>ljding94 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#backflip) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-backflip)
- **[RHO](https://rho-robotics.github.io/)** – HELIX 根据仿真轨迹修改机器人策略仓库。CaP-Bench 配置在执行阶段直接运行生成的代码，无需调用语言模型。 <sub>Elmaaroufi et al. · 2026</sub> · [论文](https://arxiv.org/abs/2606.16458) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-rho)
- **[ENPIRE](https://github.com/NVlabs/ENPIRE)** – 真机重复执行任务、记录结果并复位，编程智能体据此修改 Python 技能脚本。 <sub>Xiao et al. · 2026</sub> · [论文](https://arxiv.org/abs/2606.19980) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-enpire)
- **[HyMeS](https://arxiv.org/abs/2608.09410)** – 机器人需要记住已完成哪些步骤。编程智能体修改记忆逻辑，视觉语言动作模型负责执行动作。 <sub>Zhao et al. · 2026</sub>
- **[G1 动作重定向](https://github.com/skywalkertzh/agent-humanoid-retargeter)** – 把人体动作转换为宇树 G1 的 29 个关节角。逐版比较十二个实现如何在脚滑与其他误差间取舍。 <sub>skywalkertzh · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1)
- **[Code-General-Tracking · G1 动作跟踪](https://github.com/wangjingbo1219/Code-General-Tracking)** – AI 编写的 G1 动作跟踪器估计躯干状态并在线优化控制计划，执行不依赖神经策略。 <sub>Jingbo Wang · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-code-general-tracking)
- **[绕桌收起八把椅子](https://x.com/boosterobotics/status/2138143376545636701)** – T2 在 MuJoCo 中绕桌行走，将一把椅子转过 180°，再收好全部八把椅子。324 KB 的 Python 任务程序调用预训练全身控制器。 <sub>Booster Robotics · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-booster-chairs)
- **[SIMON · 人形机器人动作生成](https://arxiv.org/abs/2612.35514)** – 编码智能体为开冰箱取饮料等任务编写并测试工具。冻结的 HERO-S 跟踪器负责把生成的动作转成关节控制。 <sub>Runpei Dong et al. · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-simon)
- **[五项 MuJoCo 操作任务](https://github.com/YasinOlin/five-demos-mujoco)** – 夹爪撞上耳机盒盖后，新策略先把耳机往外拨，再抓取。两个版本都可以重跑触发失败的初始条件。 <sub>YasinOlin · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#fivedemos) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-fivedemos)
- **[SO-101 桌面真机操作](https://xuyangzz.github.io/writing/so101-sim-to-real.zh.html)** – 作者报告，单侧间隙 1 毫米的双槽移杆任务完成了 30/30 次往返。另一项双环套杆任务完成了 31/36 轮。 <sub>XuyangZz · sharp richard · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-so101)
- **[双 SO-101 机械臂转二阶魔方](https://hzyjerry.github.io/writing/robotics-at-home/)** – 两台机械臂借助四路相机检查每次转动。方块落歪后，下一步可以是推正方块或换个观察角度。 <sub>Jerry He · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jerry-cube)
- **[闭环机器人软件的学习与迁移](https://arxiv.org/abs/2609.19906)** – 编程智能体依据示范和仿真结果改进 RoboCasa 策略，把通过验证的程序留给后续新任务参考。 <sub>Kuroki et al. · 2026</sub>
- **[LOGIC](https://arxiv.org/abs/2612.30258)** – 智能体把操作任务的几何假设写成程序。一次失败的执行也可能促使它修改假设本身。 <sub>Duan et al. · 2026</sub>
- **[不足 1 KB 的驾驶策略](https://github.com/ziangit/beating-driving-nns-with-1kb)** – 三套驾驶程序各不到 1 KB。一套沿连通路面驶过发卡弯，另外两套预测高速公路与环岛中的车流间隙。 <sub>ziangit · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#drive) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-drive)
- **[myjepa · RGB 视觉操作](https://github.com/HaochenZhao/myjepa)** – 双臂排列字母、转动魔方的一层、插入白板笔、将耳机收入盒内。第五项在摆放中途推开字母，考察恢复能力。 <sub>Haochen Zhao · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#myjepa) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-myjepa)
- **[Solved JEPA · 2,265 字节](https://github.com/brian-muen/2265)** – 一套 RGB 策略在五项重建任务中自行判断任务，不读取任务 ID。 <sub>brian · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa2265) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa2265)
- **[JEPA RGB](https://github.com/jiayaoqijia/jepa-rgb)** – 同一套策略从 RGB 图像判断任务并控制双臂。第三次观察能发现放好后又被推走的字母。 <sub>YQ · jiayaoqijia · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa1593) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa1593)
- **[双臂与三路相机](https://github.com/geraldpeng6/robot-homework)** – 双臂按需从三路 RGB 相机取图，判断任务并调整抓取。保持开局相同，切换两份程序作对比。 <sub>geraldpeng6 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa1827) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa1827)
- **[5 KB Robot · 单 RGB 相机](https://github.com/ziangit/5kb-robot)** – 单套控制器根据 RGB 判断任务，完成五项 MuJoCo 双臂操作。 <sub>lonietzzz · ziangit · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa4948) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa4948)
- **[启发式学习 · 七项任务](https://github.com/CoreSheep/code-to-jepa-without-nn)** – 六项机器人任务和 Atari Breakout 在运行时使用固定 Python 策略。 <sub>Jiufeng Li · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa-jiufeng) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa-jiufeng)
- **[Five on CPU · 五项操作](https://github.com/gaoypeng/gaoypeng.github.io/tree/main/code-solve-jepa)** – 利用合成俯视 RGB 控制两个笛卡尔夹爪完成五项任务。 <sub>Yipeng Gao · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa-fivecpu) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa-fivecpu)
- **[INTACT-Zero-HL · 魔方与抗扰恢复](https://github.com/copula-lab/intact-zero-hl)** – 两台 PiPER 机械臂将魔方对中，或把被推走的字母放回原位。另一个程序能把六面魔方打乱再复原。 <sub>Jiaren Cai · Copula Lab · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa-copula) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa-copula)
- **[JEPA 4+1 · 把 J 拨回来](https://github.com/Richardafcs/control-challenges/blob/5365eab770d759e6e35c48e5cf7aaedc21372c2b/jepa-4plus1/sim/policy.py)** – 当字母 J 滑出垂直抓取范围，PiPER 夹爪倾斜绕到外侧，把它拨回，再测位姿。 <sub>Richardafcs · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=disturb&revision=richard&push=2&layout=20007#jepa-copula) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-richard)
- **[五项演示 · 999 字节策略](https://x.com/cheng_zhenglin/status/2137841881212150237)** – 短几何程序通过点云聚类和外部辅助函数完成五项任务。 <sub>Zhenglin Cheng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa999) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa999)
- **[code2jepa.py](https://github.com/LinghaoChan/code2jepa/blob/main/code2jepa.py)** – Astra 生成的 Python 策略参与五项演示挑战。 <sub>Ling-Hao Chen · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#code2jepa) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-code2jepa)
- **[五项演示 · 4,868 字节策略](https://x.com/ZenghaoTang/status/2137949095679443322)** – 作者报告挑战留出测试 998/1,000。 <sub>Zenghao Tang · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa4868) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa4868)
- **[DemoParty · YAM 双臂](https://github.com/cheng-haha/DemoParty)** – 俯视相机与 14 个关节读数引导双臂完成四项任务。在作者的演示里可以拖动物体干扰抓取。 <sub>cheng-haha · @z_code68632 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#demoparty) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-demoparty)
- **[JEPA-HL · 相机增益](https://github.com/HHFBM/jepa-hl/blob/090defc19af493f9e28f71e0b68d6b7ea2cd863d/heldout/policy.py)** – 绿色 E 被推移 33 毫米。在相机增益降低时，对比三个版本的 Python 控制器如何利用俯视及腕部图像恢复排列。 <sub>HHFBM · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa-hl) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa-hl)
- **[11M-ACT · 两次推移](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/five/controller.py)** – 把 J 推走两次。在相同的 24 个开局上，重读位姿能恢复全部 24 次，照搬无干扰时的指令则一次也没恢复。 <sub>BIGPINE6000 · koriyoshi2041 · 2026</sub> · [对照实验](https://lv-robotics-lab.github.io/awesome-heuristic-learning/experiments/?lang=zh#act) · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#kori-five) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-kori-five)
- **[四足奔跑、游动、双足行走与飞行](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/methods/quadruped/restart.py)** – 改变地形、电机响应或门框位置，观察程序如何利用实测信息调整动作。 <sub>BIGPINE6000 · koriyoshi2041 · 2026</sub> · [四足](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#kori-locomotion) · [游动](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&control=swim#kori-locomotion) · [双足](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&env=walker&policy=feedback#classic) · [无人机](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&control=drone&policy=live&seed=250000#kori-locomotion) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-kori-locomotion)
- **[Adroit 灵巧手 · 抓握与挥锤](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/adroit/USAGE.md)** – 抓取位置偏移 18 毫米，手指就能包住球。抬手后减轻握力，球才留得住。换成锤子时，手根据钉高调整挥动角度。 <sub>BIGPINE6000 · koriyoshi2041 · Advay · 2026</sub> · [286 B 挥锤](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=hammer&revision=pulse#kori-adroit) · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#kori-adroit) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-kori-adroit)
- **[Fetch · 滑盘、推块与抓放](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/fetch/arm.py)** – 滑盘离目标太远，一次击打够不到。控制器先轻敲让它靠近，读出新位置再瞄准。同一份程序也能推块和抓放。 <sub>BIGPINE6000 · koriyoshi2041 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#kori-fetch) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-kori-fetch)
- **[Transport · 四个圆盘协作搬箱](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/transport/policy.py)** – 四个圆盘合推一个箱子。控制器每 50 步比较 24 种分工，指挥各圆盘绕开箱角，从指定一侧推动。 <sub>BIGPINE6000 · koriyoshi2041 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#kori-transport) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-kori-transport)
- **[ARISE Harness · 54 项任务](https://github.com/YolandaXZhu/ARISE-harness)** – 代码智能体在机器人基准中迭代 Graph-as-Policy 脚本，运行时使用标定 RGB-D 与本体感知。 <sub>Yolanda X. Zhu et al. · 2026</sub> · [论文](https://arxiv.org/abs/2612.06252) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-arise-harness)
- **[Drill · 局部程序改进](https://github.com/YuanKJing/Drill-code)** – 编码智能体将长程机器人程序拆成可检查阶段；从保存的静止状态局部重练失败步骤，并在执行时以有限次局部重试处理小失败，无需调用大模型。 <sub>Junqi Jing, Yuyang Wang, Mingyuan Jia et al. · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-drill)
- **[INTACT-Zero-5KB · 双臂分配](https://github.com/ZhiyaoWen999/intact-zero-5kb)** – 四项任务各读取一帧 RGB；第五项在预设扰动时刻读取四帧。 <sub>ZhiyaoWen999 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&task=tracking&revision=scheduled&layout=40100#jepa-jiufeng) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-intact5kb)
- **[Heuristic Learning · OPEN PiPER](https://github.com/hrm-666/heuristic-piper)** – 双 PiPER 机械臂在 Isaac Sim 中利用 RGB-D 与关节反馈完成五项任务。 <sub>hrm-666 · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-heuristic-piper)
- **[Solved-JEPA 4+1 · 控制器迭代](https://github.com/PzMNo1/solved-jepa-4plus1-hl)** – 两版都能转面。在第 57 局魔方上，新版双爪同时受力累计 700 步，超过 540 步的通过门槛。 <sub>PzMNo1 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa4plus1) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa4plus1)
- **[用俯视 RGB 完成五项操作](https://github.com/giuliano1101/jepa-4plus1-heuristic-rgb)** – 双臂根据俯视图执行操作。拨板把字母 J 推离目标后，程序重新观察并规划抓取。 <sub>giuliano1101 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#giuliano) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-giuliano)
- **[Heuristic Learning Practice · 4,427 字节](https://github.com/yokipan77-gif/heuristic-learning-practice)** – 五个短任务策略，包含视觉操作和离散魔方求解。 <sub>yokipan77-gif · 2026</sub> · [策略](https://github.com/yokipan77-gif/heuristic-learning-practice/tree/main/slices) · [方法](https://github.com/yokipan77-gif/heuristic-learning-practice/blob/main/README.md)
- **[Pixel Code Policy 像素策略](https://github.com/Jianghanxiao/PixelCodePolicy)** – 在 Push-T 中，程序从 96 × 96 图像里定位 T 形块。每次规划 16 个目标点，最多执行前 8 个后重新观察。 <sub>Hanxiao Jiang · Chenhao Hong et al. · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pixel) · [论文](https://arxiv.org/abs/2611.40331) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pixel)
- **[Push-T · RGB 接触点选择](https://github.com/Chorispora/pusht-2kb)** – 圆盘只靠 96 × 96 的 RGB 图像推 T 形块。作者记录中的 500 个公开开局和 5,000 个追加开局都达到超过 95% 的目标覆盖率。 <sub>Chorispora · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&pushPolicy=2032#pixel) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pusht2032)
- **[五项桌面任务 · Jiaxin Deng](https://x.com/Luckystrik59211/status/2137864788151808078)** – 12 kB 程序在简化的 MuJoCo 自建环境中完成字母摆放、扰动恢复、转魔方、插笔和耳机入盒。 <sub>Jiaxin Deng · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-deng)
- **[两种手势接水杯](https://x.com/DragonY_Y/status/2138116008275771816)** – 一个数决定第一种手势保持多久。作者报告接住并保持 5 秒的成功率为 92.2%，保持 1 分钟为 62.5%。 <sub>DragonY_Y · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-cup137)
- **[G1 · 行走中受推恢复](https://x.com/jingze4042/status/2137995146826588307)** – 同一股推力持续 100 毫秒，落在不同步态相位，结果会怎样？给定 0.3 米/秒的前进指令，改变推力、方向和施加时机。 <sub>Jingze Zhang · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#g1-996) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1-996)
- **[G1 · 起身与回到原路](https://x.com/ZenCao2/status/2138387559755751545)** – 一行程序让 MuJoCo 中的 G1 跌倒后重新站起，转回先前的路线。 <sub>Zen Cao · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1-1318)
- **[G1 · 七项球类运动](https://x.com/advay_c/status/2138152069487899115)** – 七段 Python 策略在 MuJoCo 中控制投篮、踢球和挥拍。作者在自建仿真环境中合计报告 2,048/2,048 次测试通过。 <sub>Advay · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-g1-sports)
- **[Fetch 与 Shadow Hand · 保持目标位置](https://x.com/advay_c/status/2138150529062563918)** – 两段小程序分别把方块保持在目标位置或让指尖保持目标姿态。作者报告 Fetch 通过 1,024/1,024，Shadow Hand 通过 948/1,024。 <sub>Advay · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-advay-fetch)
- **[肌骨模型行走与受推恢复](https://x.com/ShanningZhuang/status/2138113947773600111)** – 首个仿真演示用约 700 块肌肉驱动行走和跑步。后续实验展示了跑步时如何识别外推、负重和摩擦变化。 <sub>Shanning Zhuang · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-shanning)
- **[DHAV-1 · 四足小跑](https://x.com/nimesh6798/status/2138213731415052406)** – 作者报告，重 17.8 公斤的四足机器人在 MuJoCo 中最高达到 1.18 米每秒，72 次受推试验均保持站立。 <sub>Nimesh Khandelwal · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-dhav1)
- **[灵巧手负重行走](https://x.com/ysysimon/status/2138406899779604876)** – 在 MuJoCo 仿真中，机械手一边拿东西一边走。作者展示了两种型号的手。 <sub>@ysysimon · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-hand-walk)
- **[用场景视频搭建灵巧操作仿真](https://x.com/ShuaiYANG_03/status/2138314902385336399)** – 作者报告用一段视频搭建仿真场景，再把灵巧操作程序从仿真迁移到真机。 <sub>Shuai Yang · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-shuai-sim2real)
- **[双臂拼字 · 中途复查](https://github.com/chingswy/code2policy/blob/fc17747acb13e92e3565230ee38c0614f44f0074/jepa_policy.py)** – 双臂摆放 JEPA 四个字母。接近过程中，腕部图像若显示字母移动，程序会中断本次抓取。 <sub>chingswy · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-letters-track)
- **[五项操作 · Neon 4](https://x.com/mylanyuer/status/2138126863172247586)** – 作者报告 5,100 字节程序在 1,000 次 MuJoCo 试验里成功 993 次。 <sub>mylanyuer · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa5100)
- **[RUHL · RoboDojo](https://github.com/xwzhang221/RUHL)** – 双臂程序读取 RGB 图像和机器人状态。作者报告 46 种 RoboDojo 配置的平均任务得分为 90.66%，整局成功率为 85.19%。 <sub>Xingwu Zhang · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ruhl) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-ruhl)
- **[OpenArm · 从左臂换到右臂](https://x.com/XinLi1997/status/2138493775223894039)** – 编程智能体在真机左臂上改进拾放程序，右臂不用修改，首次尝试就完成了任务。 <sub>Xin Li · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-openarm-skill)
- **[彩色视觉与触觉操作](https://x.com/jsadklwer/status/2138254338778956235)** – 作者报告每项任务先探索 50 次，生成的 Python 程序平均每项 15.02 KB，随后在 800 次测试中成功 768 次。 <sub>Shawn Leo · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-leo-tactile)
- **[JEPA · 2,985 字节](https://github.com/moyi-dong/jepa-2985/blob/96ac344547080e2eaefc57a8f58d8e3678247c67/sim/policy.py)** – 机械臂接近时检查所有字母，任一字母在某一轴上移动超过 10 毫米就更新计划。 <sub>Yiru Dong · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa2985) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa2985)
- **[中途换词的拼字挑战](https://github.com/Angrycain/heuristic-learning-jepa)** – 走完两步后，把目标从 JEPA 换成 CODE。对照四版 RGB 策略，看看夹爪为何需要再次读图。 <sub>Angrycain · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#word-switch) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-word-switch)
- **[JEPA · 3,633 字节的 RGB 策略](https://x.com/Toutou035/status/2138243389007298723)** – 控制器据图判断需要完成五项任务中的哪一项。作者报告在 MuJoCo 中通过 1,000/1,000 次随机试验。 <sub>@Toutou035 · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa3633)
- **[PiPER Heuristics](https://github.com/LIHUA919/piper-heuristics/blob/ef6c4ae88a89514ee3686ba79dee8634691d3392/sim/policy.py)** – 外力可能推走当前目标，也可能推走已摆好的字母。双臂依据仿真状态处理这两种情况。 <sub>LIHUA919 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#piper3658) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-piper3658)
- **[JEPA 拼字 · 1,746 字节](https://github.com/KenWuqianghao/jepa-letters/blob/6cfcd3618db84fabcf90656a986b2e806506cc4f/policy.py)** – 程序依据头部相机和上一条命令控制双臂，应对抓空与滑落。作者报告 800 次试验有 785 次达到精细标准。 <sub>KenWuqianghao · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#letters1746) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-letters1746)
- **[Heuristic-JEPA 3D](https://github.com/DrErwin/heuristic-jepa-3d/blob/853ad169aab6ade81a75749ee9ff09e9aecff7a8/mj_demo/policy_color_3kb.py)** – 双臂根据俯视和腕部图像排列四个彩色字母。精简版在作者的 200 次留出测试中通过 199 次。 <sub>DrErwin · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#jepa3d) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-jepa3d)
- **[Revo3 · 连续转笔十分钟](https://x.com/davidxulixin/status/2128339866559852697)** – Lixin Xu 的视频以三倍速展示 Revo3 连续转笔十分钟。较早的帖子介绍了用 GPT-6 实现转笔的尝试。 <sub>Lixin Xu · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-revo-pen)
- **[Agentic Dexterity · RevoHarness](https://davidlxu.github.io/agenticdexterity-web/?lang=en)** – 智能体为五个固定布局分别编写控制器。四项在十次内完成，锤击任务用完十次仍未通过。 <sub>Lixin Xu · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-revo-agent)
- **[双足机器人连续跨越三段地形](https://x.com/t1anyufan/status/2137491374723526788)** – 282 字节的反馈策略让双足机器人在 30 秒内走过 24.19 米，依次通过平地、冰面和起伏路段。 <sub>Tianyu Fan · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-biped282)
- **[Roborchestra](https://davidlxu.github.io/roborchestra/)** – 团队用 MuJoCo 接触检测修改小提琴指法。作者报告，修订后的 78 次换音中没有出现超过 100 毫秒的中断。 <sub>Lixin Xu et al. · 2026</sub> · [原帖](https://x.com/davidxulixin/status/2134062825824038933)
- **[AGenCode · Allegro 灵巧手](https://github.com/Panda-Shawn/AGenCode/tree/65adc0951d15b13cf6f4c3e156bbbed5d1d75abd)** – 智能体在仿真中测试手指控制器。冻结后的策略依据几何、接触与物体状态，以 20 Hz 调整 16 个关节目标。 <sub>Zixuan Liu et al. · 2026</sub> · [论文](https://arxiv.org/abs/2612.20951) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-agencode)
- **[PyRUA-Dex](https://arxiv.org/abs/2611.33144)** – 程序串联仿真中测试过的手指技能。作者报告真机试验中 Sharpa Wave SE 成功 86/110，舞肌 Wuji Hand 2 成功 47/80。 <sub>Feixiang Ruan et al. · 2026</sub> · [项目页](https://vme0522.github.io/PyRUA-Dex/)
- **[GrimoDex](https://arxiv.org/abs/2612.28344)** – 智能体利用仿真与触觉反馈修改 Python 控制器。作者报告在 12 种配置、26 个 Bench2Dex 任务上达到 80.3%。 <sub>Wenhui Huang et al. · 2026</sub> · [项目页](https://oscarhuangwind.github.io/GrimoDex/)
- **[Robocurve · 机械臂翻瓶](https://runs.robocurve.org/bottle-flip-2026-12-28/b2237a74/index.html)** – YAM 机械臂尝试抛瓶翻转后直立落地。一次开发记录里有 135 次最终直立，只有 134 次算真正的翻瓶。 <sub>Robocurve · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-yam-flip)
- **[DexCuber](https://github.com/8august8/dexcuber)** – 两只舞肌手还原乱序魔方。转半圈时，食指拨第一下，中指接着拨完第二下。 <sub>8august8 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#dexcuber) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-dexcuber)
- **[真机方块重定向](https://x.com/lengtx20/status/2138098344660754743)** – 给定方块当前朝向和目标朝向，控制器在 14 MB 的程序中查找手势、动作和微调规则。 <sub>Tingxuan Leng · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-leng-cube)
- **[Code-based whole-body tracking · X2 Ultra](https://github.com/fxxie2/cbwbt_blog)** – 智元 X2 Ultra 跟随参考动作，反馈控制器决定落脚位置和起跳时机。 <sub>Fengze Xie et al. · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#cbwbt) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-cbwbt)
- **[CodeTrack · Unitree G1](https://github.com/Huy-Quang-Dao/codeTrack)** – 宇树 G1 双脚不挪步，跟踪一段 18.6 秒的舞蹈。作者报告真机完成两次，仿真完成 70 次。 <sub>Huy-Quang Dao · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#codetrack) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-codetrack)
- **[Heuristic Mimic · 宇树 R1](https://github.com/JiahuiLei/Heuristic-Mimic)** – 宇树 R1 在仿真中完成四段舞蹈。团队报告真机 26 次尝试完成 12 次，第 81 号舞蹈两次都失败。 <sub>Jiahui Lei · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#r1) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-r1)
- **[Zero NN Humanoid · G1](https://github.com/ottoctrl/zero-nn-humanoid)** – 95 行行走程序协调 G1 的 29 个关节。另有专门控制器让它跌倒后重新站起。 <sub>ottoctrl · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#zero-nn-g1) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-zero-nn-g1)
- **[hl-jepa · One camera](https://github.com/cooleryu/hl-jepa/blob/39f7363f161ce67c906683f6381406cecad07782/policy.py)** – 程序先用一张 RGB 图判断任务。撞杆推开方块后，机械臂再次看图，调整抓取位置。 <sub>cooleryu · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#hl3550) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-hl3550)
- **[Make It Miss · Five tasks](https://github.com/Misakago/make-it-miss)** – 第二次推动再次打乱字母。分析失败轨迹后，作者用八个原型迭代出一个 RGB 控制器。 <sub>Misakago · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#make-it-miss) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-make-it-miss)
- **[Make It Miss · Moving cup](https://github.com/Misakago/make-it-miss/blob/9b6485bdd100982ba7b9d05c27e6cce05d2014c9/src/sim/learn.ts)** – Panda 仿真机械臂没能投中移动的杯子。下一次根据这次飞行轨迹修改松爪时机。 <sub>Misakago · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#one-miss) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-one-miss)
- **[ELF3 行走](https://github.com/MineSunshineone/elf3-heuristic-learning)** – 14,941 字节的完整反馈策略在平地仿真中通过 12/12 项基础测试、27/48 项独立验证。另有 941 字节的公式用于生成 31 个目标关节角。 <sub>BXI Robotics · MineSunshineone · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#elf3) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-elf3)
- **[RuleRUA](https://github.com/WeiminWu2000/RUA-Rule)** – 在 RUABench 中，Panda 机械臂借助颜色和深度信息抓取包裹、探测按钮。 <sub>Weimin Wu · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-rulerua)
- **[Code Solve JEPA](https://github.com/allen-yi-95/code-solve-jepa)** – 五个 MuJoCo 控制器从相机图像和机器人编码器读数决定下一步动作。 <sub>allen-yi-95 · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-allen-jepa)
- **[ALOHA 折衣装盒](https://github.com/ZhongYeah1/aloha-fold-and-box)** – 双臂按衣服的位置修正示范动作，折叠衣服、装盒，再合上磁吸盖。 <sub>ZhongYeah1 · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-aloha-fold)
- **[SCOPE](https://github.com/VDIGPKU/SCOPE)** – 视觉语言模型找到机器人操作首次受阻的位置，修改程序，再用过去成功的执行记录检查改动。 <sub>VDIGPKU · 2026</sub> · [搜索过程](https://github.com/VDIGPKU/SCOPE/blob/1439d1a6c71e9a1a58be1ed2f79297f7eb175973/scope/sim/cap/scope/search.py) · [修正](https://github.com/VDIGPKU/SCOPE/blob/1439d1a6c71e9a1a58be1ed2f79297f7eb175973/scope/sim/cap/scope/repair.py)
- **[117 行无人机竞速](https://x.com/FengChe17411381/status/2138068711852454267)** – 7 KB 程序将飞行状态映射为四个电机的油门。作者报告在 100 条未见仿真赛道上完赛 97 次。 <sub>@FengChe17411381 · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-feng-racing)
- **[转盘上的 JEPA 字母](https://x.com/ziang_cao/status/2137888749824639213)** – 机器人伸手抓字母时，两个转盘突然反转。字形一变，原本的落指点变成了空隙。 <sub>Ziang Cao · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-turntable-letters)
- **[C++ 飞行机器人](https://github.com/xinjiu612/hl-flying-robotics-web)** – 在作者的四种浏览器仿真里穿越门框、绕开障碍、追踪移动目标或探索地图。 <sub>xinjiu612 · 2026</sub> · [作者模拟器](https://xinjiu612.github.io/hl-flying-robotics-web/#playground?task=2) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-flight-lab)
- **[换笔重转笔](https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/pen_load/smooth.py)** – 手指先感受 0.96 秒的负载，再根据一次比较决定后续动作是否平滑。 <sub>BIGPINE6000 · koriyoshi2041 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#kori-load) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-kori-load)
- **[从俯视图操控双臂](https://github.com/weivwang/camera-only-arms/blob/dfa176ce4135643c7e819e3f65dc32d6b5a5418c/policy.py)** – 双臂通过俯视相机判断任务，抓取字母后还会读一次夹爪开度来检查是否抓空。 <sub>Will Wang · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#camera4999) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-camera4999)
- **[4,564 字节完成五项操作](https://github.com/evildoer798/heuristic-learning-five-tasks/blob/5a20842e9496fb78fe7e08a869d981a204645059/policy.py)** – 一份独立编写的策略复用 Copula Lab 的仿真场景，根据关节反馈和物体位姿决定抓取方式。 <sub>evildoer798 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#five4564) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-five4564)
- **[机械臂打台球](https://github.com/CharlieDreemur/robot-billiards/blob/4f9029bc8cb26961badef278b7043b048379390b/solution.py)** – 只看一张俯视图，争取一杆只打进红球。程序在直击、借库和借黄球传球之间选择路线。 <sub>CharlieDreemur · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#billiards) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-billiards)
- **[Tiny Return 机械臂乒乓球](https://github.com/meiotoufa/tiny-return/blob/bdf2c6ae5a9c967c038fdf976fdf765585b37f12/legacy/864/controller.cpp)** – 移动滑台和六个旋转关节共同挥拍。来球取自真实比赛记录，回球由仿真裁判判定。 <sub>meiotoufa · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#tiny-return) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-tiny-return)
- **[机械臂气垫球](https://github.com/study-overflow/Robotics-Final-HeuristicAirhockey/blob/2bd51cd08927dbf120f606d974861609e8b5ed28/hl_benchmark/policies/air_hockey.py)** – 三关节机械臂预测冰球何时进入可达范围，瞄准球门并选择出击时机。 <sub>study-overflow · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#air-hockey) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-air-hockey)
- **[Loopback HL](https://github.com/StefanRohringer/loopback-hl/blob/e61c144dabfe36b26b4c840a96a801c1f357a0b1/loopback_hl/compiler.py)** – 在动力衰减、传感噪声和延迟下，对比初始控制器与修正方案。 <sub>Stefan Rohringer · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#loopback) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-loopback)
- **[两次取景拼 JEPA](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/solve_jepa/solution.py)** – 双臂同时抓取，各搬一个字母。四个字母只用两张照片。 <sub>zirui · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#evojepa) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-evojepa)
- **[Code-Only-as-Policy](https://arxiv.org/abs/2610.12369)** – 用代码记录物体和自身关节状态，让不同双臂任务共用抓取和重试程序。 <sub>Kairui Hu et al. · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-coap)
- **[Dex5-S 手部重定向](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/dex5s/solution.py)** – 用 358 字节的程序把 21 个合成手部关键点映射为 22 个关节角，看看机械手的指尖离目标还有多远。 <sub>zirui · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#dex-keypoints) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-dex-keypoints)
- **[每个关节一个字节](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/revo3/controller.py)** – 91 字节的 Revo3 程序把每个关节的基础角度和振荡相位编进同一个字节。 <sub>zirui · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&ballPolicy=91#ball) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-revo91)

转笔、Revo3 和 舞肌灵巧手程序均在 MuJoCo 中运行。字节数包括控制代码和编码权重。在[浏览器演示](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&view=guide#pen)里可选择「讲解」查看输入和变量，也可点击单行查看注释和当前值。

## 识别

- **[MNIST 手写数字识别](https://paperpaper886.github.io/mnist-byte-golf-bench/)** – 两个 NumPy 程序对 10,000 张测试图中的 453 张给出了不同答案。可以在演示页逐张对照。 <sub>Miles Cranmer · aiusecaneverything · Wolfino · Eugenio · Angad Basandrai · MancerAI · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#mnist) · [复算方法](tools/MNIST.md) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-mnist)
- **[FTLC · 旋转手写数字](https://github.com/catethos/ftlc-mnist/tree/c6a3ec94f44e7300cf6e84458b38134c23f9b195)** – 两段 C 程序读取同一张数字图像。第一段按正立方向识别，第二段比较四个朝向后再选答案。 <sub>catethos · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ftlc) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-ftlc)
- **[650 字节识别手写字母](https://x.com/Qsing0/status/2138372049890685343)** – 程序把一个手写字母转为 64 个特征和 41 个分数。不同的得分位置可以映射到同一个字母。 <sub>浅伤 · Qsing0 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#emnist) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-emnist)
- **[CIFAR-100 · 规则分类器](https://github.com/Trinkle23897/beating-neural-nets/tree/main/cifar100/no-imports)** – 作者的 1.62 MB 规则分类器在 10,000 张 CIFAR-100 测试图片中答对 7,207 张（72.07%），验证集为 72.02%。 <sub>Jiayi Weng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#cifar100) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-cifar100)
- **[ImageNet 图像分类](https://github.com/Trinkle23897/beating-neural-nets/tree/main/imagenet)** – 6.3 用学到的 992 个视觉模式给 1,000 个类别打分。在作者的 ImageNet 验证集上，50,000 张照片中首选答对了 32,997 张。 <sub>Jiayi Weng · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#imagenet) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-imagenet)
- **[HL-ImageNet](https://github.com/xisen-w/hl-imagenet)** – 附加规则在训练集上改对了 579 张、改错了 6 张。在 2,000 张验证图片上，改对了 167 张，却改错了 194 张。 <sub>Xisen Wang · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#hlimage) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-hlimage)
- **[micro-langid 语种识别](https://github.com/krisgale34/micro-langid)** – 程序统计 20 种语言的文本模式命中次数。改动一个字母，就能看到哪些语言多得一票。 <sub>@heydengai · krisgale34 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#langid) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-langid)
- **[X 回复分类](https://github.com/hetaoBackend/x-ai-reply-bench/blob/6e8b958ac6a1a797d4fd94183643763f437f57e6/detector/detector.py)** – 智能体反复修改规则，最终用 4,961 字节的 Python 预测三个语言模型对 X 回复的投票结果。 <sub>RonnyHe · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-x-replies)
- **[记忆系统何时应该交回判断](https://www.nowledge-labs.ai/blog/what-can-intelligence-compile-away)** – 短程序可以自行判断，也可以交给原系统。识别宿主注入上下文时，在 300 条消息中接手 153 条，接手部分零错误。 <sub>Wey Gu · Nowledge Labs · 2026</sub> · [原帖](https://x.com/wey_gu/status/2138239527605223517)
- **[英语语音口令识别](https://x.com/LotusDecoder/status/2137430865584238683)** – 一秒录音得到十二个分数，选出十种口令、静音或其他词。可以听答对的录音，也可以听错例。 <sub>LotusDecoder · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#commands) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-commands)
- **[micro-emg2pose 肌电手势跟踪](https://github.com/superabe/micro-emg2pose/tree/8e36b2884203e15520ab8549aadb91e2d4afad08)** – 输入已知的起始手势与 16 路腕部肌电信号，每 20 毫秒更新 20 个关节角。对调两组测试信号，看看哪些手指会弯曲。 <sub>Alex Zhang · @_d_zhang · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#emg) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-emg)
- **[Maskless · 视频分割](https://github.com/ZemingL/Maskless/blob/306994860edf42668151c2e1e3fcf6d4d14b67cc/kernel.py)** – 给出首帧掩码后，1,492 字节的程序逐帧跟踪物体。在 DAVIS 2017 验证集上的 J&F 为 56.39。 <sub>ZemingL · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#maskless) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-maskless)
- **[SwiftVO · 单目视觉里程计](https://github.com/sqc-cyh/SwiftVO/blob/5c15144a8e77acf1606915e589de7fa237634305/swiftvo.py)** – 9,093 字节的 NumPy 程序跨帧匹配图像块，结合 1,065 个标定系数估计相机转向和行进距离。 <sub>Yihang Chen · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#swiftvo) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-swiftvo)
- **[流式语音降噪](https://x.com/futurelkc/status/2137605320801472631)** – 通过搜索得到的公式计算降噪增益。作者报告在 VoiceBank + DEMAND 上平均提升 5.82 dB SI-SDR。 <sub>futurelkc · 2026</sub> · [原视频](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-denoise761)
- **[Evolved NIR · 光谱回归](https://github.com/ranxxxyu/evolved-nir)** – 程序从近红外光谱估计肉样与柴油的性质。两项指标未通过项目预设的留出检验。 <sub>ranxxxyu · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#evolved-nir) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-evolved-nir)
- **[表格数据上的启发式学习](https://github.com/NJUAgent/Heuristic-Learning-Tabular)** – 三种程序把表格特征转换为欺诈风险分数。其中一个用 11 字节字符串编码 22 个权重。 <sub>NJUAgent · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-hl-tabular)
- **[少样本 ImageNet](https://github.com/dangxingyu/few-shot-imagenet)** – 四个智能体在受限数据划分上测试图像特征。每类用五张图时，首选准确率为 22.8%，用五十张时为 50.6%。 <sub>dangxingyu · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-few-shot-image)
- **[语音口令识别](https://github.com/swagshaw/kws-without-neural-nets/blob/a76b168a8a3f99d0f4fe4d79caaaf6ff1167b4f8/kws.py)** – 先把一秒声音画成时频图，对齐发音，再用边缘特征区分十个指令、静音和其他语音。 <sub>swagshaw · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#kws) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-kws)
- **[Marvin 与「你好小智」](https://github.com/cailurus/ai-passport-xiaozhi-wake/tree/1652a1a55a836e4205616c2f5c8a1e3f4a3fb109)** – 271 字节的 NumPy 函数给一秒英语录音打分，另一个 C99 检测器连续监听「你好小智」。 <sub>Micro 小熊猫 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#wake-score) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-wake-score)
- **[表格结构识别](https://github.com/Saidgurbuz/table-extract-hl)** – 给一张裁好的表格图，程序无需识别文字，就能判断边界在哪、哪些单元格该合并。 <sub>@saidgurbuz · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#table-grid) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-table-grid)
- **[EvoCode · 文本和数字](https://github.com/zirui/evocode)** – 短程序在运行时还需要多少数据？用四项实验比较短语投票、字符计数和近邻分类。 <sub>zirui · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-evo-bench)

| MNIST 来源 | 作者 | 语言 | 测试准确率 |
| --- | --- | --- | ---: |
| [154 B](https://x.com/MilesCranmer/status/2137236204248764563) | Miles Cranmer | Python + NumPy | 95.11% |
| [147 B](https://x.com/SolsticeEm73365/status/2137307196853739661) | aiusecaneverything | Python + NumPy | 95.26% |
| [130 B](https://x.com/SolsticeEm73365/status/2137352725448818863) | aiusecaneverything | Jelly | 96.66% |
| [128 B](https://x.com/_Wolfino/status/2137360517400588661) | Wolfino | Jelly | 96.66% |
| [96 B](https://x.com/ke_vgeniy/status/2137479075799208140) | Eugenio | Jelly | 95.13% |
| [78 B](https://x.com/AngadBasandrai/status/2137844243133784074) | Angad Basandrai | Jelly | 95.08% |
| [79 B](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/compact_loop/digit79.utf8) | MancerAI | Jelly | 95.22% |
| [80 B](https://x.com/MancerAI_/status/2137703007429263416) | MancerAI | Jelly | 95.26% |
| [85 B](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/digit85.utf8) | MancerAI | Jelly | 95.70% |
| [86 B](https://github.com/Paulander/mnist-146/blob/4de54519a4050d3b59e13e2947d1a17180864657/compact_loop/digit86.utf8) | MancerAI | Jelly | 94.94% |

十个成绩均用[网页的 JavaScript 实现](tools/compact/README.md)在完整测试集上独立复算。Jelly 采用自己的单字节码页，不属于 Python 规则组。

## 生成

- **[编程智能体生成图像](https://github.com/a-little-hoof/beating-neural-nets-in-generation)** – 程序选取类别内的平均图像，再改变形状、光照和颜色。CIFAR-10 发布包共约 15 MB，包括约 90 kB 的代码和训练数据统计量。 <sub>Xiaoyu Wu · Yifei Wang · Chen Wei · Niloofar Mireshghallah · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-codegen)
- **[PyBot 规则对话](https://github.com/huggingface/pybot)** – 多个 Python 模块读取用户消息和对话历史，各自提出回复。仲裁器选出一条，保留对应模块对记忆的修改。 <sub>Hugging Face · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pybot) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pybot)
- **[体素新视角与点云分类](https://x.com/leo_chenghui/status/2138029247583473830)** – 作者报告了两个 Opus 5.6 实验。59,083 字节的体素表示在新视角合成上达到 32.06 dB，另一段 250 字节的点云分类程序达到 91.0%。 <sub>Leo Chenghui Li · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-voxelpoints)
- **[Heuristic Code Field · 场景表示](https://github.com/henry123-boy/heuristic-code-field)** – 给定字节预算，挖掘机还能留下多少细节？同一乐高场景有九段 Python 表示，从 496 字节的轮廓到 29,879 字节的独立履带片。 <sub>Yuxi Xiao · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#codefield) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-codefield)
- **[青龙 · 根据渲染结果修改建模程序](https://github.com/sdbds/qinglong-CPP3Dmodeling-skills)** – 智能体可根据渲染和几何检查结果修改 C++ 建模程序。送审前最多进行五轮修正与复检。 <sub>青龍聖者 · sdbds · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-qinglong)
- **[反过来写 MNIST](https://github.com/zirui/evocode/blob/40d7a94ca043237208373d194be26032eb807c36/diffusion/solution.py)** – 给定数字和 21 个噪声值，程序用九个控制点画出新的手写数字。 <sub>zirui · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ink396) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-ink396)
- **[4 KB 补画简笔画](https://github.com/arshiaafzal/sketch-4kb/blob/f522476b965fbf047c2036476251e0a70b807b40/programs/mix3_4096.js)** – 画出猫、人脸或自行车的一部分。一个 JavaScript 函数只看起笔轨迹，自行补完余下的线条。 <sub>Arshia Afzal · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#sketch-4kb) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-sketch-4kb)
- **[HL-Code](https://gist.github.com/yitianlian/6025e9b20f884d1d9cb5fa85ba52a996/c0cd5dd63b169d966749def19e061bf74f723082)** – 程序从一组输入输出推断类型，用匹配的规则生成 Python 函数。 <sub>Chengxing Xie et al. · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-hl-code)
- **[997 字节积木轮廓](https://x.com/NanXue7/status/2138161444134793262)** – 用一小段程序描绘 NeRF Synthetic 积木场景的轮廓。 <sub>@NanXue7 · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-boundary997)

## 动力学与控制

- **[Gymnasium 经典控制](https://github.com/Trinkle23897/learning-beyond-gradients/tree/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/hl_benchmark/policies)** – 在相同地形或起点上切换控制器，观察飞船着陆、双足行走、小车爬坡、单杆平衡和双连杆摆起。 <sub>Jiayi Weng · treeyeert · koriyoshi2041 · 2026</sub> · [178 B 摆起](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&env=acro&policy=treeyeert#classic) · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#classic) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-classic)
- **[级联水箱预测 · small_ctsubnet](https://github.com/xchraf/small_ctsubnet/blob/747cfe1dd04c9c17ab8b3fc1e3379c224911162d/small_ctsubnet.ipynb)** – 40 个半精度参数描述串联水箱的双状态模型。作者报告从样本索引 50 起，输出电压的均方根误差为 0.2189 V。 <sub>xchraf · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#tanks) · [代码](https://github.com/xchraf/small_ctsubnet) · [原图](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-tanks)
- **[主动流动控制](https://arxiv.org/abs/2607.11565)** – 编程智能体在十三项流体任务中搜索控制规则。可以用定时器混合染料，用五个喷口抚平液膜，按流量反馈移动水箱，或按相位表激励圆柱。 <sub>Garnier et al. · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#flow) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-flow)

## 游戏决策

- **[十九路围棋](https://github.com/Trinkle23897/beating-neural-nets/tree/main/go)** – 四个版本都能对弈、自弈和逐手核对。对阵 Pachi 500，6.3 终版在作者评测中胜 384/512 局。我们用本地编译的 Pachi 重赛，浏览器版胜 358/512 局。 <sub>Jiayi Weng · 2026</sub> · [对弈 6.3](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#go63) · [6.2 自弈](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#go) · [Pachi 重赛](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&player=63-selected&rival=rerun&game=1#go-check)
- **[打砖块](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/atari/breakout)** – 四次实验呈现了作者怎样改进接球预测并打破重复球路，分数从 387 提高到 864。 <sub>Jiayi Weng · 2026</sub> · [62 局视觉测试](https://lv-robotics-lab.github.io/awesome-heuristic-learning/jiayi/?lang=zh&game=Breakout#atari) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-breakout)
- **[Pong 乒乓球](https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/atari/pong/heuristic_pong.py)** – 同一任务，三种实验。可以对比读内存接球、从画面判断球路，以及通过 100 轮评测修改接球程序。 <sub>Jiayi Weng · EnvPool · zpjbtdjm · 2026</sub> · [对比三种实验](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pong)
- **[ViZDoom](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/vizdoom)** – 屏幕图像处理指导移动和补给。两段回放分别展示两个任务各十个初始条件的运行情况。 <sub>Jiayi Weng · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-doom)
- **[Montezuma’s Revenge](https://github.com/Trinkle23897/learning-beyond-gradients/tree/main/atari/montezuma)** – 一段 400 分的通关尝试，展示连续多次跳跃和攀爬中，前面的决策如何影响后续进度。 <sub>Jiayi Weng · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-montezuma)
- **[AAArena](https://github.com/THU-CST-SAST/AAArena)** – 智能体选择对手、分析回放并改写比赛程序。十二款游戏使用 1,920 个人类编写的对战程序作为参照。 <sub>Yang et al. · 2026</sub> · [论文](https://arxiv.org/abs/2610.12341)
- **[λ-Star · 用程序决策](https://github.com/sc2musa/lambda-star)** – 语言模型在两局之间阅读战报，修改行为树和 Python 规则。最终策略在对阵 10 级电脑的 60 局留出测试中获胜 59 局。 <sub>Weiyu Ma et al. · 2026</sub> · [核对指令](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#lambda-star) · [论文](https://github.com/sc2musa/lambda-star/blob/76862b5c3aee432f8220db3477e8d442ecae2011/paper/lambda-star.pdf) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-lambda-star)
- **[悟空游戏策略](https://github.com/joojie/wukong-hl-bot)** – Rust 程序从画面判断何时闪避、往哪里走。作者记录了如何根据走错路、眩光和反复卡住的现象修改策略。 <sub>joojie · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-wukong-hl)
- **[石头剪刀布 · 两拳规则](https://github.com/muto404/1-byte-rock-paper-scissors)** – 前两拳一样，程序就猜你会重复。两拳不同，它就猜你会出剩下的一种。试试看能否在 30 拳里打破规律。 <sub>muto404 · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#rps) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-rps)
- **[2048 · 337 字节的期望搜索](https://github.com/neelTheCoder/tiny-2048)** – 棋盘越满，新方块可出现的位置越少，程序就能往后多看几步。它把算力留给更可能出现的局面。 <sub>Neel Ahuja · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-tiny2048)
- **[MotaPlan](https://github.com/hzwer/MotaPlan)** – 一把钥匙现在用还是留到下一层？程序对比不同路线的门、怪物和补给。 <sub>hzwer · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-motaplan)

## 权重空间编程

- **[WISP · 灵巧操作](https://um-arm-lab.github.io/wisp/)** – 经过四次真机试跑，视觉语言模型写出了在 Allegro 手中旋转网球的神经策略。作者报告随后 30 次真机测试全部成功。 <sub>Ziqian Wang et al. · 2026</sub> · [论文](https://arxiv.org/abs/2612.29333) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-wisp)
- **[Self-Rewriting · 自我改写](https://www.jiajunfan.com/projects/self-rewriting/)** – 一个 270 亿参数的语言模型查看自己的错误和隐藏状态，提出权重改动，再让改动后的模型与原版做对照。 <sub>Jiajun Fan et al. · 2026</sub> · [论文](https://arxiv.org/abs/2611.21885) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-rewrite)

[权重空间编程索引](https://lv-robotics-lab.github.io/awesome-heuristic-learning/wsp/?lang=zh)涵盖 349 项工作，可按证据区分哪些用反馈修改程序、哪些直接修改网络。

## 学习算法

- **[PenLogic · BIG-Bench Hard](https://github.com/tcmartin/penlogic)** – Python 程序在自定义划分的 1,080 道题中答对 698 道。交换物品任务只改两个人名，原版 120 道题全部答错。 <sub>Trevor Martin · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#penlogic) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-penlogic)
- **[AutoML-Zero](https://proceedings.mlr.press/v119/real20a.html)** – 演化搜索改写三个小程序，分别负责初始化模型、做出预测和根据样本学习。验证集表现决定哪些修改得以保留。 <sub>Esteban Real, Chen Liang, David R. So & Quoc V. Le · 2020</sub> · [代码](https://github.com/google-research/google-research/tree/master/automl_zero) · [arXiv](https://arxiv.org/abs/2003.03384)
- **[Trinkle](https://github.com/CoreSheep/trinkle)** – 编程智能体在两轮试验之间修改策略。用相同开局对比，就能看到新规则解决了哪些失败，又在哪些地方退步。 <sub>Jiufeng Li · CoreSheep · 2026</sub> · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-trinkle)
- **[Heuristic NLP · 翻译规则](https://github.com/SaladDay/heuristic-nlp)** – 究竟是谁偷了谁，机器人还是月亮？每次只改一条翻译规则，通过回归测试决定是否保留。 <sub>SaladDay · 2026</sub> · [运行](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#nlp-rules) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-nlp-rules)

## 策略评测

- **[EvoPolicyGym](https://arxiv.org/abs/2607.02440)** – 智能体在固定交互预算内反复修改策略文件，评测跟踪版本变化和未见样本上的表现。 <sub>Wang et al. · 2026</sub> · [代码](https://github.com/Linzwcs/EvoPolicyGym) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-evogym)
- **[GenesisBench](https://genesisbench.benchflow.ai/)** – 智能体从给定的机器人控制器或规划器出发，在开发时查询结果。独立评测器在隐藏样本上运行提交的程序。 <sub>BenchFlow · 2026</sub> · [代码](https://github.com/benchflow-ai/GenesisBench) · [策略](https://github.com/benchflow-ai/GenesisBench/blob/main/tasks/simulation_heuristics_ant_v1/starter_policy/policy.py)
- **[真机运动控制挑战](https://x.com/Trinkle23897/status/2138391328027443515)** – 仿真里跑通的步态，第一次上真机能成功多少次？翁家翌邀请团队公开零样本迁移成功率，以及根据真机反馈改过几次策略。 <sub>Jiayi Weng · 2026</sub> · [试验要求](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-locomotion-challenge)
- **[ControlHarbor](https://arxiv.org/abs/2611.16867)** – 每次提交一个 Python 控制器。测试检查它能否在扰动和留出种子下继续满足设计要求。 <sub>Wei et al. · 2026</sub> · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-controlharbor)
- **[SEAL](https://arxiv.org/abs/2607.24300)** – 当智能体同时写策略和测试，会发生什么？独立检查可以拒绝那些只在自编测试上有效的修改。 <sub>Guo et al. · 2026</sub>
- **[Heuristic-NLP · 15 项评测](https://heuristic-nlp.github.io/)** – 十个编程智能体分别用三轮迭代为 15 项语言评测编写程序。 <sub>Heuristic-NLP · 2026</sub> · [代码](https://github.com/heuristic-nlp/heuristic-nlp.github.io) · [更多来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-nlp-benchmark)
- **[转笔手势平滑测试](https://github.com/Chrisbryan17/pen-spin-robustness-evaluation/blob/479f07dd26135512b36d214618437d9bec7c2b5a/REPORT.md)** – 给每个执行器人为施加 1.0 N·m 上限后，四帧平滑将 64 次新落笔中的通过数从 9 次提高到 57 次。 <sub>Christopher Bryan · 2026</sub> · [代码](https://github.com/Chrisbryan17/pen-spin-robustness-evaluation) · [媒体及来源](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#notes-pen-smoothing)
- **[猫还是大象？](https://github.com/ChannelMinusOne/cat-or-elephant)** – 当纹理与轮廓矛盾时，翁家翌的 ImageNet 程序相信哪一个？在 1,200 张冲突图上，它选了 648 次纹理，114 次轮廓。 <sub>ChannelMinusOne · 2026</sub> · [评测器](https://github.com/ChannelMinusOne/cat-or-elephant/blob/37ca8a4dde55249c9981d7dbb22888268814576a/look.py) · [图片](https://github.com/rgeirhos/texture-vs-shape)

## 相关资料

这些对照案例涉及压缩神经网络、不同的评分规则等。各条目保留出处和可用的原始媒体。

<details>
<summary><b>浏览 33 项相关资料</b></summary>

**机器人控制**

- [Revo3 · 跟踪指定转速](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#revo-feedback) <sub>@changd0u</sub>
- [如果笔自己会转呢？](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#penscript) <sub>Weihang Guo</sub>
- [卡住的柜门与掉落的柠檬](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#cabinet) <sub>@VectorWang2</sub>
- [NanoSkyDive · 切换控制器](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#nanoskydive) <sub>Cardinal AI Lab</sub>

**识别**

- [life.zip](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#life) <sub>Weimin Wu · Yibo Wen et al.</sub>
- [人脸识别短片](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#sakib) <sub>Sakib</sub>
- [MNIST 代码高尔夫 · 993 字节](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#philleo) <sub>jphilleo</sub>
- [纯 Python 数字挑战](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#purepy) <sub>Turbo Kowalski</sub>
- [七段显示输出](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#segments) <sub>Tal Muskal</sub>
- [x86-64 数字挑战](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#machine) <sub>Peter Marreck</sub>
- [随机水平对照](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#hash) <sub>yihong0618</sub>
- [热狗图像分类](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#hotdog) <sub>Divam Gupta</sub>
- [MNIST · Astra 与 λM](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#astra) <sub>Prateek Joshi · csgbwk</sub>
- [Cifaraki · CIFAR-10](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#cifaraki) <sub>Dimitris Papailiopoulos</sub>
- [42,750 字节的 CIFAR-10 分类器](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#joshi-cifar) <sub>Prateek Joshi</sub>
- [EMNIST 字母 · 两个小型网络](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#emnistletters) <sub>Prateek Joshi</sub>
- [ByteHand · 二维手部姿态](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#bytehand) <sub>Daniel Sungho Jung and Kyoung Mu Lee</sub>
- [Bitboard MNIST · v2](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#bitboard) <sub>turlockmike</sub>
- [Tiny Sleep · B_F](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#tiny-sleep) <sub>Cortexa AI</sub>
- [996 字节行人检测](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ped996) <sub>Jeet Dhandha</sub>
- [读取自身源码](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#ocr986) <sub>Jeet Dhandha</sub>

**生成**

- [计算机图形学示例](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#render) <sub>Jiayi Weng</sub>
- [Code-NVS · 新视角合成](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#code-nvs) <sub>Huachen Gao</sub>
- [PicoTTS 语音合成](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pico) <sub>Bojian Yin · @CastileYin</sub>
- [small-tts · 26 KiB 语音合成](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#smalltts) <sub>rockyfellr</sub>
- [用代码建模的角色](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#codedavatar) <sub>青龍聖者</sub>
- [270 字节画猫](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#cat270) <sub>Jeet Dhandha</sub>
- [一比特 Lily](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#pocket-lily) <sub>@lyang36</sub>

**学习算法**

- [用编码智能体压缩数据](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#compression-agent) <sub>Yaniv Leviathan</sub>
- [60 字节红绿灯](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#traffic60) <sub>Mingshuo Cai</sub>

**策略评测**

- [LatentBench-Robo · 零示范控制](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#latentbench) <sub>Weiyang Jin</sub>
- [RoboTaskBench · 摆放餐叉](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#robotaskbench) <sub>Dan McInerney</sub>
- [Sonder4 项目索引](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#sonder-index) <sub>Sonder4</sub>

</details>

## 收录标准

翁家翌在《Learning Beyond Gradients》中把编程智能体运行程序、根据结果修改代码并复测的过程称为**启发式学习**。发现物体打滑后收紧夹爪，属于反馈控制。从抓取失败中找出原因，修改抓取规则并用新物体复测，才体现了程序如何改进。

策略决定采取什么动作。机器人连续做决策，分类器一次选出标签。我们也收录对照案例，区分程序的形成过程和运行时的行为。

- **[启发式学习](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&scope=named#collection)** — 作者用这个词描述该实验或项目，各项公开证据详略不同。
- **[机制相近](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&scope=loop#collection)** — 编程智能体根据任务反馈修改决策程序，再次执行验证。作者使用其他术语时，本站按这个过程归类。
- **[示范学习](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&scope=imitation#collection)** — 编程智能体从示范中拟合策略，通过验证试验选出程序。
- **[规则搜索](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&scope=search#collection)** — 优化器根据训练得分筛选修改后的规则，公开过程可以独立于编程智能体运行。
- **[WSP × HL](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&scope=wsp#collection)** — 模型试运行改过权重的网络，依据结果决定下一次修改或保留哪些改动。最终运行的是神经网络。
- **[系统辨识](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&scope=model#collection)** — 预测器估计给定动作的后果。水箱展示了预测水位和控制水泵的区别。
- **[评测基准](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&scope=benchmark#collection)** — 基准能评测策略，每份提交是怎样得到的需要单独核实。
- **[证据有限](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh&scope=unknown#collection)** — 可查到方法说明或最终程序，反馈如何改变程序的证据有限。

各项演示的输入、测试条件和复现局限见[复现说明](REPRODUCTIONS.md)。

## 引用

如使用本合集或网页复现，请引用本项目。涉及具体方法或实验结果时，请同时引用原作者的工作。

```bibtex
@misc{lvroboticslab2026heuristic,
  author       = {{LV Robotics Lab}},
  title        = {{Awesome Heuristic Learning}},
  year         = {2026},
  howpublished = {\url{https://github.com/LV-Robotics-Lab/awesome-heuristic-learning}},
  url          = {https://lv-robotics-lab.github.io/awesome-heuristic-learning/}
}
```

[下载 BibTeX](docs/awesome-heuristic-learning.bib) · [复制 BibTeX](https://lv-robotics-lab.github.io/awesome-heuristic-learning/?lang=zh#citation)

## 参与贡献

遇到了值得一读的策略？欢迎[推荐项目](https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/issues/new?template=suggest.yml)，附上原始来源和一句决策机制说明。提交修改前请参阅[贡献指南](CONTRIBUTING.md)。
