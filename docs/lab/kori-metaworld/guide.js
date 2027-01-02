export function tasks(t){
  return {
    'stick-push':['v1',t('Push cup','推水杯'),
      t('Push the cup with the stick. Keep the stick lifted between both pads as the cup stays within 12 cm of the goal. Compare the expert and V1 after first contact.',
        '用短棒推水杯。杯子离目标不超过 12 厘米时，两块指垫还要夹住抬起的短棒。可以对比专家脚本和 V1 首次达标之后的动作。')],
    'stick-pull':['v5',t('Pull cup','拉水杯'),
      t('Thread the stick through the handle and pull the cup. The stick must stay inserted while the handle is within 12 cm of the goal.',
        '把短棒插进杯柄，拉动杯子。杯柄离目标不超过 12 厘米时，短棒还必须插在柄内。')],
    'box-close':['v3',t('Close box','盖盒盖'),
      t('Pick up the lid, carry it over the box and release. Its tracked point must stay less than 8 cm from the goal.',
        '抓起盒盖，移到盒子上方后松手。盒盖参考点与目标的距离要小于 8 厘米。')],
    'pick-place-wall':['v1',t('Over wall','越过挡板'),
      t('Lift the small cylinder over the wall and keep it within 7 cm of the goal. Some targets are above the table, so releasing can lose the result.',
        '把小圆柱抓起越过挡板，保持在离目标 7 厘米以内。有些目标在半空，松手就可能失去达标状态。')],
    'shelf-place':['v1',t('On shelf','放上架子'),
      t('Lift the block onto the shelf. Success requires a distance of at most 7 cm, even as the fingers withdraw.',
        '把方块放上架子。成功要求方块距目标不超过 7 厘米，夹爪撤出时也要满足这一条件。')],
    'peg-insert-side':['v2',t('Insert peg','侧向插销'),
      t('Align the tip with the hole, then insert. The evaluator doubles sideways and vertical errors before checking a 7 cm distance.',
        '将销钉尖端对准侧孔后插入。评测器把横向和竖向偏差都放大两倍，再判断距离是否在 7 厘米以内。')],
    assembly:['v2',t('Fit ring','套入圆环'),
      t('Place the ring over the post. The centre must be less than 2 cm away in the horizontal plane and below the top.',
        '将圆环套在立柱上。环心与目标的水平距离须小于 2 厘米，高度须低于柱顶。')],
    disassemble:['v3',t('Lift ring','提起圆环'),
      t('Lift the ring off the post by its handle. The measured handle must rise above the goal height. V3 can pivot a hard-to-grasp handle before lifting.',
        '抓住把手，从立柱上提起圆环。评测要求把手高于目标。V3 遇到不便夹取的角度时可先转动把手。')],
    'peg-depth':['v2',t('Peg · set B','插销 · B 组'),
      t('Repeat the side insertion on 32 more starts. The published full-force baseline has scores only. Here you can compare the packaged expert with the two released feedback controllers.',
        '同一侧向插销任务，另有 32 个开局。原文的全力推动基线只发布了分数。这里可比较环境自带的专家脚本和两个开源反馈控制器。')]
  };
}
export function phases(t){
  return Object.fromEntries(Object.entries({
    expert:['Expert','专家脚本'],approach:['Approach','接近'],align:['Align','对准'],pull:['Pull','拉动'],
    brake:['Brake','刹车'],grasp:['Grasp','抓取'],descend:['Descend','下降'],grip:['Grip','夹紧'],
    lift:['Lift','抬起'],carry:['Carry','搬运'],lower:['Lower','放下'],release:['Release','松开'],
    settle:['Settle','稳住'],cross:['Cross','越过'],place:['Place','安放'],insert:['Insert','插入'],
    rotate:['Pivot','转动'],rise:['Rise','抬手']
  }).map(([k,v])=>[k,t(...v)]));
}

export function explain(t,{file,func,n,marker,snippet:s},task){
  const note=(en,zh,a,b)=>[t(en,zh),t(a,b)];
  if(marker){
    switch(marker){
      case 'read':return note('Read state','读取状态',
        'The 39 numbers contain 18 current values, 18 previous values and three goal coordinates in metres. The first four are hand XYZ and normalized gripper opening.',
        '39 个数包括当前 18 项、上一拍 18 项和最后三个目标坐标。前四项为手部三维位置和归一化开度。坐标以米计。');
      case 'command':return note('Return action','返回动作',
        'The first three entries move a virtual hand target. The last entry drives the gripper. Positive closes it and negative opens it.',
        '前三项控制手部的虚拟目标，最后一项控制夹爪。正值闭合，负值张开。');
      case 'target':return note('Move target','更新目标',
        'Clip each translation command to ±1 and scale it to at most 1 cm. The yellow ring marks the new target after limiting it to the workspace.',
        '各轴平移指令限制在 ±1，换算后最多移动 1 厘米。黄色环标出经工作空间限幅的新目标。');
      case 'jaws':return note('Drive fingers','驱动手指',
        'The two finger motors receive opposite commands. Contact forces determine how far the pads actually move.',
        '两根手指的电机收到相反的指令，实际移动距离由接触力共同决定。');
      case 'physics':return note('Advance 12.5 ms','仿真 12.5 毫秒',
        'MuJoCo integrates five 2.5 ms steps. The robot and objects change pose here. Drag the scene to orbit the camera.',
        'MuJoCo 连续积分 5 个 2.5 毫秒步。机械臂和物体的姿态在这里更新。拖动画面可调整视角。');
      case 'observe':return note('Read new pose','读回位姿',
        'Rebuild the next observation from simulated bodies and sites. This is the only information the policy receives on the next step.',
        '根据仿真刚体和标记点构造新观测。下一步策略只读取这份观测。');
      case 'grade':return [t('Check success','检查达标'),tasks(t)[task][2]+' '+t('Green segments show successful steps. The final band checks steps 451–500.',
        '绿色表示该步达标，时间轴最右一段核对第 451 至 500 步。')];
    }
  }
  if(file==='skills.py'&&n===29)return note('Locate objects','定位物体',
    'h is the hand, b the grasped object or tool, c the cup centre or handle when a stick is used, and g the goal. Each is XYZ in metres.',
    'h 是手部，b 是物体或工具，使用短棒时 c 是杯心或杯柄，g 是目标。各项均为三维坐标，单位为米。');
  if(file==='skills.py'&&n===34)return note('Near enough to brake?','到了刹车点吗',
    'The expert pushes until the cup is within 45 mm of the target along X. Once the brake engages, the controller remembers it.',
    '专家脚本先沿 X 轴推动，杯子距目标只差 45 毫米时进入刹车阶段，之后一直保持。');
  if(s.startsWith('self.hold ='))return note('Save stopping point','记下刹车点',
    'Record hand XYZ just once. Subsequent corrections use this fixed point even if a collision moves the stick.',
    '只记录一次手部三维位置。即使碰撞使短棒移动，后续修正也使用这个固定点。');
  if(file==='skills.py'&&n===38)return note('Brake','刹车',
    'Aim 23 mm back and 15 mm up from the stored hand position. Velocity feedback damps the motion as the fingers keep gripping.',
    '相对记下的手部位置退回 23 毫米、抬高 15 毫米。根据速度减缓动作，并持续夹紧。');
  if(file==='skills.py'&&n===40)return note('Pull now?','开始拉动吗',
    'Test the cup opening and stick along X. Once the stick reaches the handle the controller takes over from the expert.',
    '检查杯柄和短棒的 X 坐标。短棒到达杯柄后，本策略接手专家脚本。');
  if(file==='skills.py'&&n===56)return note('Pull and centre','拉动并居中',
    'The desired stick position combines a target for the handle with corrections for the measured handle error. Maintain a height of 132 mm.',
    '根据杯柄目标位置和实测偏差修正短棒目标，保持 132 毫米高度。');
  if(s.startsWith('return self.teacher'))return note('Use expert','调用专家',
    'The packaged Meta-World policy controls the approach. Open Calls to see its target calculation and finger command.',
    '接近阶段由 Meta-World 自带的脚本控制。打开调用列表可查看目标计算和手指指令。');
  if(s.startsWith('self.vel =')||s.startsWith('d = h -'))return note('Hand motion','手部位移',
    'Subtract the previous hand position from the current one. This is displacement per step, in metres.',
    '当前手部位置减去上一拍位置，得到每一步的位移，单位为米。');
  if(s.includes('damp *')||s.includes('1.8 * d'))return note('Damp motion','减缓运动',
    'Subtract a multiple of recent displacement before scaling and clipping the motion. A hand moving toward its goal needs a smaller push.',
    '先减去近期位移的倍数，再缩放和限幅。已朝目标移动的手只需较小的驱动。');
  if(func==='workpoint'||s.startsWith('contact ='))return note('Find contact point','定位接触点',
    'Rotate a known local offset into the world frame. The peg reports its grasp pose in xyzw order. The nut reports its handle pose in wxyz order. The controller needs the tip or ring centre.',
    '把固定的局部偏移转到世界系。销钉夹持点的四元数按 xyzw 排列，圆环把手按 wxyz 排列。控制器需要销尖或环心。');
  if(s.startsWith('aim ='))return note('Aim for grasp','对准夹取点',
    'Offset the observed handle position to align the centres of the two finger pads before grasping.',
    '在观测到的把手位置上加偏移，让两块指垫的中心对准夹持点。');
  if(s.includes('self.narrow')||s.includes('self.wide'))return note('Check handle angle','判断把手朝向',
    'Compare the handle and goal along X. A small separation suggests that the fingers would close along the handle, so the policy may pivot it first.',
    '对比把手和目标的 X 坐标。间距过小时夹指可能沿把手方向闭合，策略会考虑先将其转动。');
  if(s.startsWith('error = g'))return note('Tip error','末端偏差',
    'Subtract the estimated contact point from the goal to determine the correction vector in metres.',
    '从目标减去估计的接触点，得到修正向量，单位为米。');
  if(s.startsWith('self.switch')||s.startsWith('self.stage =')||s.startsWith('self.i =')||s.startsWith('self.phase ='))return note('Change phase','切换阶段',
    'Store the new state. Later calls use this state to choose the next movement.',
    '保存新状态，后续调用用它决定下一步动作。');
  if(/self\.(t|time) (\+=|=)/.test(s))return note('Phase clock','阶段计时',
    'Count updates since the most recent reset of this counter. Each controller update spans 12.5 ms of simulation.',
    '记录上次清零后经过的控制步数。每步对应 12.5 毫秒仿真。');
  if(func==='_parse_obs'||s.startsWith('o_d ='))return note('Unpack observation','解析观测',
    'The scripted expert names the parts of the observation it uses. Unused fields remain in the standard input format.',
    '专家脚本给需用的观测字段命名。未用到的字段仍保留在标准输入中。');
  if(s.startsWith('action =')||s.startsWith('a = np.empty'))return note('Allocate action','准备动作数组',
    'Reserve three translation slots and one gripper slot. They will be filled by the following calculations.',
    '为三维平移和夹爪各预留槽位，接下来的计算会填满这四个值。');
  if(s.startsWith('if ')||s.startsWith('elif '))return note('Test branch','判断条件',
    'Check this condition against the current values. The live trace shows the branch taken in this cycle.',
    '用当前数值判断这个条件。逐行执行界面只显示这一拍实际走过的分支。');
  if(func==='_desired_pos')return note('Expert target','专家目标',
    'Use hand, object and goal coordinates to select a target for the gripper. Values here are in metres.',
    '根据手、物体和目标坐标选择夹爪的目标点，单位为米。');
  if(func==='_grab_effort'||s.includes('grab_')||s.startsWith('a[3]'))return note('Gripper effort','夹爪指令',
    'A positive command closes the fingers. A negative command opens them.',
    '正值让手指闭合，负值让手指张开。');
  if(s.startsWith('return '))return note('Return action','返回动作',
    'Send three translation components and a finger command back to the caller. The simulator clips the translation to the workspace.',
    '向调用者返回三个平移分量和一个夹爪指令。仿真器把平移限制在工作空间内。');
  return note('Update '+s.split('=')[0].trim(),'更新 '+s.split('=')[0].trim(),
    'The right side is evaluated using this cycle’s observation and stored controller state. Select a line to revisit its result.',
    '右侧用这一拍的观测和控制器状态求值。点选某一行可以回看当时的结果。');
}
