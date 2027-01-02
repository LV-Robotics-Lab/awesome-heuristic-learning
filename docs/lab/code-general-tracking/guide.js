// Only operations actually reached in a control cycle receive a value.
export function guide(t){
  const def=(line,en,zh,a,b,expr)=>[line,t(en,zh),t(a,b),expr];
  const points=[
    def(25,'Read the sensors','读取传感器',
      'Only the 29 joint angles and rates, the IMU, the previous command and 46 reference poses enter the controller. The position of the real pelvis stays in the simulator.',
      '输入是 29 个关节的角度与角速度、惯导、上一条指令和 46 帧参考动作。仿真中的骨盆真实位置留在环境内。',0),
    def(226,'Fill the preview','载入动作窗口',
      'The first frame and the next 45 frames span 0.9 s. The tracker uses adjacent poses to estimate root velocity.',
      '当前帧加上之后的 45 帧，覆盖 0.9 秒。跟踪器用相邻位姿估计根部速度。'),
    def(228,'Build local models','建立局部模型',
      'Each knot uses a midpoint pose and estimates of velocity, acceleration and foot contact. Several neighboring rows are needed for each model.',
      '在帧间中点计算位姿、速度、加速度和足底接触。建立一个局部模型需要相邻的多帧参考动作。'),
    def(229,'Solve the initial preview','首次反向求解',
      'A backward Riccati sweep estimates how an error at each pose will affect the remaining motion. It also computes a feedback gain for each step.',
      'Riccati 反向递推估计每个位姿上的误差对后续动作的影响，同时求出各步的反馈增益。'),
    def(231,'Initialize state','初始化身体状态',
      'The estimator starts from the reference pelvis position and checks whether it needs to lift the feet above the ground.',
      '状态估计器先取参考骨盆位置，再根据足底接触检查是否需要上抬。'),
    def(234,'Append one pose','补入下一帧',
      'As the 20 ms window advances, just one new pose enters the controller’s preview. The index is zero-based.',
      '窗口每次前移 20 毫秒，只补入一帧新参考。帧号从零开始。'),
    def(235,'Extend the model','延伸局部模型',
      'The controller can now calculate one more local model. Three later rows supply the motion around that point.',
      '控制器利用新读到的参考动作多构建一个局部模型，保留后面三帧来估计运动变化。'),
    def(238,'Estimate the pelvis','估计骨盆状态',
      'The estimator uses the new measurements and past command to infer motion, contact and command delay. This height is an estimate before the next action.',
      '估计器结合新观测和历史指令，推断运动、接触和指令延迟。这里显示下发动作前的高度估计。'),
    def(243,'Update the preview','更新预览解',
      'The long sweep is split across six cycles. A complete result replaces the previous feedback plan when the next sweep starts.',
      '长窗口的反向求解分六轮完成。下一轮求解开始时，程序换上刚算完的一整组反馈方案。'),
    def(246,'Account for delay','补偿指令延迟',
      'Only a detected one-step delay triggers this prediction under the previous command. The simulated robot has not moved yet.',
      '只有检测到延迟一拍，才用旧指令向前预测一步。此处的预测不会推进仿真环境。'),
    def(280,'Predict 0.4 seconds','预测 0.4 秒',
      'Start at the estimated pose. Simulate the current plan for 20 steps and compute local derivatives that relate commands to motion.',
      '从估计位姿出发，按现有方案模拟 20 步，计算各步指令对运动影响的局部导数。'),
    def(289,'Revise all 20 actions','修正 20 步动作',
      'This second backward pass starts at the end of the rollout. K changes the feedback. The vector k adjusts the joint targets. The number shown is the length of k at the first step.',
      '从预测末端再次向前递推。K 修正反馈，向量 k 调整关节目标。显示的是第一步 k 的向量长度。'),
    def(291,'Score the old plan','给原方案打分',
      'The total includes pose and velocity error, control effort and the cost of the final state. Smaller is better.',
      '代价由位姿和速度误差、控制代价与末态代价组成，越小越好。'),
    def(291,'Try the revision','试跑新方案',
      'The tracker rolls out a second trajectory with revised actions. Its predicted final pelvis height can differ from both the current and desired height.',
      '按修正后的动作再次前推，得到新轨迹的末端骨盆高度。这是预测值。'),
    def(291,'Compare costs','比较两次代价',
      'The same cost function evaluates both trajectories. When the second cost rises, the controller shortens the update.',
      '两条轨迹使用相同的代价函数。如果第二条的代价更高，程序会缩短更新步长。'),
    def(295,'Keep the next plan','保留新计划',
      'The controller keeps the full correction when its predicted cost is no larger. Otherwise it uses 30% of the change in the open-loop command.',
      '新预测代价没有增加时，保留全部修正。否则开环指令只采用本次变化量的 30%。'),
    def(254,'Send 29 joint targets','下发 29 个关节目标',
      'Only the first action goes to the motors, with a correction for estimated friction. The next cycle solves the problem again.',
      '从方案中取第一步，用估计的摩擦补偿关节角后发给电机。下一拍重新求解。'),
    def(26,'Advance the robot','推进机器人',
      'The example holds these targets for ten 2 ms physics steps. Only here does the robot move. The world carries 2 kg more in its torso than the controller initially expects.',
      '环境保持这组目标角，执行 10 个 2 毫秒物理步。画面中的机器人此时才运动。躯干比控制器最初估计的重 2 千克。',0)
  ];
  const file=pos=>pos===1||pos===18?'example.py':'tracker.py';
  const lines=points.map(([n,title,note],i)=>[i+1,title,note,file(i+1)]);
  const sourceLine=pos=>points[pos-1][0];
  function statement(pos,text){
    const line=text.split('\n')[sourceLine(pos)-1].split('#')[0].trim();
    if(points[pos-1][3]===0)return line.split(';')[0];
    if(pos===13)return line.slice(3,line.indexOf(' <'));
    if(pos===14)return line.slice(line.indexOf('self._simulate'),line.lastIndexOf(', s)'));
    return line;
  }
  function value(e){
    const [x,y,z]=e.raw,mm=v=>(1000*v).toFixed(2)+' mm';
    switch(e.pos){
      case 1:return x+t(' frames',' 帧')+' · ω '+Math.hypot(...y).toFixed(3);
      case 2:case 3:case 6:case 7:return '#'+x;
      case 4:case 9:return x+t(' solved',' 帧已求解');
      case 5:case 8:return mm(x[2])+' · '+(z*20)+' ms';
      case 10:return mm(x);
      case 11:case 14:return x+t(' steps',' 步')+' · '+mm(y);
      case 12:return '‖k₀‖ '+y.toFixed(5);
      case 13:case 15:return x.toPrecision(5);
      case 16:return (x*100).toFixed(0)+'%';
      case 17:return 'u[3] '+x[3].toFixed(4)+' rad';
      case 18:return (e.frame.i/50).toFixed(2)+' s · '+mm(x);
    }
  }
  return {lines,sourceLine,statement,value};
}
