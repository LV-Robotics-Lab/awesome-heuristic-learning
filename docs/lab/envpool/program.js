// Expanded single-instance pseudocode. Unmodified NumPy methods are in *.py.txt.
export function explain(key,t){
  const model={
    stand:[
      t('How does a robot get up from its back?','仰面倒地的机器人怎样站起来？'),
      t('The first 15 commands steady the body. Then feedback steers a rocking motion into a two-foot balance controller. The score accumulates torso height at every step, while the verdict uses only the last pose.',
        '最初 15 步先稳住身体，再利用姿态反馈卷身、伸腿，转入两脚交替支撑。得分逐步累加，受每步躯干高度影响。是否站稳只看最后的姿势。'),
      [
        ['t = step - 15',t('Each command lasts 15 ms. The rising motion starts after 225 ms.','一条指令持续 15 毫秒。最初 225 毫秒先做准备。')],
        ['if t < 0: u = preload()',t('Hold the waist, knees, arms and elbows against the initial bounce. Here are the first seven motor commands.','预先给腰、膝、肩和肘施力，抑制落地反弹。这里显示前七路指令。')],
        ['q, dq, pose, v = read(obs[:45])',t('Read the torso height and rotation, 17 joint angles and all velocities. The policy needs no camera.','读入躯干高度和朝向、17 个关节角及全部速度。策略不读取图像。')],
        ['up, bank, incline = axes(pose)',t('Rotate the world vertical into the torso frame. A value of up near one means the torso points upward.','根据四元数计算躯干朝向。up 接近 1 表示躯干直立。')],
        ['mix = ramp(t, 29.886, 15.623)',t('Move gradually from the rising motion to balancing. Zero selects only the rising motion, one selects only balance.','从起身平滑切换到平衡控制。0 只执行起身，1 只执行平衡。')],
        ['if mix < 1: ramps = stages(t)',t('Four progress values time the curl, thrust, knee extension and arm brace. Each rises from zero to one.','四个从 0 到 1 的进度分别控制卷身、蹬地、伸膝和手臂支撑。')],
        ['if mix < 1: rise = get_up(q, dq, pose, v, ramps)',t('Use body tilt and angular speed to set hip targets. Correct the knees in opposite directions when the torso leans sideways.','根据躯干倾斜和角速度调整髋部目标，侧倾时左右膝向相反方向修正。')],
        ['if mix == 0: u = rise',t('Before the transition, apply only the first controller. Motor commands are limited to ±0.4.','进入过渡段前直接执行起身控制。各指令限制在 ±0.4 以内。')],
        ['roll, pitch, yaw = angles(pose)',t('Measure roll and pitch in radians. Heading converts the velocity into forward and sideways motion.','以弧度表示侧倾和俯仰。根据朝向把速度分解为前进和横移。')],
        ['load = support((t - 55)*.37649 + .29767)',t('Alternate support between right and left. A leg with a value near one takes more of the correction.','两脚交替支撑。数值越接近 1，该腿承担的平衡修正越大。')],
        ['walk = plant_feet(q, dq, load, v)',t('Take short steps to catch the body, then straighten the legs. Drift changes where the swinging foot lands.','先迈小步接住身体，再伸直腿。身体漂移的方向会改变摆动脚的落点。')],
        ['walk = clip(correct_hips(walk, load, pose), -.4, .4)',t('Share the torque needed to level the torso between the supporting hips.','根据两腿的承重比例分配髋部力矩，纠正侧倾和俯仰。')],
        ['u = walk if mix == 1 else blend(rise, walk, mix)',t('Mix the two sets of 17 commands during the handover. Once standing, use only the balance controller.','交接时混合两组 17 路指令，之后只用平衡控制器。')],
        ['mj_step(m, d, nstep=5)',t('Advance five physics steps. After 1,000 actions the torso height must exceed 1.05 m and up must exceed 0.8.','每次推进五个物理步。第 1,000 步后，躯干高度大于 1.05 米且 up 大于 0.8 才判为站稳。')]
      ]
    ],
    humanoid:[
      t('How does it switch from walking to running?','它怎样从行走过渡到奔跑？'),
      t('Every 15 ms, 45 numbers describe the torso and joints. The controller changes its stride and distributes corrective torque to the supporting leg. The two legs stay half a cycle apart. Watch the right leg in orange.','每 15 毫秒读取 45 个数，包括躯干和关节状态。控制器改变步幅，让支撑腿承担平衡所需的力矩。双腿相位相差半个周期，橙色的是右腿。'),
      [
        ['h, rot, q, v, w, dq = read(obs[:45])',t('Height in metres, orientation quaternion, 17 joint angles, root velocity, angular velocity and 17 joint speeds. The trace shows height and forward velocity.','依次为高度、方向四元数、17 个关节角、躯干线速度、角速度和 17 个关节速度。下方显示高度和前进速度。')],
        ['roll, pitch, yaw = euler(rot)',t('Recover three angles in radians from the four orientation components.','从四元数求侧倾、俯仰和偏航角，单位为弧度。')],
        ['ramp, walk, run = schedule(step * .015)',t('Increase stride for 0.849 s. Adjust the gait over seconds 2–4 and 4–6.','前 0.849 秒增大步幅，第 2 到 4 秒和第 4 到 6 秒分段调整步态。')],
        ['cycle = integrate_cadence(step)',t('Accumulate phase continuously as cadence rises from 2.83 cycles per second to one cycle every 22 actions.','连续累积相位。频率从约每秒 2.83 个周期，逐渐升到每 22 个动作一个周期。')],
        ['clock, stance = adjust(cycle, h, v, pitch)',t('Use height, speed and pitch to shift the clock by up to 0.045 cycles. Stance is the share of the stride spent supporting the body.','根据高度、速度、俯仰校准节拍，最多前后调整 0.045 个周期。stance 表示支撑期比例。')],
        ['phase = leg_phases(clock, stance)',t('Right and left foot clocks differ by half a cycle. Each maps stance and swing to separate half circles.','左右脚时钟错开半个周期，支撑期和摆动期分别映射到半圈。')],
        ['support = support_weights(phase, run)',t('Estimate how much each leg should support the body from phase. These are timing weights, independent of measured contact force.','用相位估算双腿应承担的支撑比例。这里用的是时序权重，未读取实际接触力。')],
        ['hip = stride_target(phase, v, pitch, q)',t('Aim each hip using stride, trunk tilt and speed. The swing leg reaches farther when the body moves quickly.','根据步幅、躯干俯仰和速度给髋关节设定目标。速度越快，摆动腿向前伸得越远。')],
        ['knee = flexion_target(phase, v)',t('Bend the swing knee so the foot clears the ground. Values are target angles in radians.','弯曲摆动腿的膝关节以离开地面。这里显示左右膝的目标角，单位为弧度。')],
        ['tau_hip = balance(q, dq, hip, support)',t('Begin with joint servos. Distribute the remaining torso correction over the hips according to support. The trace shows the two pitch torques.','先计算各关节的伺服力矩，再根据支撑比例把躯干需要的修正力矩分到双髋。下方显示两个俯仰力矩。')],
        ['tau_knee = extend(knee, h, v, support)',t('The supporting knee also corrects height and vertical speed.','支撑腿的膝关节还根据当前高度和垂直速度调整伸展力矩。')],
        ['tau = add_spine_and_arms(q, dq, phase)',t('Stabilize the spine and swing the arms opposite the legs. The first three values drive the abdomen.','稳定脊柱，并使手臂与腿反向摆动。前三个力矩控制腹部。')],
        ['ctrl = clip(tau / gear, -.4, .4)',t('Divide all 17 torques by their motor gains. The four values below drive the right hip and knee.','17 个关节力矩分别除以电机传动系数并限幅。下方显示右髋和右膝的四个指令。')],
        ['mj_step(m, d, nstep=5)',t('Integrate five 3 ms steps. The test ends when torso height leaves (1, 2) metres or after 1,000 actions. Reward balances forward speed and survival against effort and impact.','每步积分 3 毫秒，共五步。躯干高度离开 1 到 2 米开区间或达到 1000 个动作时结束。前进速度和存活加分，控制消耗与冲击扣分。')]
      ]
    ],
    reach:[
      t('Which way should the elbow bend?','肘关节应该往哪边弯？'),
      t('The orange disc marks the target. The turquoise fingertip can approach it with the elbow bent in either direction. Every 20 ms the controller chooses a route, then drives and brakes both joints. The episode lasts 50 actions.','橙色圆点是目标，青色圆点是指尖。肘关节往两个方向弯都可能碰到目标。程序每 20 毫秒选一次路径，同时驱动和制动两个关节，一局共 50 步。'),
      [
        ['shoulder, elbow = arctan2(s, c)',t('s and c are the observed sines and cosines of both angles. Recover angles in radians.','s、c 分别是观测里的两个关节角的正弦和余弦，反推出以弧度计的关节角。')],
        ['x, y, ds, de = obs[4:8]',t('Target coordinates in metres, then shoulder and elbow speeds in radians per second.','目标横纵坐标以米计，随后两项是肩、肘关节角速度，单位为弧度每秒。')],
        ['c = (x*x + y*y - .0221) / .022',t('The two lengths are 0.10 and 0.11 m. The law of cosines gives the bend needed to span the radius to the target.','两段长度为 0.10 和 0.11 米。用余弦定理求出够到目标所需的弯曲角余弦。')],
        ['bend = min(3, acos(clip(c, -1, 1)))',t('Respect the 3 radian elbow limit. Clip the cosine before taking its inverse.','先把余弦限制在合法范围内，再把弯曲角限制到 3 弧度。')],
        ['offset = atan2(.11*sin(bend), .1+.11*cos(bend))',t('A bent second link shifts the first link away from the direct line to the goal.','第二段弯曲后，第一段会偏离从原点直指目标的方向。')],
        ['heading = atan2(y, x) - shoulder',t('How far the shoulder would turn to face the target.','肩关节直接指向目标时需要转动的角度。')],
        ['up, down = wrap(heading-offset, heading+offset)',t('Two candidate shoulder changes, wrapped into [−π, π).','两种弯肘方式对应的肩角变化，均折回到 [−π, π)。')],
        ['positive = abs(up) - abs(down) < 1.71*elbow',t('Prefer a short turn, accounting for the current elbow bend.','优先选择少转动的方案，同时考虑当前的肘角。')],
        ['turn, fold = (up, bend-elbow) if positive else (down, -bend-elbow)',t('The remaining shoulder and elbow angles on the chosen route.','选定路径上肩关节和肘关节还需要转动的角度。')],
        ['gain = (turn**2 + fold**2 + .0025)**(-.3075)',t('Use a gentler gain for long moves. The constant keeps the gain finite at the goal.','需要转动的角度大时降低增益。常数保证在目标点增益仍然有限。')],
        ['brake = sqrt(gain)',t('Scale damping so the arm slows before it overshoots.','调节阻尼，让机械臂在越过目标前减速。')],
        ['a = gain*(.388*turn+.085*fold) - brake*(.0586*ds+.0071*de)',t('Shoulder command. The first term drives the arm and the second brakes it.','肩关节指令。第一项驱动，第二项制动。')],
        ['b = gain*(.325*fold+.085*turn) - brake*(.0533*de+.0071*ds)',t('Elbow command. Both commands depend on the motion of both joints.','肘关节指令。两条指令都会考虑两个关节的运动。')],
        ['d.ctrl[:] = clip([a, b], -1, 1)',t('The two normalized motor controls sent to MuJoCo.','传给 MuJoCo 的两个归一化电机控制量。')],
        ['mj_step(m, d, nstep=2)',t('Two physics steps. Reward penalizes tip distance and squared motor commands. The final xy distance must be at most 2 cm to count as reached.','推进两个物理步。奖励扣除指尖距离和两条指令的平方和。最后指尖与目标在平面上相距不超过 2 厘米算够到。')]
      ]
    ],
    swim:[
      t('How do two hinges produce forward motion?','两个铰链怎样让身体向前游？'),
      t('The three links push against the fluid in MuJoCo. The two hinges follow a travelling wave. The program also steers toward +x using measured sideways motion and angles. It controls the swimmer for 1,000 steps of 40 ms each.','三段身体在 MuJoCo 的流体中划动。两个关节按一定相位差摆动，同时根据横向速度和关节角修正方向，向 x 正方向游动。每 40 毫秒决策一次，共 1,000 步。'),
      [
        ['yaw, neck, tail, _, vy, spin = obs[:6]',t('Heading, two hinge angles, ignored forward speed, sideways speed and yaw rate.','朝向、两个关节角、略过的前进速度、横向速度和转向角速度。')],
        ['start, end = max(0, 1-i/36), max(0, (i-964)/36)',t('i counts completed actions from zero. These ramps alter the first and last 36 actions.','i 从零开始，表示已完成的动作数。两个渐变系数调整开头和结尾各 36 步。')],
        ['p = 2*pi*i/36.157 + 5.665 - .273*start - .9391*end',t('One wave takes about 36 decisions. The start and end terms shift its timing.','一次波动约跨 36 步，开头与结尾的修正会移动相位。')],
        ['front = .5145*sin(p) + .722*vy + .08811*start - 9.832*end',t('Bend the front joint with the wave and measured lateral velocity.','根据波形与实际侧向速度弯曲前关节。')],
        ['steer = .8926*yaw - .5155*spin - .5166*neck - 2.492*tail',t('The rear hinge responds to the current heading, rotation and joint configuration.','结合朝向、转动速度和关节当前状态修正后关节。')],
        ['rear = 4.618*sin(p-2.663) + steer + vy + .9722*start - 1.802*end',t('A 2.663 radian lag shifts the wave toward the tail.','相位滞后 2.663 弧度，动作依次传向尾部。')],
        ['d.ctrl[:] = clip([front, rear], -1, 1)',t('Each joint has its own actuator with a command range of −1 to 1.','两个关节分别有自己的执行器，指令范围均为 −1 到 1。')],
        ['mj_step(m, d, nstep=4)',t('Advance 40 ms. Each reward is average forward velocity over this action minus 0.0001 times the sum of squared controls.','推进 40 毫秒。单步奖励是这一步的平均前进速度减去控制量平方和的万分之一。')]
      ]
    ],
    pole:[
      t('Balance with a continuous motor command','用连续电机控制量稳住摆杆'),
      t('Every 40 ms the cart uses four measured values to keep the pole upright. It can apply a range of forces. Push the cart to add an external disturbance.','小车每 40 毫秒读取四个状态量，用连续的驱动力稳住摆杆。推车可以施加一次额外扰动。'),
      [
        ['x, angle, v, spin = obs',t('Horizontal position, angle from vertical and the corresponding velocities.','小车水平位置、偏离竖直的角度，以及对应的速度和角速度。')],
        ['u = .72*x + 7*angle + .96*v + 1.11*spin',t('A weighted sum. The angle term catches a lean. The rate term responds to how fast the pole is tipping.','四项加权求和。角度项响应倾斜程度，角速度项响应倒下的速度。')],
        ['d.ctrl[0] = clip(u, -3, 3)',t('Limit the cart actuator to its available range.','将小车驱动指令限制在执行器能提供的范围内。')],
        ['mj_step(m, d, nstep=2)',t('Simulate two 20 ms steps. Staying within 0.2 radians of upright earns one point. The episode stops if the pole leaves that range or reaches 1,000 actions.','模拟两步，每步 20 毫秒。偏离竖直不超过 0.2 弧度得一分。超出范围或到 1,000 次动作时结束。')]
      ]
    ]
  };
  if(key==='double')return null;
  const [title,summary,info]=model[key];
  return {lines:info.map(r=>r[0]),guide:{title,summary,notes:info.map(r=>r[1])}};
}
