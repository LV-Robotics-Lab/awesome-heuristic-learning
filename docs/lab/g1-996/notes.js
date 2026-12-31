export function describe(zh){
  const t=(a,b)=>zh?b:a;
  return {
    title:t('Can G1 take the same push one step later?','同一推力换个落脚时机，G1 还能站稳吗？'),
    summary:t(
      'Try 40 N and 60 N at 270° and 3.168 s. The controller sees body motion, with no advance warning of the push. Lines 3–22 execute the published Python function. The surrounding lines show this site’s sensor, force and physics adapters.',
      '选 270° 和 3.168 秒，对比 40 牛与 60 牛。控制器只能从身体运动中感受冲击，无法预知推力。第 3–22 行执行公开的 Python 函数，其余行是本站的传感器、施力和物理仿真接口。'),
    notes:[
      t('After half a second at rest, request 0.3 m/s forward. Side speed and turn rate stay at zero.','静置半秒后要求向前走 0.3 米/秒。侧向速度和转速指令均为零。'),
      t('Convert the pelvis quaternion to roll r, pitch p and yaw z in radians. Read body rates a, b and g in rad/s. The sensor has no noise in this run.','将骨盆四元数换算为横滚 r、俯仰 p 与偏航 z，单位为弧度。读取体轴角速度 a、b、g，单位为弧度每秒。这里未加入噪声。'),
      t('Each call receives time, three commands, three angles and three angular rates. The last rate g is unused.','每次调用接收时间、三个指令、三个姿态角和三个角速度。最后一个角速度 g 没参与计算。'),
      t('At t = 0 clear lateral motion, turning and the walking ramp. False means the condition was tested and no assignment ran.','在起点清空侧移、转向和步态幅度。False 表示检查了条件但未赋值。'),
      t('Re-anchor the clock and heading while the walking amplitude is zero, and initialize the forward coefficient.','步态幅度为零时，重置时钟、目标朝向和前进系数。'),
      t('Move the internal stride command gradually toward a speed-dependent target. Its increase and decrease have different limits.','按给定速度逐渐改变步幅系数，增减速度各有上限。'),
      t('Smooth lateral and yaw commands separately over 125 control updates.','每次将侧向和转向的指令误差分别缩小 1/125。'),
      t('Integrate turn rate at 500 Hz to obtain desired yaw.','按每秒 500 次的频率对转速积分，得到目标偏航角。'),
      t('Fade the gait in and out. The velocity-like name v here means a fraction between zero and one.','让步态逐渐开始或停止。这里的 v 是零到一的幅度系数。'),
      t('When commands are zero, use pitch and pitch rate for the standing ankle correction.','指令均为零时，用俯仰角和俯仰角速度修正站姿的脚踝目标。'),
      t('Replace raw commands with smoothed values. The sine term steers toward the stored heading.','换用平滑后的指令。正弦项根据目标与实际朝向的差值修正转速。'),
      t('Advance the gait oscillator at 9.4 radians per second and start a fresh joint list.','步态相位每秒前进 9.4 弧度，同时清空本轮关节目标。'),
      t('Visit the left leg (+1), then the right leg (−1). Both visits appear in Calls.','先算左腿（+1），再算右腿（−1）。调用记录保留两次执行。'),
      t('The two legs use opposite phases. Only the positive half of the sine lifts a knee.','两腿交替运动，正弦的正半周抬膝。'),
      t('Bend the knee further for the swing portion of the step.','在腿向前摆动的阶段增加屈膝角。'),
      t('Choose hip pitch from knee bend, stride and measured body pitch and pitch rate.','结合屈膝、步幅、躯干俯仰角与俯仰角速度计算髋关节俯仰。'),
      t('Hip roll counters sideways tilt. Its response to the same push depends on the current leg phase.','髋关节横滚抵消侧倾。相同的推力在不同步态相位会触发不同响应。'),
      t('Hip yaw combines turn and side commands with a small forward-walking twist.','髋关节偏航结合转向、侧移和前进时的扭转量。'),
      t('Choose ankle pitch from hip and knee angles, trunk tilt and gait phase.','根据髋、膝、躯干俯仰和步态相位确定脚踝的俯仰角。'),
      t('Append six targets per leg. The ankle roll also compensates for measured roll and angular rate.','每条腿追加 6 个目标角。脚踝横滚还会补偿躯干的横滚角和角速度。'),
      t('Use the last leg phase to coordinate opposite shoulder swings.','利用右腿的相位，让两个肩关节反向摆动。'),
      t('Return 12 leg, 3 waist and 14 arm targets. No joint trajectory is stored.','返回腿部 12 个、腰部 3 个、手臂 14 个目标角。这里没有缓存轨迹。'),
      t('The scene’s PD actuators track the 29 position targets. This scene uses Lixin Xu’s gains.','仿真里的 PD 执行器跟踪这 29 个关节目标，增益取自 Lixin Xu 的场景。'),
      t('Apply a world-frame force to the pelvis center of mass for 50 ticks. At 0° it points forward, at 90° to the left.','沿世界坐标系在骨盆质心连续施力 50 步。0° 朝初始前方，90° 朝左。'),
      t('Integrate two milliseconds. A hip below 0.45 m ends the trial. Otherwise check velocity over seconds 5–7.','把仿真推进两毫秒。骨盆低于 0.45 米就终止，否则在第 5–7 秒检查平均速度。')
    ]
  };
}
