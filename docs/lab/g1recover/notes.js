// Condensed statements are keyed by actual yield sites in the scalar port.
export function explain(mode,zh){
  const t=(en,cn)=>zh?cn:en;
  const supine=mode==='supine',recovery=supine||mode==='prone',push=mode==='push',omni=mode==='omni';
  const graceful=push||omni;
  const rows=[
    recovery&&['detect','need_roll = chest_z > 0',t(
      'Test the vertical component of the torso’s forward axis once. Positive means chest up. The solver reads MuJoCo’s torso orientation directly.',
      '只在开始时检测一次胸口朝向。躯干前轴向上的分量为正，就先翻身。这里直接读取 MuJoCo 的躯干姿态。')],
    supine&&['rollTarget','if t < 2.45: target = rollPose(t)',t(
      'First bend the left leg. At 0.45 s twist the waist, at 1.35 s open the arms, then at 1.95 s aim for the prone joint configuration.',
      '先屈左腿，0.45 秒扭腰，1.35 秒展开双臂，1.95 秒切到俯卧的关节目标。')],
    supine&&['roll','    tau = clip(Kp*(target-q) - Kd*dq)',t(
      'The proportional term pulls the joints toward the target. Damping opposes the measured angular rates. The clipped knee and waist torques are shown.',
      '比例项把关节拉向目标，阻尼项抵消实测角速度。这里显示限幅后的膝、腰力矩。')],
    supine&&['damp','elif t < 2.90: tau = clip(-4*dq)',t(
      'For the final 0.45 s of the roll, only damp joint motion. The controller updates every 2 ms throughout the roll.',
      '翻身最后 0.45 秒仅施加关节阻尼。整个翻身阶段每 2 毫秒计算一次指令。')],
    recovery&&['align','qr, vr = rotate(qpos, qvel, yaw0)',t(
      'Lock a reference once from the pelvis rotation. Express the base orientation and horizontal velocity in that frame. The timer tp starts when prone recovery begins.',
      '从骨盆姿态确定一次参考朝向，把基座姿态和水平速度转到这个坐标系。tp 从俯卧起身开始计时。')],
    recovery&&['pushUp','if tp < .5: tau = pushUp(qr, vr, tp)',t(
      'Two smooth ramps coordinate elbows, hips and knees. The original p2af_ctrl reads the first two target sets in the prone parameter file.',
      '两段平滑曲线协调肘、髋和膝。原函数 p2af_ctrl 读取俯卧参数文件中的前两组目标。')],
    recovery&&['kneel','elif tp < 2: tau = kneel(qr, vr, tp-.5)',t(
      'The 33 coefficients in hk_policy bring the left foot forward. Pelvis roll corrects hip targets while the right knee remains near the ground.',
      'hk_policy 的 33 个参数让左脚向前迈。骨盆侧倾会修正髋关节目标，右膝此时仍贴近地面。')],
    recovery&&['stand','tau_s = stand(qr, vr, tp-2)',t(
      'Between 2 and 3.6 s, l2s_policy shifts weight and stabilizes the torso. This function runs again after gait during the 100 ms handover.',
      '俯卧起身第 2 到 3.6 秒里，l2s_policy 转移重心、稳住躯干。随后 100 毫秒交接期内，步态程序之后还会再调用它。')],
    recovery&&['heading','qw, vw = rotate(qpos, qvel, yaw1)',t(
      'At tp = 3.6 s, remember the current pelvis heading as forward. The walking clock starts at zero. Rising from each side can leave the robot facing a different way.',
      'tp 到 3.6 秒时，记住当前骨盆朝向作为前方，步态从零计时。两种起身方式会留下不同的行进方向。')],
    push&&['impulse','if due and alive: v[:2] += delta_v',t(
      'At 2.5 and 5 s the evaluator changes the pelvis velocity in world x and y. The second direction rotates 135°. Each of 64 trials has its own start and direction. The arrow shows the last increment.',
      '评测器在 2.5 和 5 秒直接改变骨盆在世界坐标下的水平速度。第二次方向转过 135°。64 局各有不同初值和方向，箭头表示刚施加的速度增量。')],
    graceful&&['command',push?'cmd = (1.15, 0, 0)':'cmd = omniSchedule(t)',push?t(
      'The target remains 1.15 m/s forward for eight seconds, including after both perturbations. The program gets the new velocity through feedback.',
      '8 秒内始终命令向前 1.15 米/秒。两次扰动后目标不变，程序从反馈里读到新的速度。'):t(
      'Follow seven timed commands for 15.2 s. The release’s stop phase commands zeros. The actual velocity increments belong to the separate push test.',
      '在 15.2 秒内执行七段速度指令。原评测的停步段给出零指令，真正的速度扰动在另一项测试里。')],
    ['attitude','obs = observe(qpos, qvel)',t(
      'Extract roll, pitch and yaw from the pelvis quaternion. Rotate the two horizontal velocities into the current heading. The display reports vx, vy and pitch.',
      '从骨盆四元数求出侧倾、俯仰、偏航，再把水平速度转到当前朝向。显示值依次为前向速度、侧向速度和俯仰角。')],
    graceful&&['filter','X, Y, W = filterCommand(cmd, dt)',t(
      'Filter all three commands over 0.28 s and ramp up from rest. Integrate turn rate into a heading reference, limiting yaw error to 0.45 rad.',
      '用 0.28 秒时间常数平滑三项指令并逐渐起步。积分转速得到参考方向，偏航误差限制在 0.45 弧度内。')],
    graceful&&['cadence','clock = (clock + dt*freq) % 1',t(
      'Speed error can raise cadence by up to 0.45 Hz. The final frequency is bounded between 1.05 and 2.15 Hz.',
      '速度偏差可让步频最多增加 0.45 赫兹。最终频率限制在 1.05 至 2.15 赫兹之间。')],
    ['phase','wL, wR = supports(clock, stance)',graceful?t(
      'Half a cycle separates the legs. These numbers assign feedback to each leg. The eight dots on the left measure actual contacts separately.',
      '两腿相差半个周期。这两个权重决定反馈力矩如何分配给左右腿。画面中的八个点单独显示实际接触。'):t(
      'A 2.2674 Hz clock is corrected by measured speed. Two phases half a cycle apart assign support to the left and right legs. The eight dots measure actual contacts.',
      '2.2674 赫兹的时钟按实测速度修正。两个相差半周期的相位为左右腿分配支撑权重，画面中的八个点显示实际接触。')],
    graceful&&['height','h, dh = legHeight(q, dq, support)',t(
      'Compute leg height from joint angles, tilt and segment lengths. The graceful controller never reads the pelvis world position. The evaluator does.',
      '由关节角、躯干倾角和腿段长度估计高度。graceful 控制器不读取骨盆的世界坐标，评测器会读取。')],
    graceful&&['rough','rough, w = updateFeet(feet, h)',t(
      'Use slowly rotating feet to estimate slope. Roughness responds to height and tilt changes, rising faster than it decays. Even a level ground impulse can change it.',
      '用转动较慢的脚估计坡度。粗糙度随高度和倾角变化，升得快、降得慢。平地上的速度扰动也能改变估计值。')],
    ['targets','targets = legAngles(phase, obs)',t(
      'A swing leg bends the knee and adjusts the hip with velocity error. A supporting ankle compensates for the current leg angle. Both knee targets are in radians.',
      '摆动腿屈膝，并根据速度误差修正髋关节。支撑侧脚踝补偿腿部夹角。这里显示左右膝目标角，单位是弧度。')],
    ['legs','tau[:12] = legTorques(targets)',t(
      'Blend hip servo and torso reaction torques using the support weights. Height feedback acts at the knees. Two knee torques are shown before clipping.',
      '按支撑权重混合髋部伺服与躯干平衡力矩。膝关节还负责高度反馈。这里显示限幅前的左右膝力矩。')],
    ['arms','tau[12:] = upperBody(q, dq)',t(
      'Stabilize three waist joints and drive two seven-joint arms. Show the two shoulder pitch commands before clipping.',
      '稳定三个腰关节，控制每侧七个上肢关节。这里显示限幅前的左右肩俯仰力矩。')],
    recovery&&['mix','tau = (1-a)*tau_s + a*tau_w',t(
      'For 0.10 s compute both clipped torque vectors. Transfer control by increasing the walking weight from zero as a = walk_time / 0.10.',
      '交接的 0.10 秒内同时计算两组经过限幅的力矩。行走权重 a 从零开始，等于行走计时除以 0.10。')],
    ['apply',graceful?'ctrl[:] = tau if alive else 0':'data.ctrl[:] = tau',t(
      'Send 29 torque commands in newton metres. The program caps each knee at 139 N·m. A torque limit alone cannot establish whether the robot would succeed on hardware.',
      '写入 29 路力矩，单位为牛·米。程序将每个膝关节的力矩限制在 139 牛·米内。仅凭力矩限幅无法判断真机表现。')],
    ['step','mj_step(model, data)',t(
      'Advance contact and motion by 2 ms. Each visible pose comes from these simulated joints. The second number is the pelvis height in metres.',
      '推进 2 毫秒的接触与运动。当前画面由仿真关节位置决定，第二个数是骨盆高度，单位为米。')],
    ['hold',supine?'if stage != 0: mj_step(model, data)':'mj_step(model, data)   # hold',t(
      'Keep the last torques for a second 2 ms step. The usual command rate is 250 Hz. During a roll, the program recomputes at 500 Hz and skips this line.',
      '下一步 2 毫秒沿用同一组力矩。通常每秒更新 250 次指令，翻身时每秒更新 500 次，此时跳过本行。')],
    graceful&&['bounds','alive &= checkArena(z, r, p)',t(
      'Every 4 ms the pelvis must be higher than 0.42 m, with both absolute tilt angles below 0.78 rad. A failed trial stays failed. The release sends zero torque from the next call.',
      '每 4 毫秒检查骨盆高度是否超过 0.42 米，侧倾和俯仰的绝对值是否均小于 0.78 弧度。一旦失败即记录，下一次调用开始输出零力矩。')],
    !graceful&&['test','if due: passed = integrationTest()',supine?t(
      'At 11 s the author’s test requires walking stage 5, pelvis height above 0.65 m and horizontal distance from the origin above 4 m. The example then runs to 11.5 s.',
      '作者在第 11 秒要求进入行走阶段 5，骨盆高度超过 0.65 米、距原点的水平距离超过 4 米。示例继续运行到 11.5 秒。'):recovery?t(
      'At 6 s the author’s test requires walking stage 5, pelvis height above 0.60 m and horizontal distance above 2.5 m. The example continues to 9.5 s.',
      '作者在第 6 秒要求进入行走阶段 5，骨盆高度超过 0.60 米、距原点的水平距离超过 2.5 米。示例继续运行到 9.5 秒。'):t(
      'The author’s test checks x above 5 m and pelvis height above 0.55 m at 4 s. The standalone example continues to 10 s.',
      '作者在第 4 秒检查前向位置 x 是否超过 5 米、骨盆是否高于 0.55 米。独立行走示例继续运行到 10 秒。')],
    ['end','return report()',t(
      'The distance is radial displacement from the world origin. Speed is the final horizontal magnitude. The pass indicator belongs to the author’s simulation test.',
      '距离指当前位置到世界坐标原点的水平距离，速度是最后时刻的水平速率。是否通过取决于作者的仿真检查。')]
  ].filter(Boolean);
  return {keys:new Map(rows.map(([key],i)=>[key,i])),lines:rows.map(x=>x[1]),guide:{
    title:recovery?t('How does G1 get back on its feet?','G1 如何重新站起来？'):push?t('What happens after a sudden push?','速度突然变化后如何保持平衡？'):t('How does G1 coordinate a step?','G1 如何协调每一步？'),
    summary:recovery?t('The chest orientation chooses the opening move. Timers switch the recovery routines. Each one uses live joint feedback. The trace condenses a JavaScript port of the published NumPy program.','胸口朝向决定第一步，计时器切换起身动作，各段都依赖实时关节反馈。右侧逐行显示公开 NumPy 程序移植到 JavaScript 后的主要运算。'):graceful?t('The release’s graceful controller uses 62 saved coefficients and nine memory values. Try a different trial and compare its foot contacts and measured speed. This is a JavaScript port of the NumPy evaluation.','作者的 graceful 控制器使用 62 个保存的系数和 9 个状态量。切换试验，比较足底接触和实测速率。这里用 JavaScript 移植原版 NumPy 评测。'):t('The standalone policy reads the simulated pelvis and joints and computes 29 torques. The trace follows the JavaScript port. Original shows the published Python.','独立行走程序读取仿真里的骨盆与关节状态，计算 29 路力矩。执行轨迹跟随 JavaScript 移植程序，原文可查看作者的 Python。'),
    notes:rows.map(x=>x[2])
  }};
}
