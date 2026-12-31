// These are the pausable statements, grouped in execution order. A row lights
// only when the associated statement executes. See live/steps.js and task.js.
const phases={
  ready:['Ready','就绪'],approach:['Approach','接近'],lower:['Lower','下降'],grasp:['Grasp','闭爪'],
  recover:['Recover','重新定位'],lift:['Lift','抬升'],transfer:['Transfer','运送'],align:['Align','对准'],
  place:['Place','落位'],release:['Release','松爪'],retract:['Retract','撤离'],return:['Return','回位'],
  done:['Done','结束'],settling:['Settling','静置']
};
export const phaseName=(p,t)=>phases[p]?t(...phases[p]):p;
export function reason(msg,t){
  const dict={'Markers obscured':'首帧标记不可用','Time limit':'达到时限',
    'Move the blocked letter to retry':'移动被挡的字母后重试',
    'Separate the letters to reveal the dots':'分开字母，露出标记',
    'Make room beside the letters':'请在字母旁腾出位置'};
  return dict[msg]?t(msg,dict[msg]):msg;
}
export function explain({single,index},word,t){
  const lines=[],notes=[],entries=new Map();
  const name=i=>i<0||!word[i]?'—':word[i]+(word.indexOf(word[i])!==word.lastIndexOf(word[i])?i+1:'');
  const arm=i=>i===1?t('Right','右臂'):i===0?t('Left','左臂'):t('Both','双臂');
  const phase=p=>phaseName(p,t), f=x=>x.toFixed(2), mm=x=>f(x*1000);
  const row=(id,line,en,zh,format=String)=>{
    if(entries.has(id))throw Error(id);
    entries.set(id,[lines.length,format]);lines.push(line);notes.push(t(en,zh));
  };
  row('hand','hand.step(sim, 1)',
    'The pointer holds the current arm commands and applies bounded forces to a loose letter. After release gravity and contact decide the resting pose. This is a manual intervention.',
    '鼠标拿起松散字母时，机械臂保持关节目标。指针只施加有限的力，松开后由重力和碰撞决定落点。此次运行记为用户干预。',
    ([i,z,open])=>name(i)+' · '+mm(z)+' mm · '+(open?t('drop','落下'):t('move','移动')));
  row('drop','supportForce(sim, sim.lastDrop)',
    'After more than 200 ms with the pointer force off, check the support and rest height. Open the camera inspector to see the support load. The controller has looked again.',
    '撤去指针的力超过 200 毫秒后核对支撑物与静置高度。打开相机检查支撑力。此时程序已经再次观察桌面。',
    ({i,j,z})=>name(i)+(j<0?t(' on table',' 在桌面'):t(' on ',' 叠在 ')+name(j))+' · '+mm(z)+' mm');
  if(casesWithPush(index))row('startDrag','sim.drag = active ? {i: 1, x, y} : null',
    'At transfer the test slides the second letter underneath the first. The test checks every ten physics steps. Its first stop after 398 steps is at 400 steps.',
    '测试在运送阶段把第二块字母移到第一块下方，每 10 个物理步检查一次。达到 398 步后的首个检查点在第 400 步。',
    s=>s?t('Force on','开始施力'):t('Force off','停止施力'));
  if(index===58||index===59){
    row('cursor','shiftDrag(sim.count)',
      'At a specified time, cast the published Shift drag through a top view. The letter under the cursor receives a force target. After release the table evolves freely.',
      '在指定时刻从俯视相机投射作者给出的 Shift 拖动。鼠标下的字母获得施力目标，松开后继续由物理推进。',
      ([down,i,x,y])=>!down?t('Release','松开'):i==null?t('No hit','没有选中'):name(i)+' · '+mm(x)+', '+mm(y)+' mm');
  }
  row('push','sim.disturb()',
    'A horizontal force slides the selected piece. The user can also hold Shift while dragging during motion. The controller receives no pointer information.',
    '通过水平力推移字母。也可在运动中按住 Shift 拖动。控制器收不到鼠标信息。',
    ([i,x,y])=>name(i)+' · '+f(x)+', '+f(y)+' N');
  row('need','takePhoto = eye.needsFrame(count)',
    'Request an image at reset and selected moments in the motion. The time between readings is filled with joint feedback, at a 2 ms step.',
    '初始时和动作选定时刻才请求相机。两次拍摄之间使用关节反馈，每步 2 毫秒。',
    ([i,b])=>'#'+i+' · '+(b?t('capture','拍摄'):t('reuse','沿用')));
  row('capture','pixels = sim.readFrame()',
    'Render the same scene as the viewer. Each RGB view is 1440 × 800. No ground-truth pose, depth or object ID enters this call. The oblique views are acquired only at home.',
    '拍摄与左侧相同的三维场景。每幅 RGB 图像为 1440 × 800，不读取仿真物体位姿、深度或对象编号。只有回位时才拍两路斜视。',
    n=>n+' × RGB');
  if(single){
    row('oldObservation','ok = eye.observe(pixels)',
      'The published compact agent uses one top image. It retains a track if that sticker pair disappears. If the very first image is incomplete it cannot start.',
      '作者单相机程序只读顶视。标记暂时缺失时保留旧位置，首帧缺失则无法开始。',
      n=>n+' / '+word.length+t(' visible',' 对可见'));
  }else{
    row('track','ok = super.observe(top) || !!pick',
      'During motion the gripper may hide the current pickup. Keep the in-flight track and use the next unobstructed view to refresh.',
      '夹爪靠近时可能挡住目标。运动过程中保留当前目标，待机械臂移开再刷新。',
      n=>n+' / '+word.length);
    row('clear','xy.fill(0); rot.fill(0)',
      'Once the arms are clear, erase the old measurements before planning a new grasp. A hidden object cannot be targeted using a stale location.',
      '双臂让开后，规划新抓取前清除旧测量，避免朝被挡字母原来的位置抓空。',
      n=>t('Frame ','画面 ')+n);
    row('top','complete = super.observe(top)',
      'Read RGB sticker centroids. A valid pair has two spots of the expected area and spacing. The camera calibration turns their image positions into planar coordinates.',
      '在 RGB 图里寻找彩色圆点的中心。检查两点的面积与间距，再用相机标定把图像坐标换成平面坐标。',
      n=>n+' / '+word.length+t(' pairs',' 对标记'));
    row('near','if (!complete || near || miss)',
      'Check the oblique views when a pair is missing, two measured centers are under 76 mm apart, or the gripper recently closed on air.',
      '缺失标记对、中心间距小于 76 毫米，或刚出现空抓时，再检查两路斜视。',
      ([ok,near,m])=>!ok?t('Hidden','被挡'):near?t('Close','相邻'):m?t('Empty grasp','抓空'):t('Clear','无遮挡'));
    row('side','side.observe(frame)',
      'Read the left and right views separately. Only match a pair to its top view when their Y positions differ by at most 2 mm.',
      '分开测量左右视图。只有 Y 方向差值不超过 2 毫米，才和顶视中的同一对标记匹配。',
      ([s,n])=>(s<0?t('Left','左视'):t('Right','右视'))+' · '+n+' / '+word.length);
    row('parallax','dz = sign * (xTop - xSide) / .6',
      'A 6 mm horizontal shift corresponds to a 10 mm rise. Among candidates strictly above 5 mm and below 26 mm, keep the largest rise.',
      '水平方向相差 6 毫米对应增高 10 毫米。候选高度须大于 5 且小于 26 毫米，保留最高者。',
      ([,a,h])=>h?name(h.i)+' · +'+mm(h.dz)+' mm':a.length?a.length+t(' matched',' 对匹配'):t('No match','无匹配'));
    row('wait','waiting = incomplete || misses >= 2',
      'When the pile is ambiguous or the fingers have closed on air twice, hold open and check every 75 steps. The user can separate pieces manually.',
      '遮挡关系不明确或连续两次抓空时，保持夹爪张开，每 75 步再看一次。此时可以手动分开字母。',
      m=>reason(m,t));
    row('upper','park = points.some(p => nearGoal(p))',
      'An elevated visible letter must move first. If a visible center lies within 76 mm of its goal, plan a temporary placement.',
      '先搬走测得较高的字母。如果终点周围 76 毫米内已有可见的字母中心，就要先暂放。',
      ([i,h,p])=>name(i)+' · +'+mm(h)+' mm · '+(p?t('park','暂放'):t('goal','入位')));
    row('dest','place = park ? temporarySpot() : goal',
      'The staging point must be more than 97 mm from each visible letter center and each goal. With no space available, the controller waits.',
      '暂放点与每个可见字母中心和所有目标点的距离都要超过 97 毫米。没有空位就等待。',
      ([i,p])=>name(i)+' · '+(p?p.slice(0,2).map(mm).join(', ')+' mm':t('No space','没有空位')));
    row('pick','pick = {i, dz, park}',
      'Remember the top letter and estimated elevation for this move. The motor planner now has only that one goal.',
      '保存本次要搬的上层字母和估计高度，本次机械臂规划只接收这一个目标。',
      ([i,dz])=>name(i)+' · '+mm(dz)+' mm');
    row('separate','i = separateNeighbours(points, goals)',
      'If two nearby pieces are displaced and the farther piece has a clear slot, move it first. Otherwise keep the usual task ordering.',
      '两个相邻字母都离开原位且偏离较大的那块终点畅通时，优先移动它。否则沿用常规顺序。',
      i=>i>=0?name(i):t('Usual order','常规顺序'));
    row('first','goals = [goals[i]]',
      'Use the original slot as the single destination for the displaced neighbour. The next clear image repopulates the work list.',
      '这一步只保留该邻居的原目标槽位。下一次视野清晰时再更新待办任务。',
      name);
  }
  row('reject','if (!ok) failed = "Markers obscured"',
    'End the trial if the observation is rejected. A blank initial image allows no control or motion.',
    '观测被拒绝就终止。首帧全黑时无法控制，物理时间保持在零秒。',m=>reason(m,t));
  row('joints','q, v = qpos[:16], qvel[:16]',
    'Read both arms’ joint positions and velocities, including the finger joints. Positions of the letters stay on the simulator side.',
    '读取两台机械臂的关节位置和速度，包括夹指。字母真实位姿只用于画面与验收。',
    ([l,r])=>mm(l)+' / '+mm(r)+' mm');
  if(single){
    row('oldCommand','ctrl = eye.control(q, v)',
      'Call the released agent directly. Its motion queue requests recovery if the letter moves or a grasp closes on air. The active grip position is read before the control call.',
      '直接调用作者发布的单相机程序。字母位移或闭爪后抓空会触发重试。显示的是调用前当前夹指的读数。',
      ([old,p,i,g])=>name(i)+' · '+phase(p)+(old==='ready'?'':' · '+mm(g)+' mm'));
  }else{
    row('hold',"queue = [['recover', 1, home, .035]]",
      'Request open grippers at the home configuration for one step. Repeat while waiting for a new observation.',
      '两只夹爪在原位张开，等待新观测期间逐步重复。',q=>mm(q)+' mm');
    row('finger','empty = q[8 * arm + 6] < .002',
      'At the last grasp check, a finger reading below 2 mm counts as empty. This signal comes from the robot. Contact forces are checked separately by the evaluator.',
      '在闭爪末端检测夹指位置。小于 2 毫米记为空抓。控制器使用关节信号，接触力另由验收程序检查。',
      ([i,g,n])=>name(i)+' · '+mm(g)+' mm · '+(n?t('empty ','空抓 ')+n:t('held','未闭空')));
    row('correct','p = [x, y, z + pick.dz]',
      'Raise the pickup by the estimated elevation. The motor planner sees a single position and yaw, without access to the true object height.',
      '把抓取点抬高相机估计的增量。规划器仅收到这个位置和朝向，不知道物体真实高度。',
      ([i,z,d])=>name(i)+' · z '+mm(z+d)+' mm');
    row('retry',"queue = [['recover', 350, home, .035]]",
      'Return to a safe height and plan again if the target moved over 13 mm or the finger closed empty.',
      '目标移动超过 13 毫米或夹爪闭空时，退回安全高度重新规划。',name);
    row('transfer','policy.finish(points)',
      'Once lifted, recheck the destination and enqueue transfer, placement, opening and retraction.',
      '抬起后重新检查终点，安排运送、放置、松开和回位。',n=>n+t(' steps',' 步'));
    row('plan','policy.plan(points, rotations)',
      'Rank unfinished letters by clearance. Choose an arm from the measured X position. Inverse kinematics converts grasp and destination poses to joint targets.',
      '根据空隙评估还没归位的字母，用实测 X 坐标选择左右臂，再通过逆运动学求出关节目标。',
      ([i,n])=>n?arm(i)+' · '+n+t(' stages',' 段'):t('No motion queued','队列为空'));
    row('begin','[phase, n, target, grip] = queue[0]',
      'Read a new segment. Each step lasts 2 ms. The arm trajectory and finger command are separate.',
      '读取新动作段。每步 2 毫秒，机械臂轨迹和夹指指令分开计算。',
      ([p,i,n])=>arm(i)+' · '+phase(p)+' · '+n+t(' steps',' 步'));
    row('smooth','qCmd = target + error * r² * (3 - 2*r)',
      'Interpolate from the segment start to its target with a cubic curve. The readout shows the remaining steps.',
      '用三次曲线从起点插值到目标角，显示本段剩余步数。',
      ([p,n])=>phase(p)+' · '+n);
    row('feedback','ctrl = a + P * (a - q) + D * (u - v) + F * u',
      'The measured position and velocity errors correct each of the 12 arm commands. The values are the first commands for the left and right arms.',
      '用位置误差和速度误差修正 12 路手臂指令。显示左右臂第一个关节的目标值。',
      ([l,r])=>f(l)+' / '+f(r)+' rad');
  }
  row('write','data.ctrl.set(command)',
    'Write 14 actuator commands. These two values show the finger targets. This step has not integrated the motion yet.',
    '写入 14 路执行器指令，显示两只夹指的目标，此时还没有推进物理时间。',
    ([l,r])=>mm(l)+' / '+mm(r)+' mm');
  row('physics','mj_step(model, data)',
    'MuJoCo advances by 2 ms with gravity and collisions. The letters stay free. They are never welded to a finger or moved by a recorded pose.',
    'MuJoCo 在重力和碰撞作用下推进 2 毫秒。字母始终保持自由关节，夹指靠接触力抬起它们。',
    ([time,n])=>time.toFixed(3)+' s · '+n+t(' contacts',' 接触'));
  row('loaded','mask = loadedFingers(data.contact)',
    'A finger counts when the first constraint force exceeds 0.002. The author checks every ten steps for two loaded fingers and a height above 65 mm. These diagnostics are outside the controller.',
    '第一项约束力大于 0.002 才记为有效接触。作者每 10 步检查一次，确认同一夹爪两指受力且字母中心高于 65 毫米。这些信息仅用于验收。',
    ([m,i,z])=>name(i)+' · '+m+' · '+mm(z)+' mm');
  if(index===58||index===59)row('sample','audit(placed, visible, phase)',
    'Read the phase, slot alignment and visible tags at a reference timestamp. The controller cannot read the alignment score.',
    '在作者记录的时点核对动作、归位数和可见标记。归位分数仅供验收，控制器不能读取。',
    ([p,v,n,m])=>phase(m)+' · '+p+'/'+n+t(' placed',' 归位')+' · '+v+'/'+n+t(' seen',' 可见'));
  row('settle','stable = phase === "done" ? stable + 1 : 0',
    'Let the bodies settle for 175 steps. A timeout at 50 s ends the original trial. A manual drag after completion starts a new interaction.',
    '程序结束后静置 175 步。原始试验到 50 秒超时。结束后手动移动字母，会在同一张桌面开始新的交互。',
    n=>n+' / 175');
  row('result','aligned = sim.success && placed && open',
    'Require all letters within 6 mm, correct orientations, both gripper readings above 30 mm and no finger contact. The separate two-finger lift check verifies the stack was physically carried.',
    '检查全部字母是否在目标 6 毫米内、方向正确、两爪开放读数均大于 30 毫米且没有夹指触碰字母。另检查堆叠中上层字母实际被双指夹起。',
    r=>r.aligned?t('Settled','全部归位'):r.reason?reason(r.reason,t):t('Not aligned','未对准'));
  function at(key,data,hold=0,mark=false){
    const entry=entries.get(key);
    if(!entry)throw Error('Unknown stack operation '+key);
    return {line:entry[0],value:entry[1](data),hold,mark,key};
  }
  return {lines,dropLine:entries.get('drop')[0],guide:{title:t('How can the gripper see a hidden letter?','夹爪如何找回被挡的字母？'),
    summary:single?t('The published single-camera agent keeps the previous detection when a tag disappears. Try both controllers on the same EE slide.',
      '作者的单相机程序会在标记消失时沿用上次检测。试试同一组 EE 移入试验中的两种控制器。'):
      t('Top and oblique RGB views reveal a raised letter. Move it aside and look again. The simulated arm uses its own joint sensors between images.',
      '顶视与斜视图像的差别能识别上层字母。先移开它，再重新拍照。两次拍摄之间，机械臂使用关节传感器。'),notes},
    at,phase,name,arm};
}
function casesWithPush(i){return (i>=24&&i<=33)||i===48}
