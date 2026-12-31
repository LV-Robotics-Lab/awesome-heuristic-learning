import {vector,mm} from '../fetch/trace.js';

export function valueOf(v){
  if(v.length===1)return typeof v[0]==='boolean'?String(v[0]):Number(v[0].toFixed(5)).toString();
  return vector(v);
}

const judges={
  'mw-reach':['‖tcp − goal‖','Measure the midpoint between the two fingertip sites. The policy steers using the hand body instead.', '按两个指尖标记的中点判分。程序控制使用的是手部刚体的位置。'],
  'mw-pick-place':['‖obj − goal‖','Use the full 3D distance to the cylinder center. A successful grasp alone does not finish the task.','使用圆柱中心到目标的三维距离。抓稳圆柱后还需要移动到目标区。'],
  'mw-push':['‖obj − goal‖','Measure the distance from the cylinder center to the low target, including its height.','按圆柱中心到低处目标的三维距离判分，高度也计入。'],
  'mw-peg-insert-side':['‖(pegHead − goal) * [1,2,2]‖','Measure the peg tip. The program reads the grasp site. The y and z errors count double.','用销头判分，程序观测的是抓取点。y、z 方向误差各乘二。'],
  'mw-window-open':['abs(handleOpenStart.x − goal.x)','Only the x coordinate of the opening handle site counts.','只看开窗把手标记的 x 坐标。'],
  'mw-window-close':['abs(handleCloseStart.x − goal.x)','Only the x coordinate of the closing handle site counts. The two window programs observe different sites.','只看关窗把手标记的 x 坐标。开窗和关窗使用不同的标记。'],
  'mw-door-open':['abs(handle.x − goal.x)','The hinge rotates freely. The benchmark checks only the handle’s x coordinate.','门绕铰链转动。判分只用把手的 x 坐标。'],
  'mw-button-press-topdown':['abs(button.z − target.z)','Compare the button position, shifted up by 193 mm as in MT1, with the hole height. Only z counts.','沿用 MT1 的定义，按钮位置上移 193 毫米，与孔位高度比较。只看 z 方向。'],
  'mw-drawer-open':['‖handle − goal‖','The drawer handle for opening is 160 mm in front of the link origin. Use its 3D distance to the goal.','开抽屉时的把手位置在抽屉原点前方 160 毫米。按它距目标的三维距离判分。'],
  'mw-drawer-close':['‖handle − goal‖','Use the close-task handle point 50 mm higher. MT1 adds 15 mm to the inherited 50 mm radius.','关抽屉使用的把手点高出 50 毫米。MT1 在继承的 50 毫米半径上再加 15 毫米。']
};

export function script(task,limit,t){
  const lines=[],notes=[],map=new Map();
  const row=(key,line,en,cn)=>{
    if(map.has(key))throw Error('Duplicate MT1 expression');
    map.set(key,lines.length);lines.push(line);notes.push(t(en,cn));
  };
  row('o','o = obs',task==='mw-window-close'?
    'At reset MT1 reports the handle before the final 200 mm slider update reaches the observation. The first action uses that returned frame. Subsequent measurements use the forwarded model.':
    'MT1 supplies 39 numbers. The first four are hand xyz in metres and opening divided by 100 mm. Object pose starts at 4, the previous frame at 18 and the visible goal at 36.',
    task==='mw-window-close'?
    '重置时，MT1 返回的把手位置尚未反映滑轨最后 200 毫米的位移。首个动作使用这帧原始观测，后续观测由物理引擎更新。':
    'MT1 返回 39 个数。前四项是手部 xyz 位置（米）与开度除以 100 毫米。物体位姿、上一帧和可见目标分别从下标 4、18、36 开始。');
  if(task==='mw-reach'){
    row('goal','p = o[36:]','Read the three visible goal coordinates.','读取三个目标坐标。');
    row('hand','h = o[:3]','Locate the hand body above the two fingers.','读取双指上方的手部刚体位置。');
    row('diff','e = p - h','The correction gets smaller as the hand moves closer.','手部越靠近，修正量越小。');
    row('action','return [*e, 0]','No gain here. An error of 0.1 m commands a 1 mm move. Keep the finger command at zero.','程序未放大误差。相差 0.1 米时，目标移动 1 毫米。手指指令恒为零。');
  }else if(task==='mw-push'||task==='mw-pick-place'){
    const pick=task==='mw-pick-place',n=pick?'3':'2';
    row('carry','narrow = o[3] < .5','A normalized opening below 0.5 changes the aim. It is a width test and does not require measured contact.','开度低于 0.5 就切换瞄准点。这个判断只读宽度，不要求测得接触。');
    row('offset','i = 4 + 32 * narrow','False picks index 4 for the cylinder. True picks index 36 for the goal.','条件为假时从下标 4 读取圆柱，真时从下标 36 读取目标。');
    row('aim','p = o[i:][:'+n+']',pick?'Read the chosen position in 3D.':'Only x and y enter the steering error.',
      pick?'读取选中的三维位置。':'横向修正只读取 x 和 y。');
    row('hand','h = o[:'+n+']','Read the same components of the hand position.','读取手部位置的相同分量。');
    row('diff','t = p - h',pick?'The original assignment expression keeps t for the gripper test as well.':'Compute the planar error.',
      pick?'原作的赋值表达式保留了 t，手指条件会再次读取。':'计算平面误差。');
    row('move',pick?'d = t * [9, 9, 2]':'d = t * 9',pick?'Horizontal correction has higher gain than vertical correction.':'Multiply the planar error by nine.',
      pick?'水平修正的增益高于竖直修正。':'将平面误差放大九倍。');
    row('grip',pick?'g = t[2] > -.04':'g = o[2] < .08',pick?
      'Close when the chosen point is no more than about 40 mm below the hand. A point higher than the hand also passes.':
      'When the hand drops below 80 mm, send a positive finger command.',
      pick?'所选点低于手部不足 40 毫米时闭合。所选点高于手部也满足条件。':'手部高度低于 80 毫米时发出正向闭合指令。');
    row('action',pick?'return [*d, g]':'return [*d, -.2, g]',pick?'The Boolean becomes 0 or 1 when cast to the actuator format.':
      'The downward command is fixed. Workspace clipping can stop further descent.',
      pick?'转换执行器格式时，布尔值变为 0 或 1。':'下移量固定，工作空间限制可能阻止继续降低。');
  }else if(task==='mw-peg-insert-side'){
    row('approach','a = o[4:7] - o[:3]','First candidate, from the hand to the peg grasp site.','先算从手部到销抓取点的向量。');
    row('insert','b = o[36:] - o[4:7]','Python evaluates the second vector too, from the grasp site to the goal.','Python 也会计算第二个向量，从抓取点指向目标。');
    row('carry','narrow = o[3] < .44','An opening below 44 mm selects the second candidate.','开度小于 44 毫米时选择第二个向量。');
    row('diff','e = (a, b)[narrow]','Use the NumPy Boolean as tuple index 0 or 1 under the original NumPy version.','在原版 NumPy 中，用布尔量作元组下标 0 或 1。');
    row('move','d = e * (1, 9, 9)','Move slowly along the insertion axis. Correct the two cross-axis errors nine times as strongly.','沿插入轴缓移，另两轴的误差按九倍修正。');
    row('action','return (*d, .1)','Apply a constant positive gripper command. The choice depends on measured width.','手指闭合指令恒定为 0.1。实测开度决定使用哪个向量。');
  }else if(task==='mw-drawer-close'){
    row('slice','v = o[2:6]','This slice mixes hand height, opening, handle x and handle y in that order.','连续读取手部高度、开度、把手 x 与把手 y。');
    row('action','return v - .3','Subtract one constant from all four entries. The opening drives the push direction, the handle y drives the fingers.','四项统一减去 0.3。开度控制推入方向，把手 y 控制手指。');
  }else if(task==='mw-drawer-open'){
    row('x','x = o[4]','Use the handle’s x coordinate directly.','直接用把手的 x 坐标控制横移。');
    row('height','h = o[2] * 7','Read and scale hand height.','读取手部高度并乘七。');
    row('y','y = h - 1','As the hand drops below 1/7 m, y reverses and the arm pulls.','手部低于 1/7 米时 y 指令反向，机械臂回拉。');
    row('action','return x, y, -.1, 0','Move down by a fixed command with zero finger control.','向下的指令恒定，手指控制量为零。');
  }else if(task==='mw-door-open'){
    row('left','u = o[[2, 5, 4, 3]]','Read hand z, handle y, handle x and opening.','依次读取手部 z、把手 y、把手 x 与开度。');
    row('right','v = o[[6, 1, 0, 6]]','Read handle z twice, with hand y and x between them.','把手 z 使用两次，中间是手部 y 和 x。');
    row('diff','e = u - v','The vertical error steers x and the lateral error steers z. The handle follows a hinge.','高度差控制横移，横向差控制升降。把手沿门轴转动。');
    row('action','return e * 9','Apply the same gain to movement and finger control.','位移与手指控制使用同一增益。');
  }else{
    const button=task==='mw-button-press-topdown',close=task==='mw-window-close';
    row('left','u = o[4:8]',button?'Read button xyz and the first component of its body quaternion.':
      'MT1 places a zero immediately after the 3D handle position.',button?
      '读取按钮 xyz 和刚体四元数的第一个分量。':'MT1 在把手三维位置后紧跟一个零。');
    row('right','v = o[:4]','Read the hand xyz and normalized opening.','读取手部 xyz 与归一化开度。');
    if(close){
      row('ratio','r = u / v','Divide component by component, including the opening in the fourth position.','逐分量相除。第四项的分母是开度。');
      row('action','return r - 1','Each motion changes sign at a ratio of one. The fourth command holds the fingers open.','比值跨过一时相应方向反转。第四个指令保持手指张开。');
    }else{
      row('diff','e = u - v',button?'The last difference couples orientation and opening.':'The handle’s zero fourth entry makes the finger command non-positive.',
        button?'最后一项由姿态分量减去开度。':'把手的第四项为零，手指指令不会大于零。');
      row('action',button?'return e * 9':'return e * 99',button?'Scale the four differences together.':'Gain 99 often saturates the movement before contact.',
        button?'四个差值一起乘九。':'增益为 99，接触前位移常会达到上限。');
    }
  }
  row('clip','a = clip(float32(action), -1, 1)','Round to float32, then clip each of the four commands.','先转成单精度，再将四个指令分别限制在区间内。');
  row('target','set_xyz_action(a[:3])','Each component moves the mocap target by at most 10 mm. Clip again at the workspace walls.','每轴最多移动 10 毫米。到达工作空间边界后再次裁剪。');
  row('fingers','ctrl = [a[3], -a[3]]','Opposite actuator signs move the two fingers together. The measured opening comes back on the next call.','左右指执行器使用相反的符号。下一次决策会读到新的实际开度。');
  row('physics','mj_step × 5 → mj_forward()','Advance five 2.5 ms steps, refresh the goal site where used and update kinematics. Amber marks the gripper geometry in the contact list at step five. A positive gap can count inside a jaw’s 1 mm margin.','执行五个 2.5 毫秒物理步，按任务要求刷新目标标记及运动学。第五步结束时，接触列表中的夹爪几何体亮起橙光。指面设置了 1 毫米接触边距，正距离也可产生约束。');
  row('sense','obs = env._get_obs()','Rebuild and clip the observation from the simulator. This is what the next call receives.','由仿真状态重新生成并裁剪观测，交给下一次调用。');
  const [formula,en,cn]=judges[task];
  row('success','success = '+formula+' ≤ '+Number(limit.toFixed(4)),en,cn);
  return {lines,guide:{
    title:t('One Python call every 12.5 ms','每 12.5 毫秒一次 Python 决策'),
    summary:t('The live trace expands the original lambda. The first hit in 500 decisions ends the trial. The displayed distance is checked against '+mm(limit)+'.',
      '逐行展开原作的单行程序。500 次决策内首次达标即结束。本项误差上限为 '+mm(limit)+'。'),notes},
    emit(key,value){if(!map.has(key))throw Error('Unmapped expression '+key);return {line:map.get(key),value}}};
}
