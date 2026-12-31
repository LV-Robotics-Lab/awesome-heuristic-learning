import {describe as evaluator} from '../copula/notes.js';

const stages={
  ready:['Ready','就绪'],approach:['Approach','接近'],lower:['Lower','下降'],
  recover:['Retry','重试'],grasp:['Grip','合爪'],lift:['Lift','提起'],transfer:['Transfer','转移'],
  place:['Place','放置'],release:['Open','松爪'],return:['Return','返回'],retract:['Pull back','撤回'],home:['Home','回位'],
  turn:['Turn','转动'],done:['Settle','静置'],rotate:['Rotate','转正'],align:['Align','对准']
};
export function stage(key,t){return stages[key]?t(...stages[key]):key}

export function describe({task,revision},t){
  const shared=evaluator({task,revision:'center'},t);
  const keys={},lines=[],notes=[];
  function add(key,code,en,cn){
    const j=shared.keys[key];
    keys[key]=lines.length;
    lines.push(code??shared.lines[j]);
    notes.push(en?t(en,cn):shared.guide.notes[j]);
  }
  const push=task==='disturb',letters=push||task==='jepa',cube=task==='cube',marker=task==='marker',v2=revision==='v2';
  const title=cube?t('How long do both grippers hold the cube?','转动时双爪同时夹住了多久？'):
    push?t('What happens after the push?','字母受到推力后，机械臂怎么调整？'):
    letters?t('Where can two fingertips fit?','两片指尖能夹住笔画的哪个位置？'):
    marker?t('Which arm handles each marker?','哪只手负责哪支笔？'):
    t('How does the wrist correct a slip?','手腕如何补偿耳机滑移？');
  const summary=(cube?t(
    'Switch programs on the same cube layout. Each controller sets its own starting wrist angles. The first aims at fixed points and closes for 190 steps. The second follows the measured cube axes and closes for 240. Both use a 700-step turn. A loaded grip on both sides must last at least 540 of those steps.',
    '两版使用相同的魔方开局，各自设定手腕初始角度。初版按固定坐标夹取，合爪 190 步。新版依据实测魔方坐标轴，合爪 240 步。两版均用 700 步转动，至少 540 步需要左右夹爪同时受力。'):
    push?t('The environment pushes one letter for 110 ms. A shift above 13 mm can cancel the approach. A displaced, previously placed letter must be noticed when the row is checked again.',
      '环境给一个字母施力 110 毫秒。位移超过 13 毫米可中止正在进行的抓取。若被推走的是已放好的字母，程序需要在重查整排时发现它。'):
    letters?t('The first program targets the first stroke. The second checks clearances against the actual boxes, keeps up to three grip points, and tests lift height before moving sideways.',
      '初版瞄准第一笔。新版用实际碰撞盒检查指尖间隙，最多保留三个抓点，横移前核对抬升高度。'):
    marker?t('The left gripper starts with the first marker. The right follows with the second. Either arm touching the cup, or gripping the wrong marker, ends the run.',
      '左手先插第一支笔，随后右手插第二支。碰杯或夹错笔都会结束本局。'):
    t('Before lowering, the controller estimates how far the earbud has moved relative to the wrist. The corrected descent has multiple short segments.',
      '下降前，控制器重新测量耳机相对手腕的位置，按修正后的目标分段下降。'))+
    t(' The original Python reads simulator poses and joint state every 2 ms. Step shows the operations recorded in that call. The robot moves at mj_step. Select Original to follow the Python lines.',
      ' 原始 Python 每 2 毫秒读取仿真物体位姿和关节状态。单步显示这次调用内记录的操作。到 mj_step 才推进机械臂。切换至「原始代码」可核对执行行。');
  if(push)add('push');
  add('sense','step(q, v, p, M)',
    'The Python method receives read-only positions, velocities, object centers and rotation matrices. The displayed center is one of these observations, in millimeters.',
    '传给 Python 方法的是只读关节位置、速度、物体中心和旋转矩阵。显示其中一个物体的中心，单位为毫米。');
  if(cube)add('slide',v2?'grasp = center + frame[:, 0] * offset':'GL, GR = [-.038, 0, .17], [.043, 0, .17]',
    v2?'Each arm offsets its target along the measured hinge axis. The right wrist turns about this local axis and keeps its rotation during retreat.':
       'Both hands aim at fixed world positions. The right wrist rotates about world X and returns to its original orientation as it retracts.',
    v2?'两爪沿实测转轴相对中心偏移。右腕绕局部轴旋转，撤回时保留转角。':'双手按世界固定坐标取点。右腕绕世界 X 轴转动，撤回时回到原方向。');
  if(letters){
    add('drift','norm(p[i] - src) > 0.013',
      'During approach, lowering or grasp, measure the active letter against its position at planning time. Above 13 mm the pending moves are discarded.',
      '在接近、下降或合爪时，比较当前字母与规划时的位置。超过 13 毫米就丢弃待执行的动作。');
    if(v2){
      add('clear','points = _letter_candidates(i)',
        'Use MuJoCo distances between the finger pad and each stroke at the opening and release gaps. Keep up to three points with at least 0.75 mm clearance.',
        '在张开和松爪两种间距下，计算指垫与每个笔画的 MuJoCo 距离，最多保留三个间隙至少 0.75 毫米的抓点。');
      add('height','p[i, 2] - src[2] < 0.05',
        'At the end of the lift, check how far the object itself rose. Below 50 mm, reopen the hand and retry from home.',
        '抬起结束时检查字母本身的高度变化。小于 50 毫米就松手回位，准备重试。');
    }
    add('stroke','px = x + u*cos(yaw) - v*sin(yaw)',
      'Rotate the grip offset from the letter frame into the world frame. The display shows the offset before rotation.',
      '将字母局部抓点变换到世界坐标。显示变换前的两个偏移量。');
  }
  if(marker)add('marker','Gpick[:2] = p[i, :2] + 0.025 * axis[:2]',
    'Approach 25 mm from the marker center along its axis. Rotate to vertical over the cup. The left hand must handle the first marker.',
    '沿笔轴从中心偏移 25 毫米夹取，到杯口上方转为竖直。第一支必须由左手操作。');
  if(task==='pods')add('anchor','Gfin = Gcur + (pdes - p[0])',
    'Forward kinematics gives the wrist position. Correct its remaining descent by the measured earbud error. The display shows the correction.',
    '用正运动学求出手腕位置，再把实测耳机误差加到下降目标上。显示的是修正量。');
  add('ik','qT, score = _ik_best(arm, pos, Rd)',
    'The Python solver repeatedly computes a Jacobian in a separate MuJoCo data object. A damped least-squares update adjusts the six arm joints. The residual combines translation and orientation terms.',
    'Python 在独立的 MuJoCo 数据中反复计算雅可比矩阵。阻尼最小二乘更新六个关节。显示的残差同时含位置与方向两项。');
  add('queue','self._plan()',
    'The planner builds a list of feasible motions for this task. The queue is built from the present observation. The number shows queued segments before the first one is removed.',
    '规划器按当前观测构造可行动作列表。显示的是取出第一段动作之前的队列长度。');
  add('motion','self._begin(self.queue.pop(0))',
    'A new segment starts with a target, gripper gap and number of steps. L and R indicate which arm moves. The cube uses both.',
    '取出一段动作，记录目标、夹爪间距与步数。L、R 表示左右臂，转魔方时两臂同时动作。');
  add('smooth','sm = r * r * (3 - 2 * r)',
    'Interpolate the joint targets within the active segment. The displayed fraction is a simulation step and the percentage is the smooth interpolation weight.',
    '在当前动作段内平滑插值关节目标。分数显示当前步与总步数，百分比为平滑插值权重。');
  add('control','ctrl = qs + KP*(qs-qa) + KD*(u-va) + u*FF',
    'Combine joint error, velocity feedback and feedforward motion. The 14 actuator targets include both finger gaps. The display shows joint 1 on each side.',
    '合并关节误差、速度反馈和速度前馈。返回的 14 个执行器目标包含两侧指间距。显示两侧第一关节的指令。');
  add('write','d.ctrl[:] = out',
    'Write the returned targets. The simulation has not moved yet. The two displayed values are the finger gaps in meters.',
    '把返回值写入电机目标。此时仿真还未推进。显示的是左右手指间距，单位为米。');
  for(const k of ['physics','contact','hold','judge'])add(k);
  return {keys,lines,guide:{title,summary,notes},verdict:shared.verdict};
}
