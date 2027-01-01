import {verdict} from '../copula/notes.js';

export const labels={
  jepa:['Letters','拼字'],disturb:['Recovery','推移恢复'],marker:['Markers','插笔'],
  pods:['Earbud','耳机入盒'],cube:['Cube','转方块']
};

export function objective(task,t){
  if(task==='marker')return t(
    'Insert the blue marker first, then the red one. Both must finish upright with their caps touching the floor of the cup. The arms may not touch the cup.',
    '先插蓝笔，再插红笔。最后两支笔都要竖直，笔帽接触杯底。机械臂不能碰杯。');
  if(task==='pods')return t(
    'Find the earbud and its slot in two close-ups. Seat the stem on the floor, upright and within 4 mm of its goal. The arm may not touch the case.',
    '用两张特写分别找耳机和槽位。耳机须竖直入槽、柄端触底、位置误差不超过 4 毫米。机械臂不能碰盒。');
  if(task==='cube')return t(
    'Hold both halves during a quarter turn. The right layer must finish within 1° of alignment, with at least 540 qualifying two-handed steps.',
    '双爪夹住两部分，转动四分之一圈。右层最终误差须在 1° 内，合格双爪夹持至少 540 拍。');
  if(task==='disturb')return t(
    'Watch the orange push, then the next top view. A displacement of at least 25 mm must be recovered. Try freezing the first image on this same start.',
    '留意橙色推力箭头和下一次俯拍。字母须被推开至少 25 毫米，再由双臂归位。可在同一开局冻结首帧做对照。');
  return t('Arrange JEPA in order. Lift each letter by at least 50 mm and set it flat within 6 mm of its target.',
    '按顺序排出 JEPA。每个字母至少抬起 50 毫米，再平放到距目标 6 毫米以内。');
}

export function outline(scene,source,t){
  const beta=scene.revision==='r6b',threshold=beta?12:3;
  const raw=source.trimEnd().split('\n');
  if(raw.length!==269)throw Error('Expected camera.py at the R6 pin');
  const lines=raw.map(()=>''),notes=raw.map(()=>''),keys={};
  function note(ids,en,zh){
    for(const n of [ids].flat()){
      if(lines[n-1])throw Error('Duplicate line '+n);
      lines[n-1]=raw[n-1].trim();
      notes[n-1]='L'+n+'   '+t(en,zh);
    }
  }

  note(28,'Read the six hinge angles per arm in the private model. These measurements never come from the evaluation arena.',
    '从私有模型读取每臂六个关节角。评测场景不提供这些读数。');
  note(29,'Keep live views into predicted object positions and rotations. Later integration and visual corrections update these same arrays.',
    '保留预演物体位姿的数组视图。后续物理积分和视觉校正会更新同一片内存。');
  note(31,'Subtract predicted angles from the interpolated setpoints to obtain a signed tracking error.',
    '插值目标角减去预测角，得到带符号的跟踪误差。');
  note(32,'Accumulate 0.035 times the error. Clamp each integral term at ±0.32.',
    '累积 0.035 倍角误差，各积分项限制在正负 0.32 之间。');
  note([34,35],'Mix the proportional and integral terms. Clip the correction at ±0.35 rad. The seventh value drives one finger in metres. The other finger mirrors it.',
    '叠加比例和积分修正，角度修正上限为正负 0.35 弧度。每臂第七个数是单侧夹指的位移目标，单位为米。另一侧作镜像运动。');
  note(45,'Read limits for the working arm. The wrist origin lies 106.03 mm behind the grasp point.',
    '读取当前手臂的关节限位。腕部原点在抓取点后方 106.03 毫米。');
  note(46,'Start with a large cost. Try the current setpoints first, then up to three other postures.',
    '代价从大值开始。先试当前关节目标，再试至多三种姿态。');
  note(48,'SciPy fits wrist position and orientation by repeatedly calling f and Arm.fk. Read evaluation count, cost and six angles here.',
    'SciPy 反复调用 f 和 Arm.fk，拟合腕部位置与朝向。这里显示求值次数、代价和六个关节角。');
  note([49,50,51],'Keep the best cost so far. Below 1.25 × 10⁻⁷ the search stops early and returns the corresponding angles.',
    '保留当前最低代价。低于 1.25 × 10⁻⁷ 时提前结束，并返回对应的角度。');
  note(53,'A fresh approach to a letter first moves 12% toward the target over 408 steps. This shortened move requests the next image.',
    '首次接近字母时，用 408 拍走完到目标距离的 12%。这段短移动结束后请求下一张图。');
  note([54,55],'Set the motion phase and copy the starting command. The look segment reports “approach” to the evaluator.',
    '设置运动阶段，复制起始指令。拍照前的小段运动在评分器里仍标作 approach。');
  note(57,'Normalize progress so the command reaches the target at 76% of the allotted steps.',
    '进度归一化，在规定拍数的 76% 处到达目标指令。');
  note([58,59],'Ease in and out with x²(3 − 2x). Interpolate all commanded joints, including the gripper.',
    '用 x²(3 − 2x) 平滑起止，同时插值关节和夹爪目标。');
  note([60,61],'Only the final tick of a “look” sets the photo flag. A bare yield returns to Arm.step for one predictor update.',
    '仅在 look 的最后一拍设置拍照标志。空 yield 回到 Arm.step，继续一次预测更新。');
  note(63,'Only the cube task takes this bimanual branch. The other four use sequential pick and place.',
    '方块进入双臂协同分支。其余四项按顺序抓放。');
  note([64,66],'Read the predicted cube pose. For the turn, move the paired grasp centre halfway toward the target and lower it by 0.5 mm.',
    '读取预测的方块位姿。转动时，把双爪夹持中心移向目标一半并下调 0.5 毫米。');
  note([69,70],'Compute opposing contact targets along the local cube axis. Each arm solves its own inverse kinematics.',
    '沿方块局部轴计算两侧接触目标。每只手臂分别解逆运动学。');
  note([71,72],'At stage 4 the right wrist target changes by −1.578 rad. Each stage supplies its own target for one finger per hand.',
    '阶段 4 开始把右腕目标减去 1.578 弧度。当前阶段给出两臂各自的单指位移目标。');
  note([73,74,75,76],'During release, keep the left finger target at 4 mm for 300 steps while the right gripper opens.',
    '松开时右爪先打开，左爪的单指目标保持在 4 毫米，共 300 拍。');
  note([77,78],'Send the paired setpoints to both arms. Only stage 4 is flagged as “turn”. Both arms return home at the end.',
    '将成对目标交给双臂。仅阶段 4 标记为 turn。最后双臂回到初始姿态。');
  note([80,81],'J denotes either JEPA task. B is the earbud. Begin at item zero with no retries.',
    'J 表示任一拼字任务，B 表示耳机。从第 0 件开始，重试计数归零。');
  note([83,84],'After all planned placements, compute the Euclidean errors in the predictor.',
    '全部预定抓放结束后，在私有模型里计算各物体的位置误差。');
  note([85,86],'For letters, revisit the largest remaining error above 5 mm. Stop after two retries.',
    '拼字时若最大剩余误差超过 5 毫米，重抓偏差最大的字母。最多重试两次。');
  note([87,88,89],'Select an item and its known goal. Later packet rows carry the item index and phase alongside the command.',
    '选取物体和已知目标。后续控制包同时携带物体编号、阶段与控制量。');
  note([91,92],'Record the predicted source pose before approach. Add the local offset for this letter, marker or earbud.',
    '接近前记录预演里的物体位姿，并使用相应字母、笔或耳机的局部抓取偏移。');
  note(93,'R6 tests whether E is in an outer slot, with y above 45 mm and |x| above 100 mm. If so, move the local grip offset to −32 mm on y.',
    'R6 判断 E 是否在外侧，要求 y 高于 45 毫米、|x| 大于 100 毫米。若是，将局部抓点的 y 偏移设为 −32 毫米。');
  note([94,95],'Rotate the grip offset into the world frame. Use 33 mm grip height for markers and 35 mm otherwise.',
    '将抓点偏移旋转至世界坐标系。笔的抓取高度为 33 毫米，其余为 35 毫米。');
  note(96,'Choose the arm from source and goal geometry for letters. Other items use their assigned arm. A recovery keeps its previous arm.',
    '拼字按起点和目标位置选臂，其余物体用指定的手臂。恢复时沿用原手臂。');
  note([97,98],'Set the destination and vertical clearance. Letters get 105 mm of clearance, other objects 140 mm.',
    '设定目标点和上方净空。字母预留 105 毫米，其他物体预留 140 毫米。');
  note([99,100],'Extract in-plane yaw from the predicted rotation matrix and read any letter-specific grip angle.',
    '从预测旋转矩阵提取平面偏航角，读取各字母对应的抓取角度。');
  note([101,102],'Try the two equivalent wrist directions 180° apart. Prefer the smaller absolute wrist rotation.',
    '尝试相差 180° 的两个等价抓取方向，选取腕部转角绝对值更小的方向。');
  note([103,104,105,106,107],'Insertion requires turning a horizontal item upright. Transform its grasp offset into the final orientation.',
    '插入任务需要把横放的物体转为直立，并按最终姿态换算抓点偏移。');
  note(109,'Solve inverse kinematics, append a single-finger target and interpolate. The trace shows arm, position, finger travel, duration and phase.',
    '解逆运动学，追加单指目标，再插值。这里依次显示手臂、位置、单指位移、拍数和阶段。');
  note([110,112],'Set the finger travel for the approach. Subsequent approaches within this grasp use the recovery phase.',
    '设定接近时的夹指位移。同一次抓取中再次接近时使用恢复阶段。');
  note(111,beta?'R6b starts a final regrasp as a fresh approach. That asks for another image after a 408-step move.':
    'A final regrasp uses the current estimate. The recovery phase skips the extra 408-step camera approach.',
    beta?'R6b 在末尾补抓时按首次接近处理。先移动 408 拍，再次请求图像。':
    '末尾补抓时沿用最近一次估计。进入恢复阶段，省去额外的 408 拍取图动作。');
  note(113,'Check the item after approach. A 3D shift above 8 mm restarts the approach. This is a separate test from the '+threshold+' mm visual correction on line 266.',
    '接近后检查物体的三维移位。位移超过 8 毫米就重新接近。此判定和第 266 行的 '+threshold+' 毫米视觉修正分开。');
  note([114,115,116],'Descend, close the gripper, then lift vertically.',
    '向下接近，闭合夹爪，再垂直抬升。');
  note(117,'Leave the grasp loop when the predicted object centre rises above 50 mm.',
    '预演中的物体中心高于 50 毫米后，退出抓取循环。');
  note([118,119],'Carry the object above the goal. Letters then descend to their placement height.',
    '把物体运到目标上方。字母随后降至放置高度。');
  note([121,122,123],'Compute the current fingertip centre from the predicted wrist pose before a placement correction.',
    '调整放置位置前，从预演腕部位姿计算两指中心。');
  note([124,125,126],'Clip position error at 25 mm per axis and cancel letter yaw during two alignment passes.',
    '在两轮对齐中，每个轴的位置误差截断到 25 毫米，同时消除字母偏航误差。');
  note([128,129,130],'Move the tool with the item toward its target. For insertions the remaining height decreases in seven increments.',
    '按物体相对夹爪的位姿靠近目标。插入任务分七次降低剩余高度。');
  note([131,132,133,134],'Open at the predicted fingertip centre, clear the item and retract the arm.',
    '按预测指尖中心张爪，让开物体后撤回手臂。');
  note([135,136,137],'Advance to the next item or recheck the worst letter. The done phase still requires 175 simulator steps.',
    '前往下一件，或复查误差最大的字母。进入 done 后还需运行 175 个仿真步。');

  note(157,'Read the next header. Values 0–5 request camera views. A larger value gives the number of command rows in a batch.',
    '读取下一条消息头。0 到 5 表示请求相机视图，更大的数表示这批指令的行数。');
  note(159,'Render the requested top view of the arena. The original transport sends 442,368 RGB bytes. The browser uses two Python coroutines in one worker.',
    '按请求从评测场景俯拍。原通信接口发送 442,368 个 RGB 字节，浏览器由同一工作线程里的两个 Python 协程传递。');
  note([161,162,163],'Consume one 128-byte row. The first 14 doubles are arm commands. Two more describe the phase and item for the evaluator.',
    '取出一条 128 字节指令。前 14 个双精度数控制双臂，后两个数向评分器报告阶段和物体编号。');
  note(164,'Return 14 targets to the arena. This row reports phase, one-based item and the remaining queue length.',
    '向评测场景返回 14 个目标值。这里显示阶段、从 1 起算的物体序号和剩余队列长度。');
  note(170,'The planner requests a calibrated view by number. It receives only RGB bytes and knows the camera geometry.',
    '规划器按编号请求标定视图。它知道相机几何，收到的观测只有 RGB 字节。');
  note(183,'Threshold each pixel by its largest minus smallest channel, then label eight-connected components.',
    '按像素最大与最小通道之差做阈值分割，再标记八连通区域。');
  note([184,185,186],'Convert pixel centres to millimetres on the letter plane. Set up the template grid and a four-by-four cost matrix.',
    '将像素中心换算为字母平面上的毫米坐标，建立模板采样网格和 4 × 4 代价矩阵。');
  note([188,189,190],'Use one of the four largest components. Extract its centre, principal axis and half-pixel boundary points.',
    '从最大的四个区域中取出一个，提取中心、主轴和半像素边界点。');
  note([192,193],'Build each candidate from the published stroke segments. Estimate its centre and axis on the grid.',
    '由公开的笔画线段建立各个候选模板，从网格估计中心和主轴。');
  note([194,195],'Initialize the in-plane transformation by matching axes, then centres.',
    '先让主轴方向一致，再对齐中心，得到平面位姿初值。');
  note([196,197],'Score boundary distance, clipped to 8 mm, with a penalty beyond 0.37 rad. Here i is the component and j the letter.',
    '按边界距离打分，距离截断到 8 毫米，旋转超过 0.37 弧度时加罚。i 是区域编号，j 是字母编号。');
  note(199,'The minimum-cost assignment matches each region to exactly one of J, E, P, A.',
    '最小代价指派使每个区域恰好对应 J、E、P、A 中的一个字母。');
  note([200,201],'Refine x and y in millimetres and yaw in radians with robust least squares. The inset crosses project these estimated centres back onto the image.',
    '用稳健最小二乘细化毫米位置和弧度偏航角。小图中的十字把估计中心投回相机平面。');
  note(210,'Request a close-up. Only the green channel of this view enters the image fit.',
    '请求物体特写。该视图只有绿色通道进入图像拟合。');
  note([211,212],'Use the camera centre and known item height to compute millimetres per pixel.',
    '根据相机中心和已知物体高度，计算每像素对应的毫米数。');
  note([213,216],'Select dark pixels for the earbud, case or cube and bright pixels for markers. For the case, keep only the largest component.',
    '耳机、盒子和方块选取暗像素，笔选取亮像素。盒子只保留最大连通区域。');
  note([217,218,219],'Estimate the principal axis, then resolve its half-turn ambiguity. The cube takes an additional fitting step.',
    '估计主轴并处理相差半圈的方向歧义。方块还要再拟合一步。');
  note([220,221,222,223],'For the cube, fit edge slope and locate the centre from rows with sufficient contrast.',
    '对方块拟合边缘斜率，再从对比度足够的行估计中心。');
  note(224,'Translate the segmented centre to the object origin with its calibrated local offset.',
    '用标定的局部偏移，把分割中心换算到物体坐标原点。');
  note([226,227],'Place a hypothesis in the private world, render the same view and blur its green channel. Fit shows this render before blur.',
    '把候选位姿放入私有模型，用相同视图渲染并模糊绿色通道。拟合图显示模糊前的渲染。');
  note([228,229,230],'Compute image gradients and build a three-column Jacobian on sufficiently strong edges.',
    '计算图像梯度，在足够强的边缘上构造三列雅可比矩阵。');
  note([231,232],'Fit the observed-minus-predicted residual. Bound each update by 3 mm on x and y and 0.07 rad on yaw.',
    '对观测图和预测图的差做最小二乘拟合。每轮位置各轴限幅 3 毫米，偏航限幅 0.07 弧度。');
  note([233,234],'At a blur radius of 1 px or less, stop early if the weighted update norm is below 0.001.',
    '模糊尺度降到 1 像素或以下且加权更新量的模小于 0.001 时，提前结束拟合。');
  note([236,237],'Read the first 384 × 384 overhead image and take channel means over its central 8 × 8 patch.',
    '读取首张 384 × 384 俯视图，取中心 8 × 8 区域的通道均值。');
  note(238,'Short-circuit tests use colour spread, centre green minus red and local edge contrast. The two letter tasks share class 0. Markers, earbud and cube are 2, 3 and 4.',
    '依次检验通道极差、中心绿减红和局部边缘对比度，命中即停。两种字母任务同属 0 类，笔、耳机和方块依次为 2、3、4 类。');
  note([239,240,245,246],'Build a separate model from the inferred task template. No arena seed, object state, push schedule or contact list reaches the planner.',
    '按识别出的任务模板建立独立模型。规划器无法读取评测场景的种子、物体状态、外力安排或接触列表。');
  note([247,248],'Fit two views for markers, two for earbud and case, or one for the cube. These tasks request all their views before moving.',
    '插笔用两张特写，耳机和盒子各用一张，方块用一张。这些任务在运动前就已请求全部图像。');
  note([249,250,251,252,253],'Use the estimated charging-case pose to rebuild the private model and goal. The judge still checks the actual socket.',
    '根据估计的充电盒位姿重建私有模型和目标。评分器仍按真实槽位验收。');
  note([255,256],'Initialize the predictor from the measured poses. The pose setter runs forward dynamics again after each edit.',
    '按估计位姿初始化预演。每次修正后重新进行前向计算。');
  note([258,259],'Generate a row inside the predictor. Its arm feedback comes from that model. The row is buffered until an image request or the end.',
    '在预演模型中生成一行指令。手臂反馈来自这个模型，指令先缓存在队列中，直到请求图像或规划结束。');
  note(260,'Advance the private model by 2 ms. The arena remains stopped until the controller hands over the next batch.',
    '私有模型前进 2 毫秒。控制器交出下一批指令前，评测场景保持静止。');
  note([261,263,264,269],'Send a batch at an exposure, after 175 done steps, or at the planning limit. The arena executes those rows one by one.',
    '在拍照点、done 累积 175 拍或规划到达上限时发送整批指令。评测场景逐行执行。');
  note(266,'Compare measured and predicted letter centres on the plane. Only a discrepancy above '+threshold+' mm triggers a state correction.',
    '比较字母的实测和预测平面中心。只有两者相差超过 '+threshold+' 毫米才会修正状态。');
  note(267,'Update the private letter pose and clear its six velocities. The physical letter stays where the arena moved it.',
    '更新私有模型中的字母位姿，并清零其六个速度。评测场景中的字母仍留在受力后的位置。');

  function score(name,code,en,zh){
    keys[name]=lines.length;
    lines.push(code);
    notes.push(t('Evaluator · '+en,'评测器 · '+zh));
  }
  score('push','trial.disturb(p)',
    'Apply the sampled force for 55 steps. Measure the shift at step 180 and restart lift and grip counting for the pushed letter.',
    '按种子采样并施力 55 拍。到第 180 拍时测量位移，并重新累计受推字母的抬升和夹持。');
  score('write','d.ctrl.set(ctrl)',
    'Copy the 14 targets to the arena. L and R show the two single-finger targets in metres.',
    '向评测场景写入 14 个目标。L、R 表示左右爪各自的单指位移目标，单位为米。');
  score('physics','mj.mj_step(m, d)',
    'Integrate the arena for 2 ms. The second number is the number of contacts. Invalid states or solver warnings end the trial.',
    '评测场景积分 2 毫秒。第二个数字是接触数。非有限状态或求解器警告会终止本局。');
  score('contact','trial.measure()',
    'The four bits per object report the two left and two right fingertips in contact. Rule violations stop the run immediately.',
    '每件物体的四个比特分别记录左爪两指和右爪两指的接触情况。触犯规则会立即停机。');
  score('hold','trial.settle()',
    'Require 175 consecutive quiet, released steps with retracted grippers. The marker caps must also touch the cup floor.',
    '要求连续 175 拍静置、松爪并撤离。插笔任务还要求笔帽接触杯底。');
  score('judge','trial.result',
    'Inspect the current verdict. It may come from the final geometry checks, a safety condition or a timeout.',
    '查看本局判分。判分来自最终几何验收、约束检查或超时条件。');
  return {keys,lines,verdict:r=>verdict(r,t),guide:{
    title:t('Two worlds, one stream of pictures','两个物理场景，一条图像通道'),
    summary:objective(scene.task,t)+t(' The controller runs the Python in p.zip. Its private predictor can advance ahead of the arena. Lines follow camera.py, with sampled interpolation and PI updates. The last six rows show the browser evaluator. Pauses change viewing time only.',
      ' 控制器运行 p.zip 中的 Python。私有模型可以先于评测场景预演。行号对应 camera.py，插值和比例积分更新抽样显示。末六行是网页评分器。停顿只改变观看时长。'),
    notes
  }};
}
