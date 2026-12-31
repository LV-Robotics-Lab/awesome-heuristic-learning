import {mm,vector} from '../trace.js';
export const angle=x=>(x*180/Math.PI).toFixed(2)+'°';
export function valueOf(key,v,i){
  if(key==='S')return v;
  if(key==='joint')return 'i = '+i+' · '+v[0].toFixed(3);
  if(typeof v[0]==='boolean'||key==='which'||key==='t')return String(v[0]);
  if(v.length===20)return vector(v.slice(0,3))+' … ×20';
  return v.length===1?v[0].toFixed(5):vector(v);
}
export function script(tag,t){
  const lines=[],notes=[],map=new Map(),hand=tag==='hand',reach=tag.startsWith('reach');
  const row=(key,line,en,zh)=>{map.set(key,lines.length);lines.push(line);notes.push(t(en,zh))};
  row('o','o = flatten(obs)',hand?
    'The first seven numbers give the block position and orientation. The next seven describe the goal. The controller also reads the first wrist angle at index 14.':
    reach?'The first six values give the current gripper position and its target in metres. The final ten describe the arm and fingers.':
    'The first nine numbers give the block or puck position, the goal and the gripper position, in metres. Later values describe relative motion and finger opening.',
    hand?'前七个数是方块的位置和朝向，随后七个是目标位姿。控制器还会读取下标 14 的第一个腕关节角。':
    reach?'前六个数是夹爪当前位置和期望位置，单位为米。后十个数描述机械臂和手指。':
    '前九个数分别是物体位置、目标位置和夹爪位置，单位为米。后面还有相对运动和手指开度。');
  if(reach){
    row('want','want = o[3:7]','Take the target x, y and z plus the first repeated gripper coordinate. A four-value slice supplies an otherwise unused fourth command.','取目标三维坐标，再加一个重复的夹爪横坐标。四个值刚好填满动作向量。');
    row('now','now = o[:4]','Take the current gripper position and one extra coordinate. The fingers stay locked in this task.','取当前夹爪的三维坐标和多出的一个值。这个任务锁定夹爪，第四维不会驱动手指。');
    if(tag==='reach30')row('diff','delta = want - now','Compute the same position error as the 26-byte controller.','和 26 字节版一样，计算目标与当前位置的差。');
    row('action',tag==='reach30'?'return delta * 9':'return want - now',
      tag==='reach30'?'Multiply the error by nine before clipping. On the same 500 native starts the median first hit moves from step 33 to step 4.':
      'Send the position error directly. Each decision moves the wrist target by five percent of that error. Compare the 30-byte gain on this seed.',
      tag==='reach30'?'在裁剪之前将误差放大九倍。同样 500 个原生开局，首次进入目标区的中位步数从 33 降至 4。':
      '直接输出位置误差。腕部目标每次移动误差的 5%。可以用同一开局试试 30 字节的加速版。');
  }else if(tag==='pick'){
    row('which','i = (o[15] < .03) * 3','One finger opening below 30 mm changes the aim from the block to the goal. Fully closed empty fingers can give the same signal.','单侧手指开度小于 30 毫米时，瞄准点从方块切换到目标。空抓后完全闭合也会触发这个条件。');
    row('aim','aim = o[i:][:3]','Offset zero reads the block center. Offset three reads the target.','下标 0 开始是方块中心，下标 3 开始是目标位置。');
    row('motion','d = (aim - o[6:9]) * (9,9,4)','Move toward the aim, with less gain along the vertical axis.','向瞄准点移动。竖直方向的增益较小。');
    row('close','g = 1 / o[14] + 60','The object height minus the gripper height controls the fingers. Approaching the block from above, the sign changes about 16.7 mm above its center. Negative closes.','以方块高度减夹爪高度来决定开合。从上方接近时，夹爪到达方块中心上方约 16.7 毫米时符号改变，负值夹紧。');
    row('action','return [*d, g]','The same four outputs drive the approach, grasp and lift. The policy keeps no phase counter.','同一组公式控制靠近、抓取和移动，没有额外的阶段计数器。');
  }else if(tag==='push'){
    row('e','e = o[3:6] - o[:3]','Vector from block center to target.','从方块中心指向目标的向量。');
    row('r','r = o[12:15]','Vector from gripper to block.','从夹爪指向方块的向量。');
    row('w','w = e/(e@e)**.5 + r/(r@r)**.5','Add two unit directions. The sum points along their angle bisector.','把两个向量归一化后相加，结果沿夹角的角平分线。');
    row('aligned','aligned = w @ w > 3.9','The sum approaches length two when the gripper sits behind the block. This gate opens below about 18 degrees.','夹爪在方块正后方时，和向量长度趋近 2。两方向夹角小于约 18° 时允许推动。');
    row('action','return *(r+e*aligned)*17-w*2/(w@w), 0','Until aligned, aim behind the block. Once aligned, move toward a point behind the goal instead.','先绕到方块后方。对准后瞄准目标后方一点，推动方块。');
  }else if(tag==='slide'){
    row('w','w = (o[3:5] - o[:2]) @ M','M = [[1,1],[1,-1]]. Resolve the remaining travel along the two diagonals of the friction pyramid.','M = [[1,1],[1,-1]]。将剩余距离投影到摩擦锥的两条对角线上。');
    row('v','v = (abs(w)-.03).clip(1e-9)**.5*w/abs(w) @ M','Allow 30 mm of slow travel on each diagonal. Take signed square roots to estimate a launch velocity.','每个对角线方向预留 30 毫米的慢速滑行距离，再取有符号平方根估计发射速度。');
    row('u','u = (v @ v)**.5','Magnitude of the estimated strike.','估计击打速度的模。');
    row('n','n = v / u','Unit vector along the intended strike.','沿击打方向的单位向量。');
    row('a','a = .67*u - .1','Set strike power from speed. A negative value disables the horizontal motion.','用速度估计击打力度。负值会停止水平动作。');
    row('e','e = o[12:14] - .03*(n>0) + [.0165,.015] - n*(.025+.015*a)','Place the leading finger corner just behind the puck. This is the remaining planar positioning error.','把手指前缘对准滑盘后方。这里得到到达该位置还需移动的平面距离。');
    row('p','p = e @ n','Project the error onto the strike direction.','沿击打方向的误差分量。');
    row('l','l = e - p*n','Lateral error after removing the along-strike component.','去除沿击打方向的分量，得到横向偏差。');
    row('k','k = .446>o[8] and (-.04<p<-.006*a<1>l@l/4e-5 or o[17]<0<4e-6-e@e)',
      'Wait for the fingers to lower. Strike when aligned on the way through, or when the puck roll is negative and the gripper is within 2 mm.','等夹爪降低。沿预期方向通过时击打，或在滑盘滚转角为负且定位误差小于 2 毫米时启动。');
    row('planar','xy = (22*e + k*(a-22*p)*n) * (a>0)','While striking, replace the forward correction with power a. Keep correcting lateral error.','击打时把前向修正替换为力度 a，同时保留横向修正。');
    row('depth','dz = 22*(.443+.8*(e@e)**.5*(1-k)-o[8]) + (a<0)','Stay high during alignment and lower toward 443 mm for contact.','对准时抬高夹爪，击打时下移到 443 毫米附近。');
    row('action','return *xy, dz, 0','Send the strike or approach command with closed fingers.','发送靠近或击打动作，手指保持闭合。');
  }else if(hand){
    row('t','t += 1','One decision per 40 ms. The counter resets at the beginning of each trial.','每 40 毫秒做一次决策。每次重置试验都会清空计数器。');
    row('e','e = o[6]*o[10] - o[3]*o[13]','Read the z and scalar terms of the block and target quaternions. For pure yaw this is the sine of half the signed angle error.','读取方块与目标四元数的 z 分量和标量。纯偏航时，e 等于有符号误差角一半的正弦。');
    row('z','z = 1j**(t * .4)','The real and imaginary parts give cosine and sine for a 10-step cycle.','实部和虚部是周期为 10 步的余弦和正弦。');
    row('S','S = (gait0, gait1)[e > 0]','Choose one of two 60-byte tables. Each has 20 offsets and 20 cosine and 20 sine coefficients. The author found both gaits with CMA-ES. Inspect the selected bytes on the hand.','按误差符号选一个 60 字节表。每个表存 20 个偏置、20 个余弦系数和 20 个正弦系数。作者用 CMA-ES 搜到两种动作。左侧可查看选中的字节。');
    row('settle','if -.1 < e < .02 or t > 94:','Switch to wrist correction near alignment or on the last six decisions. The gate is asymmetric.','接近目标或只剩最后六次决策时，用腕部细调。阈值两侧不同。');
    row('hold','    return [3*o[14]+.5+4*e, .35] + [-1]*18','Open the fingers. Use the first wrist joint position and e to make the final adjustment.','展开手指。用第一个腕关节位置和误差 e 来做最后的调整。');
    row('joint','a[i] = (S[i]-79 + (S[i+20]-79)*z.real + (S[i+40]-79)*z.imag) / 25','One actual loop iteration per actuator. Subtract 79 from each byte and scale the mixture by 1/25. Only the rotating branch visits this line.','每个执行器实际执行一次。三个字节各减 79，用正弦和余弦加权后除以 25。只在旋转分支运行。');
    row('action','action = play(o)','The returned vector contains two wrist targets and eighteen finger targets.','返回的向量包含两个腕部和十八个手指执行器目标。');
  }else throw Error('Unknown program');
  row('clip','a = clip(float32(action), -1, 1)','The benchmark converts the action to single precision and clips each component.','基准把输出转成单精度，再把各分量裁剪到允许范围。');
  row('target',hand?'ctrl = center + a * half_range':'mocap, fingers = set_action(a)',
    hand?'Scale each command to its actuator limits. Values shown are the first three targets in radians.':'Move the wrist target by at most 50 mm per axis and apply the finger command on Pick. The other tasks lock the fingers.',
    hand?'按各个执行器的范围缩放动作。显示前三个关节目标，单位为弧度。':'每个轴的腕部目标移动最多 50 毫米。抓放任务还控制手指，其他任务锁定手指。');
  row('physics','mj_step(m, d, nstep=20)','Integrate 20 physical steps at 2 ms each. The robot moves here.','每次积分 20 个物理步，每步 2 毫秒。机械臂在这里发生运动。');
  row('sense','obs = env._get_obs()','Read the new pose from the simulation. The controller gets these measurements at its next call.','读取仿真更新后的位姿，供下一次决策使用。');
  row('success',hand?'ok = rotation_distance(obs) < .1':'ok = goal_distance(obs) < .05',
    hand?'Judge the full quaternion angle at decision 100, including tilt. Translation is ignored. The environment uses the signed quaternion dot product.':
    'At decision 50, check that the center is less than 50 mm from the target in three dimensions. Earlier hits do not count toward the verdict.',
    hand?'第 100 步用完整四元数夹角判定，包含倾斜，忽略平移。环境使用带符号的四元数点积。':'第 50 步检查中心到目标的三维距离是否小于 50 毫米。此前达标仅作参考。');
  return {lines,guide:{title:hand?t('Two gaits and a wrist correction','两种动作和腕部细调'):t('From observation to contact','从观测到接触'),
    summary:t('Step into the Python expressions and follow the action through 20 physical steps. Original highlights the exact source span.',
      '逐步查看 Python 表达式与接下来的 20 个物理步。原始代码会高亮对应的表达式。'),notes},
    emit(key,value){if(!map.has(key))throw Error('Unknown expression '+key);return {line:map.get(key),value}},
    distance:hand?angle:mm};
}
