// Reader-facing trace. The original NumPy code is available beside it.
import {describe} from './cheetah.js?v=paths';

export function guide(key,t){
  if(key==='stride'){
    const result=describe(t,false);
    result.lines[7]='d.ctrl[:] = a';
    result.guide.notes[7]=t('The EnvPool evaluation keeps all six motor commands in double precision. The five-start Gymnasium test rounds each one to float32.',
      'EnvPool 评测保留六个双精度电机指令。五起点 Gymnasium 实验会先把动作转成单精度。');
    result.guide.summary+=t(' Here the seed selects an EnvPool state from the 256 published starts.',' 此处种子选取的是 EnvPool 评测中的 256 个起点之一。');
    return result;
  }
  const hopper=key==='hopper',walker=key==='walker',arm=key==='pusher';
  const [title,summary,lines]=hopper?[
    t('When should the leg push off?','单腿什么时候蹬地？'),
    t('The controller reads five angles and heights plus six velocities. It commands the hip, knee and ankle every 8 ms. The leg pushes harder when the body is low and falling.',
      '控制器读取高度和四个角度，以及六个速度。每 8 毫秒输出髋、膝、踝三个指令。身体较低又正在下落时，单腿会加力蹬地。'),
    [
      ['z, pitch, vx, vz = torso(obs)',t('Height in metres, tilt in radians and horizontal and vertical speed in m/s. The policy also reads the joint angles and rates.','躯干高度、倾角和水平、竖直速度，单位为米、弧度和米每秒。程序还读取三个关节的角度和角速度。')],
      ['energy = vx**2 + vz**2 + 19.6*(z-1.25) - 9',t('The trace shows height relative to 1.25 m, shin angle and an energy estimate. Rising increases the last term.','依次显示相对 1.25 米的高度、小腿角度和能量估计。躯干越高，能量估计越大。')],
      ['kick, land = contact_gates(z, vx, vz)',t('Two weights from zero to one estimate when to extend the leg and prepare for impact. No contact sensor is used.','用两个 0 到 1 的数估计何时伸腿、何时准备触地。这里没有用触地传感器。')],
      ['lean, guard, tip = predict_tilt(pitch, spin)',t('Extrapolate tilt by 24 ms. The guard responds to excess tilt and the last term protects against tipping backwards.','把躯干倾角外推 24 毫秒，算出超出稳定区间的倾角和后仰修正量。')],
      ['hip = steer(lean, guard, shin, kick, land)',t('The hip corrects torso tilt and positions the foot for landing.','髋部调整躯干倾角，给落脚找位置。')],
      ['knee = extend(kick, land, energy, joints)',t('The knee changes the force of push-off with speed, height and joint motion.','膝部根据速度、高度和关节运动调节蹬地力度。')],
      ['ankle = balance(tip, guard, joints)',t('The ankle responds strongly to an imminent tip. The value shown is before clipping.','即将倾倒时，踝关节会大幅修正。这里显示限幅前的数值。')]
    ]
  ]:walker?[
    t('Which foot carries the load?','哪只脚在承重？'),
    t('Walker2d reads 17 position and velocity values and sends six motor commands every 8 ms. The same rule acts on each leg, with the other leg providing context.',
      '双足机器人每 8 毫秒读取 17 个位置和速度量，输出六个电机指令。两条腿共用同一条规则，每条腿也会参考另一条腿的状态。'),
    [
      ['z, pitch, vx, vz = torso(obs)',t('Read torso height, tilt and velocities. Desired forward speed is 7 m/s.','读取躯干高度、倾角和速度。目标前进速度是每秒 7 米。')],
      ['reach = .45*sin(thigh) + .50*sin(shin)',t('Use the two link lengths to estimate how far each foot reaches in front of its hip.','用大腿和小腿的长度估计两只脚分别比髋部向前伸出多远。')],
      ['gap, load = estimate_support(legs, z)',t('First two values are ground clearance in metres. The next two weight support from zero to one.','前两个数是两脚离地间隙，单位为米。后两个数是 0 到 1 的支撑权重。')],
      ['start, lead, swing = compare_legs(legs, step)',t('A small asymmetry starts the gait and fades over 25 actions. Then foot position and hip speed decide the lead leg.','起步时给两腿相反的偏置，25 步内降为零。此后用脚的位置和髋部运动判断哪条腿在前。')],
      ['drive = hip_feedback(legs, load, lean)',t('The two hip commands respond to lean, foot placement and speed.','两侧髋关节指令随身体倾斜、脚的位置和速度变化。')],
      ['bend = knee_feedback(legs, load, swing)',t('Bend the free leg to swing it through while the other leg supports the body.','一条腿支撑时，另一条腿屈膝向前摆动。')],
      ['toe = ankle_feedback(legs, lead, swing)',t('Each ankle uses its own speed and the opposite knee to control the step.','每侧踝关节都参考自身速度和对侧膝关节的状态。')]
    ]
  ]:arm?[
    t('How does the arm get behind the puck?','机械臂怎样绕到圆盘后面？'),
    t('The 23 inputs are seven joint angles, seven rates and the 3D positions of the tip, puck and goal. Every 50 ms the arm chooses seven commands. The final horizontal gap must be at most 8 cm.',
      '23 个输入包括七个关节角、七个角速度，以及末端、圆盘和目标的三维坐标。每 50 毫秒输出七个指令。结束时圆盘与目标的水平距离必须在 8 厘米内。'),
    [
      ['tip, puck, goal = split(obs[14:], 3)',t('The trace lists XY coordinates in metres for the gripper, puck and goal. Height also affects the approach.','依次显示夹爪、圆盘和目标的平面坐标，单位为米。靠近时也会用到高度。')],
      ['gap, heading, push = approach(tip, puck, goal)',t('Aim from the puck toward the goal. At the far edge rotate the wrist inward. A proximity weight grows as the gripper gets close.','从圆盘瞄准目标，靠近远端边缘时把手腕转向内侧。夹爪靠近时推力权重逐渐增大。')],
      ['x, y, z, swivel = wrist_target(puck, heading)',t('Aim behind the puck, then advance through it. The first three numbers are shoulder-relative coordinates. The fourth rotates the upper arm.','先对准圆盘后侧，再向前推。前三个数是相对肩部的坐标，第四个数控制上臂旋转。')],
      ['disc, reach, bend = solve_links(x, y, z)',t('Use the 0.40 m and 0.321 m links to solve for reach and elbow bend. Clamp the square root at zero for unreachable points.','根据 0.40 米和 0.321 米的两段臂长求伸展距离和屈肘角。够不到时把根号内的值截到零。')],
      ['lift, pan, elbow, hand = orient_arm(bend, swivel)',t('Trigonometry gives four angles in radians. The final one measures the heading of the hand.','由几何关系得到四个弧度角，最后一个是手掌方向。')],
      ['target = [pan, lift, -swivel, -bend, elbow, wrist, roll]',t('Set seven desired angles. Wrist roll compensates for the approach direction.','合成七个关节目标角。滚转角补偿手腕朝向与推送方向的偏差。')],
      ['kp, kd = gains(push)',t('The three position gains and three damping gains control shoulder, arm and wrist. The shoulder stiffens as contact approaches.','前三个位置增益和后三个阻尼增益分别作用于肩、臂和腕。接近接触时肩部变硬。')]
    ]
  ]:[
    t('Which legs drive the Ant?','四足靠哪两条腿推进？'),
    t('This EnvPool rule reads 27 state values every 50 ms. Legs 1 and 3 propel the body. Legs 4 and 2 catch excessive tilt. Eight torques depend on each new observation.',
      '这套 EnvPool 控制器每 50 毫秒读取 27 个状态量。第 1、3 条腿提供推进力，第 4、2 条腿负责平衡。每次观测都会重新计算八个力矩。'),
    [
      ['height, vx, vy, vz = torso(obs[:27])',t('Read height and the three components of velocity. The policy also uses the torso quaternion, angular rates and leg joints.','读取躯干高度和三轴速度。策略还使用躯干四元数、角速度和各腿关节状态。')],
      ['yaw, bank, lean = body_diagonal(obs)',t('The body runs on a diagonal. Rotate roll and pitch into that frame and project 37 ms ahead.','沿躯干对角线奔跑。把侧倾和俯仰投到这个方向上，再预测 37 毫秒后的倾斜。')],
      ['load, skew, front, back = foot_clearance(obs)',t('Use the height of each leg to estimate support. The trace shows average load, imbalance and front and rear contact weights.','根据每条腿离地高度估计支撑情况。这里显示平均负荷、左右偏差和前后接地权重。')],
      ['stride, sweep, drift = compare_legs(obs)',t('Compare both drive hips and their rates. Sideways speed and heading determine the drift correction.','比较两条推进腿的髋角和角速度。由侧向速度和朝向确定漂移修正量。')],
      ['push, lift, turn, balance = drive_pair(obs, load)',t('Combine thrust and lift with a shared steering correction and ankle balance.','把推进、抬腿与两腿共用的转向和踝部平衡修正量组合起来。')],
      ['torque = motor_order(leg4, leg1, leg2, leg3)',t('The model expects hip and ankle commands in leg order 4, 1, 2, 3. These are the eight values before saturation.','模型按第 4、1、2、3 条腿的顺序接收髋部和踝部指令。这里是限幅前的八个数。')],
      ['cap = clip(.72 + .034*vx - 2*compression, .48, 1)',t('Limit the drive legs during a hard landing. The low body and downward velocity determine compression.','用躯干高度和向下速度估计压缩程度，落地时限制推进腿的力量。')]
    ]
  ];
  lines.push(
    [arm?'ctrl = clip(kp*(target - q) - kd*dq, -2, 2)':hopper?'ctrl = clip([hip, knee, ankle], -1, 1)':walker?'ctrl = tanh(interleave(drive, bend, toe))':'ctrl = limit_drive(tanh(torque), cap)',
     arm?t('Apply joint feedback and clip all seven commands to ±2.','用关节角和角速度做反馈，把七个指令限制在 ±2。'):
     t('Read the final commands in actuator order. Each is between −1 and 1.','按电机顺序显示最终指令，每个值在 −1 和 1 之间。')],
    [arm?'gap3d = advance_and_measure(d, 5)':hopper||walker?'vx = advance_and_measure(d, 4)':'vx = advance_and_measure(d, 5)',
     arm?t('After five physics steps, measure the 3D gap for scoring. The pass criterion uses just the horizontal component.','推进五个物理子步，用三维距离计分。判定是否成功时只看水平距离。'):
      t('Apply the command, then divide forward displacement by elapsed simulation time.','执行指令，用前进距离除以这一步的仿真时间。')],
    [arm?'reward = -gap3d - .5*near - .1*sum(ctrl**2)':hopper||walker?'reward = vx + healthy - .001*sum(ctrl**2)':'reward = vx + healthy - .5*sum(ctrl**2) - contact',
     arm?t('The puck should be close to the goal and the hand close to the puck. Large commands cost more.','圆盘越靠近目标、夹爪越靠近圆盘越好。大幅驱动需要额外付出代价。'):
      t('One point for staying healthy, plus speed, less effort. Ant also pays for contact forces.','满足姿态要求得一分，另计速度并扣除动作代价。四足还要扣接触力代价。')]
  );
  return {lines:lines.map(v=>v[0]),guide:{title,summary,notes:lines.map(v=>v[1])}};
}
