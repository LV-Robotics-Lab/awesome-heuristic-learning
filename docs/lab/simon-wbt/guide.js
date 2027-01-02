export const loop='examples/minimal_loop.py';
const controller='controller/controller.py';
export const guide=t=>[
  [loop,58,t('Read the pelvis pose','读取骨盆位姿'),t(
    'The example uses the exact position and orientation in MuJoCo. The anchor expresses the reference relative to that pose. Real odometry would add uncertainty.',
    '原示例使用 MuJoCo 中的精确位置与朝向。锚点将参考位姿转换到当前位姿的相对坐标系。真机里程计会引入不确定性。')],
  [loop,65,t('Collect sensor samples','汇总传感器采样'),t(
    'The first packet holds one reading. Later packets contain all four 5 ms readings from the last interval, including body rotation rates and joint encoders. The number here is the latest gyro Z rate.',
    '第一包只有一个读数。之后每包含上个周期的四次采样，每次间隔 5 毫秒，包括机身角速度和关节编码器。这里显示陀螺仪最近的 Z 轴角速度。')],
  [loop,67,t('Read the motion preview','读取参考动作窗口'),t(
    'The reference comes from a mathematical formula. The controller sees the current frame and up to one second ahead. The window shrinks near the end.',
    '参考动作由数学公式生成。控制器能看到当前帧以及未来最多一秒的动作，临近结尾时窗口缩短。')],
  [controller,315,t('Estimate the state','估计机器人状态'),t(
    'The C estimator f combines observations with previous commands. It advances an internal MuJoCo model to estimate the current state. The displayed lag is the low four bits of its result, in 5 ms ticks.',
    'C 函数 f 将观测与已发出的指令结合，推进内部 MuJoCo 模型来估计当前状态。返回值低四位是估计延迟的步数，每步 5 毫秒。')],
  [controller,377,t('Plan 29 motor targets','规划 29 个关节目标'),t(
    'The planner run uses that estimate to try future actions on a separate model. Calls shows measured invocations such as run → advance and linearize → mj_step. These predictions leave the simulated robot in place.',
    '规划器 run 从估计的状态出发，在独立模型中试算未来动作。调用列表统计 run → advance、linearize → mj_step 等实际调用次数。预测过程不会推进左侧的仿真机器人。')],
  [loop,69,t('Send the targets','写入目标角'),t(
    'The physical model holds this command for 20 ms. A motor target can differ from both the desired pose and the measured joint angle. The trace samples the left knee. Select any joint below the robots.',
    '物理模型保持本次指令 20 毫秒。电机目标、参考姿势与关节实测值可能不同。此处展示左膝，机器人下方可选择任一关节。')],
  [loop,71,t('Advance the robot','推进机器人'),t(
    'Four MuJoCo steps move the G1. Each step also samples the sensors. The optional test adds an 80 N world Y force to the torso from 3.00 to 3.10 s. The original run has no such push.',
    'MuJoCo 运行四个子步，每步同时采集传感器读数。附加实验在 3.00 到 3.10 秒沿世界 Y 轴向躯干施加 80 牛的力。原示例没有这项推力。')],
  [loop,73,t('Update contacts','更新接触'),t(
    'Forward dynamics refreshes the contact count and body transforms at the new time. Both robots now correspond to the next reference frame.',
    '前向动力学在新时间点更新接触数和刚体变换。此刻两台机器人都对应下一帧参考时刻。')],
  [loop,76,t('Measure this frame','计算本帧误差'),t(
    'Compare pelvis position in the ground plane, absolute height difference and average 3D palm distance in world coordinates. A palm is a fixed offset from each wrist. All three errors are in centimetres.',
    '依次计算骨盆在地面上的位置偏差、高度差绝对值、左右掌心三维距离的平均值。掌心由手腕位置加固定偏移确定。三项误差都以厘米显示。')],
  [loop,77,t('Average 500 frames','汇总 500 帧'),t(
    'The original example reports three means for this one synthetic motion. These distances measure tracking accuracy for the given conditions. They do not measure real-world robustness or a success rate.',
    '原示例汇总一段合成动作的三项平均距离。它们衡量给定条件下的跟踪精度，不能用来推断真机鲁棒性或成功率。')]
];
