export function guide(t,listing){
  // The statement column is made from paused source lines in the verified
  // files. In particular, it contains the actual byte literals and branches.
  const row=name=>{
    const rows=listing[name].split('\n');
    return n=>rows[n-1].trim();
  };
  const play=row('policy499.py'),trial=row('experiment.py'),score=row('score.py');
  const phase=t(['Align','Lower','Pinch','Lift','Carry','Approach','Shift','Probe','Insert','Release','Clear'],
                ['对准','下降','夹持','抬起','搬运','靠近','换位','探孔','插入','松开','撤离']);
  const rows=[
    ['look',trial(33),t(
      'The simulated estimator gives the left bud, right bud and case once. Each row contains x, y and yaw. The errors are within ±4 mm on each axis and ±0.043 radians in yaw. The identities are given.',
      '开局只测量一次。三行依次为左耳、右耳和充电盒的横纵坐标及朝向。两轴误差各为 ±4 毫米，偏航误差为 ±0.043 弧度。左右耳身份已知。')],
    ['select',play(7),t(
      'Read the active bud for the first four stages. During transport and insertion the same expression selects the case. No new pose estimate is taken.',
      '前四个阶段读当前耳机的初始估计。搬运和插入时，同一表达式选择充电盒。此后不再测量位姿。')],
    ['aim',play(8),t(
      'Real and imaginary parts represent the two table axes. The program subtracts the shoulder origin, rotates the mirrored grasp offset by yaw, then adds the current search offset.',
      '复数的实部和虚部表示桌面两轴。程序先减去肩部原点，再按朝向旋转镜像夹取偏移，最后叠加当前探孔偏移。')],
    ['elbow',play(9),t(
      'Approximate the elbow angle from the distance to the target and links of 265 and 245 mm.',
      '用目标距离以及长 265 和 245 毫米的两段连杆估计肘角。')],
    ['shoulder',play(10),t(
      'The link lengths have ratio 53 to 49. Dividing by the bent arm vector gives the shoulder rotation.',
      '两段连杆长度之比为 53 比 49。复数目标除以弯曲臂向量后取相角，得到肩部旋转角。')],
    ['grip',play(11),t(
      'Each opposing finger receives a position target of 18 or 30 mm. Contact and actuator limits determine the actual opening.',
      '两指的位置目标各为 18 或 30 毫米。实际开度取决于接触和执行器限幅。')],
    ['interpolate',play(12),t(
      'Read column j from the two byte strings. Divide the upper byte by 580 for metres. The lower byte counts 10 ms commands. The interpolator includes both endpoints.',
      '从两串字符的第 j 列取数。上方字节除以 580 得到以米为单位的高度，下方字节为指令次数。每次 10 毫秒，插值包括两端。')],
    ['probe',play(13),t(
      'Only the probe overrides the height target. The encoder supplies the lift height. The controller asks for 0.3 mm below it, repeatedly for 45 commands.',
      '只有探孔阶段覆盖插值高度。编码器返回实测升降轴高度。连续 45 次指令都要求比当前高度低 0.3 毫米。')],
    ['command',play(14),t(
      'Return the active ear and six actuator targets. The evaluator reads the stage name for logging. No measured earbud pose reaches the controller.',
      '返回耳机编号和六个执行器目标。评测器只把阶段名称用于记录。耳机实时位姿不会传入策略。')],
    ['apply',trial(47),t(
      'Copy the six targets to shoulder, elbow, lift, wrist and the two fingers. The readout gives the lift target.',
      '依次设置肩、肘、升降轴、手腕和两指的目标。读数显示升降轴目标。')],
    ['move',trial(48),t(
      'Ten 1 ms MuJoCo steps apply forces, friction and contacts. Each earbud is a free body throughout.',
      'MuJoCo 每次推进十个 1 毫秒物理步，计算作用力、摩擦和接触。两只耳机始终是自由刚体。')],
    ['contacts',trial(56),t(
      'The scorer records three bits per ear. They indicate contact with finger A, finger B and the seat floor. These bits never enter the policy.',
      '评测器记录每只耳机的三个接触标记，依次对应 A 指、B 指和仓底。策略看不到这些标记。')],
    ['decision',play(16),t(
      'After probing, a lift height above 146 mm sends the arm back to approach. The search ends after the centre and at most 23 shifts.',
      '探孔后升降轴仍高于 146 毫米就返回靠近阶段。先尝试中心，最多再换 23 个位置。')],
    ['offset',play(18),t(
      'Choose a point on a spiral about the estimated slot. The radius grows with the square root of the retry count. Neighbouring directions differ by about 137.5°.',
      '围绕估计孔位选择螺旋上的一点。半径随换位次数的平方根增长，相邻方向相差约 137.5°。')],
    ['score',trial(93),t(
      'Each bud needs ten lift samples held by both pads above 75 mm. The final 50 samples check insertion position, angle, contact, speed and gripper withdrawal.',
      '每只耳机都要被双指夹持并抬高到 75 毫米以上，达到十次采样。最后 50 次采样检查落位、角度、接触、速度和夹爪撤离。')],
    ['result',score(43),t(
      'Both earbuds must pass. A warning or reaching 4,000 commands also fails the trial. Only the scorer has access to the final poses.',
      '两只耳机必须同时通过。仿真报警或指令达到 4,000 次同样判负。只有评测器能读取最终位姿。')]
  ];
  const summary=t(
    'The SCARA arm gets one noisy pose estimate, then only lift height. Two rows of eleven bytes encode a shared sequence for both ears. Open XY search to inspect the offsets already sampled. The fixture is about three times life size and the case is fixed open.',
    'SCARA 机械臂只获取一次带噪位姿，之后只读升降轴高度。两行各 11 个字节，编码左右耳共用的动作序列。点开探孔位置图查看已经尝试的落点。仿真夹具约为实物三倍，充电盒固定开启。');
  return {phase,lines:rows.map(x=>x[1]),indices:Object.fromEntries(rows.map(([k],i)=>[k,i])),
    guide:{title:t('How does the arm detect a blocked slot?','机械臂如何知道自己卡住了？'),summary,notes:rows.map(x=>x[2])}};
}
