import {describe as workcell} from '../copula/notes.js';

// The guide presents individual policy operations and a shorter description of
// each scoring operation. Original shows the exact Python fed to CPython.
export function describe({task},t){
  const shared=workcell({task,revision:'center'},t);
  const keys={},lines=[],notes=[];
  function add(key,code,en,cn){
    const j=shared.keys[key];
    keys[key]=lines.length;
    lines.push(code??shared.lines[j]);
    notes.push(en?t(en,cn):shared.guide.notes[j]);
  }
  const push=task==='disturb',letters=push||task==='jepa',cube=task==='cube',marker=task==='marker';
  const title=push?t('How does PiPER notice a moved letter?','机械臂怎样发现字母被推走？'):
    cube?t('Can two fixed grasps turn one layer?','两个固定抓取点能否转动一层魔方？'):
    marker?t('How do two markers stand in one cup?','两支笔怎样竖着放进同一个杯子？'):
    letters?t('Which letters need a second pickup?','哪些字母需要再夹一次？'):
    t('How does a horizontal earbud enter a vertical well?','横放的耳机怎样插入竖直的孔？');
  const summary=(cube?t('The cube rests on a stand. A fixed pair of targets brings both grippers to it. Joint feedback keeps the left hand on the core while the right wrist turns one layer.',
    '魔方放在支架上。两爪按固定目标靠近，关节反馈帮助左爪稳住主体，右腕转动一层。'):
    push?t('At hover, PiPER checks how far the current letter moved in the table plane. After A, it checks each letter again along Y. It receives no push signal.',
      '悬停时检查当前字母在桌面内移动了多远。放完 A 后，再按 Y 方向的位置检查每块字母。程序不会收到推力通知。'):
    letters?t('The program visits J, E, P and A twice. Each grasp uses the observed letter rotation and its first stroke. The second pass skips letters within 10 mm along Y.',
      '程序按 J、E、P、A 的顺序检查两遍。抓取点取决于实测朝向和首笔位置。第二遍会跳过 Y 方向误差小于 10 毫米的字母。'):
    marker?t('Each arm grips one marker along its barrel and turns it upright. At hover, the program measures the miss and corrects the descent, with a small allowance for roll.',
      '两条臂各夹一支笔的笔杆并把笔转正。悬停时根据实测偏差修正落点，给笔杆滚动留一点余量。'):
    t('The left arm lifts one earbud, turns its stem upright and corrects the descent at hover. The right arm stays home. The case stays open.',
      '左臂拿起一只耳机，将耳机柄竖直，在悬停时修正落点。右臂留在原位，盒盖保持打开。'))+
    t(' Every 2 ms Python reads MuJoCo state directly. Original highlights the executed source.',
      ' Python 每 2 毫秒直接读取 MuJoCo 仿真状态。「原始代码」显示实际执行的行。');

  if(push)add('push');
  add('observe','s.p, s.R = p, R',
    'Store the simulator’s centers in meters and rotation matrices. The live value shows the current center in millimeters. Q and V read six joints and one finger per arm. The cube branch uses fixed grasp points.',
    '保存仿真器给出的中心坐标（米）和旋转矩阵。读数显示当前物体的三维中心（毫米）。Q 和 V 读取每侧六个关节和一根手指的状态。魔方分支使用固定抓取点。');
  if(letters)add('row','if J and abs(s.p[i,1]-y)<.01: continue',
    'Visit the entire row twice. Skip only if the Y error is strictly less than 10 mm. Signed Y error and the branch taken appear below. A moved letter can be picked again on the second pass.',
    '完整检查两遍字母。只有 Y 方向误差的绝对值小于 10 毫米才跳过。读数显示带符号的偏差和实际分支。已放好的字母若被推走，第二遍可以再夹。');
  if(!cube)add('hover','if abs(start-pos()) > .01:',
    'At the end of the approach, compare the current XY center with the pickup planned earlier. A displacement over 10 mm triggers another approach lasting 240 motion steps and 60 hold steps.',
    '接近结束时对比当前和最初的平面中心。位移超过 10 毫米就重新接近，移动 240 步再保持 60 步。');
  add('solve','ik(base, xy, z, yaw, inset)',
    'Solve the shoulder and elbow triangle in the arm’s local frame, then orient the wrist. A positive inset selects a side grasp. The six displayed joint targets are in radians.',
    '在机械臂的基座坐标系中求肩肘三角形，再定手腕方向。正的 inset 值表示侧向抓取。读数为六个目标关节角，单位是弧度。');
  if(cube)add('pair','q[1][5] = roll',
    'Both arms approach at 170 mm. The right wrist receives −1.58 radians during the turn. The value shows the finger target and right roll. The evaluator independently measures actual motion.',
    '双臂在 170 毫米高度接近。旋转时右腕目标为 −1.58 弧度。读数显示单指目标和右腕目标，评测器独立测量实际转角。');
  if(!cube)add('slip','aim += goal - pos() - .00017*M*side',
    'At hover, shift the wrist target by the measured XY miss. Only markers get an extra signed 0.17 mm adjustment. The displayed correction is applied before the descent.',
    '悬停时根据实测的平面偏差平移手腕目标。只有笔额外加上带方向的 0.17 毫米修正。读数是下降前实际加上的修正量。');
  add('move','yield s.ref+delta*(.5-.5*cos(pi*k/n))',
    'Resume go() once. Cosine interpolation eases the target from its prior pose to the segment endpoint. The display gives the arm, step, duration in steps and first joint angle. L+R shows the left angle.',
    '恢复一次 go()。余弦插值使目标从上一姿态平滑移至本段终点。显示手臂、当前步、总步数及第一关节角。L+R 显示左臂角度。');
  add('wait','yield from [end]*hold',
    'The nested generator holds its endpoint. The targets below are per-finger openings in millimeters. Physical finger motion still depends on contact.',
    '嵌套生成器在终点保持。读数为两爪各自的单指目标开度，单位毫米。手指实际运动仍取决于接触。');
  add('done',"s.phase = 'done'",
    'The motion generator has returned. The evaluator still has to check release and settling.',
    '运动生成器已经返回。评测器还要继续检查松爪及静置情况。');
  add('rest','t = next(s.plan, s.ref)',
    'After the last movement, next returns the stored reference as its default. Feedback remains active for all 175 settling steps.',
    '最后一段运动结束后，next 使用保存的参考值。静置的 175 步仍有反馈控制。');
  add('pd','return (Q + (t-Q)*Kp - V*Kd).ravel()',
    'Use joint angle error and measured speed to compute fourteen actuator targets. Each gripper passes through its target directly. Kp and Kd abbreviate the two literal arrays on line 41. The values shown are the first joint of each arm.',
    '根据角度误差和实测速度计算 14 个执行器目标。夹爪目标直接传递。Kp 和 Kd 是原文第 41 行两个数组的简写。读数显示每条臂的第一个关节目标。');
  add('write','d.ctrl[:] = command');
  for(const key of ['physics','contact','hold','judge'])add(key);
  return {lines,keys,guide:{title,summary,notes},verdict:shared.verdict};
}
