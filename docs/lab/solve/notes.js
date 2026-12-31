// Each entry has one yield site in cell.js, search.js or index.js.
// The listing is a compact view of executed operations. Original shows solve-cell.js.
const phases={
  ready:['Ready','就绪'],approach:['Approach','接近'],align:['Align','对准'],grasp:['Grip','夹紧'],
  lift:['Lift','抬起'],reorient:['Roll','翻转'],steady:['Steady','稳住'],reach:['Reach','就位'],
  engage:['Align tips','对准指尖'],pinch:['Pinch','夹层'],turn:['Twist','转面'],check:['Check','核验'],
  unpinch:['Open','松指'],clear:['Clear','退开'],withdraw:['Withdraw','撤腕'],place:['Place','放下'],
  release:['Release','松爪'],retract:['Retract','撤回'],reset:['Home','回位'],settling:['Rest','静置'],
  done:['Done','结束']
};
const reasons={
  'Layer missed its target':'该层未通过转面核验',
  'Layer slipped after release':'松爪后转层滑移',
  'Regrasp did not present requested layer':'换抓未能摆正目标层',
  'Arm touched the table':'机械臂接触桌面',
  'Arms collided':'两臂碰撞',
  'MuJoCo solver warning':'物理求解器警告',
  'Non-finite physics state':'物理状态异常',
  'Time limit':'达到时间上限',
  'Release checks failed':'未通过释放与静置检查'
};

export function explain(spec,t){
  const lines=[],notes=[],keys=new Map();
  function row(id,code,en,cn){
    if(keys.has(id))throw Error('Duplicate six-face operation '+id);
    keys.set(id,lines.length);
    lines.push(code);
    notes.push(t(en,cn));
  }
  function at(id,value){
    const line=keys.get(id);
    if(line===undefined)throw Error('Missing six-face operation '+id);
    return {line,value};
  }
  const warnings={
    blind:t('The position input is held at the table center.','把抓取位置输入固定为桌面中心。'),
    wrist:t('Right wrist roll is commanded to zero.','右腕滚转指令固定为零。'),
    open:t('The right gripper is commanded to stay open.','右爪始终收到张开指令。')
  };
  const mode=spec.fault?warnings[spec.fault]:spec.mix?
    t('The arms first scramble the cube. Search starts only after they set it down and let go.',
      '机械臂先打乱魔方，放下并松开后才开始搜索解法。'):
    t('The initial sticker pattern is scrambled before the first physics step.',
      '第一个物理步开始前，贴面已按打乱序列重新排列。');
  const title=spec.fault?t('What happens when a command or observation is wrong?','观察或指令出错会怎样？'):
    t('What counts as a face turn?','怎样才算转动了一面？');
  const summary=mode+' '+t('Two PiPER arms use simulated poses and joint feedback. Six passive hinges model layer rotation. The sticker permutation changes only after measured contact and rotation pass the checks. This separate experiment has no 5 KB limit.',
    '两台 PiPER 使用仿真位姿与关节反馈。六个无驱动铰链模拟转层，接触与转角达标才更新贴面排列。这项独立实验不受 5 KB 限制。');
  row('search','const start = side(stickers), goal = side(solved)',
    'Start two searches from the current stickers and the solved pattern. The 54 symbols follow U, R, F, D, L, B in nine-cell groups. Only the current pattern enters the solver.',
    '从当前贴面和复原图案分别搜索。54 个符号按上、右、前、下、左、后排列，每面九格。搜索器只接收当前贴面图案。');
  row('expand','a.front = next',
    'Expand one breadth-first frontier at a time. Skip a second turn of the same face. Values show depth, new frontier size and both visited-set sizes. A half turn costs one move.',
    '两侧交替扩展一层，跳过连续转动同一面的分支。数值依次是深度、新一层状态数和两侧已访问状态数。半圈也算一步。');
  row('join','left.concat(right.slice().reverse().map(inverse))',
    'When both searches reach the same pattern, reverse and invert the path from the goal. A prime means counterclockwise as seen from outside. The solver searches up to eight turns.',
    '两侧到达相同图案时，把从目标出发的路径倒序并反向，再接到前半段。撇号表示从面外侧看逆时针。搜索上限为八次转面。');
  row('solution','moves.push(...path)',
    'Add the computed solution to the physical work list. In robot scramble mode this happens during reset once the cube rests on the table for 100 ms.',
    '把现场算出的解法加入待执行序列。机械臂打乱模式下，在回位阶段确认魔方在桌上已静置 100 毫秒后执行搜索。');
  row('observe','state = d.qpos.slice(), v = d.qvel.slice(0,16)',
    'Copy 29 positions, 16 robot velocities and the free body pose. The readout starts with cube XYZ in millimeters and the first row of its rotation matrix. No camera is involved.',
    '复制 29 个位置量、16 个机器人速度量及魔方主体位姿。数值先列出以毫米计的魔方中心，再列旋转矩阵首行。该程序不使用相机。');
  if(spec.fault==='blind')row('blind','p = [[0, 0, .03]]',
    'This published negative control replaces the pickup position only. The cube still starts at +21 mm and +22 mm.',
    '作者的负对照只替换抓取点读数。物理魔方仍从偏移 +21 毫米、+22 毫米的位置出发。');
  row('pickup','const move = moves[index]',
    'At each new pickup read the actual pose again. A roll can require another pickup before the same requested face is reachable.',
    '每次换抓都重新读取位姿。若要先翻转整块魔方，下次抓取仍以同一面为目标。');
  row('axis','axis = world(M, normals[face])',
    'Transform the chosen face normal into the world frame. A nearly vertical layer uses the left arm to hold the core. The final number gives the whole-cube roll in quarter turns.',
    '把目标面的法向变换到世界坐标。法向近乎竖直时左臂夹住主体。末项给出整块魔方需翻转几次四分之一圈。');
  row('top',"body('grasp', 100, z, closed, pre)",
    'Queue an overhead approach and grip with the right hand. The wrist accounts for the measured yaw. The two grippers have different mounting heights.',
    '安排右手从上方接近并夹住主体。手腕补偿测得的偏航角，两台机械臂的安装高度不同。');
  row('side','pickup = sidePickup(bases[0], x, y, z + .0038, direction)',
    'The left hand approaches from the side. Three iterations correct the wrist offset so its tips align with the measured cube orientation.',
    '左手从侧面接近。逆运动学迭代三次补偿手腕偏移，让指尖对准实测的魔方朝向。');
  row('lift',"body('lift', 205, high, closed, 0)",
    'Queue a 410 ms lift. These are planned joint targets. Actual motion starts when the engine steps.',
    '安排 410 毫秒的抬升。此时生成关节目标，物理求解推进时机械臂才移动。');
  row('roll',"body('reorient', abs(orient) === 2 ? 485 : 315, high, closed, post)",
    'Roll the entire cube, set it down, then grip it again. Turning the body alone never permutes stickers. The trace shows the planned wrist rotation.',
    '翻转整个魔方，放下后重新抓取。整块翻转不会改变贴面排列。这里显示计划中的手腕转角。');
  row('layer','delta = -turns(move) * Math.PI / 2',
    'Choose the other arm to twist the presented layer. Clockwise rotation is negative around the outward normal. A half turn requires −180°.',
    '另一臂负责拧动已摆正的层。以外法向为轴，顺时针转角为负，半圈目标为 −180°。');
  row('twist',"layer('turn', turns(move) === 2 ? 545 : 345, .020, closed, last)",
    'Queue the reach, pinch, twist, check and withdrawal. Quarter turns take 345 steps and half turns 545. The gripper must produce the rotation through contact.',
    '安排接近、夹层、转动、检查和撤回。四分之一圈用 345 步，半圈用 545 步。夹爪通过接触让该层转动。');
  row('queue',"go('reset', abs(post) > 2 ? 325 : 190, hold, home[hold], open)",
    'The holding arm places the cube on the table, opens and returns home. The values show the queued segment count and duration for this pickup.',
    '夹住主体的手把魔方放回桌上，张开后回位。数值显示本次抓取排定的动作段数和时长。');
  row('segment','q = target + (start - target) * r*r*(3 - 2*r)',
    'Use the remaining fraction r of the current segment for smooth joint interpolation. The counter advances once per 2 ms. Grip commands follow the scheduled opening.',
    '按当前动作段剩余比例 r 平滑插值关节目标。每 2 毫秒推进一次，夹爪开度取当前动作段的设定。');
  row('feedback','ctrl.push(a + P[k]*(a-state[j*8+k]) + D[k]*(u-v[j*8+k]) + F[k]*u)',
    'Joint control adds position error, velocity error and desired velocity feedforward. u is the target change times 500. The output contains six angles and one opening per arm.',
    '关节控制使用位置误差、速度误差及目标速度前馈。目标角度变化乘以 500 得到 u。每臂输出六个角度和一个夹爪开度。');
  if(spec.fault==='wrist')row('wrist','cmd[12] = 0',
    'This negative control replaces the right wrist roll command before the actuator write.',
    '负对照在写入执行器前，把右腕滚转指令改为零。');
  if(spec.fault==='open')row('open','cmd[13] = .035',
    'The second gripper receives a fixed opening of 35 mm throughout this negative control.',
    '这组负对照始终把右手夹爪的开度指令设为 35 毫米。');
  row('write','d.ctrl.set(cmd)',
    'Write 14 position commands to the PiPER actuators. None of them drives a cube hinge or directly moves the free body.',
    '向 PiPER 的执行器写入 14 路位置指令。指令不直接控制魔方铰链或主体位姿。');
  row('physics','mj.mj_step(model, d)',
    'Advance MuJoCo 3.3.8 by 2 ms. The world has six frictional hinges, fingertip pads and a table envelope. Corner interlocking and jamming are omitted. The value shows simulation time and the number of contacts.',
    'MuJoCo 3.3.8 推进 2 毫秒。模型含六个带摩擦的铰链、指尖接触面和桌面支撑包络，省略角块机械互锁和卡滞。数值为仿真时间和接触数。');
  row('load','loaded = c.efc_address >= 0 && forces[c.efc_address] > .002',
    'Check normal force every 10 ms. Four bits indicate pads bearing more than 2 mN on the designated core or layer. 1111 means all four. Table support is checked separately.',
    '每 10 毫秒检查法向力。四位数字表示指垫在指定主体或转层上的受力是否超过 2 毫牛，1111 表示四指均受力。另行检查桌面支撑。');
  row('rest','rest = quiet && table && !status.some(Boolean) ? rest + (count % 5 || 5) : 0',
    'Time accumulates only while the table supports the cube, the grippers are clear and every cube velocity component is below 0.01 in magnitude.',
    '仅当魔方受桌面支撑、夹爪已离开且魔方各速度分量绝对值均小于 0.01 时累计静置时长。');
  row('travel','if (held && t.wasHeld) t.travel += a - t.previous',
    'Two consecutive samples must show all four contacts, height above 70 mm and no table support. Count signed layer travel in these loaded intervals only.',
    '相邻两次采样都须四指受力、魔方高于 70 毫米且脱离桌面。只累计这些区间里的有符号转角。');
  row('accept','stickers = rotate(stickers, t.move)',
    'During check require 500 ms of loaded intervals, travel error below 5% and final angular error below 0.022 rad. Only then change the sticker permutation and record the turn.',
    '核验时要求累计有效夹持至少 500 毫秒、受力转角误差小于 5%、最终角误差小于 0.022 弧度。达标才更新贴面排列并记录转面。');
  row('slip','if (faceError > 2) failed = "Layer slipped after release"',
    'At placement and return check all six hinges against their accepted targets. More than 2° drift on any layer ends the trial.',
    '放置及回位时，对照已确认的目标角检查六个铰链。任一层偏差超过 2° 即判失败。');
  row('settle','doneTicks = policy.phase === "done" ? doneTicks + 1 : 0',
    'After all commands, allow another 175 physics steps before the final check. Contact and velocity tests continue.',
    '动作队列结束后继续推进 175 个物理步才做最终判定。此时仍检测接触和速度。');
  row('verdict','passed = cell.success',
    'Require the exact solved pattern, completed turns, open grippers, a quiet cube back on the table for 300 ms and less than 2° residual error. Early faults fail immediately.',
    '要求贴面完全复原、转面全部达标、夹爪张开、魔方在桌上静置至少 300 毫秒且残余偏差小于 2°。出现故障则提前判失败。');
  return {lines,keys,at,guide:{title,summary,notes},arm:j=>j?t('Right','右臂'):t('Left','左臂'),
    phase:s=>phases[s]?t(...phases[s]):s,table:t('Table','桌面支撑'),free:t('Off table','离桌'),
    verdict:r=>r.passed?t('Solved','复原'):t(r.reason,reasons[r.reason]||r.reason)};
}
