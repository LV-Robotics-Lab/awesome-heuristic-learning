import {names,rules} from './tasks.js';

export function notes({task,kind},t){
  const lines=[],notes=[],ids=new Map();
  function add(key,line,en,zh){ids.set(key,lines.length);lines.push(line);notes.push(t(en,zh))}
  const pair=kind!=='quality';
  add('action','a = next(actions)',
    'Resume the selected Python generator. It knows the task, its own commands and a camera callback. Many actions use only the stored plan. Original highlights the actual yield.',
    '继续运行选定的 Python 生成器。它知道任务名、自己发出的指令，可以调用相机。许多动作只沿用已有计划，原始代码会高亮本次实际的 yield。');
  if(kind!=='timed')add('image','a = next(actions)  # image()',
    'This resume reads at least one 384 × 384 RGB frame. The camera renders the current MuJoCo scene. The inset keeps its capture step until another request.',
    '本次继续执行时，程序读取至少一张 384 × 384 RGB 图。相机根据当前 MuJoCo 场景渲染。小窗标出采样步数，直到下一次读图。');
  if(kind==='timed')add('path','a = next(actions)  # path(image())',
    'A first plan estimates the waiting time. The controller then photographs the ball again and rebuilds the path. It plans for 488 actions before opening.',
    '先估算动作时长，把等待时间留在抓球前。第二次拍球后重算路径，计划先执行满 488 条指令，再由闭合切换至张开。');
  if(task==='StickPull'){
    add('cap','a = next(actions)  # cap(image())',
      'Estimate the cap from a new top view. The observed error drives another bounded correction or ends the correction loop.',
      '再拍俯视图估计瓶盖位置。程序按观测误差继续有限幅的修正，或结束修正。');
    add('tip','a = next(actions)  # tip(...)',
      'A conditional check combines camera rays from views 2, 3 and 4. The tip can be missing when no pair passes the geometry checks.',
      '程序按条件用相机 2、3、4 的射线检查杆尖。没有通过几何检验的配对时，杆尖估计可以为空。');
  }
  if(pair)add('pre','before = visually(camera(4))',
    'The evaluator reads a separate side view immediately before the open command. It measures the projected orange and cyan centroids. No diagnostic goes back to the policy.',
    '张开指令生效前，评测器单独读取一张侧视图，测量橙色与青色区域的投影中心。诊断信息不会反馈给控制器。');
  add('ctrl','apply_action(a)',
    'Clamp the XYZ action, multiply by 10 mm and update the mocap target within the task bounds. The fourth number gives equal and opposite actuator commands.',
    '先限制 XYZ 动作，再乘以 10 毫米并更新任务范围内的动捕目标。第四个数给两个执行器施加大小相等、方向相反的指令。');
  add('physics','mj_step() × 5',
    'Five 2.5 ms solver steps advance gravity, the welded mocap target, the arm and contacts by 12.5 ms. The gripper has to carry the object through physical contact.',
    '每步 2.5 毫秒，连续五步推进重力、焊接约束、机械臂与接触，共 12.5 毫秒。夹爪依赖真实仿真接触搬动物体。');
  add('success','ok = info["success"]',...rules[task]);
  if(pair)add('after','end = visually(camera(4))',
    'Compare the projected gap at step 500 with the pre-release view. A rise of at least 8 pixels and an open-command success form the author’s visual proxy. It cannot prove contact has ended.',
    '比较第 500 步和松爪前的投影距离。增量至少 8 像素、末步达标且指令张开时，作者的视觉代理指标为真。它不能证明物理接触已经结束。');
  add('end','return any(ok), ok[-1]',
    'Always run 500 actions. Any records whether at least one step passed. Final records only step 500. A transient success remains visible even after the object falls.',
    '始终跑满 500 步。曾达标记录是否有任一步满足条件，末步只取第 500 步。物体落下后，先前的短暂成功仍有记录。');
  return {lines,guide:{title:t(...names[task])+' · '+t('When does it count?','哪一步算达标？'),
    notes,summary:t('The original Python actor runs in the browser. Trace rows separate generator resumes from actions, physics and evaluation. The camera is a software renderer and pixels can differ from native EnvPool.',
      '浏览器直接运行原版 Python 策略。追踪行区分生成器继续执行、施加指令、物理与判分。相机采用软件渲染，像素可能与原生 EnvPool 不同。')},
    mark(key,value,hold=0){if(!ids.has(key))throw Error('Missing trace row '+key);return {line:ids.get(key),value,hold}}};
}
