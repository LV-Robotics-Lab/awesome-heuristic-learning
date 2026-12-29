// Expanded single-instance pseudocode. Unmodified NumPy methods are in *.py.txt.
export function explain(key,t){
  const model={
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
