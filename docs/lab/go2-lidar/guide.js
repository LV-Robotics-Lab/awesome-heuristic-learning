const fmt=(v,p=2)=>v.toFixed(p);
export const angle=x=>Math.round(x*180/Math.PI)+'°';
export const lines={
  76:[0,'Read yaw','读取偏航角','An IMU quaternion gives yaw in the world frame. The gait starts facing the positive X axis.','用惯性传感器的四元数计算世界坐标系中的偏航角，开局朝 X 轴正向。'],
  78:[0,'Cast rays','投射射线','Every 100 ms the simulated sensor casts a ground ray and 107 × 16 rays from a point 30 cm ahead. It adds noise, rejects ground returns and drops some hits. The blue points are the remaining body-frame returns.','每 100 毫秒，从机身前方 30 厘米处投射一条对地射线和 107 × 16 条扫描射线。加入噪声、滤除地面和随机丢点后，蓝点表示保留的机身坐标系回波。'],
  143:[1,'Front clearance','正前方净空','From the body origin, measure the closest return within 36 cm of the center line on either side. An empty corridor retains the 6 m sentinel.','以机身为原点，取左右各 36 厘米范围内最近的前向回波。无回波则保留 6 米默认值。'],
  146:[1,'Emergency test','紧急检测','A return closer than 48 cm within the narrower ±24 cm strip increments a streak. Two consecutive close scans command a stop.','在左右各 24 厘米的窄带内若有距离小于 48 厘米的回波，就累加一次。连续两次会停车。'],
  211:[1,'Score a direction','候选方向评分','Try headings from −85° to +85° in 5° increments, subject to a world-heading limit. Reward clearance, penalize turns and changing direction. Candidates with less than 1.10 m of room take an extra penalty. Step to inspect one heading at a time.','在世界航向限制内，从 −85° 到 +85° 每隔 5° 尝试一个方向。奖励前方和侧面净空，惩罚转弯及方向变化。前方不足 1.10 米额外扣分。单步可以逐个查看。'],
  221:[1,'Blocked scan','受阻判定','Count consecutive scans with no safe passage. The second latches a stop.','统计连续无法通行的扫描，第二次触发停车。'],
  236:[1,'Straighten','回正','A nearly straight opening with at least 2.35 m ahead lets the body return toward its starting heading.','当候选方向接近正前方且净空超过 2.35 米，朝初始方向回正。'],
  243:[1,'Lead the turn','提前转弯','A close obstacle can add up to 0.22 rad of extra lead to the winning steering angle. The orange arrow shows the resulting desired world heading.','近处障碍会让最佳转向角最多再加 0.22 弧度提前量。橙色箭头指向期望的世界航向。'],
  79:[0,'Planner returns','规划器返回','The planner consumes leveled returns and yaw, with no box geometry. It can also latch a stop.','规划器只读水平回波和偏航角，不读障碍物几何。必要时会锁定停车。'],
  127:[1,'Stop','锁定停车','Keep the first stop reason. The controller continues to reduce drive and hold posture.','保留首次停车原因，继续减小驱动并保持站姿。'],
  257:[1,'Smooth yaw','平滑航向','The target heading can change by at most 0.0065 rad each 2 ms tick.','每 2 毫秒控制周期，目标航向最多改变 0.0065 弧度。'],
  261:[1,'Accelerate','加速','Increase drive toward the requested fraction. A sharp turn lowers the requested fraction to 0.85.','提高驱动幅度。急转时将期望幅度降至 0.85。'],
  263:[1,'Brake or stand','制动或站立','Wait one second at the start. Ramp drive down when a stop is active.','初始站立一秒。触发停车后逐步降低驱动。'],
  81:[0,'Navigation returns','导航返回','A manual stop, deadline or scan gap above 250 ms can stop the robot even without an obstacle.','即使没有障碍物，手动停车、超时或超过 250 毫秒无扫描也会触发停车。'],
  318:[2,'Yaw error','航向误差','Compare yaw relative to the first IMU sample with the smoothed heading. Wrap the error to ±π.','相对首帧的偏航角减去平滑后的目标航向，将误差限制在 ±π 内。'],
  325:[2,'Predict lean','预测侧倾','Combine roll with 85 ms of angular velocity. The response decays slowly to help the next stance pair.','结合横滚角与未来 85 毫秒的角速度外推。恢复信号缓慢衰减，帮助下一组支撑腿。'],
  331:[2,'Diagonal trot','对角小跑','Front left and rear right share a phase. The other pair moves half a cycle later. The trace samples the front left leg.','左前腿与右后腿同相，另一对相差半个周期。这里采集左前腿。'],
  338:[2,'Knee angle','膝关节角度','Solve the leg geometry from the foot reach and height. Heading error changes stride length on opposite sides.','用足端前伸距离和高度解出膝角。航向误差会改变两侧步长。'],
  343:[2,'Leg target','单腿目标','The target contains abduction, hip and knee angles before the startup ramp.','这里是启动渐变前的外展、髋关节和膝关节目标角。'],
  84:[0,'Queue joint targets','排队发送目标','The gait outputs 12 targets after the startup ramp. Keep the last 16 sets for simulated delay.','启动渐变后产生 12 个目标，保留最近 16 组以模拟延迟。'],
  88:[0,'Joint torque','关节扭矩','Apply the delayed target through joint PD feedback and clamp to the motor range. The display samples the first motor.','根据延迟后的目标执行关节 PD 反馈并限制扭矩。这里采集首个电机。'],
  96:[0,'Physics','物理推进','MuJoCo advances 2 ms using the 12 torques. All ticks run. The visualization samples every tenth tick and the last one, including every scan.','MuJoCo 按照 12 个扭矩推进 2 毫秒。所有周期均实际计算，每十个周期取一帧，再加末帧，包含全部扫描。']
};
const names=['real/arena_long.cpp','real/avoid_long.hpp','policy.hpp'];
export function line(pos){return pos-[0,100,300][lines[pos][0]]}
export function program(t){
  const order=[76,78,143,146,211,221,236,243,79,127,257,261,263,81,318,325,331,338,343,84,88,96];
  return {size:'500 Hz',file:names[0],lines:order.map(pos=>{
    const [n,title,cn,en,zh]=lines[pos];
    return [pos,t(title,cn),t(en,zh),names[n]];
  })};
}
export function describe({pos,a,b,z,last},t){
  switch(pos){
    case 78:return a+' '+t('hits','回波');
    case 143:return fmt(a)+' m';
    case 146:return a?t('Close','过近'):t('Clear','正常');
    case 211:return a+'° · '+fmt(b)+' m · '+fmt(z);
    case 221:return a+' / 2';
    case 79:return angle(a)+' → '+angle(z);
    case 127:return status(a,t);
    case 261:case 263:return fmt(a);
    case 81:return angle(a)+' · '+fmt(b);
    case 325:return fmt(a,3)+' rad · '+fmt(b);
    case 331:return fmt(a,3)+' · '+(b?t('stance','支撑'):t('swing','摆动'));
    case 338:return fmt(z,3)+' rad';
    case 343:case 84:return [a,b,z].map(x=>fmt(x,2)).join(' ');
    case 88:return fmt(b)+' N·m';
    case 96:return last?(z?t('Pass','通过'):t('Fail','未通过')):fmt(b)+' m';
    default:return angle(a);
  }
}
export function status(n,t){
  return [t('Ready','就绪'),t('Walk','直行'),t('Left','左转'),t('Right','右转'),t('Blocked','受阻停车'),t('No scan','扫描中断'),t('Manual','手动停车'),t('Done','到时停车')][n];
}
