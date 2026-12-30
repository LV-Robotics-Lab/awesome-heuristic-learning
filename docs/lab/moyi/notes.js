import {describe as base} from '../copula/notes.js';
export function describe({task},t){
  const common=base({task,revision:'center'},t);
  const keys={},lines=[],notes=[];
  function add(key,code,en,cn){
    const j=common.keys[key];
    keys[key]=lines.length;
    lines.push(code??common.lines[j]);
    notes.push(en?t(en,cn):common.guide.notes[j]);
  }
  const letters=task==='jepa'||task==='disturb',lid=task==='pods',cube=task==='cube';
  const title=t('How do two arms follow a Python generator?','两条机械臂如何按 Python 生成器的计划运动？');
  const summary=t('Each 2 ms call resumes one plan. A new target triggers inverse kinematics. Between targets, the program interpolates or holds the last pose. It reads simulator poses and joint feedback. Open Original to see the Python lines reached in this step.',
    '每 2 毫秒恢复一次计划。目标改变时求逆运动学，中间各步做插值或保持姿态。输入来自仿真位姿和关节反馈。「原始代码」会标出本步实际执行的 Python 行。');
  if(task==='disturb')add('push');
  add('sense','s.p, s.r = p * 1000, R',
    'Read the object centers in meters and 3 × 3 rotations from MuJoCo. Convert centers to millimeters. The readout follows the current object.',
    '读取 MuJoCo 的物体中心坐标和 3 × 3 旋转矩阵。坐标从米转成毫米，读数跟随当前物体。');
  if(!cube){
    add('detect','if j and d[k] > 10:',
      'Compare all centers before and after the reach. d holds the largest absolute change along any single axis for each object. k indexes the largest change. Only the letter tasks act on changes over 10 mm.',
      '对比接近前后所有物体的中心。d 记录每件物体沿单个轴移动的最大距离，k 指向其中变化最大的一件。只有拼字任务会对超过 10 毫米的变化采取行动。');
    if(letters)add('queue','    if k != l: todo.insert(0, (k, 1))',
      'If another letter moved, put it first in the remaining queue. If the current letter moved, approach it again now. Indices 0 to 3 stand for J, E, P and A.',
      '若推走的是另一块，把它排在待办队列首位。若当前目标自己移动了，则立即重新接近。下标 0 到 3 分别指 J、E、P、A。');
  }
  add('solve',cube?'u = F(i, x, y, z, w)':'u = F(i, x, y, z, w, a)',
    'Compute six angles and the jaw opening for arm i. F subtracts the base offset and solves a two-link triangle. The optional angle selects the wrist orientation. The call tree identifies the caller.',
    '为第 i 条手臂求六个关节角和夹爪开度。F 扣除基座偏移，用两段连杆的三角关系求角度。可选的角度参数决定腕部朝向，调用树显示调用者。');
  add('move','U[i] = a + d * (f*f*(3 - 2*f))',
    'M advances the joint targets from a by displacement d. The fraction f = k / N moves from 0 to 1 with zero speed at both ends. L+R moves both arms together. The angle shown is the first joint of the left arm in that case.',
    'M 从 a 沿 d 插值。f = k / N 表示本段进度，首尾速度为零。L+R 表示两臂同时移动，此时角度显示左臂第一个关节。');
  add('wait','yield from range(hold_steps)',
    'When the generator yields from a range, the arm holds its target. Jaw openings can change just before a wait. Joint feedback still updates every 2 ms.',
    '生成器在 range 中等待时保持目标姿态，等待前可能刚修改过夹爪开度。每 2 毫秒仍更新一次关节反馈。');
  add('done','s.phase = "done"',
    'The generator has returned. The same targets remain active while MuJoCo checks for release and settling.',
    '生成器已结束。继续输出最后的目标，等待仿真检查松爪和静置情况。');
  add('idle','next(s.plan, None)',
    'During settling the generator has no more commands. next returns None without entering run again.',
    '静置期间计划已经结束。next 直接返回 None，不再进入 run。');
  add('pd','a += (a - q_arm) * kp - v_arm * kd',
    'Correct both six-joint targets with measured position error and velocity. The gains are fixed. The two gripper targets pass through unchanged. Values below show the corrected first joint on each side.',
    '用实测位置误差和速度修正两侧各六个关节的目标，增益固定，夹爪开度不变。下方显示两侧第一个关节的修正后目标。');
  add('write','d.ctrl[:] = u.ravel()');
  add('physics');
  add('contact');
  add('hold');
  add('judge');
  if(lid)notes[keys.judge]+=t(' An arm must also touch the hinged lid with the bud less than 4 mm from its goal. The lid must end within 4° of closed.',
    ' 还要求机械臂在耳机距目标小于 4 毫米时接触铰接盒盖，最终合盖偏差不超过 4°。');
  return {lines,keys,guide:{title,summary,notes},verdict:common.verdict};
}
