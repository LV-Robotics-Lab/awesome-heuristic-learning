import {describe as evaluator} from '../copula/notes.js';

const stages={
  start:['Start','开局'],init:['Start','开局'],approach:['Approach','接近'],descend:['Lower','下降'],
  recover:['Retarget','重新接近'],grasp:['Grip','夹住'],lift:['Lift','提起'],transfer:['Transfer','转移'],
  place:['Place','放置'],release:['Open','松爪'],raise:['Raise','抬起'],return:['Return','返回'],
  rotate:['Rotate','转正'],carry:['Carry','搬运'],insert:['Insert','插入'],seat:['Seat','压入'],
  retreat:['Withdraw','撤回'],retract:['Retract','撤回'],home:['Home','回位'],center:['Center','居中'],
  turn:['Turn','转动'],done:['Settle','静置']
};
export const stage=(key,t)=>t(...(stages[key]||stages.start));

// These rows summarize observed operations. Original shows the unchanged
// 10,333-byte code recovered from the Latin-1 submission. No evaluator text
// is inserted into the policy.
export function describe({task},t,program){
  const source=program.split('\n');
  const last=line=>source[line-1].split(';').at(-1);
  const shared=evaluator({task,revision:'center'},t);
  const keys={},lines=[],notes=[];
  function add(key,code,en,cn){
    const j=shared.keys[key];
    keys[key]=lines.length;
    lines.push(code??shared.lines[j]);
    notes.push(en?t(en,cn):shared.guide.notes[j]);
  }
  const push=task==='disturb',letters=push||task==='jepa',cube=task==='cube',marker=task==='marker';
  const title=push?t('Who notices the push?','谁发现字母被推走了？'):
    cube?t('How far can the arms recenter the cube?','双臂最多能把魔方移回多少？'):
    marker?t('Can each arm keep to its own marker?','两条臂能否只接触自己的笔？'):
    letters?t('Which letters need a second pickup?','哪些字母需要再夹一次？'):
    t('Where does the earbud change direction?','耳机在哪里改变方向？');
  const summary=(cube?t('The first measured cube pose sets both grasp points. A small correction brings the cube closer to center before the right wrist turns one layer.',
    '用第一帧实测魔方位姿计算左右抓取点。双爪略微调整中心，再由右腕转动一层。'):
    push?t('During approach the simulator pushes a letter. The arms receive no warning. Watch the displacement test and the final check of the row.',
      '接近时仿真器会推动一块字母。程序不会收到通知。观察悬停时的位移检测以及最后的整排复查。'):
    letters?t('Measure each letter before lifting and correct its orientation on the way to the goal. The last check allows up to three more pickups.',
      '逐个测量字母，夹起后在途中修正朝向。末轮检查允许再夹取最多三次。'):
    marker?t('The left arm inserts the first marker and the right arm follows. The simulator checks each loaded finger, including contact with the other marker.',
      '左臂先插第一支笔，右臂再插第二支。仿真器检查每根受力手指，包括是否碰到了另一支笔。'):
    t('The left arm turns one earbud upright above an open case. A midpoint rotation smooths the transfer before four short descent segments.',
      '左臂在打开的盒子上方将一只耳机转正。中途过渡姿态让转移更平滑，随后分四段下降。'))+
    t(' Python receives MuJoCo state every 2 ms. Original shows the verified 10,333 B program inside the 4,564 B file.',
      ' Python 每 2 毫秒接收 MuJoCo 状态。「原始代码」显示从 4,564 字节文件中校验解出的 10,333 字节程序。');
  if(push)add('push');
  add('sense','step(q, v, p, R)',
    'Enter the selected Python controller with read-only joint positions, velocities and object poses. The display samples one input center in millimeters. Each task uses a different subset of the arrays.',
    '用只读的关节位置、速度和物体位姿调用对应控制器。显示一个输入物体的中心坐标（毫米）。每个任务读取的数组内容不同。');
  if(letters){
    add('drift','displacement > 0.008',
      'At hover, compare the letter’s measured 3D center with the approach observation. Above 8 mm the arm makes another approach. The next motion shows which branch ran.',
      '到达悬停点时，对比字母现在与刚接近时的三维中心。超过 8 毫米就重新接近。下一段动作显示实际分支。');
    add('revisit','begin(q, p, R)',
      'After the first pass, check every center within 4.5 mm and two rotation entries above 0.999 and 0.998. Start with the first miss, at most three times.',
      '第一轮后检查每个中心误差是否小于 4.5 毫米，两个旋转分量是否超过 0.999 和 0.998。从首个不合格项重新开始，最多三次。');
  }
  if(letters||marker)add('align','align(…) → wrist target',
    marker?'Measure the marker axis and wrist offset again. Rotate the offset to the upright frame, then add it to the current approach or seating target.':
      'Rotate the measured grasp offset into the goal frame and add 3 mm of height. Recompute above the destination before lowering.',
    marker?'再次测量笔轴和手腕偏移。将偏移转到竖直坐标系，再加到悬停或入杯目标上。':
      '把实测抓取偏移转到目标坐标系，并增加 3 毫米高度。到达目标上方后再次计算。');
  add('solve','IK.solve(arm, xyz, R, q0)',
    'Use MuJoCo forward kinematics and Jacobians on a separate data object. Damped least squares updates six joint angles within limits. The value shows the six returned targets in radians.',
    '在独立的数据对象上调用 MuJoCo 正运动学和雅可比矩阵。阻尼最小二乘在限位内迭代六个关节角。显示返回的六个目标值（弧度）。');
  if(letters)add('motion','motion(phase, goal, T, q)',
    'Record the arm, endpoint and duration. Cubic interpolation covers the move in the first 70% of this segment, then holds the endpoint.',
    '记录使用的手臂、终点和时长。三次插值在前 70% 时间内完成动作，随后保持终点。');
  else if(marker)add('plan','plan(Q, P, R)',
    'Plan the next stage using the measured marker and arm poses. The same arm lifts, rotates, inserts, seats three times and releases before returning home.',
    '根据实测笔和关节位姿规划下一段。同一条臂完成提起、转正、插入、三次就位、松开和回位。');
  else if(cube){
    add('path',last(133),
      'Keep a 1.8 mm dead zone around the goal and limit the XY correction to 3.4 mm. Plan both grasps, the right wrist roll and both retreat poses once.',
      '目标附近保留 1.8 毫米死区，平面修正最多 3.4 毫米。一次算出双手抓取、右腕旋转和撤回目标。');
    add('turn',last(136),
      'Blend joint targets C and F by a cubic fraction P. At segment entry, show its number, duration parameter in steps and the right wrist endpoint in radians. The left gripper stabilizes the core.',
      '按三次曲线比例 P 混合关节目标 C 和 F。进入各段时显示段号、时长参数（步数）和右腕终点角度（弧度）。左爪稳定魔方主体。');
  }else{
    add('arc','move(midpoint, U @ Vh, …)',
      'Combine the measured wrist orientation and goal orientation with an SVD. Enter the move to a midpoint at 135 mm height. The value is its actual position.',
      '用奇异值分解融合实测手腕朝向和目标姿态。进入高度 135 毫米的中间点动作。读数为实际目标坐标。');
    add('yield','target, finger = next(sequence)',
      'Resume move or hold. Each suspension returns six left joint targets and one finger opening. The first angle and opening appear below. The right arm stays home.',
      '恢复移动或保持动作的生成器。每次暂停返回左臂六个关节目标和单指开度。显示首个关节角和开度。右臂留在原位。');
  }
  add('pd','return command',
    (letters?'Use measured angle and speed to track the chosen arm trajectory. ':
    marker?'Add bounded integral correction and velocity damping to each reference. ':
    cube?'Use joint feedback during approach, centering and withdrawal. Other phases follow the interpolated path. ':
    'Clip left-arm targets to the joint limits after applying the error and bounded integral correction. ')+
    'Show each arm’s first command in radians.',
    (letters?'使用关节角度和速度跟踪当前轨迹。':marker?'用有界积分和速度阻尼修正参考关节角。':
    cube?'接近、居中和撤回时使用关节反馈，其余阶段沿插值路径运动。':'按角度误差和有界积分修正左臂目标，再按关节限位截断。')+'显示两臂第一关节的指令（弧度）。');
  add('write','d.ctrl[:] = command');
  add('physics','mj_step(m, d)',
    'Advance the simulation by 2 ms and check solver warnings and finite state. The next row checks collisions and loaded fingers.',
    '仿真推进 2 毫秒，检查求解器警告和非有限值。下一行再检查碰撞和手指受力。');
  if(marker)add('contact','mask = loaded_fingers(d.contact, d.efc_force)',
    'A finger counts above 0.002 N. Bits 1 and 2 belong to the left hand, 4 and 8 to the right. Any right bit on marker 1 or left bit on marker 2 immediately ends the trial.',
    '指尖受力超过 0.002 牛时记录。左爪标记为 1、2，右爪为 4、8。右爪碰第一支或左爪碰第二支就立即结束试验。');
  else add('contact');
  for(const key of ['hold','judge'])add(key);
  const verdict=r=>r.reason==='wrong arm on marker'?
    t(r.reason,'另一臂碰到笔'):shared.verdict(r);
  return {lines,keys,guide:{title,summary,notes},verdict};
}
