const runners=['C321','A436'];
const base='olympics/core/base_event.py',race='olympics/events/sprint_100m/event.py';
const original=[94,27,28,29,31,37,40,41,47,50,52,56,58,59,60,345,316,315,329,344,321,372,384];
export const line=pos=>original[(pos>15?pos-14:pos)-1];

export function guide(t){
  const entries=[];
  const add=(file,title,body)=>entries.push([entries.length+1,title,body,file]);
  add('race.py',t('Call the runner','调用跑步策略'),t(
    'Each runner reads its own state every 20 ms. Both receive the same randomized start. The two physical worlds are independent.',
    '每 20 毫秒，各自的程序读取当前状态。两边的起点和参数完全相同，物理世界彼此独立。'));
  for(const [i,name] of runners.entries()){
    const row=(title,body)=>add(name+'.py',title,body);
    row(t('Blend the two gaits','切换起跑和巡航步态'),i?t(
      'A436 waits 65 ticks after the gun, then changes gait over 75 ticks. The multiplier runs from 0 to 1.',
      'A436 发枪后等待 65 拍，再用 75 拍从起跑步态过渡到巡航。混合系数从 0 增到 1。'):t(
      'C321 starts changing gait after about 42 ticks and takes about 79 more. RAMP holds the two values. The search also changed the launch gait.',
      'C321 在约 42 拍后开始过渡，约 79 拍后完成。RAMP 存这两个值，搜索还修改了起跑步态。'));
    row(t('Mix 42 parameters','混合 42 个参数'),t(
      'BASE holds the launch settings. P holds the cruise settings. Each pair supplies one interpolated coefficient. Open Gaits to inspect the two arrays.',
      'BASE 是起跑参数，P 是巡航参数。每一对数字线性插值成当前系数。点「步态」可查看全部参数。'));
    row(t('Set the starting pose','准备起跑姿势'),t(
      'The program allocates 43 targets, then presets the arms and thumbs. The robot holds that pose until the signal arrives.',
      '程序先分配 43 个目标值，再设置双臂和拇指。发枪前保持准备姿势。'));
    row(t('Check the gun','检查是否发枪'),t(
      'The benchmark exposes one start flag. The clock for the gait advances only after the runner first sees the signal.',
      '评测器提供发枪标志。策略看到信号后，步态计时才开始递增。'));
    row(t('Filter body velocity','平滑身体速度'),t(
      'The pelvis velocity is a measurement. This update retains three quarters of the previous filter value and takes one quarter of the new reading.',
      '输入是骨盆实测速度。这次更新取上次滤波值的四分之三，加本次读数的四分之一。'));
    row(t('Track forward speed','估算持续前进速度'),t(
      'A second, slower filter smooths forward speed for the controller. The coefficient changes with the gait.',
      '第二层低通滤波更新得更慢，供速度控制使用。滤波系数随步态变化。'));
    row(t('Compare with the goal','计算速度偏差'),t(
      'Subtract the speed target and limit the error. Negative means the runner is slower than the target.',
      '当前速度减去目标速度，再限制偏差范围。负数表示未达到目标。'));
    row(t('Offset the two legs','错开两条腿的相位'),t(
      'The second leg adds π radians. Each runner computes both leg phases every tick. The trace shows left and right in order.',
      '第二条腿的相位多 π 弧度。每一拍都分别计算两条腿，数值按左、右顺序显示。'));
    row(t('Lift the swing knee','抬起摆动腿的膝关节'),t(
      'Positive portions of a shifted sine wave bend the swing knee. The launch ramp scales the bend.',
      '偏移后的正弦波取正值来弯曲摆动腿，起跑时还要乘以渐增系数。'));
    row(t('Weight the stance leg','分配支撑腿权重'),t(
      'This continuous weight allocates more balance correction to the stance leg. It comes from phase, without a foot-contact sensor.',
      '相位决定支撑权重，权重大的腿承担更多平衡修正。它直接由相位算出，无需脚底接触传感器。'));
    row(t('Correct hip pitch','修正髋关节俯仰'),t(
      'A nominal hip swing gets pitch and angular-velocity feedback in stance, then speed and foot-placement feedback during swing.',
      '基础摆幅在支撑阶段叠加俯仰角和角速度反馈，在摆动阶段叠加速度和落脚点修正。'));
    row(t('Write six targets per leg','每条腿写入六个目标角'),t(
      'Three hip joints, a knee and two ankle joints form each set of six. The displayed pair is the left and right hip roll.',
      '三轴髋关节、膝关节和两轴踝关节组成一组六个目标角。这里展示左右髋关节的侧摆角。'));
    row(t('Swing the shoulders','带动双肩摆动'),t(
      'The arms counter the leg swing. Shoulder pitch comes from the same leg phase with a separate phase shift.',
      '手臂与双腿协调摆动。肩部俯仰角来自同一个步态相位，再叠加独立偏移。'));
    row(t('Clip 43 targets','限制 43 个输出角'),t(
      'The policy clamps every requested joint target to its actuator limits. Open Joints to inspect the full output vector in radians.',
      '策略将每个目标角限制到对应电机的范围内。点「关节」可查看完整的 43 维输出，单位为弧度。'));
  }
  add(base,t('Apply the command','应用本拍指令'),t(
    'OlympicBench validates the vector and assigns the 43 targets to MuJoCo. The actuators track these angles during the physics steps.',
    '评测器先校验动作，再将 43 个目标角传给 MuJoCo。物理积分期间，执行器持续跟踪这些角度。'));
  add(base,t('Advance MuJoCo','推进物理仿真'),t(
    'Each physics step integrates 2 ms. The displayed pose advances when this group completes. A foul or the end of the run can cut it short.',
    '每个物理子步推进 2 毫秒。此处显示这一组子步完成后的姿态。出现犯规或到达终点后的收尾时间时，子步数可能少于 10。'));
  add(race,t('Check foot placement','检查脚是否出界'),t(
    'The lane is 1.22 m wide. A grounded foot beyond 0.65 m from the center triggers a foul. Only contacts during the race count.',
    '赛道宽 1.22 米。脚触地时到赛道中心的距离超过 0.65 米就判出界。冲线后停止判定。'));
  add(race,t('Check for falls','检查是否摔倒'),t(
    'The judge stops the attempt if the torso drops below 38 cm or a body part other than a foot touches the track.',
    '躯干高度低于 38 厘米，或者脚以外的部位触地，都会终止本次比赛。'));
  add(race,t('Time the crossing','计算冲线时刻'),t(
    'The torso crosses the 25 m plane between two samples. Linear interpolation estimates the crossing instant, then the judge subtracts the gun time.',
    '躯干在两个采样点之间越过 25 米线。裁判用线性插值求冲线时刻，再减去发枪时刻。'));
  add(base,t('Validate every substep','逐子步核验'),t(
    'At every substep the judge checks the event rules and the integrity guard checks the physical state. The runner continues for 350 ms after the finish.',
    '每个子步都检查比赛规则和物理状态。冲线后继续跑 350 毫秒再结束。'));
  add(base,t('Read the next observation','读取下一拍观测'),t(
    'The next action uses the resulting body pose and velocities. The trace follows the selected runner, then the other runner if it is still racing.',
    '下一拍根据新的身体姿态和速度计算。默认跟踪所选选手，它结束后继续看另一名仍在跑的选手。'));
  add(base,t('Record the result','记录成绩'),t(
    'The official judge returns a finish time or the reason for disqualification. Independent browser runs can yield slightly different times from native MuJoCo.',
    '原版裁判返回成绩或未完成原因。浏览器独立仿真计时与原生 MuJoCo 会有少量差异。'));
  return entries;
}
const fix=(a,d=2)=>a.toFixed(d);
export function outcome(s,t){
  if(s.valid)return fix(s.judge,4)+' s';
  if(s.fouls.length){
    const reason=s.fouls[0];
    if(reason==='LANE_FOUL')return t('Lane foul','出界');
    if(reason==='FALSE_START')return t('False start','抢跑');
    if(s.why[0]?.includes('right_knee_link'))return t('Right knee down','右膝触地');
    return t('Fall','摔倒');
  }
  if(s.mark!==null)return fix(s.mark,4)+' s';
  return s.t<s.gun?t('Set','准备'):fix(s.v)+' m/s';
}
export function value(e,t){
  const d=e.tick,s=e.lanes[e.i].status,u=d.ctrl,mm=(a,b)=>fix(a)+'  '+fix(b);
  switch(e.key){
    case 1:return runners[e.i]+' · '+fix(s.t,3)+' s';
    case 2:return fix(d.data.blend*100,1)+'%';
    case 3:return 'BASE → P';
    case 4:return '43';
    case 5:return d.fired?t('Go','起跑'):t('Wait','等待');
    case 6:return fix(d.vx,3)+' m/s';
    case 7:return fix(d.speed,3)+' m/s';
    case 8:return fix(d.data.err,3)+' m/s';
    case 9:return mm(...d.data.angle)+' rad';
    case 10:return mm(u[3],u[9])+' rad';
    case 11:return mm(...d.data.stance);
    case 12:return mm(u[0],u[6])+' rad';
    case 13:return mm(u[1],u[7])+' rad';
    case 14:return mm(u[15],u[29])+' rad';
    case 15:return '43 · '+fix(Math.max(...u.map(Math.abs)),3)+' rad';
    case 16:return '43 · '+runners[e.i];
    case 17:return d.n+' × 2 ms';
    case 18:return t('Max ','最远 ')+fix(s.max_y*100,1)+' cm';
    case 19:return s.fouls.length?outcome(s,t):'z '+fix(s.z,3)+' m';
    case 20:return fix(s.mark,4)+' s';
    case 21:return s.integrity?'✓ '+d.n:'×';
    case 22:return 'x '+fix(s.x,3)+' m';
    case 23:return outcome(s,t);
  }
}
