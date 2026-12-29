import {trials} from './parameters.js';

export function boxOptions(key,t){
  return key==='lunar'?[
    ['tuned',t('Tuned','调参版')],['initial',t('Initial','初版')],['contact',t('Contact','触地规则')]
  ]:[
    ['improved',t('Gait 3','步态 3')],['gait2',t('Gait 2','步态 2')],['gait1',t('Gait 1','步态 1')],
    ['initial',t('Rhythm 1','节律 1')],['tuned',t('Rhythm 2','节律 2')]
  ];
}

export function boxProgram(key,id,t){
  const {config:c}=trials[key][id];
  const lines=[],notes=[];
  const add=(code,en,zh)=>{lines.push(code);notes.push(t(en,zh))};
  let title,summary;
  if(key==='lunar'){
    const touch=c.structural_contact_landing_mode;
    title=t('When should the lander fire its main engine?','着陆器什么时候点主发动机？');
    summary=t('At 50 Hz the controller balances a horizontal correction against the need to slow the descent. Watch how it tips toward the pad, brakes, then shuts down as the legs touch. The tuned rule averaged 274.88 points across 50 starts. The initial and contact rules averaged 199.13 and 148.79.',
      '控制器每秒做 50 次决定，比较横向纠偏和减缓下落哪个更紧迫。观察飞船如何向平台倾斜、减速，再在支腿着地时关机。50 次测试中，调参版均分 274.88，初版 199.13，触地规则版 148.79。');
    add('x, y, vx, vy, a, w, L, R = obs',
      'Eight numbers come from the simulated vehicle. x and y are offsets from the landing target, vx and vy are speeds, a is tilt in radians and w measures spin. L and R are the two contact flags. Positions and speeds are scaled by the environment.',
      '仿真每步给出 8 个数。x、y 表示偏离目标的距离，vx、vy 表示速度，a 是姿态角（弧度），w 是角速度读数。L、R 是两支腿的接触标志。环境会对位置和速度做缩放。');
    add(`tilt = clip(${c.angle_x_gain}*x + ${c.angle_vx_gain}*vx, -${c.angle_target_limit}, ${c.angle_target_limit})`,
      'Aim the thrust toward the center. Horizontal speed contributes even directly over the pad, so the vehicle can slow its sideways drift.',
      '让推力朝向平台中心。即使已经在正上方，水平速度仍会影响目标倾角，帮助消除横向漂移。');
    add(`turn = ${c.angle_control_gain}*(tilt - a) - ${c.angular_velocity_gain}*w`,
      'Turn toward the target angle, easing off if the lander is already rotating that way.',
      '按目标角和当前角的差打方向。已经在朝该方向转动时就减小修正量。');
    add(`lift = ${c.hover_y_gain}*(${c.hover_x_gain}*abs(x) - y) - ${c.vertical_velocity_gain}*vy`,
      'Stay higher while off center. A large downward velocity raises the request for upward thrust.',
      '偏离平台越远，希望保留的高度就越大。下落越快，向上制动的需求也越大。');
    add(`if L or R: turn, lift = -${c.angular_velocity_gain}*w, -${c.contact_descent_gain}*vy`,
      'Once a leg touches ground, use rotation and descent rates to settle the remaining motion.',
      '任一支腿触地后，用旋转速度和下落速度来抑制剩余运动。');
    if(touch){
      add('u = 0 if L and R else brace(L, R, a)',
        'With both legs down the controller coasts. With one leg down and |a| above 0.05, brace returns 3 for negative tilt and 1 for positive tilt. Otherwise it leaves the choice open.',
        '两腿着地就关机。单腿着地且倾角绝对值大于 0.05 时，负倾角返回 3，正倾角返回 1。其余情况留给后续判断。');
      add(`if u is None and near(y, vx, a): turn, lift = .55*turn, lift+.04`,
        `Unless the previous line already chose a jet, test y < ${c.low_altitude_y}, |vx| < 0.08 and |a| < 0.10. Meeting all three conditions softens the turn and adds a little braking.`,
        `上一步还没选定动作时，检查 y < ${c.low_altitude_y}、|vx| < 0.08 且 |a| < 0.10。全部满足时减弱转向，增加一点制动力。`);
    }
    add((touch?'if u is None: ':'')+`u = choose_jet(turn, lift, deadband=${c.engine_deadband})`,
      'Choose main thrust (2) if lift exceeds both |turn| and the deadband. Otherwise a turn below the negative threshold fires jet 3, a turn above the positive threshold fires jet 1. Coast (0) inside the band.',
      '当 lift 同时大于 |turn| 和阈值时点主发动机（2）。否则，turn 低于负阈值时开 3 号喷口，高于正阈值时开 1 号喷口。落在阈值内则关机（0）。');
    add('obs, r, end, cap, _ = env.step(u)',
      'Box2D applies a new, slightly dispersed impulse and advances 20 ms. The score accounts for distance, speed, tilt, contacts and fuel. A stable stop earns 100 on the last step. Hull contact or flying out costs 100.',
      'Box2D 施加带小幅随机偏差的推力冲量，推进 20 毫秒。计分考虑距离、速度、倾角、支腿触地和燃料。最后一步稳定停下得 100 分，机身撞地或飞出范围扣 100 分。');
  }else{
    if(!c.structural_state_machine_walker){
      title=t('What happens if the legs follow a clock?','只按节拍迈腿会怎样？');
      summary=t('A sine wave swings the hips. Only the torso angle and spin correct the rhythm. Neither foot can tell this rule when it has landed. On the 50 starts both rhythm controllers fell every time. Try Gait 3 on the same terrain.',
        '正弦波带动双髋，躯干倾角和转速用来纠偏。这个规则读不到脚何时着地。两个节律版在 50 次测试中都每次摔倒。可以在同一片地形上切到步态 3 观察差别。');
      add('a, w = obs[:2]','a is torso tilt and w is scaled angular velocity. This controller ignores the 22 other observations.',
        'a 是躯干倾角，w 是缩放后的角速度。这个版本忽略另外 22 个观测量。');
      add(`s = sin(2*pi*(step % ${c.gait_period}) / ${c.gait_period})`,
        'This clock is synchronized to the simulation step. Changing its period changes the time between leg swings.',
        '用仿真步数计时，周期决定两腿交替的速度。');
      add(`h = -${c.hull_angle_gain}*a - ${c.hull_velocity_gain}*w`,'Both hips receive the same correction to counter a tipping torso.',
        '两侧髋关节接收相同的修正，抵消躯干倾倒的趋势。');
      add(`H = [-${c.hip_amplitude}*s + h, ${c.hip_amplitude}*s + h]`,'Left and right hip drives are half a period apart.',
        '两侧髋关节相差半个周期。');
      add(`K = swap_if(s <= 0, [${c.knee_drive}, ${c.stance_knee}])`,
        'The sign of the wave decides which knee bends. A foot can still be in the air at the switch.',
        '由正弦波的正负决定哪条腿屈膝。切换时脚可能还悬在空中。');
      add('u = clip(interleave(H, K), -1, 1)','Interleave hip and knee for leg 0, then hip and knee for leg 1. Round all four commands to float32.',
        '按 0 号腿髋、膝，1 号腿髋、膝的顺序排列，并将 4 个指令转成单精度浮点数。');
    }else{
      title=t('What tells the walker to switch legs?','机器人怎么知道该换腿了？');
      summary=t('Watch the foot lights. A landing can trigger push-off on the very same step. The three gaits averaged 277.25, 284.37 and 294.43 over 50 terrains. Gait 3 stayed upright for all 1,600 steps on all 50. Distance and motor effort both count toward the return.',
        '观察脚底的接触灯。脚一落地，同一步就可能进入蹬地阶段。三版步态在 50 个地形上的均分依次为 277.25、284.37 和 294.43。步态 3 在全部 50 局都保持到 1,600 步上限。前进距离和电机用力都会影响得分。');
      add('m, s = moving_leg, 1 - moving_leg',
        'm identifies the leg reaching ahead, s the leg carrying the weight. The controller remembers the phase, leg and support knee target between decisions. It starts in phase 1 with leg 0 moving.',
        'm 是迈向前方的腿，s 是支撑腿。控制器在各步之间记住阶段、腿号和支撑膝目标，初始为阶段 1、0 号腿迈步。');
      add('a, w, v, vy, legs = read_joints(obs)',
        'The first four inputs describe tilt, spin, forward speed and vertical speed. Each leg supplies hip angle and speed, knee angle and speed, and foot contact. The ten rangefinder readings are unused.',
        '前四个量是倾角、转速、前进速度和竖直速度。每条腿提供髋角、髋角速度、膝角、膝角速度和触地信号。后十个测距读数没有参与决策。');
      add(`if phase == 1: swing(m, ${c.walker_moving_hip_target}, ${c.walker_moving_knee_target})`,
        `Set hip and knee targets for the moving leg. Increase the supporting knee target by ${c.walker_support_increment}, twice if v exceeds ${c.walker_speed}. Cap it at ${c.walker_support_knee_angle}.`,
        `给迈步腿设置髋膝目标。支撑腿膝目标每次增加 ${c.walker_support_increment}，v 超过 ${c.walker_speed} 时增加两次，上限为 ${c.walker_support_knee_angle}。`);
      add(`if phase == 1 and hip[s] < ${c.walker_support_behind_threshold}: phase = 2`,
        'As the supporting hip moves behind the body, start placing the other foot down immediately.',
        '支撑髋转到身体后方时，立即进入落脚阶段。');
      add(`if phase == 2: lower(m, ${c.walker_put_down_hip_target}, ${c.walker_support_knee_angle})`,
        'Lower the moving leg while keeping the support knee at its current target.',
        '放下迈步腿，保持支撑腿的膝目标。');
      add('if phase == 2 and foot[m]: phase = 3',
        `Contact changes the phase. The new knee target is the smaller of the measured knee angle and ${c.walker_support_knee_angle}.`,
        `触地即切换阶段，新支撑膝目标取当前膝读数和 ${c.walker_support_knee_angle} 中的较小值。`);
      add(`if phase == 3: push_off(s, ${c.walker_push_off_knee_target})`,
        'Extend the trailing knee while the newly planted leg absorbs the weight.',
        '前脚承重，后腿伸膝蹬地。');
      add(`if phase == 3 and (knee[s] > ${c.walker_push_off_knee_switch} or v > ${c.walker_overspeed_switch}*${c.walker_speed}): swap()`,
        'Once the back leg extends far enough or the torso gets ahead of the feet, exchange leg roles and return to phase 1 on the next step.',
        '后腿伸展到位或身体前进过快时交换角色，下一步回到阶段 1。');
      add(`H = pd(hip, target_H, ${c.walker_hip_gain}, ${c.walker_hip_damping})`,
        'For each assigned hip, multiply angle error by the first gain and subtract measured speed times the second. An unassigned joint starts at zero.',
        '有目标的髋关节先用第一个增益乘角度误差，再减去第二个增益乘转速。没有目标的关节初值为零。');
      add(`K = pd(knee, target_K, ${c.walker_knee_gain}, ${c.walker_knee_damping})`,
        'Use the same feedback law on the knees with a different gain. The environment adds 1 to each knee angle.',
        '膝关节使用相同的反馈公式，增益不同。环境给每个膝角读数加了 1。');
      add(`H, K = H + ${c.walker_hull_angle_gain}*a + ${c.walker_hull_angular_velocity_gain}*w, K - ${c.walker_vertical_damping}*vy`,
        'Correct both hips for tilt and spin and both knees for vertical speed.',
        '双髋补偿躯干倾角与转速，双膝补偿竖直速度。');
      add(`u = clip(${c.walker_action_scale}*interleave(H, K), -1, 1)`,
        'Pair each hip with its knee, scale all four commands and round to float32. Each sign sets motor direction and magnitude sets the torque limit.',
        '每条腿先髋后膝，缩放四个指令，再转成单精度浮点数。符号决定电机方向，绝对值决定力矩上限。');
    }
    add('obs, r, end, cap, _ = env.step(u)',
      'Box2D moves all five rigid bodies for 20 ms. Travel earns points, tilt and motor effort cost points. A fall costs 100. The run stops at a fall, the far end or 1,600 steps.',
      'Box2D 将五个刚体向前仿真 20 毫秒。前进得分，倾斜和电机用力扣分。摔倒扣 100 分。摔倒、到达终点或用完 1,600 步即停止。');
  }
  return {lines,guide:{title,summary,notes}};
}
