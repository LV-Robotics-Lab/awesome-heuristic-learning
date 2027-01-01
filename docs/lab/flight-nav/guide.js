export function reasoning(t,c){
  const depth=c.explore?c.cfg.policy>=2:Boolean(c.cfg.policy%2);
  if(c.tracking)return t(
    'The gold drone flies first. The pursuer reads a local LiDAR map and a noisy estimate from the camera. The crosshair shows the judge’s projection. A packet takes 40 ms to arrive. A fresh sighting and a fresh update can occur on different lines.',
    '金色的目标机先飞。追踪机读取局部雷达地图和带噪声的相机估计。准星是评测器投影，检测包要过 40 毫秒才送达。看见目标与收到更新可能发生在不同的控制周期。');
  if(c.explore)return t(
    'Map 95% of reachable free space. The pilot sees changes along measured rays every 100 ms. The judge counts 10 cm cells. Green floor points combine cells into 40 cm patches for display. The policy never receives the full map.',
    '目标是探明可达自由空间的 95%。飞控每 100 毫秒收到一次射线经过的栅格变化。评测器按 10 厘米栅格计分，地面绿点按 40 厘米合并显示。飞控无法直接读取全图。');
  const input=depth?t(
    'A 160 × 90 camera reports distance along its optical axis. Bright pixels are near. Enlarge the inset to see which pixels the program samples in orange.',
    '160 × 90 的深度相机给出沿光轴的距离，浅色较近。放大左上小图可以看橙色标出的采样像素。'):t(
    'A world-aligned LiDAR measures up to 7 m around the drone. The inset looks down with +X up. Bright returns lie near the current altitude.',
    '全向激光雷达的量程是 7 米。小图从上方俯视，+X 朝上，亮点为高度接近机体的回波。');
  return input+' '+(c.cfg.policy<2?t(
    'The orange columns move. Circle fits and old scans help infer their velocity. Each curve previews one candidate. Gold marks the best score so far.',
    '橙色柱在移动。飞控通过拟合圆柱和回看历史观测估计柱速。每条曲线对应一个候选动作，金色表示当前最高分。'):t(
    'The pilot builds a map from its observations and checks a path to the green ring.',
    '飞控根据观测建图，再检查通往绿色终点的航线。'));
}
export function explanation(t,c,e){
  const common=t(
    'Select a line in Calls to see the state at that exact visit. The four motors continue following the last command between control updates.',
    '从“调用”中点选某一次执行，左侧会同步回到当时的状态。两次更新之间，电机继续响应上一条指令。');
  const k=e?.key;
  if(!k)return common;
  if(k==='score')return t(
    'The loop predicts motion without moving the drone. The first number is the candidate index, followed by the score. A star means this candidate just took the lead. The current best endpoint is marked in orange.',
    '循环中的预演不会移动仿真机体。第一个数是候选编号，后面是得分。星号表示它刚刚成为最佳选项。橙色标记表示当前最佳路径的终点。');
  if(k==='setpoint'||k==='force')return t(
    'The policy supplies a position, velocity, acceleration and yaw reference. SO(3) control compares this with the actual flight state to obtain a force vector and a desired orientation.',
    '策略给出期望位置、速度、加速度和航向。SO(3) 控制器将它们与机体实测状态比较，求合力向量和目标姿态。');
  if(k==='mix'||k==='plant')return t(
    'White bars mark the four requested rotor speeds before the actuator limits. Mint bars show the motor states. The plant limits commands to 1,200–35,000 rpm and models a 1/30 s motor time constant. A step advances the rigid body 2 ms.',
    '白线标出限幅前的四个请求转速，绿色条为当前电机转速。仿真器将指令限制在 1,200 到 35,000 转每分，电机时间常数为 1/30 秒。每个物理步推进机体 2 毫秒。');
  if(k==='sweep'||k==='sphere'||k==='goal')return t(
    'The judge tests a 25 cm radius along the full 2 ms segment. The moving-column test includes changes of direction between its endpoints. Finishing requires coming within 50 cm of the goal without a collision.',
    '评测器沿完整的 2 毫秒运动段检查半径 25 厘米的机体。移动柱在该时段内折返也会参与检查。无碰撞且距终点不超过 50 厘米才算到达。');
  if(k==='predict'||k==='measurement'||k==='filter'||k==='sight'||k==='detect'||k==='visible')return t(
    'The judge counts frames in view with an unobstructed sight line. The detector can still lose a packet with probability 2% or miss a target beyond 20 m in camera depth. The pilot extrapolates when the estimate has no new measurement.',
    '目标在画幅内且视线无阻才计入可见帧。相机深度超过 20 米或者遇到 2% 的随机丢包，检测仍可能失败。估计器没有新测量时，飞控会沿运动趋势外推。');
  if(k==='aim'||k==='route'||k==='lead'||k==='filtered')return c.explore?
    t('The program selects a point to visit. The small teal marker follows this planning target. Only the physics step can change the vehicle’s position.',
      '程序选出接下来要访问的点，青色标记跟踪这一规划目标。只有物理步才会改变机体位置。'):
    t('The teal polyline comes from the route buffer. The pilot can aim farther down the route as new measurements clear a shorter approach.',
      '青色折线来自程序中的路径缓存。新观测确认近路畅通后，飞控可以瞄准路径上更远的位置。');
  if(k==='threshold'||k==='newVoxels'||k==='rays')return t(
    'The controller accumulates free and occupied cells. The judge knows which cells are reachable and counts only newly observed free cells in that set.',
    '程序累积已知的空闲和占用栅格。评测器掌握可达区域，只统计其中首次被探明的自由栅格。');
  return common;
}
