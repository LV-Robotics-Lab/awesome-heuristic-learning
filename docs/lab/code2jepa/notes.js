// Every visible row is a boundary we actually visit. The Python source tab
// additionally highlights CPython line events from the current invocation.
export function verdict(score,t){
  const phrase={
    ok:t('Passed','通过'),solver:t('Solver warning','求解器警告'),grip:t('No loaded lift','未夹起'),
    turn:t('No two-hand turn','未协同转动'),lid:t('Lid open','盖未合上'),
    'lid-contact':t('No push on lid','未推盒盖'),push:t('Push too small','推移不足'),
    pose:t('Final pose missed','未稳定归位'),timeout:t('Time limit','达到时限')
  };
  return phrase[score.reason];
}
export function phase(s,t){
  if(!s)return t('Ready','准备');
  if(s.anchor)return s.anchor.length===4?t('Two measurements','两次测量'):t('First measurement','首次测量');
  if(s.line===86)return ({44:t('Carry','转移'),24:t('Lower','下放'),6:t('Hold','停留'),11:t('Release','松开'),20:t('Rise','抬高')})[s.n];
  return ({
    54:t('Push lid','推盒盖'),55:t('Return','收回'),56:t('Wait','等待'),
    72:s.n===16?t('Re-aim','重新瞄准'):t('Approach','接近'),75:t('Watch descent','下降跟踪'),
    76:t('Abort lift','中止回撤'),78:t('Align','对准'),79:t('Close','夹紧'),81:t('Lift','抬起'),
    83:t('Retry','重试'),87:t('Return','收回')
  })[s.line]??'L'+s.line;
}
export function notes(scene,t){
  const {task}=scene;
  const reasons={
    letters:t('A letter qualifies within 8.5 mm and 0.103 rad of its goal. All four also need a loaded lift, a flat landing and five quiet final commands.',
      '四个字母都必须在夹持中抬起，平放时位置偏差不超过 8.5 毫米、角度偏差不超过 0.103 弧度，最后五条指令均须合格。'),
    push:t('The first push tests the 3 mm approach check. The second tests the 4 mm descent check. Each push must move its letter over 4 mm. Use the same lift and placement checks as for Letters.',
      '第一次推移测试接近阶段的 3 毫米阈值，第二次测试下降阶段的 4 毫米阈值。每次推移应超过 4 毫米。抬升和归位判据与拼字相同。'),
    marker:t('Each marker must rise above 120 mm under grip. Both lower ends and both crossings of the rim plane must finish inside the cup. The upper ends stay above the rim.',
      '两支笔都要在夹持中升到 120 毫米以上。最后两支笔的底端与杯口平面交点均须在杯中，顶端要露出杯口。'),
    bud:t('Both earbuds need a loaded lift and upright insertion within 8 mm. The jaws must touch the lid. Its angle must reach at least −0.08 rad.',
      '两只耳机都须在夹持中升起并直立插入，位置偏差小于 8 毫米。夹爪必须碰到盖子，并将其角度推到至少 −0.08 弧度。'),
    cube:t('The right layer must turn 90° within 0.08 rad. At least 10 commands need both grippers loaded above 100 mm during the turn. The core must land within 12 mm.',
      '右层要转动 90°，误差小于 0.08 弧度。转动时至少 10 条指令须在 100 毫米以上双爪同时受力。落下时主体偏差应小于 12 毫米。')
  };
  const cube=task==='cube';
  const rows=[
    ['begin','act = Policy(task)',t('Construct the published Python controller once at step 0. Reset starts a new instance.','在第 0 步创建一次原始 Python 控制器。每次复位都创建新实例。')],
    ['sense',cube?'xy = center(core)':'obs = poses_and_goals()',cube?
      t('Read XY every 20 ms. The Python function stores only samples 0 and 67.','每 20 毫秒读取一次 XY。原函数只保存第 0 和 67 步的观测。'):
      t('Read each live object’s center, yaw and target XY in meters and radians. Only the earbud case has a lid angle.','读取每个物体此刻的中心、偏航和目标 XY，单位为米和弧度。仅耳机盒有盖角。')],
    ['act',cube?'L, R = act(xy, step)':'L, R = act(obs, step)',
      t('Execute the exact 3,517-byte Python file. One call returns one pair of commands. Original highlights interpreter line events for this call. Python in the scene shows them in order.',
        '执行原始的 3,517 字节 Python 文件。一次调用返回一对指令。「原始代码」标出本次调用执行的源码行，场景内的 Python 面板按顺序展示。')],
    ['target','ctrl[:] = servos(L, R)',cube?
      t('Each command supplies XYZ, X rotation and total opening. Send half the gap to each jaw. No physics has advanced yet.','每侧指令包含 XYZ、绕 X 轴转角与总开度。每个夹指收到一半开度。此时尚未推进仿真。'):
      t('Each hand supplies XYZ, yaw, roll and total opening. The two opposing sliders each travel half the gap.','每侧指令给出 XYZ、偏航、滚转和总开度。两根相向滑动的夹指各承担一半开度。')],
    ['force','apply_force(piece)',t('Only on a scheduled or manual push. MuJoCo applies a horizontal force at the center of mass for one command.','仅在预定或手动推移时执行。MuJoCo 对质心水平施力，持续一条指令。')],
    ['advance','mj_step(10 × 2 ms)',t('Ten real contact steps advance 20 ms. The image is drawn from the resulting joint and object coordinates.','进行 10 次接触仿真，共 20 毫秒。用积分后的关节和物体坐标绘制画面。')],
    ['loads','mask = pad_loads()',t('A pad counts above 0.002 N at the last substep. Values 1 and 2 identify the left pads. 4 and 8 identify the right pads. 3 or 12 means a full grip.',
      '读取最后一个子步，接触力须大于 0.002 牛。1、2 对应左爪两指，4、8 对应右爪两指。3 或 12 代表成对受力。')],
    ['clear','clear_force()',t('Clear the external force. Momentum and contact forces remain.','移除外力，动量和接触力继续起作用。')],
    ['check','placed = inspect(scene)',reasons[task]],
    ['score','result = local_check()',t('This score belongs to our versioned contact fixture. The author published the controller separately from the evaluator.',
      '此结果仅适用于本站重建的接触场景。作者的代码仓库只提供了控制器。')]
  ];
  const keys=Object.fromEntries(rows.map(([name],i)=>[name,i]));
  return {keys,lines:rows.map(r=>r[1]),guide:{
    title:t('Python control at 50 Hz','每秒 50 次 Python 控制'),
    summary:t('The original policy runs on state measurements. The Cartesian jaws, contact model, layouts and checks are our own. ', '原版策略读取物体状态。笛卡尔夹爪、接触模型、布局与判据由本站重建。')+reasons[task],
    notes:rows.map(r=>r[2])}};
}
