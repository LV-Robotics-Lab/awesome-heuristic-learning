export function acrobot(version,t){
  const sense='c, s, d, r, v, w = obs';
  const input=t('Each hinge reports the cosine and sine of its angle. v and w are angular velocities in rad/s. The shoulder is free and the elbow has the only motor.','两个关节各给一对角度余弦和正弦。v 和 w 是角速度，单位为弧度每秒。肩关节自由转动，只有肘关节有电机。');
  const move='obs, reward, end, cap, _ = env.step(u)';
  const update=t('Apply the elbow torque for 0.2 s. The first step with tip height above 1 m ends the run and earns 0. Every earlier step costs one point. The episode is capped at 500 steps.','肘电机施力 0.2 秒。末端第一次高过 1 米时结束，该步得 0 分，之前每步扣 1 分，最多 500 步。');
  const pack=(title,summary,rows)=>({lines:rows.map(x=>x[0]),guide:{title,summary,notes:rows.map(x=>x[1])}});
  if(version==='tree'){
    return pack(t('A comparison with a distilled decision tree','对照组 · 蒸馏决策树'),
      t('This 223-node tree learned to imitate a PPO agent. At each step it reads one feature at a time, follows the thresholds to a leaf and sends the winning torque to the same elbow motor. Open Tree data for every feature, split and vote.','这棵 223 节点的树学习模仿 PPO 策略。每一步沿阈值分支走到叶节点，再把得票最高的动作发给同一台肘电机。可通过下方链接查看整棵树。'),[
        ['z = obs',input],
        ['n = 0',t('Start at the root for each decision. n indexes a node.','每次决策都从根开始，n 是节点编号。')],
        ['while children_left[n] != -1:  j = feature[n]',t('An internal node selects one of the six inputs. A left child of −1 identifies a leaf.','内部节点从六项观测中选一项。左子节点编号为 −1 表示到达叶子。')],
        ['    left = z[j] <= threshold[n]',t('Compare the selected feature with the threshold stored at this node.','用当前节点的阈值判断选中的特征。')],
        ['    n = children_left[n] if left else children_right[n]',t('Follow one child, then repeat until reaching a leaf.','沿判断结果跳到子节点，直到叶子。')],
        ['votes = value[n]',t('The three entries give support for −1, 0 and +1 N·m.','三项分别对应 −1、0、+1 牛米动作的权重。')],
        ['u = classes[argmax(votes)]',t('Choose the class with the most support. Ties favor the first.','选权重最高的一类，并列时选最前的一类。')],
        [move,update]
      ]);
  }
  const rows=[
    [sense,input],
    ['a, b = atan2(s, c), atan2(r, d)',t('a is the shoulder angle from downward vertical. b measures elbow bend relative to the upper arm.','a 从竖直向下方向量起，b 是肘关节相对于上臂的转角。')],
    ['h = -cos(a) - cos(a + b)',t('Both links are one metre long. Their vertical projections add to the tip height relative to the pivot. Only the revised rule uses h.','两根杆各长一米，竖直方向的投影之和就是末端相对肩轴的高度。只有改进版用这个高度调节控制。')]
  ];
  const choose=t('Select action 2 for positive torque and 0 for negative torque. Action 1 leaves the motor unpowered.','动作 2 对应正力矩，0 对应负力矩，1 表示不施力。');
  if(version==='initial'){
    return pack(t('How does a single motor lift both links?','一个电机怎么举起两根杆？'),
      t('The motor bends the elbow as the two links swing. The initial rule uses both angular velocities and the direction of the lower link to choose which way to push.','两根杆摆动时，电机让肘关节弯曲。初版用两处角速度和下杆的方向决定往哪边推。'),[
        ...rows,
        ['cmd = 0.75*v + w + 0.50*sin(a + b)',t('Combine measured swing speeds and the horizontal direction of the lower link.','把两处摆动速度和下杆的水平朝向加权求和。')],
        ['u = 2 if cmd > 0 else 0',choose],
        [move,update]
      ]);
  }
  return pack(t('What changes on a difficult start?','难起步时怎样改变节奏？'),
    t('The revised policy gives the elbow speed more weight. If the tip is still low after 140 steps, a nine-step oscillation can change the timing of the next push. The upright branch has a threshold above the task’s stopping height.','改进版提高了肘关节速度的权重。140 步之后，如果末端偏低，就叠加一个周期为九步的扰动，改变发力时机。原文的直立分支阈值高于环境的结束高度。'),[
      ...rows,
      ['if h > 1.25: cmd = 1.1*sin(a+b) + .25*(v+w)',t('The source can coast when this command has magnitude below 0.1. Gymnasium already stops above 1 m, so this branch never fired in these tests.','源码在此指令绝对值小于 0.1 时还会滑行。Gymnasium 在超过 1 米时已结束，本组实验从未走到此分支。')],
      ['else: cmd = .75*v + 1.8*w + .8*sin(a+b)',t('Compare the coefficients of w and sin(a+b) with the initial rule.','和初版对比 w 与 sin(a+b) 的权重。')],
      ['recover = k > 140 and h < .2',t('k starts at one. Late in an episode, recovery only applies below 20 cm.','k 从 1 开始。后期也只在高度低于 20 厘米时调整节奏。')],
      ['if recover: cmd += .9*sin(2*pi*(k % 9)/9)',t('The periodic term can reverse the torque on selected swings.','这个周期项会在一些摆动中反转力矩方向。')],
      ['u = 2 if cmd > 0 else 0',choose],
      [move,update]
    ]);
}
