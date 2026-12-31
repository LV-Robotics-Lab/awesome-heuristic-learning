export function listing(files,t,manual){
  const rows=[
    ...(manual?[[4183,'The original keyboard handler changes a command, applies a push or updates friction. Keys are consumed at the next policy tick.',
      '原键盘处理函数在下一次策略调用前更新速度指令、推力或摩擦系数。']]:[]),
    [2168,'MuJoCo first computes the current contacts and sensor inputs. The three values here are commanded forward speed, lateral speed and turn rate in m/s, m/s and rad/s.',
      'MuJoCo 先计算当前位置的接触与传感器输入。这里显示前进、侧移和转向指令，单位依次为米/秒、米/秒和弧度/秒。'],
    [2176,'Quantize motor velocities before converting them back into joint readings. Here are the left and right knee velocities.',
      '编码器对电机速度量化后再换回关节读数。这里显示左右膝的角速度。'],
    [2128,'The controller sees a delayed sample. The two delays are the wait for a reading and the wait to apply a new command.',
      '控制器读取历史缓存中的样本。两个延迟分别对应传感器读数和控制指令。'],
    [3262,'Limit changes in velocity before planning a step. Compare these three targets with the command sent to the simulator.',
      '规划步态前先限制速度变化。可将三个目标分量与发给仿真器的指令对照。'],
    [3293,'At launch the controller selects which side to load first. This line only runs on the launch branch.',
      '起步分支选择先向哪一侧转移重心。只有进入该分支才会执行本行。'],
    [3306,'If the predicted balance point stays outside the useful sole area, request a recovery step. The counter changes only on that branch.',
      '预测平衡点持续越出足底可用范围时要求迈出补救步。只有触发该分支才增加次数。'],
    [3324,'Advance the step phase as walking blends in. At rest it stays fixed.',
      '步行逐渐启动时更新相位，站立时将其固定。'],
    [3326,'Estimate centre-of-mass speed and load sharing from inertial and joint signals. Compare the estimated split with the fourteen live contact indicators.',
      '由惯性信号和关节读数估计重心速度、左右脚承重占比。可与画面上的十四个足底接触指示点比较。'],
    [3454,'Solve inverse kinematics for the desired ankle position and orientation once per leg. The result shown is the knee angle.',
      '左右腿分别按目标踝位置与姿态做逆运动学求解。显示值为膝关节角度。'],
    [3487,'Map the planned support force and its lever arm into joint moments. The displayed knee moment is still a planning value.',
      '根据期望支撑力和力臂求关节力矩。这里显示的是规划出的膝关节力矩。'],
    [3506,'Ramp and clamp feedforward torque for the full joint array. The two readings correspond to the knees.',
      '对各关节前馈力矩逐渐加权并限幅。这里显示左右膝的数值。'],
    [2139,'Queue joint targets, gains and feedforward torques. The two numbers are the send tick and earliest delivery tick at 500 Hz.',
      '把关节目标、增益和前馈力矩放入队列。显示在 500 赫兹时钟下的发送拍与最早到达拍。'],
    [2141,'Take the next due packet from the queue. The knee references may lag the targets just computed.',
      '取用到期的控制包。左右膝参考角可能还滞后于刚刚算出的目标角。'],
    [2185,'Add PD feedback and apply actuator limits at 1 kHz. Shown are the two actual knee controls. Parallel motors have a separate 1 ms queue.',
      '每毫秒叠加 PD 反馈并施加执行器限幅。显示实际传给两个膝关节的力矩。并联电机另有 1 毫秒队列。'],
    [2186,'Apply the current external force to the waist. The two components are in world coordinates. A manual push lasts 150 ms.',
      '在腰部施加当前外力。这里显示世界坐标系中的两个水平分量。手动推力持续 150 毫秒。'],
    [2187,'Advance the physical state by 1 ms. Two such advances share each command update. The body and orange contact marks use the resulting pose.',
      '将物理状态向前积分 1 毫秒。每次控制更新对应两次积分。机器人和橙色接触标记都使用积分后的姿态。'],
    [2192,'Sample the inertial unit at 500 Hz. Here are the two horizontal angular rates. This measurement will enter the observation history.',
      '惯性单元以 500 赫兹采样。显示两个水平轴上的角速度，这份样本随后进入观测缓存。'],
    ...(manual?[[4200,'The viewer pauses below 0.78 m torso height or past 30° tilt. Reset to start another unscored trial.',
      '躯干高度低于 0.78 米或倾角超过 30° 时停止。可重置后再试，手动模式不计分。']]:[
      [2198,'The evaluator records the vertical ground forces computed for this step. Those forces are kept out of the sensor packet used by the policy.',
        '评测器记录这一步求出的双脚垂直接触力。策略接收的传感器数据不含这些力。'],
      [1128,'Stop this segment if the original fall or tilt test fires.',
        '原版跌倒或倾斜判定触发时，中止当前指令段。'],
      [1133,'Run the general benchmark checks first. The additional Gate A conditions still follow.',
        '先执行通用评测，随后还要检查 Gate A 的附加条件。'],
      [1198,'Return the final Gate A verdict after all checks. The smallest settled foot spacing must reach 20 cm when that check applies. Tiny contact differences can flip case 9.',
        '全部条件检查完毕后返回 Gate A 判定。适用时，稳态最小足距须达到 20 厘米。细微接触差异足以改变第 9 项判定。']
    ])
  ];
  const names=['','eval/gate_a.py','sim/env.py','policy/heuristic_walk.py','viewer/play_keyboard.py'];
  const keys=[],lines=[],notes=[];
  const spans={
    3324:[[14,37]],
    3454:[[30,66]],
    3506:[[50,86],[30,44]],
    2139:[[21,59]],
    2141:[[21,62]],
    1133:[[20,57]],
    4200:[[29,73]]
  };
  for(const [key,en,zh] of rows){
    const file=names[Math.floor(key/1000)],n=key%1000;
    const statement=files.find(f=>f.name===file).text.split('\n')[n-1].trim();
    keys.push(key);
    // Ellipses mark omissions only. The complete pinned expression and
    // original file position are available from the row note.
    let short=statement;
    for(const [a,b] of spans[key]||[])short=short.slice(0,a)+'…'+short.slice(b);
    lines.push(short);
    notes.push(t(en,zh)+' · '+file+' L'+n+(short===statement?'':' · '+statement));
  }
  return {keys,lines,guide:{
    title:t('Walking on delayed feedback','依靠延迟反馈行走'),
    summary:t('Every 2 ms, the original Python policy reads inertial and joint data. MuJoCo advances twice per update. The trace pauses on selected executed lines. Open Original to see all ten files, including the single-file equivalent magic.py.',
      '原 Python 策略每 2 毫秒读取惯性与关节数据，期间 MuJoCo 积分两次。跟踪会在实际执行的选定行暂停。“原始代码”可查十个完整文件，包括等价的单文件版本 magic.py。'),
    notes
  }};
}

export function reading(key,[a,b,c,d],t){
  const pair=(digits=2)=>a.toFixed(digits)+' / '+b.toFixed(digits);
  const pass=t('Pass','通过'),fail=t('Fail','未通过');
  switch(key){
    case 4183:
      if(a===32)return t('Stop','停止');
      if(a===77)return 'μ '+d.toFixed(2);
      if(a===80||a===91||a===93||a>=49&&a<=51)return b+' N · '+c+'°';
      return t('Key ','按键 ')+String.fromCharCode(a);
    case 2168:case 3262:return [a,b,c].map(x=>x.toFixed(2)).join('  ');
    case 2176:case 2192:return pair()+' rad/s';
    case 2128:return b*2+' + '+c*2+' ms';
    case 3293:return a?t('Right','右侧'):t('Left','左侧');
    case 3306:return t('Recovery #','补救步 ')+a;
    case 3324:return a.toFixed(3)+' rad';
    case 3326:return a.toFixed(2)+' m/s · '+Math.round(b*100)+' / '+Math.round(c*100)+'%';
    case 3454:case 3487:return (a?t('R ','右 '):t('L ','左 '))+b.toFixed(3)+(key===3454?' rad':' N·m');
    case 3506:case 2185:return pair()+' N·m';
    case 2139:return a+' → '+b;
    case 2141:return b.toFixed(3)+' / '+c.toFixed(3)+' rad';
    case 2186:case 2198:return pair(1)+' N';
    case 2187:return a+'/2 · '+b.toFixed(4)+' m';
    case 1128:case 4200:return a?t('Stop','停止'):t('Continue','继续');
    case 1133:return (a?pass:fail)+' · '+b.toFixed(2)+'°';
    case 1198:return (a?pass:fail)+(b<0?'':' · '+(100*b).toFixed(3)+' cm');
    default:throw Error('Unknown ELF3 line');
  }
}
