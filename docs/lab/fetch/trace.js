export const mm=x=>(x*1000).toFixed(1)+' mm';
export const vector=(v,scale=1)=>'['+Array.from(v,x=>(x*scale).toFixed(scale===1?3:1)).join(', ')+']';
export const phases={
  ready:['Ready','就绪'],approach:['Align','对准'],descend:['Lower','下移'],lift:['Lift','抬起'],
  tap:['Tap','轻敲'],reset:['Reposition','重新定位'],strike:['Strike','击打'],coast:['Coast','滑行'],
  push:['Push','推动'],brake:['Brake','减速'],stop:['Stop','停止'],grip:['Grip','夹紧'],carry:['Carry','搬运']
};

function format(n,v,phase,t){
  if(typeof v==='string')return v;
  if(typeof v[0]==='boolean')return String(v[0]);
  if([27,67,175,219,285,298,313].includes(n))return vector(v,1000)+' mm';
  if([63,90].includes(n))return mm(v[0]);
  if(n===16)return t(...phases[phase])+' · '+vector(v.slice(0,3));
  if(n===21||n===311)return t('stage ','阶段 ')+v[0];
  if(n===29)return 't '+v[0]+' · i '+v[1]+' · tick '+v[2];
  if(n===290||n===292||n===293)return (v[0]===0?'X':'Y')+(v[1]===1?' +':v[1]===-1?' −':'');
  if(n===205)return mm(v[0])+' · '+mm(v[1]);
  return v.length===1?v[0].toFixed(4):vector(v);
}

export function script(task,t,single=false){
  const notes=[],lines=[],ids=new Map();
  const row=(id,text,en,cn)=>{ids.set(id,lines.length);lines.push(text);notes.push(t(en,cn))};
  row('observe','obs["achieved_goal"]','Read the object center from the previous step or the seeded reset. The controller receives 25 measurements and both goal vectors.',
    '从上一步或初始状态读取物体中心。控制器得到 25 个观测值和两组目标坐标。');
  row(27,'self.goal = obs["desired_goal"]','The hand and object positions come from the first six measurements. The requested destination is a separate vector.',
    '前六个观测值是夹爪和物体的位置。目标位置从单独的向量读取。');
  row(29,'self.tick += 1','The controller counts decisions, the current stage and ticks in that stage. One decision covers 40 ms.',
    '显示决策序号、控制阶段和阶段内计数。每次决策覆盖 40 毫秒。');
  if(task==='slide'){
    row(90,'self.length = norm(d)','At the start, measure the distance to the goal in the plane of the table.','开局时测量滑盘与目标之间的水平距离。');
    row(91,'self.dir = d / self.length','Normalize the initial line of aim. Both controllers use this starting direction.','把初始瞄准方向归一化。两种策略都从这里开始。');
    row(111,'scale = np.interp(y, xs, …)','Version 8 looks up the travel calibration for the absolute sideways component of the shot.','版本 8 按击打方向的侧向分量查表，估计滑行系数。');
    row(131,'scale -= max(0, self.length - 0.44) * …','Longer shots change the coefficient according to their angle.','距离超过 440 毫米后，按角度修正滑行系数。');
    row(136,'turn = np.interp(y, xs, …)','A second table compensates for deflection from the flat fingers. Its output is in radians.','另一张表补偿平面指尖引起的偏转，单位为弧度。');
    row(160,'turn -= 0.051 * high','At steep angles, adjust both the scale and turn. The two numbers show their updated values.','在大角度区间微调滑行系数和偏转角。显示两项修正后的值。');
    row(169,'self.power = min(…, 1 / max(abs(self.dir)))','Rotate the original direction, then choose a power that respects the largest allowed Cartesian component. The output shows the two direction components and power.','旋转击打方向，再按最大轴向动作裁剪力度。三个数依次为两个方向分量和力度。');
    row(174,'self.power = 1 / max(abs(self.dir))','A long, nearly straight shot can use the full action range.','长距离且接近直线的击打可以用满动作范围。');
    row(175,'self.back = np.array([*(b[:2] - offset * self.dir), z])','Stand 50 mm behind the puck along the chosen direction, then lower the gripper.','沿瞄准方向退到滑盘后方 50 毫米处，再降低夹爪。');
    row(187,'speed = min(np.sqrt(self.length / 0.64), …)','Both versions calculate this distance-based speed after alignment.','两种策略对准后都会按距离计算这个速度。');
    row(189,'speed = self.power','Version 8 replaces the provisional speed with its calibrated value.','版本 8 用校准后的力度替代初始速度。');
    if(single){
      row(192,'if False and …','Local ablation. Force the tap gate on line 193 to false. The calibrated speed and the rest of version 8 stay active.',
        '本地消融实验把第 193 行的轻敲条件固定为假，保留版本 8 的力度校准和其他控制规则。');
    }else{
      row(192,'if self.ver >= 5 and self.length > … and …','For version 8 a tap needs a shot over 665 mm and a sideways direction magnitude under 0.448. Other starts go directly to a strike.','版本 8 仅在距离超过 665 毫米、侧向方向分量绝对值小于 0.448 时轻敲。其他开局直接击打。');
      row(205,'self.phase = "tap"','The first tap shortens a long shot. The displayed values are the initial distance and the added bias.','先轻敲一次缩短长距离击打。显示初始距离和额外偏置。');
      row(206,'return np.array([*(self.dir * …), 0, 0])','This command moves the puck into range. The gripper will then wait behind it.','这次动作让滑盘进入可控范围，随后夹爪移到盘后等待。');
      row(215,'if self.tick < 15','Reposition behind the moving puck for 15 decisions. The next measurement comes from the new observation.','在移动中的滑盘后方重新定位，持续 15 次决策。下一次瞄准读取新观测。');
      row(219,'delta = g[:2] - b[:2]','Measure the remaining distance components after the tap. This vector can differ from the initial direction.','轻敲后重新测量剩余横向距离，方向可能已经改变。');
      row(223,'self.course /= norm(self.course)','Normalize the corrected line to the goal after increasing its lateral component.','提高侧向分量后，把修正的瞄准方向归一化。');
      row(224,'self.shot = min(1 / self.course[0], …)','Choose the second shot from the new distance, angle and direction bias.','按新的距离、角度和方向偏置计算第二次击打力度。');
      row(237,'return np.array([*(self.course * self.shot), 0, 0])','Send the re-aimed strike while holding height fixed.','保持高度，用重新瞄准的方向击打滑盘。');
    }
    row(279,'return np.array([*(speed * self.dir), 0, 0])','On a direct shot the gripper uses the initial aim, then lifts to let the puck coast.','直接击打使用初始瞄准方向，随后抬高夹爪，让滑盘自由滑行。');
  }else if(task==='push'){
    row(63,'length = norm(d)','Version 0 recomputes the straight-line distance to the goal.','版本 0 重新计算物块到目标的直线距离。');
    row(64,'if length < 0.025','Lift clear when the directly pushed block comes within 25 mm.','直接推块时，距离小于 25 毫米就抬手。');
    row(67,'back = np.array([*(b[:2] - d * 0.082), 0.425])','Approach 82 mm behind the block before pushing diagonally.','在物块后方 82 毫米处接近，再沿斜线直接推动。');
    row(285,'d = g[:2] - b[:2]','The axis controllers repeatedly measure the remaining X and Y distances.','分轴策略每次重新测量目标与物块在 X、Y 两轴上的差值。');
    row(286,'if norm(d) < 0.019 or self.i == 3','Stop once the block is within 19 mm, or remain stopped if that phase has already begun.','距离小于 19 毫米时停止。进入停止阶段后保持停止。');
    row(290,'self.j = np.argmax(abs(d))','Choose the axis with the larger remaining displacement.','选出剩余位移更大的坐标轴。');
    row(292,'self.j = 0','Version 3 can override the axis when the block is far to the right and needs to return.','版本 3 在物块偏右并需要回推时可优先沿 X 轴移动。');
    row(293,'self.sign = np.sign(d[self.j])','Remember which face of the block to approach.','记下从物块的哪一面接近。');
    row(298,'target[j] -= 0.062 * self.sign','Position the hand 62 mm behind the selected face direction.','沿选中的轴退后 62 毫米，准备从正面接触。');
    row(310,'if d[j] * self.sign < (0.023 if … else 0.016)','Version 3 begins its next approach with 23 mm left on this axis. Version 1 uses 16 mm.','版本 3 在所选方向剩余 23 毫米时切换下一次接近。版本 1 的阈值是 16 毫米。');
    row(311,'self.i = self.tick = 0','Lift and return to the approach stage. The next observation can change the selected axis.','抬手回到接近阶段，下一次观测可以改变推动方向。');
    row(313,'target[j] = b[j] - (…)* self.sign','Update the contact target using the current block position.','根据物块的实时位置更新接触目标。');
    row(314,'if self.ver >= 3 and d[j] * self.sign < 0.065','Version 3 limits the command to 0.40 near the goal instead of its usual 0.76.','版本 3 在剩余距离小于 65 毫米时，将动作上限从 0.76 降到 0.40。');
  }else{
    row(34,'if self.ver and self.i == 3','Version 1 begins carrying after the first lift command. It adds clearance if the destination is near the table.','版本 1 在第一次抬起指令后开始向目标搬运。若目标靠近桌面，它会额外抬高物块。');
    row(41,'if norm((b - h)[:2]) > 0.004','With the fingers open, align above the block to within 4 mm horizontally.','张开夹爪，在物块上方对准，直到水平误差不超过 4 毫米。');
    row(45,'if norm(b - h) > 0.006 and self.tick < 7','Descend until the hand is within 6 mm or this stage reaches tick 7.','降低夹爪，直到误差不超过 6 毫米或阶段计数达到 7。');
    row(49,'if self.tick < (3 if self.ver else 4)','Close the fingers for three decisions in version 1 or four decisions in version 0.','版本 1 用三次决策夹紧，版本 0 用四次。');
    row(53,'if h[2] < 0.53','Version 0 lifts vertically to 530 mm first. Version 1 can change to carrying on the next decision.','版本 0 先垂直抬高到 530 毫米。版本 1 下一次决策即可切换到搬运。');
  }
  row(21,'self.i += 1  ·  self.tick = 0','Advance the policy stage and reset its local counter. More than one transition can occur in a single call.','切换到下一控制阶段并清零阶段计数。一次调用中可能发生多次切换。');
  row(16,'self.phase = name','Inside goto, identify the motion and the target point in metres. This call is live even when the phase repeats.','进入 goto，显示动作阶段和以米为单位的目标坐标。相同阶段也会按照真实调用记录。');
  row(17,'return np.array([*np.clip(gain * (pos - self.hand), …), fingers])','The position error becomes a bounded Cartesian command. The last number controls the fingers.','位置误差换算成限幅后的三轴动作，最后一个数控制夹爪。');
  row('clip','pos_ctrl *= 0.05','Clip to the action bounds and scale hand displacement by 50 mm. The original float64 precision matters for puck contact.','按动作范围裁剪，换算为最大 50 毫米的手部位移。保留原始双精度，滑盘接触对精度敏感。');
  row('finger','ctrl_set_action(model, data, action)','For pick and place, apply relative targets to the two finger joints. The other tasks lock the fingers closed.','抓放时设置两个指关节的相对目标。其他任务让夹爪保持闭合。');
  row('target','mocap_set_action(model, data, action)','Set the motion-capture target relative to the current wrist pose. MuJoCo constrains the robot to follow it.','以当前腕部位姿为基准设置动捕目标，MuJoCo 通过约束使机械臂跟随。');
  row('physics','mj_step(model, data, nstep=20)','Integrate 20 steps of 2 ms each. Slide and push then close the fingers and update forward kinematics.','每次积分 20 个 2 毫秒的物理步。滑盘和推块随后锁定手指并更新前向运动学。');
  row('sense','obs = self._get_obs()','Read the resulting object center and the rest of the new observation.','重新读取物体中心和其他观测量。');
  row('success','success = goal_distance(achieved, desired) < 0.05','Check the full 3D distance after every decision. Final success depends on step 50. The sparse reward deducts one point when the distance exceeds 50 mm.','每次决策后测量三维距离。按第 50 步判定最终成败。距离超过 50 毫米时，稀疏奖励扣 1 分。');
  const title=single?t('One strike without a second aim','只击打一次，关闭重瞄'):task==='slide'?t('When a second aim helps','何时需要重新瞄准'):task==='push'?t('Push one axis at a time','沿一个坐标轴推块'):t('Lift first or carry early','先抬起还是边抬边搬');
  const summary=single?t('Local version 8 ablation on the 52 matched starts. The code tab shows the change on line 193. The upstream link opens the original policy.',
    '在配对的 52 个开局上关闭版本 8 的轻敲分支。消融代码页显示第 193 行的改动，来源链接打开未改动的程序。'):t('Inspect a branch or a helper in the current decision. Original follows the Python source. The last six rows show the environment response.',
    '选择当前决策中的分支或辅助函数。原始代码按实际执行行高亮。最后六行显示环境响应。');
  return {lines,guide:{title,summary,notes},emit:(id,v,phase)=>({line:ids.get(id),value:format(id,v,phase,t)})};
}
