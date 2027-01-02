import {spec} from './assets.js';
const P=spec.policy,E='evaluator.py',S='sim_env.py';
export function guide(t){
  const rows=[
    [E,334,'Plan the motion','规划动作','The source clip contains 29 joint angles and a floating base at 50 Hz. The planner fits footsteps, center of mass and joint motion. Each row holds 134 values.','参考动作以 50 Hz 给出 29 个关节和浮动基座。规划器重算脚步、质心和关节运动，每帧共 134 个数值。'],
    [E,342,'Read the sensors','读取传感器','The policy receives joint encoders, a pelvis IMU and a reference window. Only the simulator knows the true position. The highlighted joint is shown in radians.','策略读取关节编码器、骨盆惯性测量单元和参考片段。真实位置仅对仿真器可见。标记关节的角度以弧度显示。'],
    [P,631,'Interpolate','插值','A control tick lasts 4 ms. Interpolate between two planned frames, which are 20 ms apart.','每 4 毫秒控制一次，在间隔 20 毫秒的两行规划值之间插值。'],
    [P,637,'Filter the measurements','滤波','Rotate the measured orientation into clip coordinates. Predict each joint angle from velocity and blend in the new encoder reading.','把姿态转换到参考动作坐标系，先用关节速度预测角度，再融合编码器测量。'],
    [P,638,'Locate the soles','定位足底','Run forward kinematics on a private model. The two heights are relative to the pelvis.','在独立模型里计算正向运动学。左右脚高度都相对骨盆。'],
    [P,643,'Foot Jacobian','足部雅可比矩阵','Compute each foot’s sensitivity to joint motion. The readout shows the change in sole height per radian of knee rotation.','分别计算每只脚对关节运动的响应。这里显示膝盖转一弧度引起的足底高度变化率。'],
    [P,644,'Estimate pelvis height','估计骨盆高度','A supporting foot is nearly still. Use that constraint together with the accelerometer to estimate body height and velocity.','支撑脚接近静止。结合这个约束和加速度计，估计身体高度和速度。'],
    [P,665,'Balance error','平衡误差','Combine center-of-mass displacement, velocity and angular momentum. The two horizontal components guide the pressure correction.','结合质心偏移、速度与角动量。两个水平方向的误差用于修正压力中心。'],
    [P,674,'Blend into the motion','平滑起步','During the first 0.75 seconds, gradually move away from the measured starting posture. This branch then disappears.','起步的 0.75 秒内从实测姿势逐渐过渡，之后跳过这个分支。'],
    [P,685,'Split the load','分配负荷','Adjust the planned share of vertical force over each foot. The meter shows the requested split. Actual ground forces can differ.','修正两脚分担的竖直力。仪表显示目标分配，实际地面反力可能不同。'],
    [P,709,'Inverse dynamics','逆动力学','MuJoCo computes the torque required by the planned accelerations, including gravity and inertial effects.','MuJoCo 根据规划加速度、重力和惯性项计算所需力矩。'],
    [P,726,'Subtract support','扣除支撑力矩','Use each foot Jacobian to convert its planned reaction into joint torques. The readout follows the highlighted joint.','用足部雅可比矩阵把每只脚的支撑反力映射为关节力矩，读数对应标记关节。'],
    [P,750,'Position and velocity feedback','位置和速度反馈','Apply proportional and derivative gains to angle and velocity errors. The result is a feedback torque.','角度和速度误差分别乘以比例和微分增益，得到反馈力矩。'],
    [P,767,'Limit wrist torque','腕部限矩','Bound the four wrist pitch and yaw feedforward torques to protect the available torque margin.','限制左右手腕俯仰和偏航的前馈力矩，为反馈控制留出余量。'],
    [P,780,'Reduce opposing feedback','降低反向反馈','This adjustment applies only when ankle feedback and feedforward torque have opposite signs.','只在踝部反馈力矩和前馈力矩方向相反时执行。'],
    [E,344,'Receive 29 setpoints','接收 29 组目标','The policy returns five vectors. Open Motors to inspect all 29 target angles, velocities, gains and feedforward torques before clamping.','策略返回五个向量。打开「电机」可查看限幅前的全部 29 组目标角、速度、增益和前馈力矩。'],
    [S,497,'Queue a command','指令入队','The harness validates the command and schedules its arrival. With 10 ms latency, a command can arrive midway through a control cycle.','环境验证指令并安排生效时间。延迟 10 毫秒时，指令可能在两次控制之间生效。'],
    [S,509,'Apply a push','施加推力','The push-and-noise test applies a 150 ms torso force twice. This line runs only while a pulse is active.','推力和噪声工况会两次推向躯干，每次持续 150 毫秒。只在推力实际生效时执行。'],
    [S,511,'Activate a command','指令生效','Use the next command whose scheduled time has arrived. The active command persists until the next arrival.','当前时间到达预设的生效时刻才取出下一条指令，其余时间沿用上一条。'],
    [S,520,'Motor control','电机控制','Recompute the torque at 1 kHz from the active command and the latest joint state. Clip it to the motor effort limits.','每毫秒根据当前指令和关节状态重算力矩，并限制在电机出力范围内。'],
    [S,521,'Advance the robot','推进仿真','One MuJoCo call advances the body by exactly 1 ms. The right model updates on each of the four calls in a control cycle.','每次 MuJoCo 调用推进 1 毫秒，每个控制周期内右侧模型更新四次。'],
    [S,540,'Sample for the next tick','下轮采样','Collect the next encoder and IMU readings from a post-step copy. The live solver keeps its warm start.','从积分后的状态副本采集下一次编码器和惯性读数，保留求解器热启动状态。'],
    [S,543,'Check tracking','检查跟踪','MPJPE averages the 29 link-position errors relative to the pelvis after aligning heading. The benchmark separately checks height, tilt and joint speed.','MPJPE 是对齐朝向后，相对骨盆的 29 个连杆位置误差的均值。环境还会检查高度、倾斜和关节速度。'],
    [E,349,'Commit the tick','完成本轮','The evaluator receives the measured result after all four steps. The next 4 ms interval starts only if the termination checks pass.','完成四次物理积分后，评测器取得本轮结果。通过终止判定后才开始下一个 4 毫秒周期。']
  ];
  return {lines:rows.map(([path,,en,zh,body,cn],i)=>[i+1,t(en,zh),t(body,cn),path]),
    sourceLine:pos=>rows[pos-1][1]};
}
const f=(x,n=3)=>x.toFixed(n),pc=x=>f(x*100,1)+'%',nm=x=>f(x,2)+' N·m';
export function readout({pos,rawData:r},watch,t){
  const [x,y,z]=r;
  switch(pos){
    case 1:return y+' × '+z+' · '+f(r[3])+' kg';
    case 2:return '#'+z+' · '+f(r[3])+' rad';
    case 3:return '#'+f(x,1)+' · '+f(y)+' rad';
    case 4:case 22:return f(x)+' rad · '+f(y)+' rad/s';
    case 5:return f(x)+' / '+f(y)+' m';
    case 6:return (x?'R':'L')+' · '+f(y)+' m/rad';
    case 7:return f(x)+' m';
    case 8:return f(1000*x,1)+' / '+f(1000*y,1)+' mm';
    case 9:return pc(x);
    case 10:return 'L '+pc(x)+' · R '+pc(1-x);
    case 11:case 13:return nm(x);
    case 12:return (x?'R':'L')+' · '+nm(y);
    case 14:return r.map(v=>f(v,2)).join(' ')+' N·m';
    case 15:return 'J'+(x+1)+' × '+f(y);
    case 16:return 'J'+(watch+1)+' · '+f(x[watch])+' rad';
    case 17:return x+' ms · '+t('queue ','队列 ')+y;
    case 18:return 'XY '+x+', '+y+' N';
    case 19:return x+' ms · '+f(y)+' rad';
    case 20:return x+' ms · '+nm(y);
    case 21:return x+' ms · '+nm(z);
    case 23:return f(z,2)+' mm · '+f(r[3],2)+'°';
    case 24:return f(x)+' s · '+(r[5]||f(z,2)+' mm');
  }
}
