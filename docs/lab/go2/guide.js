
const names=['FL','FR','RL','RR'];
export const deg=x=>x*180/Math.PI;
export const fmt=(x,n=3)=>x==null?'—':x.toFixed(n);
export const plus=(x,n=2)=>(x>0?'+':'')+fmt(x,n);
export const xyz=(x,n=3)=>x.map(v=>fmt(v,n)).join(' · ');
export const distance=p=>Math.hypot(2-p[0],p[1]);
export const label=(v,t)=>['V0 · '+t('Clock','节拍'),'V1 · '+t('Lift','抬腿'),'V2 · '+t('Timed','定时'),
  'V3 · '+t('Steer','反馈'),'V4 · '+t('Relative','相对')][v];
export function conditions(t){
  return {
    clean:t('Ideal X','无偏移'),plus15:t('+15 cm','+15 cm'),minus15:t('−15 cm','−15 cm'),
    drift:t('+2.5 cm/s','+2.5 cm/s'),no_push:t('No push','无推力'),ahead_10cm:t('+10 cm','偏高 10 cm'),ahead_15cm:t('+15 cm','偏高 15 cm')
  };
}
export function failure(f,t){
  const names={height:t('low base','机身过低'),tilt:t('tilt','倾角'),distance:t('distance','距离'),yaw:t('yaw','偏航'),speed:t('speed','速度')};
  return f.split('+').map(k=>names[k]).join(' · ');
}

export function program(c,t){
  const lines=[],v=c.version;
  function add(pos,en,zh,more,cn,file='policy.py'){
    lines.push([pos,t(en,zh),t(more,cn),file]);
  }
  add(78,'Release the base','初始化浮动机身',
    'The public seed sets the initial XY offset, yaw, the foot friction coefficient and a lateral push. Only the evaluator knows when and how hard it will push.',
    '公开种子决定起点、偏航、四脚共用的摩擦系数和横推。推力大小和时机只有评测程序知道。','arena.py');
  add(84,'Sample the true state','读取真实状态',
    'Once every 4 ms the evaluator copies base pose, twist and the 12 joint angles and velocities. A sensor test changes only this copy. The true base position always determines the score.',
    '评测程序每 4 毫秒复制机身位姿、速度、12 个关节角和角速度。传感器试验只会改动副本。判定始终使用真实机身位置。','arena.py');
  if(c.test==='offset')add(53,'Alter the sensor reading','写入测量偏差',
    'Add a constant or an error growing with time to observed X. The world position stays fixed through this operation. The policy receives no condition label.',
    '只给观测 X 加常量或随时间累积的误差。真实坐标不变，控制器不知道条件名称。','offset.py');
  if(c.test==='exploratory')add(26,'Probe the X sensor','测试 X 读数',
    'These follow-up probes use the main seeds and V3. A separate no-push condition removes the force and keeps the sensor clean.',
    '补充实验用主测种子和 V3。另设无推力条件，取消横推且保留准确的传感器读数。','sensitivity.py');
  if(v===4){
    add(12,'Save the first reading','记下首次读数',
      'V4 stores the very first measured X, including its error. The initial true X lies within 5 cm of zero.',
      'V4 只存首帧测得的 X，其中包含测量误差。真实起点 X 与零点的距离不超过 5 厘米。','relative.py');
    add(14,'Subtract the start','扣除首帧读数',
      'Subtracting that one value cancels a constant bias but also removes the initial X. A changing bias survives. Y and yaw stay absolute.',
      '扣掉这个常量能抵消固定偏差，同时也消除了初始 X。持续漂移的误差仍会累积。Y 和偏航仍用绝对值。','relative.py');
  }
  if(v>=3){
    add(94,'Read the pose used by V3','V3 接收位姿',
      'Compute heading from the quaternion. The X passed here is the sensor reading for V3 or the corrected displacement for V4.',
      '用四元数计算朝向。这里的 X 是 V3 的传感器读数，或 V4 传回的相对位移。');
    add(96,'Plan in world coordinates','按世界坐标求速度',
      'V3 steers toward the 2 m goal with bounded X and Y speeds. Errors in the current X observation change how soon the robot slows down.',
      '根据到世界坐标 (2, 0) 米的误差计算前进和侧向速度并限幅。X 读数会影响机器人何时减速。');
    add(99,'Turn into the body frame','转到机身坐标系',
      'Rotate the desired velocity into forward and left components. A separate bounded turn rate corrects yaw.',
      '把目标速度转成相对机身的前向和左向分量。另用有限的转速修正偏航。');
    add(101,'Commit to stopping','锁定停车时刻',
      'The first estimate within 5.5 cm and 0.12 radians latches a stop. The remaining ramp is irreversible even if the position estimate drifts.',
      '第一次估计距离低于 5.5 厘米、偏航绝对值低于 0.12 弧度时开始停车。此后即使估计值继续漂移也不会重新启动。');
  }
  add([34,75,82,102,102][v],v<3?'Time the gait':'Ramp up',v<3?'定时步态':'启动幅度',
    v<3?'The clock controls the gait amplitude. The timed controllers still use joint feedback for tracking, but never read the base pose to correct their route.':
    'Increase gait amplitude over 350 ms after the initial half second. Once the stop time is set the next branch overwrites this value.',
    v<3?'时钟决定步态幅度。定时版仍用关节反馈跟踪目标角，但不会根据机身位姿来调整路线。':
    '静置半秒后，用 350 毫秒增加步态幅度。若已开始停车，下一分支会覆盖这个值。');
  if(v>=3)add(104,'Fade the gait','逐步停下',
    'After braking starts, reduce the commanded amplitude to zero over 350 ms. The simulator keeps running to 10 s for the final hold check.',
    '开始停车后，在 350 毫秒内把步态幅度降为零。仿真继续到第十秒，检查最后一秒能否站稳。');
  add(v===0?27:66,'Solve all four legs','计算四条腿的目标',
    'Alternating diagonal pairs sweep back and swing forward. Foot positions become three target angles per leg. Values below come from the actual inverse kinematics.',
    '对角腿轮流支撑后扫和抬腿前摆。每条腿的足端位置换算为三个目标角。显示值取自实际逆运动学。');
  if(v!==0)add(69,'Estimate joint speed','估计目标角速度',
    'Subtract the preceding target and divide by the 4 ms control interval. The first target has zero desired velocity.',
    '用本拍与上拍的目标角之差除以 4 毫秒。首拍目标速度为零。');
  add(v===0?28:72,'Compute joint torques','计算关节力矩',
    v===0?'The earliest trial tracks joint angles with velocity damping.':'Track target angles and velocities, including compensation for passive damping. The twelve raw values precede saturation.',
    v===0?'最初版本跟踪关节角，并利用角速度做阻尼。':'跟踪目标角和目标角速度，同时补偿关节自身的阻尼。此处显示尚未限幅的 12 个力矩。');
  add(89,'Apply the motor limits','按电机范围限幅',
    'The native motor bounds are ±23.7 N·m at the hips and ±45.43 N·m at the knees. This command is held for two physics steps.',
    '髋部两关节上限为 ±23.7 牛米，膝关节为 ±45.43 牛米。每条指令保持两个物理步。','arena.py');
  add(92,'Apply the lateral force','施加横向力',
    'After the command, the evaluator writes the prescribed force along world Y at the base center of mass. The pulse lasts exactly 25 control ticks, or 100 ms.',
    '指令确定后，评测程序才在机身质心沿世界 Y 轴施加外力。横推持续 25 拍，共 100 毫秒。','arena.py');
  add(93,'Advance 2 × 2 ms','推进两步物理仿真',
    'MuJoCo integrates contacts, gravity and the applied torques and force. The ground marker follows the true base. The X panel keeps the just-used sample time until the next read.',
    'MuJoCo 按真实接触、重力、力矩和推力积分。地面标记跟随机身真值。X 栏保留本拍使用的采样时间，直到下次观测。','arena.py');
  add(109,'Check the hold window','核对站稳窗口',
    'Use all 2,501 boundary states for minimum height and maximum tilt. For the last 251 samples, from 9 to 10 seconds inclusive, take the worst distance, absolute yaw and horizontal speed.',
    '全部 2,501 个时刻都检查机身最低高度和最大倾角。对第 9 秒至第 10 秒含首尾的 251 次采样，分别取最差距离、偏航和水平速度。','arena.py');
  add(117,'Score all five conditions','判定五项约束',
    'The base must remain at least 18 cm high and tilt at most 40°. During the entire hold, distance must stay within 15 cm, absolute yaw within 12° and speed at or below 10 cm/s.',
    '全程高度至少 18 厘米，倾角不超过 40°。最后一秒的每次采样都要求离目标不超过 15 厘米、偏航绝对值不超过 12°、水平速度不超过 10 厘米每秒。','arena.py');
  if(new Set(lines.map(row=>row[0])).size!==lines.length)throw Error('Source stop collision');
  return {lines,file:'policy.py',size:'V'+v+' · 250 Hz'};
}
export function value({op,items:a},cfg,t){
  const q=a[0];
  switch(op){
    case 'reset':return 'μ '+fmt(a[1])+' · '+xyz(q.slice(0,2))+' m';
    case 'read':return 'k '+q+' · x '+fmt(a[1],4)+' m';
    case 'inject':return 'x '+fmt(q,4)+' m';
    case 'save':return 'x₀ '+fmt(q,4)+' m';
    case 'subtract':return fmt(q+a[1],4)+' − '+fmt(a[1],4)+' → '+fmt(q,4)+' m';
    case 'heading':return 'x '+fmt(q,4)+' m · '+fmt(deg(a[2]),1)+'°';
    case 'plan':return xyz(a,2)+' m/s';
    case 'steer':return xyz(a.slice(0,2),2)+' m/s · '+fmt(a[2],2)+' rad/s';
    case 'brake':return fmt(q)+' s';
    case 'ramp':case 'fade':return fmt(q*100,1)+'%';
    case 'target':return 'FL · '+xyz(q.slice(0,3),2)+' rad';
    case 'velocity':return 'max '+fmt(q,2)+' rad/s';
    case 'torque':case 'bounded':{
      const j=q.reduce((h,x,i)=>Math.abs(x)>Math.abs(q[h])?i:h,0);
      return names[j/3|0]+' '+['A','H','K'][j%3]+' · '+plus(q[j])+' N·m';
    }
    case 'force':return 'Y '+plus(q)+' N';
    case 'advance':return fmt(q)+' s · x '+fmt(a[1][0],4)+' m';
    case 'hold':return q+t(' samples · max ',' 帧 · 最大 ')+fmt(a[1].hold_dist*100,2)+' cm';
    case 'judge':return q.ok?t('Pass','通过'):t('Fail · ','未通过 · ')+failure(q.failure,t);
  }
}
