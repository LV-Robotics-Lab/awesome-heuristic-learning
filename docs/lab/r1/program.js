// One entry per suspension in engine.js and the generated C++ tick.
export function explain(t){
  const rows=[
    ['if due(50): send_reference(slot)',t(
      'Every 20 ms the dance supplies another target. The first message contains 46 poses, from now to 0.90 s ahead. A 16-byte header ends the stream.',
      '每 20 毫秒送入一个目标。第一包包含从当前到未来 0.90 秒的 46 帧，结尾单发 16 字节包头。')],
    ['s = sense(joints, torque, imu)',t(
      'Read 24 joint angles, their speeds, the last motor torques and inertial measurements. The displayed number is the measured bend of the left knee in radians.',
      '读取 24 个关节的角度、速度、上次电机力矩和惯性传感器读数。此处显示实测左膝弯曲角，单位为弧度。')],
    ['stop_if_fault(s)',t(
      'Check joint travel, speed, torque and the angle from upright on every 2 ms step. A simulated fault stops the run. This readout shows body tilt.',
      '每 2 毫秒检查关节范围、速度、力矩和机身倾斜。仿真出现异常会停止。此处显示躯干相对竖直的倾角。')],
    ['if first: reference.start()',t(
      'At the first controller call, validate the 46 poses. A pose holds three root coordinates, a quaternion and 24 angles. Later calls use the rolling window.',
      '控制器第一次运行时校验 46 帧。每帧含 3 个根坐标、4 个四元数分量和 24 个角度，此后使用滑动窗口。')],
    ['if due(250): x = estimator.drain(s)',t(
      'Once every 4 ms the C++ estimator consumes all queued 500 Hz sensor packets. It estimates pelvis motion without reading a global position sensor. Here z is estimated pelvis height in metres.',
      '每 4 毫秒，C++ 状态估计器处理积累的 500 Hz 传感器包。它不读取全局位置传感器，自行估计骨盆运动。z 是估算的骨盆高度，单位为米。')],
    ['    ref = reference.advance(slot)',t(
      'Align the motion window to this 20 ms slot. Compare the reference pelvis height with the estimate on the previous line.',
      '把动作窗口对齐到当前的 20 毫秒时间槽。这里的参考骨盆高度可以与上一行的估计值对照。')],
    ['    check_tilt(x, ref)',t(
      'The runtime checks body tilt relative to the requested orientation. The two values are the scalar components of the measured and target quaternions. Neither one alone is the angle.',
      '程序检查相对目标姿态的倾斜程度。两个值分别为测量与目标四元数的实部，单个分量不能直接当成角度。')],
    ['    if ended: check_landing(x)',t(
      'After the reference ends, monitor base velocity for 75 control ticks of quiet. The original stopping rule also has a 2 s timeout. “Finished” describes the simulator exit.',
      '目标序列结束后，程序检查底座能否连续 75 个控制周期保持低速，同时设有 2 秒等待上限。“结束”指仿真程序正常退出。')],
    ['    plan = worker.take(t)',t(
      'A newly solved path can only be used when its sampled planning delay expires. ∅ means there is no new path to install. The time here is its age on receipt.',
      '新轨迹必须等采样的规划延迟到期才能使用。∅ 表示当前没有可接收的新轨迹。读数为接收时这条轨迹已经过去的时间。')],
    ['    cmd = feedback.tick(x, plan)',t(
      'Filter the latest measurement against the previous path before switching paths. The tracker predicts forward and returns left and right knee targets. It holds the initial stance until the first plan arrives.',
      '先根据原轨迹滤波，再切换到新轨迹并向前预测。这里显示左右膝的目标角。第一条规划到达前保持初始站姿。')],
    ['    limit(cmd, s)',t(
      'The controller checks the motor command. Its two displayed torques feed forward to the knees. The motors will also add feedback from position and speed errors.',
      '控制器检查电机指令。这里是左右膝的前馈力矩，稍后电机还会根据位置和速度误差加上反馈力矩。')],
    ['    io.write(cmd)',t(
      'Write five 24-element arrays. Each motor receives position, speed, feedforward torque and two feedback gains. The readout follows the two knee positions.',
      '发送五组各 24 个量。每个电机收到目标角、目标速度、前馈力矩和两个反馈增益。这里继续显示双膝的目标角。')],
    ['    if due(25): worker.submit(x, ref)',t(
      'Every 40 ms the planner can take a fresh snapshot, adapt the reference to contact and solve for a path with two optimization iterations. Open Calls to see when it actually corrected the reference.',
      '每 40 毫秒可提交一次规划。规划器读取新状态，依据接触修正参考动作，做两轮优化。打开调用列表可查看哪次真正运行了参考修正。')],
    ['        worker.await_plan(t)',t(
      'Schedule this path using the delay sampled from the authors’ measured timing table. The worker runs locally. Its wall-clock time does not replace the sampled delay.',
      '按照作者实测耗时表中采样的延迟安排轨迹生效时间。计算在本地执行，浏览器耗时不参与这个计时。')],
    ['    held = read_command()',t(
      'The simulator reads the command as 32-bit floats and clips the motor positions to the model limits. It uses this command for two physics steps.',
      '仿真器按单精度浮点数接收指令，按模型限幅关节位置。连续两次物理积分使用同一条控制指令。')],
    ['if due(50): score(q, ref)',t(
      'Before integration, measure the absolute difference between each joint and its target. Average all 24 in degrees. Mean error averages this over all 50 Hz samples so far.',
      '积分之前，求 24 个关节相对目标的绝对角度误差均值，单位为度。“平均误差”对截至此刻全部 50 Hz 样本再取平均。')],
    ['tau = limited_pd(held, s)',t(
      'Combine the feedforward torque with position and velocity feedback inside the motor limits. The largest absolute torque on this step is shown in newton-metres.',
      '在电机力矩范围内，把前馈力矩与位置、速度反馈相加。此处显示这一步最大的力矩绝对值，单位为牛米。')],
    ['mj_step(model, tau)',t(
      'MuJoCo integrates the 24 motor torques, gravity and contacts for 2 ms. The solid robot moves with this result. The blue reference has no collisions and cannot hold it up.',
      'MuJoCo 将 24 个电机力矩、重力和接触力积分 2 毫秒，驱动实体机器人。蓝色参考模型不参与碰撞，也不能给机器人提供支撑。')]
  ];
  return {lines:rows.map(row=>row[0]),guide:{
    title:t('How does the robot follow a dance?','机器人怎样跟上舞步？'),
    summary:t('Blue shows the requested pose. The silver R1 balances under gravity. The planner looks 0.9 s ahead and feedback adjusts the motors between plans. Live trace condenses the running C++ and browser simulator into individual calls. Original opens the authors’ files.',
      '蓝色是参考姿态，银色 R1 靠自己在重力下保持平衡。规划器前看 0.9 秒，两次规划之间靠反馈修正电机指令。逐行执行按真实调用展示 C++ 与浏览器仿真程序的简写，原始代码里可切换作者源文件。'),
    notes:rows.map(row=>row[1])
  }};
}
