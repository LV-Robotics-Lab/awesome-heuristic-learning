// Executable statements, titles and explanations share stable keys. Each
// trace row is emitted at the corresponding call site in policy.js or trial.js.
const reasons={
  'lid not closed by arm after insertion':'入盒后机械臂未合盖',
  'push target not placed':'受推字母还未归位','non-finite command':'指令非有限值',
  'solver warning':'求解器警告','non-finite state':'状态非有限值','arm collision':'双臂碰撞',
  'arm touched cup':'机械臂碰到杯子','arm touched case':'机械臂碰到耳机盒','unstable base':'魔方主体不稳',
  'wrong arm on marker':'机械臂拿错笔','not released':'未松爪','marker off cup floor':'笔帽未触及杯底',
  'not retracted':'夹爪未撤离','not settled':'物体尚未静止','timeout':'超时','right layer not restored':'右层未复原',
  'face turn or bimanual grip':'转角、双爪夹持或位置不合格','missing two-finger lift':'双指抬升不足',
  'letter pose':'字母位姿偏差','missing disturbance or recovery':'扰动或恢复不合格','marker not upright in cup':'笔未在杯内竖直放稳',
  'missing sequential insertion':'插笔顺序不符','stem not touching well floor':'耳机柄未触底','earbud not seated':'耳机未入槽'
};
export function verdict(r,t){
  return r.passed?t('Pass','通过'):t(r.reason,reasons[r.reason]||r.reason);
}

export function describe({task,revision,force,flip},t){
  const lines=[],notes=[],keys={};
  const cube=task==='cube',pen=task==='marker',bud=task==='pods',push=task==='disturb';
  const fixed=revision==='fixed',center=revision==='center';
  const letters=!cube&&!pen&&!bud;
  const add=(id,statement,en,cn)=>{
    if(Object.hasOwn(keys,id))throw Error('Repeated PiPER trace key');
    keys[id]=lines.length;
    lines.push(statement);notes.push(t(en,cn));
  };
  let title,summary;
  if(push&&force)add('push',`disturb(d.xfrc_applied, phase, i, scale=${force}, flip_y=${flip?'True':'False'})`,
    'The evaluator scales both components of a 110 ms push. Flip Y reverses only its Y component. The controller receives no warning. The arrow marks the applied direction and fades until displacement is measured at 360 ms.',
    '评测器将水平推力的两个分量同时缩放，持续 110 毫秒。反转 Y 只改变 Y 分量的符号。策略不会提前获知推力。箭头显示施力方向，随后淡出，直到第 360 毫秒测量位移。');
  else if(push)add('push','disturb(d.xfrc_applied, phase, i)',
    'The evaluator checks the trigger before each command. It pushes for 55 physics steps. At step 180 after the push starts it measures displacement and clears the old grip and lift credit for that letter. The policy receives no alert.',
    '评测器在每条指令前检查触发条件，水平推力持续 55 步。从推力开始计 180 步时，测量位移并清除该字母以前的夹持和抬升记录。程序不会收到扰动通知。');
  if(letters){
    title=push?t('How does the arm recover after a push?','字母被推走后怎样补救？'):t('Which letter should the arm pick next?','先拿哪个字母？');
    summary=push?t('The evaluator can displace an active or already placed letter. An active pickup may be abandoned mid-approach. A previously placed letter returns to the work list when its pose is checked again.',
      '评测器会推正在抓取或已经归位的字母。当前目标偏移会让机械臂中止抓取，先前归位的字母偏移后则在下一轮检查时重新进入待办列表。'):
      t('Each letter is a free body made of collision bars. The policy reads simulated body positions, rotations, known goals and the first stroke of each letter. It does not use a camera.',
        '每个字母由有碰撞的笔画组成，能自由运动。程序读取仿真中的位置、朝向、已知目标和首笔参数，不使用相机。');
    add('check','moved = norm(p[i] - src) > .013',
      'During approach, lowering and grasp, compare the current 3D position with the one used to plan the pickup. The threshold is 13 mm.',
      '在接近、下降和夹取时，检查当前位置与规划时记录的三维位置相距是否超过 13 毫米。');
    add('recover','if moved: queue = recovery(above, home)',
      'Replace the remaining pickup plan and reopen the gripper. Once lowering has begun, retreat to the point above the pickup before returning home.',
      '清空尚未执行的抓取动作并松开夹爪。若已开始下降，先退到抓取点上方再回到初始姿态。');
  }
  if(cube){
    title=t('What changes after the cube moves 5 mm?','魔方移开 5 毫米后会怎样？');
    summary=fixed?t('The original controller uses a fixed grip even if the cube moves. Its six arm joints per side still have feedback. Compare the same start with Measured and Centered.',
      '初版使用固定抓取点，魔方移位也不会改动。每侧六个机械臂关节仍有反馈。可用相同起点比较测量版和居中版。'):
      center?t('The current policy measures the cube once and plans both arms together. After grasping, both hands move halfway toward the target. The stand stays fixed. The test turns only the right layer by 90°.',
        '新版程序只测量一次魔方位置，同时规划双臂。夹紧后双手向目标移动一半距离，支架保持不动。此任务只需把右层转回 90°。'):
      t('This version measures the pickup but turns the cube there. The evaluator also requires the released cube to finish within 4 mm of the fixed goal.',
        '测量版在实测位置抓取并直接转动。评分还要求松爪后魔方停在距固定目标 4 毫米以内。');
    add('position',fixed?'x, y, z = 0, 0, .17':'x, y, z = p[0]',
      fixed?'These coordinates are hard-coded. The target is 170 mm above the table.':'Read the simulator’s cube origin in meters, once at planning time. All queued poses use this sample.',
      fixed?'这些坐标写死在程序里，目标位于桌面上方 170 毫米。':'规划时读取一次仿真中的魔方原点，单位为米。整个动作队列基于这次读数。');
    if(!fixed)add('align',"go('align', 180, pair(0, (-.1, .1)))",
      'Inverse kinematics computes six joint targets for each arm. Both hands line up 100 mm to either side of the measured cube.',
      '逆运动学为每条臂计算六个关节目标。两手先在实测位置左右各 100 毫米处对齐。');
    add('approach',"go('approach', 280, pair())",
      'Queue both open grippers at offsets −16 mm and +21 mm, one around the core and one around the right layer.',
      '双爪张开，分别对准 −16 毫米和 +21 毫米的偏移点，左手夹主体，右手夹右层。');
    add('grasp',"go('grasp', 160, pair(), 0)",
      'Command zero opening for 320 ms. Contact forces between the pads and cube determine the grip.',
      '目标开度设为零并维持 320 毫秒。抓握依靠指垫和魔方之间的接触力。');
    if(center){
      add('midpoint','x, y, z = (p[0] + g[0]) / 2',
        'Take the midpoint of the measured start and the goal. The 4 mm stability check uses the start, while the placement check uses the goal.',
        '计算实测起点和目标的中点。稳定性检查相对起点，落位检查相对目标，两者的距离阈值都为 4 毫米。');
      add('center',"go('center', 220, pair(), 0)",
        'Add 440 ms of motion toward the midpoint with both jaws closed. The arms move the cube through contact.',
        '双爪夹紧，在 440 毫秒内向中点靠拢。魔方随双臂通过接触移动。');
    }
    add('turn',"go('turn', "+(fixed?600:680)+", pair(1.61), 0)",
      'Only the right wrist changes roll. Its −1.61 rad target is a joint command. The evaluator independently measures the actual hinge turn.',
      '只让右腕滚转。−1.61 弧度是关节目标，实际转角由评测器另行测量。');
    add('release',"go('release', 190, pair(1.61))",
      'Keep the wrist angles and reopen both jaws for 380 ms. The single hinged layer and free cube remain under gravity.',
      '保持腕部角度并张开双爪 380 毫秒。自由魔方和铰接右层继续受重力作用。');
    if(fixed)add('home','q = retract_pose(home, ik(b[0], -.10, 0, .17, 0, True, .219))',
      'The original copies joints 1–4 of the left inverse-kinematics solution into both home poses and sets the right wrist to −1.61 rad.',
      '初版把左臂逆运动学解的第 1 至 4 号关节复制到两臂初始姿态中，再把右腕设为 −1.61 弧度。');
    add('retract',fixed?"go('retract', 240, q)":"go('retract', 240, pair(1.61, (-.1, .1)))",
      'Withdraw both grippers for 480 ms before returning to the home configuration.',
      '两只夹爪先用 480 毫秒后撤，再回到初始姿态。');
    add('return',"go('return', 300, home)",
      'Queue 600 ms for both arms to return home. The policy continues its joint feedback during settling.',
      '双臂用 600 毫秒回到初始姿态，静置阶段仍执行关节反馈。');
  }else{
    if(letters){
      add('todo','todo = [k for k in items if norm(p[k] - g[k][:3]) > .006 or M[k,0] < .998]',
        'The policy reads positions and orientations again. It revisits a letter when its position error exceeds 6 mm or its first axis is misaligned.',
        '重新读取位置和朝向。位置偏差超过 6 毫米或第一根轴未对齐时，该字母将重新进入候选。');
      add('rank','i = min(todo, key=rank, default=-1)',
        'Prefer an unblocked goal, then avoid repeating the last pickup except after recovery, then favor fewer nearby objects. A value of −1 means all letters are in place.',
        '先选目标位置未被占用的字母，再尽量避免重复上次抓取（恢复之后除外），最后选周围物体较少的。−1 表示字母都已到位。');
    }else{
      title=pen?t('How do two markers fit in one cup?','两支笔怎样依次插进同一个杯子？'):t('How does a sideways earbud enter a narrow well?','侧放的耳机怎样插入小孔？');
      summary=pen?t('Pick the left marker first and the right marker second. Each gripper lifts its marker and rotates it as it crosses the table. The evaluator checks both caps against the bottom of the cup.',
        '先放左笔，再放右笔。夹爪抬起笔，在移向杯口时转向。评测器还会检查两支笔的笔帽是否触及杯底。'):
        t('The left arm picks one loose earbud. It raises and rotates the stem over the right well. The case stays open. The right arm holds its home pose.',
          '左臂抓起一只耳机，在右侧孔位上方转正耳机柄。耳机盒保持打开，右臂维持初始姿态。');
      add('next','i += 1',pen?'The pickup order is fixed. The first object is on the left.':'This test has one loose object and a fixed case.',
        pen?'抓取顺序固定，先拿左边的物体。':'此处只有一只活动的耳机和一个固定的盒子。');
    }
    add('pickup','src = p[i].copy(); arm = int(src[0] > 0)',
      'The sign of X selects the arm. Read yaw with atan2(M[i,3], M[i,0]) and remember the pickup position.',
      'X 坐标的正负选择机械臂。用 atan2(M[i,3], M[i,0]) 读取偏航角，记录抓取位置。');
    add('grip',letters?'pick_xyz, yaw = first_stroke(src, g[i], yaw)':pen?'x, y, z = x+.025*cos(a), y+.025*sin(a), z+.005':'z += .007',
      letters?'Rotate the first bar’s local offset into world coordinates. Pinch 10 mm above the letter origin with an 11 mm finger target.':
        pen?'Aim 25 mm along the barrel and 5 mm above its center.':'Aim 7 mm above the earbud datum. The open target is 10.7 mm per finger.',
      letters?'把首笔的局部偏移转到世界坐标，夹持点在字母原点上方 10 毫米，手指目标为 11 毫米。':
        pen?'沿笔杆前移 25 毫米，再向上 5 毫米。':'夹持点在耳机基准上方 7 毫米。每侧手指的张开目标是 10.7 毫米。');
    add('approach',"go('approach', 350, pick(.084), width)",
      'Use inverse kinematics to reach the point 84 mm above the grasp. Each count in go lasts 2 ms.',
      '用逆运动学到达夹取点上方 84 毫米处。go 的每一拍持续 2 毫秒。');
    add('lower',"go('lower', 185, pick(0), width)",'Lower the open fingers over 370 ms.','夹爪保持张开，用 370 毫秒下降。');
    add('grasp',"go('grasp', 225, pick(0), 0)",'Close the jaws over the same target and build a contact grip.','夹爪在原位闭合，通过接触夹紧物体。');
    add('lift',"go('lift', 235, pick("+(pen?'.106':'.084')+"), 0)",
      'Lift for 470 ms. The second half of the plan is constructed only when the lift ends.',
      '抬升阶段持续 470 毫秒。后半段的动作要到抬升结束时才进行规划。');
    if(letters)add('blocked','if blocked(p, i): X += .28*(2*arm-1) - g[i][0]',
      'Check other objects within 75 mm of the goal. A blocked letter goes to a temporary spot on its side of the table.',
      '检查目标 75 毫米范围内的其他物体。如果位置被占用，就先把字母暂放到桌面同侧。');
    add('transfer',"go('transfer', "+(letters?'370, drop(.084)':'580, drop(.134)')+", 0)",
      letters?'Transfer above the chosen spot with the stroke aligned.':'During the transfer, solve for a horizontal tool orientation so the object turns upright.',
      letters?'校正笔画方向并移到落点上方。':'移动时将工具转为水平朝向，使物体竖直。');
    if(bud)add('align',"go('align', 210, drop(.039), 0)",'Pause at the approach height to align the stem.','到达入孔高度，先对准耳机柄。');
    add('place',"go('place', 225, drop(.002), 0)",'Descend toward the target with the gripper closed.','保持夹紧，向目标下降。');
    add('release',"go('release', 215, drop(.002), width)",'Open at the target. MuJoCo resolves the supporting contacts.','到达目标后松爪，由 MuJoCo 计算支撑接触。');
    add('retract',"go('retract', 200, drop("+(pen?'.15':'.084')+"), width)",'Lift clear of the object before returning.','先上升，离开物体。');
    add('return',"go('return', 310, home[arm])",'Return the active arm to its initial configuration.','让当前机械臂回到初始姿态。');
  }
  add('ratio','r = remaining_after_tick / duration',
    'Take the first queued command, decrement its remaining steps and compute the fraction left.',
    '取出队首指令，剩余步数减一，再算出剩余比例。');
  add('smooth','q_ref = d + (start - d)*r*r*(3 - 2*r)',
    'Cubic interpolation eases the joint targets into and out of each move. The finger target changes at the phase boundary.',
    '三次插值使关节目标在动作首尾平滑变化。手指目标在阶段开始时切换。');
  add('done',"if not queue and no_more_moves: phase = 'done'",
    'Continue holding the final joint targets during the stability test.','静置测试期间仍维持最后的关节目标。');
  add('velocity','u = (q_ref - old) * 500',
    'At 500 Hz, a one-step change in target angle gives the desired velocity. The live value shows the active arm, or the left arm in a paired move.',
    '在 500 赫兹下，将相邻两步的角度目标差换算为目标速度。显示当前机械臂的值，双臂动作时显示左臂。');
  add('command','ctrl = q_ref + P*(q_ref - q) + D*(u - v) + F*u',
    'Every step reads six joint angles and velocities per arm. P = [9,9,9,10,26,26], D = [.22,.28,.16,.03,.10,.045], F = [.0625,.0625,.0625,.125,.15,.15]. The displayed vector includes one gripper target per arm.',
    '每步读取每臂六个关节的角度和速度。P = [9,9,9,10,26,26]，D = [.22,.28,.16,.03,.10,.045]，F = [.0625,.0625,.0625,.125,.15,.15]。显示的向量还包括每臂一个夹爪指令。');
  add('write','d.ctrl[:] = column_stack((ctrl, fingers)).ravel()',
    'Write the 14 finite targets to the two PiPER arms. Finger values are in meters and joint values in radians.',
    '把 14 个有限目标值写入两条 PiPER 机械臂。手指目标单位为米，关节目标单位为弧度。');
  add('physics','mj_step(m, d)',
    'Advance the original 2 ms physics step. Reject any solver warning, nonfinite state or arm collision.',
    '按原设置推进 2 毫秒。求解器警告、非有限状态或双臂碰撞都会判失败。');
  add('contact','mask = loaded_fingers(d.contact, d.efc_force)',
    'Contact normal force must exceed 0.002 N. Mask 3 means both left fingers, 12 means both right fingers. The evaluator checks contact each step.',
    '接触法向力须超过 0.002 牛。掩码 3 表示左爪两指都受力，12 表示右爪两指都受力。每一步都要检查。');
  add('hold','stable = check_release_and_settle(d)',
    'For 175 consecutive steps, require no arm contact, open jaws and at least 65 mm of fingertip clearance. The evaluator also bounds drift and peak speed.',
    '连续 175 步要求双臂不接触物体、夹爪张开、指尖距离至少 65 毫米，同时限制漂移和峰值速度。');
  add('judge','result = evaluate_trial()',
    cube?'The right layer must turn at least 90° and finish within 1° of alignment. Both grippers must carry load for 540 turn steps. Check base stability, upright orientation and a final error below 4 mm.':
    pen?'Both markers need two-finger lifts, ordered insertion, upright orientation, position error ≤5 mm and cap contact with the cup floor. Arm contact with the cup fails.':
    bud?'The stem must touch the well floor. Check a two-finger lift, tilt, yaw and position error ≤4 mm. Arm contact with the case fails.':
    'Each letter needs 200 loaded steps, a lift ≥50 mm and accurate final pose within 6 mm.'+(push?' Require a displacement ≥25 mm and recovery if the active letter moved.':''),
    cube?'右层至少转动 90°，复原误差不超过 1°。转动时两只夹爪都受力的步数至少为 540，同时检查主体稳定性、竖直方向及小于 4 毫米的最终偏差。':
    pen?'两笔都要双指抬起、按序插入、竖直放置、位置偏差不超过 5 毫米且笔帽触底。机械臂碰杯即失败。':
    bud?'耳机柄必须触底，同时检查双指抬升、倾斜、偏航和不超过 4 毫米的位置偏差。机械臂碰盒即失败。':
    '每个字母都要双指受力至少 200 步，抬起至少 50 毫米，最终朝向正确且偏差不超过 6 毫米。'+(push?'推力须使字母移动至少 25 毫米，若推走当前目标还必须触发恢复。':''));
  return {keys,lines,guide:{title,summary,notes},verdict:r=>verdict(r,t)};
}
