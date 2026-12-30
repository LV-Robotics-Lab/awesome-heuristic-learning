// Order the operations by execution. Conditional rows light up only if their
// expression actually runs. The color test and the timed actions are distinct.
export const tasks=[
  ['slot','Letter','字母块'],['turn','Turn 90°','转魔方'],['marker','Marker','插笔'],
  ['impact','Impact','撞击恢复'],['earbud','Earbud','放耳机']
];
export const identified=k=>[0,1,2,4,3][k];
export function label(t,k){
  const [,en,zh]=tasks[identified(k)];return t(en,zh);
}
const grading=[
  ['The goal is the free green slot. The block must be within 17 mm horizontally and below 21 mm, with yaw error under 0.36 rad, speed below 80 mm/s and the gripper released.',
   '将积木放入绿色空槽。平面误差小于 17 毫米，高度低于 21 毫米，朝向偏差小于 0.36 弧度，速度低于 80 毫米/秒，夹爪已经放开。'],
  ['Turn only the upper layer by +90°. The judge checks the hinge angle, angular speed, upright base and release. The tolerance is 0.22 rad.',
   '只将顶层转动正 90 度。评测检查关节角、角速度、底座是否正立及夹爪是否放开。角度容差为 0.22 弧度。'],
  ['The marker must enter the cup cap up, within 18 mm of the centre. The judge also checks the marker height and speed, the cup orientation and release.',
   '笔帽朝上，笔进入杯中，平面偏差小于 18 毫米。评测还会检查笔的高度、速度、杯子朝向和夹爪是否放开。'],
  ['The physical block must first move more than 8 mm after the ram fires. It must then settle on the pad within 31 mm of its centre, below 24 mm, moving slower than 80 mm/s and released.',
   '推杆发射后，积木实际位移必须先超过 8 毫米。积木最后要落在离靶心 31 毫米以内，高度低于 24 毫米，速度低于 80 毫米/秒，夹爪已经松开。'],
  ['Seat the earbud in the open case. The judge checks alignment, yaw, height, release and speed, with both the case and the earbud upright.',
   '把耳机放进打开的充电盒。评测检查位置、偏航、高度、松爪、速度，以及盒子和耳机是否正立。']
];
export function vocabulary(t,task){
  const impact=task===3;
  const a=[];
  const row=(key,expression,en,zh)=>a.push([key,expression,t(en,zh)]);
  row('channels','r, g, b = I.transpose(2, 0, 1)',
    'act receives a read-only 128 × 128 RGB image, the time index and its own memory. It splits the first image into color channels. The task and seed stay with the simulator.',
    'act 只接收只读的 128 × 128 RGB 图、本轮序号和自己的记忆。先拆出首帧的三种颜色。任务编号和种子留在仿真器内。');
  row('masks','m, w = magenta, white',
    'Over 100 magenta pixels point to the impact target. Otherwise more than 150 white pixels suggest an earbud case. The remaining scenes use the red test.',
    '品红像素超过 100 个时，程序选择撞击恢复。否则检查白色像素是否超过 150 个，用来识别耳机盒。其余场景再检查红色。');
  row('red','d.sum() < 8',
    'Very little red suggests the letter tray. If red is present, the distance between red and yellow distinguishes the rotating layer from the marker.',
    '红色像素少于 8 个时选择字母托盘。若红色足够多，再根据红黄两色的间距区分魔方顶层和笔。');
  row('center','C(mask, row, col, radius)',
    'Find a colored patch by averaging matching pixel coordinates. Some calls restrict the average to a disk near a previous estimate. The display reports row, then column.',
    '对通过颜色筛选的像素坐标求平均。部分调用只保留前一次估计附近的圆形区域。读数先显示行，再显示列。');
  row('position','P(row, col, z)  ·  G(mask, z)',
    'Unproject an image point at an assumed height using the overhead camera calibration. G calls C then P. The display converts normalized coordinates to millimetres.',
    '根据俯视相机的标定参数和假设高度，把像素位置投到桌面坐标系。G 先调用 C，再调用 P。这里把归一化坐标换算为毫米。');
  if(impact)row('yaw','Q(y, x) → yaw / π',
    'Raise centred pixel offsets to the fourth power in the complex plane. The four equivalent orientations of a square then agree.',
    '将像素相对中心的偏移写成复数并取四次方，让正方形四个等价方向对应同一角度。');
  row('infer','s[0] = [k, …]',
    'The first element selects a movement table. The program stores its own estimates of the pickup point and destination. Entry 3 means earbud and 4 means impact.',
    '第一个数决定用哪套动作表。程序记住自己估计的抓取点和落点。动作表编号 3 对应耳机，4 对应撞击恢复。');
  row('plan','d = s[0]  ·  u = t',
    'Retrieve the stored plan. Four routines follow this first observation using elapsed time. Only the struck-block routine keeps checking pixels.',
    '取回存下的计划。四套动作按首帧估计和经过时间执行，只有处理撞击的程序会继续检查像素。');
  if(impact){
    row('reread','n = int(lime.sum())',
      'Read this image again and count lime pixels. At least 10 are needed for a centre. A hand can obscure the block. The current image number is zero-based.',
      '重新读取当前图像，统计黄绿色像素。至少需要 10 个才能估算中心。夹爪有时会遮住积木。图像序号从 0 开始。');
    row('speed','v = hypot(e − qₓ, f − qᵧ)',
      'Measure the distance between two image-based position estimates. A small change can indicate the object has stopped moving.',
      '比较两次图像定位之间的距离。位置变化很小时，积木可能已停稳。');
    row('motion','‖position − origin‖ > 0.1136',
      'A shift over about 25 mm flags movement relative to the first image. This test depends only on pixels.',
      '相对首帧估计的位置偏移超过约 25 毫米，就记为已移动。这一步仅使用图像。');
    row('stable','l = l + 1 if … else 0',
      'Count stable observations after movement or from frame 39 onward. The centre must change by less than about 1.6 mm and the visible area must be plausible.',
      '观察到移动后，或从第 39 帧起，统计连续稳定的观测。中心变化要小于约 1.6 毫米，可见面积也要符合条件。');
    row('lock','if l ≥ 3 or t ≥ 50 → g = t',
      'Once the stability counter reaches three, or a valid estimate arrives at or after frame 50, save the start of the motion sequence.',
      '稳定计数达到 3，或第 50 帧以后出现有效估计时，记下动作序列的起点。');
    row('update','x, y, a = e, f, w',
      'The first five frames of approach can still refine the grasp if 48 to 96 lime pixels are visible.',
      '接近目标的前五帧仍可修正抓点。此时要看到 48 至 96 个黄绿色像素。');
    row('retry','t − g == 40 → recheck',
      'A later check can restart pickup when the block is still close to the hand and far from the pad. This row fires only when the retry is taken.',
      '稍后再次检查。若方块仍靠近抓点、离目标较远，可以从头重试。这一行仅在实际重试时出现。');
    row('track','t < g → follow with jaws open',
      'While waiting, approach with an open gripper offset from the image estimate. This keeps the block visible during the strike.',
      '等待时保持张爪，从图像估计位置旁边接近，以便在撞击时仍能看到积木。');
  }else{
    row('other','if d[0] == 4 → track',
      'This branch runs only if the program infers an impact scene. The image classifier chooses which movement table to use.',
      '只有程序从图像判断为撞击场景时才走这个分支。动作表由图像识别结果决定。');
  }
  row('phase','for m, i, z, j, p in table[k]',
    'Use the first tuple with u below m. It selects the pickup or destination point, height, wrist rotation and grip. Original highlights that exact tuple.',
    '选取首个满足 u 小于 m 的元组。它决定抓点或落点、高度、腕部朝向和开合。原始代码会标出实际选中的元组。');
  row('command','return [X, Y, z, yaw, grip]',
    'Return five normalized control values. Negative grip opens the fingers. The controller has finished for this cycle.',
    '返回五个归一化控制值。开合值为负时张爪。本周期的策略计算结束。');
  row('clip','Arena.step → clip(action, −1, 1)',
    'The environment checks five finite values and clips them to the actuator interface bounds.',
    '环境检查五个有限数，并把动作限制到控制接口的范围内。');
  row('cartesian','target_pos, yaw, finger_ctrl',
    'Convert the normalized output to metres and radians. The displayed position and finger target are in millimetres.',
    '把归一化输出换算成米和弧度。这里用毫米报告位置和单个夹指的目标。');
  row('slew','next_pos, next_yaw',
    'Limit the setpoint change to 30 mm and 0.36 rad per cycle. This is the environment’s motion controller.',
    '每周期指令位置变化不超过 30 毫米，旋转不超过 0.36 弧度。这部分由环境的运动控制器完成。');
  if(impact)row('fire','_trigger_task3_perturbation()',
    'The simulator aims the ram and drives its actuator. It normally fires on cycle 25 to 36. An early lift can trigger it sooner. The policy receives no event signal.',
    '仿真器选择推杆方向并驱动执行器，通常在第 25 至 36 周期触发。若积木提前被提起，推杆也可能提前触发。程序收不到事件信号。');
  row('ik','_solve_arm_ik(sub_pos, sub_yaw)',
    'Interpolate the setpoint and solve five joint angles. The first substep is displayed. The solver repeats for all eight substeps.',
    '插值后解算五个关节角。这里显示第一个子步的解，每个周期总共求解八次。');
  row('physics','mj_step(model, data) × 8',
    'Advance the arm, parallel fingers and objects in eight 2 ms contact steps. The position shown here is the simulator’s end effector.',
    '机械臂、平行夹指和桌面物体共同经历 8 次接触积分，每次 2 毫秒。读数为仿真器测得的末端位置。');
  if(impact)row('hit','_perturbation_displaced = True',
    'The judge has measured over 8 mm of travel from the strike origin. Only the new image can tell the controller the block moved.',
    '评测器测得方块相对撞击原点的位移超过 8 毫米。策略只能从新图像发现方块移动。');
  row('grade','_evaluate_task()  ·  streak ≥ 3',
    grading[task][0]+' The test must pass for three consecutive cycles.',
    grading[task][1]+'所有条件需连续满足三个周期。');
  row('rgb','_render_ego_rgb() → 128² RGB',
    'Render the next image from the current MuJoCo camera. The browser uses a software rasterizer. The viewer and its orbit controls are independent.',
    '从当前 MuJoCo 相机位姿渲染下一帧。浏览器使用软件光栅化。旁观视角独立，转动它不会影响输入图像。');
  return a;
}
