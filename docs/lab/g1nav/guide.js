// These positions are statements in the pinned files, including all three
// mutually exclusive exits. Each visit comes from the paused Python iterator.
export const f=(x,d=2)=>Number.isFinite(x)?(Math.abs(x)<.5*10**-d?0:x).toFixed(d):'—';
const xy=p=>p.slice(0,2).map(x=>f(x)).join(', ')+' m';
export const motion=(m,t)=>({
  cruise:t('Weave','绕行'),guard:t('Clearance','避障'),cross:t('Step over','跨越'),
  sprint:t('Sprint','冲刺'),footholds:t('Foot placement','选落脚点')
})[m]||m||t('Stand','站立');
export const result=(s,t)=>s.result?.clean_point?t('Reached','达标'):s.status==='reached'?t('Point limit','单点超限'):
  ({collision:t('Contact limit','碰撞超限'),fall:t('Fall','跌倒'),timeout:t('Out of time','超时')})[s.status]||'';
export const peak=a=>a.reduce((j,v,i)=>Math.abs(v)>Math.abs(a[j])?i:j,0);
export function joint(name,t){
  const words={left:'左',right:'右',hip:'髋',ankle:'踝',knee:'膝',waist:'腰',shoulder:'肩',
    elbow:'肘',wrist:'腕',pitch:'俯仰',roll:'侧倾',yaw:'偏航'};
  const parts=name.replace(/_joint$/,'').split('_');
  return t(parts.map((p,i)=>i?p:p[0].toUpperCase()+p.slice(1)).join(' '),parts.map(p=>words[p]||p).join(''));
}
export function value(e,t,parts){
  const s=e.state;
  const strongest=(a,unit)=>{const j=peak(a);return parts[j]+'  '+f(a[j])+' '+unit};
  switch(e.pos){
    case 79:return '#'+(s.goalIndex+1)+'  '+xy(s.goal);
    case 84:return xy(s.input);
    case 86:return s.path.length+t(' points',' 个点');
    case 87:return s.motion+' · '+s.loads+t(' ticks',' 拍');
    case 92:return s.applied;
    case 94:return (s.active?s.applied:'None')+' · '+s.age;
    case 63:return '#'+s.frame+' · '+((s.scan.depth?.hits||0)+(s.scan.lidar?.hits||0))+t(' hits',' 个回波');
    case 88:return (s.flank?t('Right','右侧'):t('Left','左侧'))+' · '+(s.gap===null?t('Fewer than 3','少于 3 点'):f(s.gap,3)+' m');
    case 89:return (s.flank?t('Right arm','右臂'):t('Left arm','左臂'))+' · '+f(s.near[s.flank],3);
    case 35:return s.noise.map(x=>f(x,4)).join('  ');
    case 46:return s.quat.map(x=>f(x,3)).join('  ');
    case 51:case 53:return strongest(s.u,'rad');
    case 57:return s.pred+'/4 · '+xy(s.estimate);
    case 95:return '29 · '+strongest(s.target,'rad');
    case 299:return s.servo+'/4 · '+strongest(s.tau,'N·m');
    case 300:return s.sub+'/4 · '+f(s.time,3)+' s';
    case 305:return f(s.point,3)+' N';
    case 96:return s.reset?'reset':f(s.time,3)+' s';
    case 100:return f(s.pair,3)+' N';
    case 110:case 113:return result(s,t);
    case 115:return f(s.distance,3)+' m';
    case 117:return s.hold+'/'+s.limit+' · '+f(s.speed,3)+' m/s';
    case 120:return String(s.passed);
    case 126:return result(s,t)+' · '+f(s.time,2)+' s';
  }
  throw Error('Unexpected line '+e.pos);
}

export function program(t){
  const lines=[],file='simulation.py',ctrl='hl/stack.py',plant='plant.py';
  const add=(k,en,zh,a,b,target=file)=>lines.push([k,t(en,zh),t(a,b),target]);
  add(79,'Next waypoint','本段目标',
    'The course supplies a goal and boxes with known locations. The grey route is a guide for the planner. Moving G1 still requires joint commands and contact with the floor.',
    '场地给出目标点和已知障碍物几何。灰色路线供规划器参考。机器人靠关节指令和脚底接触迈步。');
  add(84,'Pelvis pose','骨盆位姿',
    'The planner receives the current base position in metres and orientation as a quaternion. The tracking loop can also read joint angles and rates.',
    '规划器读取当前骨盆的三维位置（米）与姿态四元数。跟踪器还能读取关节角和速度。');
  add(86,'Refresh the route','更新路线',
    'Compute a route from the current position through the known map. The range sensors provide additional local measurements.',
    '利用当前坐标和已知地图更新路线。距离传感器再提供局部测量。');
  add(87,'Queue a gait','提交步态',
    'The planner can run candidate motions in other MuJoCo states. Calls shows which branches actually ran. Those internal steps leave the displayed robot in place.',
    '规划器有时会在其他仿真状态里试走。点「调用」可以查看本次真正走过的分支。内部试走不改变画面中的机器人。');
  add(92,'Activate after 200 ms','延迟 200 毫秒后启用',
    'Ten 20 ms control ticks pass before the new gait reaches the tracker. The old gait, if any, runs until then.',
    '经过 10 个 20 毫秒的控制周期，新步态才会交给跟踪器。此前有旧步态时继续执行旧步态。');
  add(94,'Plan and age','当前计划与步数',
    'Send the active gait, its age in control ticks and the measured base pose to the tracker. None means the first plan is still pending.',
    '将生效的步态、已执行的控制周期数和底座位姿发给跟踪器。None 表示仍在等待首个计划。');
  add(63,'Read the head sensors','头部测距',
    'Every 15 ticks, ray casting generates a 52 × 36 depth image, 128 × 24 LiDAR ranges or both. Dark pixels are missing returns. The display rounds to millimetres. Control uses the original arrays.',
    '每 15 拍用射线测距，生成 52 × 36 的深度图、128 × 24 的激光测距图，或同时生成两者。暗色表示缺测。显示时舍入到毫米，控制仍用原数组。','hl_clean/stack.py');
  add(88,'Check side clearance','检查两侧间隙',
    'One tick after a scan the tracker looks at each side in turn. It keeps points 0.48 to 1.32 m above the ground, from 0.24 m behind the sensor to 0.54 m ahead. It takes the third smallest lateral distance above 10 cm. Fewer than three readings give an infinite gap.',
    '测距后一拍，跟踪器依次检查左右两侧。保留离地 0.48 至 1.32 米、从传感器后方 0.24 米到前方 0.54 米之间的点。横向距离超过 10 厘米的点里取第三近的。少于三个时，间隙按无穷大处理。','hl_rooms/stack.py');
  add(89,'Request an arm tuck','计算收臂量',
    'At 48 cm or more the request is zero. At 26 cm or less it reaches one. During compact gaits the controller smooths this request before adjusting the arms. The highlighted point contributed a lateral distance. The ray length may be larger.',
    '横向间隙 48 厘米以上取 0，26 厘米以下取 1。采用紧凑步态时，控制器平滑这个值再调整手臂。亮点贡献的是横向间隙，射线本身可能更长。','hl_rooms/stack.py');
  add(35,'Sensor noise','传感器噪声',
    'Add seeded noise to joint angles, rates, angular velocity and projected gravity. The three numbers are the gyroscope offsets.',
    '按种子生成关节角、关节速度、角速度和投影重力的噪声。这里显示三轴陀螺仪的偏差。',ctrl);
  add(46,'Correct the attitude','修正姿态',
    'Correct the predicted orientation using the discrepancy between gravity in the body frame and its noisy measurement. The four components form a quaternion.',
    '比较机身坐标中的重力方向与带噪读数，修正预测姿态。四个分量组成姿态四元数。',ctrl);
  add(51,'First six ticks','前六拍站稳',
    'Start with the standing joint angles for the first 120 ms. Only one of lines 51 and 53 runs in each cycle.',
    '前 120 毫秒用站立关节角。每一拍只会执行第 51 行和第 53 行中的一行。',ctrl);
  add(53,'Feedback control','计算反馈',
    'The controller combines its state estimate with the current phase of the gait and returns 29 target angles. The readout identifies the largest absolute value.',
    '控制器结合估计状态和当前步态阶段，得到 29 个关节目标角。这里显示绝对值最大的分量。',ctrl);
  add(57,'Predict · 5 ms','内部预测 · 5 毫秒',
    'Run four steps on the tracker’s private state to predict where the pelvis will be after 20 ms. Its xy coordinates change here. The clock and solid G1 still show the measured system.',
    '在跟踪器自己的状态上走四小步，预测 20 毫秒后的骨盆位置。这里变化的是预测坐标。主时钟和实体 G1 仍显示被评测的系统。',ctrl);
  add(95,'Return the targets','返回目标角',
    'The tracker returns one angle per motor in radians. Open Joints to inspect all 29 numbers and their measured angles. Select a joint to follow it on the robot. Its target and torque each carry the time of their last update.',
    '跟踪器向每台电机返回一个以弧度计的目标角。打开「关节」可对照全部 29 个关节的目标角和实测角。点关节名称可在机器人上定位，目标角和力矩各标注上次更新的时刻。');
  add(299,'Apply motor torques','计算关节力矩',
    'Before each physical step, the PD controller uses current joint angle error and velocity to compute and limit the torque. Watch the torque change while the target angle stays fixed.',
    '每一小步之前，PD 控制器按当前角度误差与速度计算力矩并限幅。目标角保持不变时，力矩也会改变。',plant);
  add(300,'Move G1 · 5 ms','真实步进 · 5 毫秒',
    'This is the call that moves the scored robot. The display reads the updated pose at the end of each 5 ms step. Four of these calls complete one command.',
    '这一行推进参与判分的机器人仿真。每个 5 毫秒步结束后，画面读取新姿态。四次推进执行完一条指令。',plant);
  add(305,'Peak point load','单点峰值',
    'Record the largest force at one robot–obstacle contact since this tick began. Foot contact with the ground is allowed. A clean run requires this peak to stay within 15 N.',
    '记录本拍开始以来最大的一处机器人与障碍物接触力。允许脚踩地面。无超限通过要求单点峰值不超过 15 牛。',plant);
  add(96,'Finish the physics tick','完成本拍仿真',
    'Plant.step returns the four poses, obstacle forces and reset flag. Each target was held for 20 ms.',
    'Plant.step 返回四个时刻的姿态、障碍物接触力和重置标志。本轮目标角保持了 20 毫秒。');
  add(100,'Body and obstacle','身体与障碍物',
    'Compute the largest force between a body and a single obstacle over the four substeps. Above 5 N the trial ends.',
    '在四个子步中，计算一个身体部件与同一障碍物之间的最大合力。超过 5 牛就结束测试。');
  add(110,'Stop after a fall','跌倒终止',
    'A reset, non-finite state, pelvis below 0.38 m or tilt over 0.8 rad ends the run.',
    '仿真重置、数值异常、骨盆低于 0.38 米或倾角超过 0.8 弧度都会结束测试。');
  add(113,'Stop on collision','碰撞终止',
    'The 5 N limit was exceeded. The contact test applies to obstacles in the course.',
    '与场地障碍物的接触合力超过 5 牛上限。');
  add(115,'Distance to target','到目标的距离',
    'Measure the horizontal distance from the current pelvis to this goal. The green ring has a radius of 40 cm.',
    '计算骨盆到当前目标点的水平距离。绿色圆环半径为 40 厘米。');
  add(117,'Stay within the ring','连续达标',
    'Most courses require five consecutive ticks inside the ring at up to 2 m/s. Tour requires 50 ticks at up to 0.1 m/s per goal. Leaving the ring or moving too fast resets the counter.',
    '普通场地要求在圈内连续 5 拍且速度不超过 2 米每秒。巡行要求每站在圈内连续 50 拍且速度不超过 0.1 米每秒。出圈或超速会清零。');
  add(120,'Register arrival','记录到达',
    'On a tour, the same robot continues toward the next goal without resetting its state.',
    '巡行到站后，机器人保留当前的姿态和速度，继续走向下一站。');
  add(126,'Score this run','本次结果',
    'Check arrival at every goal and the peak contact force separately. Timing and distance come from this run in your browser.',
    '分别检查是否到达全部目标、接触峰值是否合格。时长与路程均由浏览器本次运行计算。');
  return {file,lines,size:'50 Hz'};
}
