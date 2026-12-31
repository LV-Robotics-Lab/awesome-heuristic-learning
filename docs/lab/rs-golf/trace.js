// Readable names for the suspended AST nodes. The source panel uses their
// actual byte spans in the original ASCII lambda. The final rows trace the
// environment bridge, never counted in the submitted Python byte size.
export function script(task,t,split){
  const lines=[],notes=[],map=new Map();
  function row(key,line,en,zh){
    if(map.has(key))throw Error('Duplicate Panda expression');
    map.set(key,lines.length);lines.push(line);notes.push(t(en,zh));
  }
  const lift=task==='rs-Lift',can=task==='rs-PickPlaceCan',stack=task==='rs-Stack';
  row('flat','o = flat(observation)',
    'First come the grip site xyz, wrist body quaternion xyzw and two finger joints. The remainder describes the objects. The arm sees numbers only.',
    '前 9 项依次是夹持点 xyz、腕部刚体四元数 xyzw 和两指关节位移。其余是物体状态。策略只读数值。');
  if(lift){
    row('approach','e = o[16:18]','Read the horizontal offset from the gripper to the cube, in metres.','读取夹持点到方块中心的水平偏差，单位米。');
    row('move','xy = 9 * e','Scale both components by nine. The environment limits the result later.','两个分量各放大 9 倍，稍后由环境限幅。');
    row('finger','finger = o[7]','Only the positive finger joint enters the height rule. The total opening also depends on o[8].','升降只看正侧手指关节。完整开度还要算另一侧 o[8]。');
    row('vertical','dz = 2 - 57 * finger','An open gripper descends. Once this finger falls below 35.09 mm, the vertical command turns positive.','张开时下移。该指位置低于约 35.09 毫米时，竖向指令变正。');
    row('grip','g = o[18]','Cube height minus grip height. A positive value closes the fingers.','方块中心高度减去夹持点高度。差值为正就合拢。');
  }else if(can){
    row('can','can_xy = o[16:18]','The blue marker shows the measured centre of the can.','蓝点表示观测到的罐子中心。');
    row('drop','drop_xy = (.15, .35)','A fixed aim inside the destination compartment, evaluated on every call.','固定瞄准点在目标格内，每次调用都会先算出。');
    row('high','h = o[18] > .96','The target changes when the can centre clears 960 mm above the floor.','罐子中心距地面超过 960 毫米时，切换目标。');
    row('aim','aim = (can_xy, drop_xy)[h]','Python has built both tuple entries. False selects the can and True selects the drop point.','Python 已构造出两个备选值。假选罐子，真选投放点。');
    row('move','xy = (aim - o[:2]) * 9','Drive horizontally from the grip site toward the chosen point.','按选中目标到夹持点的水平误差移动。');
    row('lift','rise = 2.5 - 70 * o[7]','A wide finger opening requests descent. Decreasing the opening reverses the command.','开度大时请求下移，开度缩小后方向反转。');
    row('cap','ceiling = 9 - 9 * o[18]','This second candidate decreases to zero when the can centre reaches one metre.','当罐子中心升至一米时，第二个候选值降为零。');
    row('vertical','dz = min(rise, ceiling)','Choose the smaller value to limit vertical motion.','升降用两个候选值中较小的一个。');
    row('relative','local_z = o[11]','Can position in the gripper frame. The first value is zero. Later samples transform the previous object pose with the current wrist pose.','夹爪坐标系中的罐子高度。首帧为零。随后每帧用当前腕姿变换上一次记录的物体位姿。');
    row('release','release = o[17] > .32','Subtract one after the can crosses world y = 320 mm.','罐子越过世界坐标 y = 320 毫米后，手指指令减一。');
    row('grip','g = .06 - local_z - o[7] - release','Gripper position and measured finger opening determine when it closes.','相对位置与实测的单指开度共同决定何时合拢。');
  }else if(stack){
    row('approach','a = o[26:28]','The vector from the grip site to cube A, the smaller orange cube.','从夹持点指向较小的橙色方块 A 的水平向量。');
    row('distance','e = o[23:25]','Compute B minus A. The program reuses e for yaw and release.','计算底块 B 减去 A 的水平偏差。转角与释放还要用到 e。');
    row('high','h = o[11] > .88','Switch to moving A over B when the centre of A is higher than 880 mm.','A 中心高于 880 毫米时，切换为把 A 移到 B 上方。');
    row('move','xy = (a, e)[h] * 9','Both errors were read. Select one with the height test and multiply it by nine.','高度条件从已读取的两个误差中选择一个，再放大九倍。');
    row('finger','finger = o[7]','A narrower measured opening gives a stronger upward command.','实测单指位移越小，上移指令越大。');
    row('vertical','dz = 6.5 - 5.5 * o[11] - 57 * finger','The height of A also limits how high the hand lifts.','A 的高度项限制继续抬升。');
    row('across','side = e[1]**2 > e[0]**2','Check whether the separation is greater along y than along x.','检查沿 y 的间距是否大于沿 x 的间距。');
    row('yaw','rz = side * 3.5 - o[4] * 5','Use the y component of the wrist quaternion to turn the fingers away from B.','用腕部四元数的 y 分量修正手指朝向，避开 B。');
    row('release','release = e @ e < 1e-4','The centres are less than 10 mm apart in the plane. This triggers release but does not itself earn success.','两方块中心水平距离小于 10 毫米就触发释放。环境还要检查是否叠放成功。');
    row('grip','g = o[28] + .01 - release','Use height relative to A and subtract one when over B.','根据 A 相对夹爪的高度控制手指，到达 B 上方时减一。');
  }else{
    row('nut','N = o[16:18]','World xy of the square opening. The handle is offset from this point.','方孔中心的世界坐标 xy。把手与这里有一段偏移。');
    row('cos','c = .06 - .12 * (z := o[21]) * z','Read the nut quaternion z and form the handle offset along x.','读取螺母四元数 z，算出把手沿 x 的偏移量。');
    row('sin','s = .12 * z * o[22]','Use the scalar component of the nut quaternion for the y offset.','用螺母四元数的标量分量算出沿 y 的偏移量。');
    row('approach','a = N + (c, s) - o[:2]','The first candidate steers the gripper to a point about 60 mm along the handle.','第一个水平误差指向沿把手方向距孔心约 60 毫米的位置。');
    row('distance','P = (.23, .1) - N','The second candidate aligns the opening with the square post. Both candidates are computed each time.','第二个误差用于对准方柱。两套误差每次都会计算。');
    row('high','h = (Z := o[18]) > .97','Use the peg target when the nut centre rises above 970 mm. The same flag chooses the yaw rule.','螺母中心高于 970 毫米就瞄准柱心。这个标志还会选择转角规则。');
    row('move','xy = (a, P)[h] * 20','The chosen error is scaled by twenty before clipping.','选中的水平误差先放大 20 倍，稍后再限幅。');
    row('narrow','held = o[7] - o[8] < .033','A gap below 33 mm adds one to the vertical command. This tests joint positions only.','开度小于 33 毫米时，升降指令加一。此条件只看关节位置。');
    row('delta','d = Z - o[2]','Nut height relative to the grip site. Negative means the gripper is higher.','螺母中心相对夹持点的高度。负值表示夹爪更高。');
    row('lift','rise = held + 4*d - .03','The opening test changes descent into a lifting motion.','开度条件使下降动作转为抬起。');
    row('cap','ceiling = 9 - 9*Z','Slow the lift near a height of one metre.','接近一米高度时减慢提升速度。');
    row('vertical','dz = min(rise, ceiling)','Use the smaller vertical command.','采用较小的升降指令。');
    row('levelX','rx = 9*o[3:5] @ (o[6], -o[5])','Pitch correction from the wrist quaternion, using the original order of multiplication and dot product.','用腕部四元数修正倾斜，保留原程序先乘再点积的计算顺序。');
    row('levelY','ry = 9*o[3:5] @ o[5:7]','The second wrist correction also keeps the fingers pointing downward.','第二个旋转分量也用于让手指保持朝下。');
    row('align','r0 = 3*((o[12]-1j*o[13])**4).imag','Align the fingers across the handle. The relative quaternion uses the cached previous nut pose. On reset all its entries are zero.','对准把手的横向。相对四元数使用上一次缓存的螺母位姿，重置时各项均为零。');
    row('turn','r1 = 1667*s*c','Turn the held nut toward square alignment. The exact gain here is 1667, giving 6.0012 after the two 0.06 factors.','转动所夹螺母，让方孔对正。这里使用原值 1667，再乘两次 0.06 得到 6.0012。');
    row('yaw','rz = (r0, r1)[h]','Both yaw candidates were evaluated. Choose by nut height.','两个转角候选量都已算出，按螺母高度选择。');
    row('release','release = P @ P < 9e-6','The release rule uses a 3 mm radius. The environment later checks separate x and y bands of ±30 mm.','释放条件用 3 毫米半径。环境判定则分别看 x、y 是否在 ±30 毫米内。');
    row('grip','g = d + .044 - o[7] - release','Subtract one when the hole is aligned so the fingers open and the nut can drop.','方孔对齐时减一，手指松开，螺母自由下落。');
  }
  row('action',lift||can?'return [*xy, dz, 0, 0, 0, g]':stack?'return [*xy, dz, 0, 0, rz, g]':'return [*xy, dz, rx, ry, rz, g]',
    'The original Python returns three position commands, three rotation commands and one finger command.',
    '原始 Python 返回三个位置量、三个旋转量和一个手指指令。');
  row('clip','u = clip(float64(action), -1, 1)','Limit each component using env.action_spec. The original seven values remain visible in the inspector.','按环境动作范围逐分量限幅。原始七个值也可在详情里查看。');
  row('first','mj_step1()','Refresh kinematics, contacts and velocity terms before the next 2 ms integration.','在下一个 2 毫秒积分步之前刷新运动学、接触和速度项。');
  row('goal','OSC_POSE.set_goal(u[:6])','Once per 50 ms, add up to 50 mm and 0.5 rad per axis to the measured pose. There is no camera input.','每 50 毫秒设置一次相对目标。每个轴最多增加 50 毫米和 0.5 弧度。策略不读取相机图像。');
  row('fingers','PandaGripper.format_action(u[6])','The sign increments opposite finger targets by 0.2 normalized units, or 4 mm, with saturation. Positive closes.','按正负号让两指反向增量 0.2 个归一化单位，即 4 毫米，达到边界就限幅。正值闭合。');
  row('torque','ctrl[:7] = OSC_POSE.run_controller()','Recompute seven joint torques from the Jacobian, mass matrix, gravity and velocity bias, plus a null-space correction toward the reset posture.','从当前雅可比、质量矩阵、重力和速度偏置计算七轴力矩，再在零空间内恢复初始姿态。');
  row('step','mj_step2()','Integrate the torque and finger targets for 2 ms. The rendered pose uses the new joints. Contact and body sensors refer to the preceding step1.','用力矩和手指目标积分 2 毫秒。画面显示积分后的关节，接触和刚体传感器保留上一次 step1 的结果。');
  if(!split)row('tail','repeat servo steps 2…25','Keep the pose goal fixed. Each remaining step recomputes torque before advancing 2 ms. The inspector can expand all 25 steps.','目标位姿不变。剩下每步都重新求力矩，再推进 2 毫秒。可在详情页展开全部 25 步。');
  row('sense','observation = env._get_observations()','Read the final pre-integration body poses and the two post-integration finger positions. These values feed the next Python call.','读出最后一次积分前的刚体位姿和积分后的两指位置，作为下一次 Python 调用的输入。');
  const rules=lift?['cube.z > 0.8 + 0.04','Pass the first time the centre is over 40 mm above the table.','方块中心高出桌面 40 毫米就通过。']:
    can?['in_bin(can) and reach < .6','The centre must be inside the designated bin and the hand must be over 42.36 mm away. The first qualifying step ends the trial.','罐子中心需在指定格内，夹持点距中心超过约 42.36 毫米。首次达标即结束。']:
    stack?['up(A) and contact(A,B) and not grasp(A)','A must be higher than 840 mm and touch B. The two pads cannot both touch A. Sustained stacking is not checked.','A 的中心高于 840 毫米并接触 B，且两指垫不能同时接触 A。程序不考察后续稳定时长。']:
    ['on_peg(nut) and reach < .6','Each horizontal error must be below 30 mm, z below 870 mm and hand distance above about 42.36 mm. No final angle is scored.','水平两轴的偏差各小于 30 毫米，中心低于 870 毫米，夹持点距离大于约 42.36 毫米。判定不另加角度要求。'];
  row('success',rules[0],rules[1],rules[2]);
  return {lines,guide:{title:t('One Python decision every 50 ms','每 50 毫秒一次 Python 决策'),
    summary:t('The original one-line policy runs in NumPy. The trace expands its expressions, then follows the Panda controller and MuJoCo. The first success within 500 decisions counts.',
      '原作的单行策略在 NumPy 中执行。逐项展开表达式，再跟踪 Panda 控制器和 MuJoCo。500 次决策内首次达标即成功。'),notes},
    event(key,value){if(!map.has(key))throw Error('Unknown Panda operation '+key);return {line:map.get(key),value}}};
}
