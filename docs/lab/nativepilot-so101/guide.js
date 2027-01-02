export const sim='so101_mujoco_sim.cpp',policy='so101_policy.cpp';
export function stages(t){
  return [t('Hover','悬停'),t('Descend','下探'),t('Pinch','夹紧'),t('Lift','抬起'),t('Carry','搬运'),t('Lower','放下'),t('Release','松开')];
}
export function guide(t){
  const entries=[
    [sim,112,117,'Set the trial','设置初始条件','Seeded draws set both positions, cube mass and sliding friction. Fixed mode disables all randomization.','种子控制方块位置、目标位置、质量与滑动摩擦。固定工况关闭所有随机化。'],
    [sim,136,136,'Initialize the scene','初始化场景','Compute the initial pose and contacts with the open jaw above the table.','张开夹爪，计算初始位姿与接触。'],
    [sim,176,177,'Read six joints','读取六个关节','The sixth angle measures jaw opening. The other five drive the arm.','第六个角度表示夹爪开度，其余五个控制机械臂。'],
    [sim,186,186,'Gripper Jacobian','夹爪雅可比','MuJoCo computes how each joint moves the gripper. The policy needs the position rows for joints 0 to 4.','由 MuJoCo 计算各关节对夹爪运动的影响，策略使用前五个关节对应的位置雅可比。'],
    [sim,201,203,'Observe the cube','观测方块','The simulator supplies 3D coordinates with up to 1.5 mm of noise per axis. There is no camera image.','仿真器给出三维坐标，每个轴最多叠加 1.5 毫米噪声，输入中没有相机图像。'],
    [sim,211,212,'Check the placement','检查放置条件','After lifting to 75 mm, hold five consecutive checks with XY error below 22 mm, cube height below 28 mm, speed below 50 mm/s and gripper above 75 mm.','抬升到 75 毫米后需连续五次满足水平误差小于 22 毫米、方块高度小于 28 毫米、速度低于 50 毫米每秒且夹爪高于 75 毫米。'],
    [policy,118,120,'Find the radial direction','计算径向方向','The moving jaw opens away from the base. The policy calculates both directions but uses only the one toward the cube.','活动爪向远离基座的方向张开。计算两个径向方向后，只用指向方块的一组。'],
    [policy,138,140,'Horizontal error','水平误差','The policy uses the noisy cube estimate. The evaluator checks true coordinates.','策略依赖有噪声的方块位置，评测使用真实坐标。'],
    [policy,144,147,'Hover','悬停','Aim 19 mm behind the cube to leave space for the fixed jaw.','目标沿径向后撤 19 毫米，给固定爪留出空间。'],
    [policy,154,158,'Descend','下探','Approach 15 mm above the table with the jaw open.','张开夹爪，下降至距桌面 15 毫米。'],
    [policy,165,169,'Pinch','夹紧','After closing, a jaw angle below 0.015 rad before 3.5 s triggers another approach. The test needs no force sensor.','闭合后，在 3.5 秒前若夹爪角小于 0.015 弧度，就重新靠近方块。无需力传感器。'],
    [policy,182,186,'Lift','抬起','Hold the pinch and raise the gripper toward 108 mm. The divider is 35 mm tall.','保持夹紧，向 108 毫米高度抬升。隔板高 35 毫米。'],
    [policy,193,197,'Cross the divider','跨过隔板','Correct the gripper position by the measured XY error. An early drop can send the state back to hover.','按观测的水平误差调整夹爪位置。提前掉落时可以回到悬停。'],
    [policy,208,212,'Lower','放下','Track the cube center toward 18 mm while correcting horizontal drift.','修正水平偏移，同时让方块中心降到 18 毫米附近。'],
    [policy,219,223,'Release and retreat','松开并撤离','Wait 12 control periods before lifting the open gripper.','松开后等待 12 个控制周期，再抬高夹爪。'],
    [policy,28,29,'Limit travel','限制行程','Take at most the distance allowed by this stage.','每步位移受当前阶段允许的最大步长限制。'],
    [policy,56,57,'Damped solve','阻尼求解','Invert the three-dimensional damped matrix to turn the position error into a joint update.','对加阻尼的三维矩阵求逆，将位置误差转成关节增量。'],
    [policy,82,83,'Keep the wrist vertical','保持腕部朝下','Project the wrist preference away from the translation task.','通过投影减小腕部姿态调整对平移任务的影响。'],
    [policy,96,96,'Limit each joint','限制各关节','Cap each proposed joint change at 0.24 rad before applying the separate safety guard.','执行安全限制前，先将每个关节的建议变化量限制在 0.24 弧度内。'],
    [policy,226,227,'Set the jaw command','指定夹爪指令','Combine five arm angles and one jaw target.','合并五个关节目标角和夹爪目标角。'],
    ['autonomy_core.hpp',93,101,'Apply servo limits','应用舵机限制','Use the actuator ranges and the previous command. The limits are 3.2 rad/s for the arm and 6 rad/s for the jaw.','按执行器范围和上次指令限幅，机械臂每秒最多 3.2 弧度，夹爪最多 6 弧度。'],
    [sim,241,242,'Store the next stage','记住下一阶段','The state and counter persist into the next call.','保留状态和计数器供下一次调用。'],
    [sim,244,246,'Advance 20 ms','推进 20 毫秒','Hold all six commands for 20 one-millisecond MuJoCo steps. The next observation uses the same cached transforms as the native loop.','六个指令保持 20 个 1 毫秒物理步。下一次观测与原生程序一样使用缓存的位姿。'],
    [sim,215,222,'Pass','通过','All five checks held in succession. The evaluator stops before another policy call.','已连续五次达标，评测在下一次策略调用前结束。'],
    [sim,261,275,'Time limit','达到时限','Six simulated seconds elapsed without a successful placement.','仿真已到六秒，尚未完成放置。']
  ];
  return entries.map(([file,line,end,en,zh,n,c])=>[file,line,end,t(en,zh),t(n,c)]);
}
