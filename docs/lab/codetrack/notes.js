// Same order as the generator. Each label names the operation whose actual
// result was just yielded. The live call stack comes from Runner and CallLog.
export function explain(t){
  const rows=[
    ['pelvis','body = matrix(q[3:7])',t(
      'The evaluator measures true pelvis height and tilt every 5 ms. It stops if height falls below 0.35 m. The tracker receives sensors and a reference, without this height or any ground contact data.',
      '评测器每 5 毫秒读取真实骨盆高度与倾角。低于 0.35 米时停止。跟踪器只接收传感器和参考动作，读不到这一高度或接触数据。')],
    ['sense','obs = sense(i, body, q, v)',t(
      'Read the 29 joint angles and rates, the IMU quaternion and three gyro rates. The selected condition can add noise, bias and yaw drift. The ankle panel’s q is measured pitch. The trace also shows ankle rate and the pitch gyro.',
      '读取 29 个关节的角度和速度、惯性测量单元的四元数和三轴角速度。按所选工况加入噪声、偏置与航向漂移。左踝面板中的 q 是俯仰角，轨迹还显示踝角速度和俯仰陀螺仪读数。')],
    ['attitude','R = slerp(integrateGyro(R), imu, .022)',t(
      'At the first reading, align the reference heading to the IMU. Integrate the three gyro rates, then blend 2.2% toward the new attitude. The displayed lean uses this estimate.',
      '第一次观测时把参考航向对齐惯性测量单元。用三轴角速度积分，再向新测得的姿态插值 2.2%。这里显示估计的身体倾角。')],
    ['safety','stop = safety(obs, R, target)',t(
      'Check joint and speed limits, lean and predicted lean 85 ms ahead. After sample 75, large tracking errors also stop the run. This instantaneous joint error uses the measured angles.',
      '核对关节位置与速度限制、倾角及向前 85 毫秒的倾角预测。第 75 帧之后，跟踪误差过大也会停机。这里的瞬时关节误差来自传感器。')],
    ['feet','v = velocityEstimate(R, gyro, obs)',t(
      'Find the lowest corner of each sole from forward kinematics. Assume each corner is stationary in turn. Blend the implied pelvis velocities by height and agreement with the previous estimate. The percentage is the left estimate’s weight.',
      '正向运动学算出两只脚的最低角点，分别假设各自静止，反推出两组骨盆速度。用高度和上次估计的一致性加权。百分比是左脚估计所占权重。')],
    ['goal','goal = referenceTerms(row, gains)',t(
      'The browser resamples 8.2–26.8 s of dance1_subject3, plants both feet with inverse kinematics and computes feedforward terms using inverse dynamics. Each update reads the adjusted targets. Here are the left ankle angle and feedforward torque.',
      '浏览器重采样 dance1_subject3 的第 8.2 至 26.8 秒，用逆运动学固定双脚，再由逆动力学计算前馈项。每次控制读取处理后的参考值。这里显示左踝角度与前馈力矩。')],
    ['balance','correction = balance(R, gyro, v, row)',t(
      'Compare measured lean and foot displacement with the reference. Read another reference 30 ms ahead for angular rate. Solve a damped six-joint system per leg to turn the pelvis while keeping the feet fixed. The two outputs show ankle pitch and roll corrections.',
      '把倾斜、相对脚底位移与参考值比较，再读取 30 毫秒后的参考姿态计算角速度。每条腿通过带阻尼的六关节方程调整骨盆朝向，保持脚底不动。显示的是踝关节俯仰和侧倾修正量。')],
    ['correct','stabilize(goal, correction)',t(
      'Apply the yaw correction to both legs and add feedback at each hip and ankle. Compare the two resulting ankle pitch targets with the earlier left ankle reference.',
      '把航向修正分配给双腿，在髋、踝关节叠加反馈。现在可将左右踝关节的俯仰目标与之前的左踝参考值比较。')],
    ['smooth','cmd = shape(goal, obs, limits)',t(
      'Ease in from the initial pose, filter twice and limit each joint target change to 0.05 rad. Scale stiffness, damping and feedforward together if the estimated torque would exceed 90% of the motor limit.',
      '从起始姿态平滑过渡，经过两级滤波，将每次目标变化限制在 0.05 弧度。预计力矩超过电机上限的 90% 时，同时缩小刚度、阻尼与前馈项。')],
    ['queue','due = enqueue(i, cmd)',t(
      'Queue all 116 values. Even a nominal command first applies 1 ms later. The delay cases add their specified time to this offset. The first number is the command index. The ankle panel’s cmd shows the latest target sent.',
      '将 116 个命令值入队。即使在标准工况下也要到下一毫秒才能生效。延迟工况在此基础上再增加指定时长。第一个数为从零开始的命令编号。左踝面板的 cmd 显示最新发出的目标。')],
    ['score','total += squaredError(q, original[i])',t(
      'Use the true angles of all 29 joints against the original resampled dance. The running RMSE includes the intentional change to plant both feet. Maximum tilt also uses the true simulated state.',
      '比较 29 个关节的真实角度与重采样后的原始舞蹈。累计均方根误差也包括为固定双脚而主动改变的部分。最大倾角同样使用真实仿真状态。')],
    ['apply','    τ = apply(dueCommands, q, dq)',t(
      'For each 1 ms interval, take the newest due command and clamp PD plus feedforward torque. The two values are left and right ankle torques. The ankle panel’s τ is the applied left torque. A side push applies 100 N at the pelvis for 100 ms every 3 s, starting at 0.4 s.',
      '每 1 毫秒取已生效的最新命令，对比例微分控制和前馈力矩的总和限幅。显示左右踝力矩，面板的 τ 是左踝实际施加的力矩。侧推工况从 0.4 秒开始，每 3 秒向骨盆侧向施加 100 牛，持续 100 毫秒。')],
    ['step','    mj_step(model, data)',t(
      'Integrate the free base, 29 joints and contacts by one millisecond. Between control updates, the evaluator alternates the two indented operations five times. The view and foot markers use this new simulated pose.',
      '将浮动基座、29 个关节和接触推进 1 毫秒。每两次控制更新之间，评测器交替执行这两条缩进行共五遍。画面和足底标记取自新的仿真姿态。')],
    ['end','return report()',t(
      'Completing all 3,721 samples without a stop is the simulation criterion. The last command is scored and queued without taking another step. The two hardware trials are separate author reports. A trained policy handles standing before and after the dance on hardware.',
      '无停机完成全部 3,721 个采样点即通过仿真测试。最后一条命令入队并计分后不再推进物理。两次真机结果由作者另行报告，真实机器人舞蹈前后的站立由训练好的策略处理。')]
  ];
  return {
    keys:new Map(rows.map(([tag],i)=>[tag,i])),lines:rows.map(r=>r[1]),
    guide:{title:t('How does G1 dance without stepping?','G1 怎样在原地跟随舞蹈？'),
      summary:t('Each millisecond comes from MuJoCo. This trace follows an independent JavaScript implementation of the published fixed-foot equations. Open Original for the author’s C++ and Python or the running JavaScript. The reference motion loads separately from LAFAN1’s G1 retargeting.',
        'MuJoCo 逐毫秒仿真。这里跟踪独立实现的 JavaScript 固定双脚控制程序。在「原始代码」可查看作者的 C++、Python 和此处运行的 JavaScript。参考动作单独来自 LAFAN1 的 G1 重定向数据。'),
      notes:rows.map(r=>r[2])}
  };
}

const f=x=>x.toFixed(3),deg=x=>(x*180/Math.PI).toFixed(2)+'°',pair=(a,b)=>f(a)+' / '+f(b);
export function format(t){
  const stops={invalid:t('Invalid','输入异常'),limit:t('Joint limit','关节越限'),tilt:t('Lean','倾角过大'),
    error:t('Tracking error','跟踪误差过大'),fall:t('Fall','跌倒'),complete:t('Complete','完成')};
  return (tag,[a,b,c,d])=>{
    switch(tag){
      case 'pelvis':return '#'+a+' · '+f(b)+' m · '+deg(c);
      case 'sense':return f(a)+' rad · '+pair(b,c)+' rad/s';
      case 'attitude':return deg(a);
      case 'safety':return deg(a)+' · '+(b?stops[b]:t('Continue','继续'));
      case 'feet':return (a*100).toFixed(1)+'% · '+pair(b,c)+' m/s';
      case 'goal':return f(a)+' rad · '+f(b)+' N·m';
      case 'balance':case 'correct':return pair(a,b)+' rad';
      case 'smooth':return f(a)+' rad · '+t('Limited ','限幅 ')+b;
      case 'queue':return '#'+a+' → '+b+' ms';
      case 'score':return a.toFixed(2)+'° · '+b.toFixed(1)+'°';
      case 'apply':return (a<0?t('Start','初始'):'#'+a)+' · '+pair(b,c)+' N·m'+(d?' · '+d+' N':'');
      case 'step':return a+' ms · '+f(b)+' m · '+f(c)+' rad';
      case 'end':return stops[a]+(b==null?'':' · '+b.toFixed(2)+'° · '+c.toFixed(1)+'°');
      default:throw Error('Unknown CodeTrack event');
    }
  };
}
