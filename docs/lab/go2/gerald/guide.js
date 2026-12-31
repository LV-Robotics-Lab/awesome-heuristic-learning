export const fmt=(v,n=3)=>v==null?'—':Number(v).toFixed(n);
export const vector=(a,n=3)=>a?a.map(v=>fmt(v,n)).join('  '):'—';
export const norm=(a,n=2)=>fmt(Math.hypot(...a),n);
export const peak=a=>Math.max(...a.map(Math.abs));
export function phases(t){
  return {settle:t('Settle','落定'),起:t('Rise','起身'),站:t('Stand','站立'),
    走:t('Trot','小跑'),收:t('Brake','刹车'),软:t('Damping','保护阻尼')};
}
export function modes(t){
  return {
    main:t('Stand & walk','起身行走'),push:t('Shove','受推'),
    topple:t('Topple','推翻保护'),sensor_dead:t('Freeze','传感器冻结'),
    sensor_blink:t('Dropouts','短暂断帧'),slip:t('Slip','打滑'),
    official2:t('Unitree · 2 ms','宇树 · 2 ms'),official5:t('Unitree · 5 ms','宇树 · 5 ms')
  };
}
export function reason(code,t){
  const pairs={
    body_contact:['non-foot contact','非足部触地'],torque_limit:['torque limit','超力矩'],speed_limit:['speed limit','超转速'],
    tipped_over:['tilt > 45°','倾角超 45°'],false_safety_trip:['false damping trip','误触保护'],never_started:['did not start','未起步'],
    sideways:['sideways > 1 m','侧偏超 1 米'],yaw:['yaw > 20°','偏航超 20°'],too_short:['short of 4 m','不足 4 米'],
    too_far:['past 6 m','超过 6 米'],did_not_stay_stopped:['moved after stop','未停稳'],was_not_toppled:['not toppled','没推翻'],
    safety_too_late:['late damping','保护过晚'],no_safety:['no damping','没进保护'],left_damping:['left damping','退出保护'],
    safety_too_early:['early damping','保护过早'],still_moving:['still moving','仍在动'],not_down:['not down','未趴下']
  };
  return pairs[code]?t(...pairs[code]):code;
}
export function program(test,t){
  const file='zou4.py',exam='exam/kao2.py',official='exam/fang3.py',schedule=test.startsWith('official');
  const lines=[];
  const add=(line,what,why,src=file)=>{
    if(lines.some(x=>x[0]===line))throw Error('Non-unique line '+line);
    lines.push([line,t(...what),t(...why),src]);
  };
  const env=(...a)=>add(...a,schedule?official:exam);
  const score=(...a)=>add(...a,exam);
  env(schedule?16:23,['Initial pose','起始姿态'],['Set heading and all 12 joints from this seed. Base coordinates stay in the simulator.','用种子抽初始朝向和十二个关节角。控制器看不到机身坐标。']);
  env(schedule?18:24,['Settle','趴地落定'],schedule?
    ['One second of free settling, with no target command.','原地落定一秒，尚无目标指令。']:
    ['500 MuJoCo steps at 2 ms. The motors supply limited damping for the first second.','先跑 500 个 2 毫秒物理步，电机只输出限幅阻尼。']);
  if(schedule){
    env(19,['Clock offsets','时钟相位'],['Draw independent initial phases for the model, 2 ms motor updates and packets. The scheduling tick is 0.5 ms.','物理、2 毫秒电机更新和报文各自抽相位。调度单位为 0.5 毫秒。']);
    env(21,['Copy packet','复制报文'],['Read the last MuJoCo sensor array. Its values were evaluated before the preceding integration step.','复制 MuJoCo 最近一次计算的传感器数组，读数对应上一次积分前的时刻。']);
  }else{
    env(27,['Disturbance schedule','扰动时刻'],['The environment chooses the delay, shove or twist, and missing packets. None of this schedule is sent to P.step.','环境确定延迟、外力和断帧时间表，P.step 看不到这些安排。']);
    env(36,['Fresh sensors','新鲜观测'],['Add this episode’s zero offsets and fresh uniform noise to joint position, velocity, gyro and accelerometer samples.','生成有零偏和均匀噪声的关节角、角速度、陀螺仪及加速度计读数。']);
    if(test.startsWith('sensor_'))env(37,['Keep last sample','沿用上一帧'],['A missing packet adds 4 ms to age. The robot and motors keep moving.','缺一帧就把帧龄加 4 毫秒。此时物理和电机仍在运行。']);
  }
  add(63,['P.step input','P.step 输入'],['At 250 Hz, read q, dq, gyro, acceleration, age and the desired speed. No ground-truth pose, terrain or seed enters the policy.','以 250 Hz 读关节角、角速度、陀螺仪、加速度、帧龄和指令速度。程序不知道真值位姿、地面参数或种子。']);
  add(64,['Latch damping','锁定阻尼'],['If age exceeds 50 ms or either estimated tilt component exceeds 0.8 rad, return the measured angles and latch damping. The actuator applies it when the command arrives.','帧龄超过 50 毫秒或任一估计倾角分量超过 0.8 弧度，就返回实测角并锁定阻尼。指令到电机后才生效。']);
  add(67,['Estimate tilt','估计倾斜'],['Integrate the bias-corrected gyro and take a weighted accelerometer correction. The safety guard uses the preceding estimate.','用去偏陀螺仪积分，再按加速度计修正。保护分支比较的是上一次估计。']);
  add(71,['Calibrate gyro','陀螺仪去偏'],['Average 500 samples while lying down. This is two seconds after the initial one-second settle.','趴着平均 500 帧，在最初一秒落定后再用两秒校准。']);
  add(72,['Raise body','抬起机身'],['Ramp the interpolation fraction over 1.2 s. The final interpolation uses a cubic curve.','在 1.2 秒内推进插值比例。最后用三次曲线平滑关节目标。']);
  add(73,['Ready to weigh','进入站立'],['When the rise fraction reaches one, start checking whether the joints have settled.','起身比例达到 1 后，检查关节是否已稳定。']);
  add(77,['Weight and balance','估载与重心'],['After the two angle filters agree within 0.01 rad, solve for leg forces, average them and estimate weight and horizontal centre of mass.','两套关节角滤波的差值小于 0.01 弧度时，反解并平均支撑力，估计重量和水平重心。']);
  add(78,['Start trot','允许起步'],['After 250 stable samples with a positive command, reset the gait phase, yaw, lateral drift and integrator.','积累 250 次稳定样本且速度指令为正后，重置步相、偏航、侧漂与积分项。']);
  add(80,['Trot or brake','小跑或收步'],['Advance a 0.28 s diagonal gait. A zero command reverses the 0.6 s speed ramp.','推进周期为 0.28 秒的对角步态，收到零速度后用 0.6 秒降速。']);
  add(85,['Foot correction','落脚修正'],['Combine estimated velocity error and tilt, clipping each foot correction to ±12 cm. Heading and side drift also change the command.','用速度估计误差和机身倾斜修正落脚，每轴限幅 12 厘米。偏航和侧漂也会修正目标速度。']);
  add(86,['Plan four feet','四足轨迹'],['Call plan for the current phase and its two neighbours. Orange dots on the 3D view show planned feet before balance and load corrections.','调用三次 plan，分别计算当前与相邻两帧。三维视图的橙点表示平衡与负荷修正前的足端计划。']);
  add(89,['Inverse kinematics','逆运动学'],['Three inverse solves give angular velocity and acceleration. Use measured swing drag and the leg inertia model for feedforward.','三次逆解得到角速度和角加速度。根据实测摆腿阻力与腿惯量作前馈补偿。']);
  add(93,['Finish braking','收步结束'],['Wait at least 0.5 s after deceleration, then for a half-cycle boundary and estimated speeds below 0.15 m/s before returning to stand.','减速后等半秒以上，再等步相越过半周期边界且估计各向速度均低于 0.15 米每秒，回到站立。']);
  add(95,['Hold stance','站立调姿'],['Adjust the stand blend and integrate the corrected yaw rate with a 0.2 rad bound.','渐入站立目标，去偏航向角速度积分限制在正负 0.2 弧度。']);
  add(99,['Predict velocity','预测速度'],['Integrate acceleration after the tilt correction. Select legs inside the stance interval.','用倾角补偿的加速度积分，选择位于支撑相中段的腿。']);
  add(101,['Correct velocity','修正速度'],['Use foot speeds from joint Jacobians and body rotation. The correction is clipped using the velocity noise estimate.','由关节雅可比和机身转动算足速，再按速度噪声估计限幅并修正。']);
  add(102,['Support load','补偿支撑负荷'],['Combine inverse kinematics, swing feedforward and the support force mapped through the leg Jacobians.','合并逆解、摆腿前馈和经雅可比映射的支撑力补偿。']);
  add(104,['12 targets','十二个目标角'],['Blend the pose and clip the target around q + dq·Kd/Kp using 85% of nominal peak torque. Delay can still produce excess motor demand.','对姿态插值，再围绕 q + dq·Kd/Kp 用标称峰值力矩的 85% 限制目标角。延迟仍可能使实际请求超限。']);
  if(schedule){
    env(23,['Update command','刷新指令'],['Use the last available packet every other motor interval. Reorder the SDK joints to left front, right front, left rear, right rear.','每两个电机间隔用最近报文计算一次。将 SDK 关节重排为左前、右前、左后、右后。']);
    env(24,['Motor update','电机更新'],['Every 2 ms recompute PD or damping from the most recent simulator sensor data. Write in the SDK actuator order.','每 2 毫秒读取最近传感器值，重新计算 PD 或阻尼，并按 SDK 电机顺序写入。']);
  }else{
    env(39,['Queue command','指令入队'],['Queue the angle vector and damping flag until the episode-specific motor delay has elapsed.','十二个目标角与阻尼标记一起入队，等待该局随机电机延迟结束。']);
    env(44,['Deliver command','电机接收'],['The command now reaching the motors may be several controller ticks old.','当前生效的指令可能来自几个控制周期之前。']);
    env(46,['Torque request','力矩请求'],['Use Kp = 60 and Kd = 2, or damping only. The judge records the demand before limiting and the actual joint speeds.','用 Kp = 60、Kd = 2 或纯阻尼。判分记录限幅前的力矩需求与当前转速。']);
    env(47,['Motor curve','电机曲线'],['Apply the direction-dependent torque–speed limit and the sampled motor strengths. MuJoCo still enforces actuator limits.','按同向或反向力矩与转速关系限幅，再乘本局电机强度。MuJoCo 仍执行驱动器限幅。']);
    if(test==='push'||test==='topple')env(48,['Clear load','外力清零'],['Reset the preceding applied force and torque before testing this tick.','清除上一物理步的外力和扭矩，再判断这一帧是否需要施力。']);
    if(test==='push')env(49,['Shove','施加推力'],['Apply a horizontal world-frame force for 0.1 s. Its impulse divided by total mass is 0.5 m/s.','水平推力持续 0.1 秒，冲量除以总质量为 0.5 米每秒。']);
    if(test==='topple')env(50,['Twist','施加扭矩'],['Apply ±60 N·m about the body axis for at most one second while true tilt is below 60°.','在最长一秒的窗口内，只要真实倾角低于 60°，就沿机身长轴施加 60 牛米正向或反向扭矩。']);
  }
  env(schedule?26:51,['MuJoCo step','推进物理'],['Step the actual contacts and motor commands. The drawing uses the new qpos. Sensor and orientation arrays retain MuJoCo’s original evaluation timing.','根据接触和电机指令推进物理。绘图使用新 qpos，传感器数组和判分姿态沿用 MuJoCo 原计算时序。']);
  env(schedule?27:53,['Ground contacts','触地判别'],['The score uses floor contact pairs. Green rings show feet in those pairs. Body contact during walking can fail the trial.','从地面接触对判分。绿色圆环表示该足在接触对内，行走时其他部位触地会扣分。']);
  env(schedule?28:40,['Start score clock','起步计时'],['The first physical sample at walking onset defines the reference pose. The exam then observes 13.5 s of motion.','用开走的首个物理采样定义计分基准，随后考查 13.5 秒。']);
  if(test==='topple'||test==='sensor_dead'){
    score(88,['Protection delay','保护延迟'],['Measure the delay to actual damping from the 60° crossing or scheduled sensor freeze. The deadline is 100 ms.','由越过 60° 的时刻或预定断帧时刻量到阻尼实际生效，时限 100 毫秒。']);
    score(97,['Protection rules','保护判定'],['Check damping, subsequent torque demand and the last 250 speeds. The sensor-freeze test also checks tilt and final height.','核对锁定阻尼、随后力矩和末 250 帧速度。冻结测试另查倾角与最终高度。']);
  }else{
    score(66,['Mechanical limits','机械限制'],['Check peak torque demand, joint speed, tilt and unintended damping.','查请求力矩峰值、关节最高转速、倾角和误触阻尼。']);
    score(69,['Distance and course','前进与侧偏'],['Measure in the initial walking frame. At 10 s, forward displacement must be 4–6 m. Side drift and heading are checked throughout.','用起步坐标系判分，10 秒前进 4 至 6 米。全程检查横向漂移与航向。']);
    score(74,['Stopped window','静止窗口'],['After 1.5 s of braking, maximum displacement during the next 2 s must be at most 5 cm and heading change at most 5°.','刹车 1.5 秒后，随后两秒位移最大值不得超过 5 厘米，航向变化不得超过 5°。']);
    score(76,['Walking measurements','行走测量'],['Report distance, maximum drift, maximum yaw and motion after the stop. The judge also distinguishes walking despite exceeding the motor envelope.','汇报距离、最大侧偏、最大偏航和停稳位移。判分另列忽略力矩或转速超限时能否完成。']);
  }
  add(22,['Verdict','最终判定'],['run.one translates the original judge result. The separate reference column comes from the author’s records.','run.one 转换原判分结果。对照列独立取自作者记录。'],'run.py');
  return {file,lines,size:'11,269 B'};
}
export function value({op,items:a,steps},t){
  const f=fmt,millis=x=>f(x*1000,1)+' ms';
  const pair=v=>vector(v,2);
  const rad=v=>'FL '+f(v[0])+' rad';
  switch(op){
    case 'start':return 'z '+f(a[0][2])+' m · ψ '+f(a[1].chaoxiang)+' rad';
    case 'settle':return f(a[0])+' s · z '+f(a[1][2])+' m';
    case 'setup':return f(a[1],2)+' kg · Δ '+2*a[0]+' ms';
    case 'clocks':return a.slice(0,3).map(millis).join(' · ');
    case 'sample':case 'packet':return f(a[0],4)+' s · FL '+f(a[1]);
    case 'lost':return t('age ','帧龄 ')+millis(a[1]);
    case 'read':return f(a[5],1)+' m/s · '+millis(a[4]);
    case 'limp':return t('Damp ','阻尼 ')+millis(a[2])+' · '+f(peak(a[3]))+' rad';
    case 'tilt':return pair(a[0])+' rad';
    case 'bias':return a[0]+'/500 · z '+f(a[1][2],4);
    case 'rise':return 'k '+f(a[0]);
    case 'standing':case 'walk':case 'braked':return phases(t)[a[0]];
    case 'weigh':return a[0]+' · '+f(a[2],1)+' N';
    case 'gait':return phases(t)[a[0]]+' · φ '+f(a[1]%1)+' · '+f(100*a[2],0)+'%';
    case 'aim':return vector(a[1].map(n=>n*100),1)+' cm';
    case 'feet':return 'FL '+vector(a[0][0],2)+' m';
    case 'inverse':return 'B '+f(a[2])+' · '+rad(a[0]);
    case 'stand':return 'k '+f(a[0])+' · ψ '+f(a[1]);
    case 'predict':case 'velocity':return pair(a[0])+' m/s';
    case 'assist':return rad(a[0])+' · '+f(a[2],1)+' N';
    case 'target':return rad(a[0]);
    case 'queue':return a[0]+' → '+a[1]+' · '+a[2]+t(' pending',' 条待执行');
    case 'write':return f(a[0],4)+' s';
    case 'begin':return f(a[1])+' s · #'+a[0];
    case 'accept':return '#'+a[0]+' · '+(a[2]?phases(t).软:rad(a[1]));
    case 'pd':return f(100*a[1],1)+'% · '+f(100*a[2],1)+'%';
    case 'motor':return 'max '+f(peak(a[0]),2)+' N·m';
    case 'sdk':return f(a[0],4)+' s · '+f(peak(a[1]),2)+' N·m';
    case 'clear':return '0 N · 0 N·m';
    case 'shove':return norm(a[1].slice(0,3))+' N';
    case 'twist':return norm(a[1].slice(3))+' N·m';
    case 'physics':return f(a[0]-1)+' s · z '+f(a[1][2])+' m';
    case 'contact':case 'record':return a[4].join('')+' · '+f(a[2],2)+'°'+(a[3]?t(' · body',' · 机身'):'');
    case 'limits':return 'τ '+f(a[0].liju)+' · ω '+f(a[0].zhuansu);
    case 'travel':return f(a[0])+' m · ±'+f(a[1])+' m';
    case 'still':return f(100*a[0],2)+' cm · '+f(a[1],2)+'°';
    case 'motion':return f(a[0].fwd)+' m · ψ '+f(a[0].yaw,2)+'°';
    case 'protect':return a[0]==null?'—':millis(a[0]);
    case 'safe':return f(a[1])+' m/s · z '+f(a[2])+' m';
    case 'result':return (a[0].passed?t('Pass','通过'):a[0].reasons.map(x=>reason(x,t)).join(' · '))+' · '+steps+t(' steps',' 步');
    default:throw Error('Unknown output '+op);
  }
}
