const letters='ABCD';
export const names=mask=>[...letters].filter((_,i)=>mask&(1<<i)).join(' ')||'–';
export const vec=v=>'['+Array.from(v,x=>x.toFixed(3)).join(', ')+']';
function display(id,v,t){
  if(typeof v==='string')return v;
  if(id===40)return v[0]?t('Yes · reassign','是 · 重分配'):t('No · retain slots','否 · 保留站位');
  if(id===43)return v[0]+' X · '+(4-v[0])+' Y';
  if(id===46)return 'min '+Math.min(...v).toFixed(4)+' / 24';
  if(id===49)return v.map((x,i)=>letters[i]+' → '+x).join('  ');
  if(id===51)return v.map((x,i)=>letters[i]+'·'+(x?'X':'Y')).join('  ');
  if([67,69,84].includes(id))return v.map((x,i)=>letters[i]+(x?' ✓':' –')).join('  ');
  if(id===247)return 'd'+v[0]+' · ['+v.slice(1).join(', ')+']';
  if(id===267)return 'd'+v[0]+' · A '+vec(v.slice(1,3));
  if([223,288,328].includes(id))return 'A '+v[0].toFixed(4);
  if(v.length===2)return vec(v);
  if(v.length!==8)throw Error('Unexpected Transport reading at line '+id);
  return 'A '+vec(v.slice(0,2));
}
export function script(team,t){
  const lines=[],notes=[],keys=new Map();
  function row(id,label,en,zh){
    keys.set(id,lines.length);
    lines.push(label);notes.push(t(en,zh));
  }
  row('observe','obs = observations()',
    'Each disk receives 11 values from the previous step. The vector includes its position, velocity, the box relative to the goal and disk, box velocity and delivery flag. The trace shows disk A.',
    '每个圆盘从上一步读取 11 个值，包括自身位置和速度、箱子相对目标及圆盘的位置、箱速和送达标志。此行显示 A 的位置。');
  if(team){
    row(32,'delta = -obs[:, 0, 4:6]','Read the displacement from the box center to the goal. All four disks observe it.','读取从箱子中心到目标的位移。四个圆盘都能看到这项观测。');
    row(34,'vel = obs[:, :, 2:4] - obs[:, :, 8:10]','Subtract box velocity from each disk’s velocity. Watch A as it catches up.','用各圆盘的速度减去箱速。观察 A 追上箱子时的相对速度。');
    row(40,'if t % 50 == 0','At t = 0 and every 50 steps, reconsider which disks should push from each side. Other decisions skip the assignment block.','初始时和每隔 50 步重新决定各圆盘推哪一侧。其余决策跳过分配分支。');
    row(42,'work = maximum(0, abs(delta) - 0.166)','Estimate the horizontal and vertical travel still required after allowing for overlap with the goal.','考虑箱子与目标可以重叠，估计剩余的横向和纵向行程。');
    row(43,'k = rint(4 * work_x / max(0.001, total))','Split four disks between axes according to each share of the remaining work.','按剩余行程占比决定四个圆盘中有多少沿 X 轴推，其余沿 Y 轴推。');
    row(46,'costs = ((… - goals[:, PERMS]) ** 2).sum(…)',
      'Try all 24 assignments in a reflected frame where the goal is upper right. Each cost adds the four squared distances to the candidate slots.',
      '把坐标翻转到目标在右上的象限，枚举 24 种站位分配。每种代价为四个圆盘到候选站位的距离平方和。');
    row(49,'which = PERMS[costs.argmin(1)]','Choose the first minimum. A through D point to zero-based slot indices.','选取第一个最低代价方案，显示 A 到 D 对应的站位编号，从 0 开始。');
    row(50,'self.slot = goals[…, which]','Read each assigned offset from the five plans. Trace values show A’s offset reflected back to world axes.','从五套预设方案中读取各自的站位偏移。此处将 A 的偏移还原到世界坐标方向。');
    row(51,'self.axis = IS_X[k[:, None], which]','Record each disk’s push axis until the next assignment. The axis can change during delivery.','记录各圆盘的推力轴，直至下一次重新分配。搬运过程中推力轴可能改变。');
    row(56,'turn(v) → where(flip, v, v[..., ::-1])','Use the push axis as the first component. This helper runs four times, for position, velocity, slot and finally the outgoing command.','把推动方向排在第一维。位置、速度、站位和最终动作各调用一次此函数。');
    row(64,'target[:, :, 0] += 0.05','Aim ahead of the assigned slot in local coordinates. Later tests may redirect a disk to a corner.','先把局部目标定在站位前方，后面的判断可能改为绕行箱角。');
    row(67,'wrong = x > -0.089','Which disks are not far enough behind the pushing face? These need to maneuver around it.','哪些圆盘还没绕到推箱面后方？这些圆盘需要绕行。');
    row(69,'far = (x > 0.08) & (abs(y) < 0.114)','Find disks on the far face that must first move clear of the box.','标记处于远侧、必须先避开箱体的圆盘。');
    row(73,'target[..., 1] = where(wrong, side * 0.136, lane)','Set the lateral waypoint near the closer corner, or keep the planned lane. Read A in local coordinates.','横向目标设在较近的箱角外侧，或保持原定路线。这里显示 A 的局部坐标。');
    row(76,'target[..., 0] = where((~wrong) & …, -0.119, …)','Delay the push until lateral error is small enough to clear the corner.','横向偏差足够小、能避开箱角时再向前推。');
    row(79,'target[..., 0] = where((x >= 0.095) & …, 0.143, …)','Leave room to turn for a disk directly in front of the moving box.','给位于箱子正前方的圆盘留出转弯空间。');
    row(84,'push = (~wrong) & (abs(y) <= 0.074)','Which disks can push now? This is a control decision. Physical contact is measured later.','哪些圆盘现在可以推？这是控制器的判断。实际接触由后续物理计算判定。');
    row(86,'target[..., 1] = where(push, lane + v_y * 0.02, …)','When pushing, compensate for sideways velocity. The four crosshairs mark the resulting world targets. The trace shows A relative to the box.','推动时补偿侧向速度。四个十字标记表示实际世界坐标目标。此行显示 A 相对箱子的偏移。');
    row(89,'action = clip(35 * (target - p) - 6 * v, -1, 1)','Combine position error and velocity damping. Clip each local action component to the legal range.','按位置误差施力并用相对速度抑制振荡，再逐轴限制到允许范围。');
    row(90,'return turn(action) * self.sign','Rotate the action axes back and undo the reflection. Colored arrows show the four world commands.','恢复动作的轴顺序和符号。彩色箭头显示四个世界坐标动作。');
  }else{
    row(214,'package_pos = observation[:, 6:8] + agent_pos','Each disk reconstructs the box center independently from its own observation. Read A’s estimate.','各圆盘独立从自身观测还原箱子中心。此行显示 A 的估计。');
    row(215,'goal_pos = -observation[:, 4:6] + package_pos','Infer the same destination independently of the other disks.','利用箱子和目标的相对位置自行推算终点。');
    row(223,'ball_dist = package_disp.norm(dim=-1)','Measure the box’s distance from the goal. This feeds the approach direction.','测量箱子中心距目标的距离，用于计算接近方向。');
    row(225,'hit_pos = package_pos - direction * (…)','Aim behind the box center on the line to the goal. Every disk computes a shared hit point.','沿目标连线瞄准箱子中心后方。四个圆盘各自算出同一击打点。');
    row(288,'dot_prod = (goal_dir * vel_dir_normal).sum(…)','The projection chooses which side of the desired hit direction to approach from.','用投影的正负判断从击打方向的哪一侧接近。');
    row(296,'target_pos = pos + point_dir * dist_behind_target[…]','Construct an approach point for each disk. Colored crosshairs show those points.','为每个圆盘构造接近点，彩色十字表示各自的接近点。');
    row(301,'start_vel = start_vel_aug_dir * start_vel_mag[…]','Aim A’s initial velocity toward its approach point. Its nominal magnitude is two.','初始速度指向各自的接近点。此行显示 A 的速度向量，设定模长为 2。');
    row(328,'u_start = ones(…) * self.lookahead','The released heuristic evaluates a Hermite curve at its start with zero lookahead.','原版启发式策略将前瞻设为零，在起点计算 Hermite 曲线。');
    row(247,'U = stack([self.nPr(3, deriv) * …, …])','Form the cubic basis for position, then velocity. Each evaluation calls nPr four times.','依次构造位置和速度所需的三次多项式基。每次调用 nPr 四次。');
    row(267,'ans = (U @ A @ P).squeeze(1)','Use the endpoints and tangents. Derivative 0 returns position and 1 returns velocity.','用曲线端点及切向量求值，零阶给出位置，一阶给出速度。');
    row(347,'control = 0.5 * (… - curr_pos) + 0.5 * (… - curr_vel)','Combine position and velocity errors. The built-in dribble call supplies no measured velocity, so this function uses a zero velocity reference.','合并位置差和速度差。原版 dribble 调用没有传入实测速度，此处以零速度为参考。');
    row(218,'control *= self.speed * u_range','Apply the built-in speed of 0.95 and the unit action range.','应用内置速度系数 0.95 和单位动作范围。');
    row(219,'return clamp(control, -u_range, u_range)','Clamp both components for each disk. Colored arrows show the four commands.','分别裁剪每个圆盘的双轴动作。彩色箭头表示四个实际动作。');
  }
  row('force','force = 0.6 * action','Scale the four planar commands by VMAS’s action multiplier. This row shows A’s drive force before contact.','按照 VMAS 的系数缩放四个平面动作。此处显示接触前 A 的驱动力。');
  row('pairs','pairs()','Check all six pairs of disks. Each soft contact applies opposite forces to both disks.','检查六对圆盘，软接触向两者施加方向相反的力。');
  row('broad','mask = broad()','VMAS tests each disk and box pair if any one of 128 worlds is close enough. These letters mark candidates across the batch.','只要同批 128 个环境中有一处足够近，VMAS 就会检查该圆盘与箱子的接触。字母表示整批的候选。');
  row('contacts','contacts(mask)','Find the closest box edge and project inward to compute the contact force. Letters identify actual contacts in this episode. F gives the total force on the box.','寻找最近的箱边并向内投影，计算接触力。字母表示这一局的真实接触，F 是箱子受到的合力。');
  row('integrate','integrate(dt=0.1)','Apply drag, contact and drive forces, then update all five velocities and positions. A heavier box accelerates less under the same force.','施加阻尼、接触力和驱动力，再更新五个物体的速度与位置。相同的力使重箱产生更小的加速度。');
  row('measure','measure()','The goal radius is 0.15 plus a 4/600 edge tolerance shown by the thin rim. Stop at first overlap or step 1900. Shared reward is 100 times the decrease in center distance, with zero on the delivery step.','目标半径为 0.15，细外环表示 4/600 的边缘容差。首次重叠或第 1900 步结束。共享奖励是中心距离缩短量的 100 倍，送达当步为零。');
  const title=team?t('Who pushes which side?','谁从哪一侧推？'):t('Four disks aim for one point','四个圆盘瞄准同一点');
  const summary=t('Step through one decision. A is the first disk. The last six rows run the Transport physics and score the result. The Original tab follows Python’s executed lines.',
    '单步查看一次决策，A 表示第一个圆盘。最后六行运行搬箱环境的物理计算并评分。原始代码按 Python 实际执行行高亮。');
  return {lines,guide:{title,summary,notes},emit:(id,value)=>({line:keys.get(id),value:display(id,value,t)})};
}
