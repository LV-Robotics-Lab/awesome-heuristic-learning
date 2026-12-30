import {pythonLink} from '../engine.js';

function report(host,t,task,el,anchor){
  const {ring,kind}=task.state;
  const panel=el(host,'section','dr-results');
  el(panel,'strong','',t('Returns and crashes','回报与碰撞'));
  const table=el(panel,'table'),head=el(el(table,'thead'),'tr');
  for(const col of [t('Seeds','种子'),'Python','Chrome',t('Crashes','碰撞')])el(head,'th','',col);
  const body=el(table,'tbody');
  const data=ring?[['10.0607',6],['10.0469',1],['9.9701',7]]:[['26.6725',21],['27.0337',1],['27.4413',3]];
  for(const [i,[score,crashes]] of data.entries()){
    const row=el(body,'tr');
    el(row,'th','',[t('Test','留出'),'0–31','100–227'][i]);
    for(const col of [score,score,crashes+'/'+[256,32,128][i]])el(row,'td','',col);
  }
  el(panel,'p','',t('The first row covers seeds 70040000–70040255. Every score, length, crash flag and average speed matched the published values at their reported precision. Both implementations chose the same actions in all three groups.',
    '第一行对应种子 70040000–70040255。每局的回报、步数、碰撞标记和平均速度均按作者记录精度吻合。三组中浏览器与原版 Python 的动作全都一致。'));
  el(panel,'p','',ring?
    t('At very low speed, the largest steering difference was 0.0021 rad. The position error stayed below 0.000003 m per axis. The development log gives 10.12 and zero crashes. The two development runs above both had crashes.',
      '接近停车时，转角最大相差 0.0021 弧度。位置各轴的误差均小于 0.000003 米。开发日志记载 10.12 分、无碰撞，本次两组开发集均出现了碰撞。'):
    t('Position components differed by less than a nanometre here. The log lists 27.24 and 3.1% crashes for Dev 2. These runs gave 27.4413 and 2.34%.',
      '在本次核对中，位置各分量误差均小于一纳米。开发日志中的第二组为 27.24 分、3.1% 碰撞，本次实测为 27.4413 分、2.34% 碰撞。'));
  const seed=ring?70040085:70040001;
  const jump=el(panel,'button','dr-loss',t('Inspect crash · ','查看碰撞 · ')+seed);
  jump.type='button';jump.onclick=()=>task.crashExample();
  anchor(panel,pythonLink('results/'+kind+'256.csv'),t('Release ↗','原始数据 ↗'));
  anchor(panel,pythonLink('results/hl_iterations.json'),t('History ↗','迭代记录 ↗'));
  anchor(panel,pythonLink('evaluate.py')+'#L45-L73',t('Evaluator ↗','评测器 ↗'));
  return panel;
}
export function references(task,t){
  const kind=task.state.kind,driver=kind+'.js';
  return {driver,prefix:'traffic/',scoring:45,report,menu:[
    ['live',t('Follow JS','跟随 JS')],[driver,t('Driver · JS','策略 · JS')],['dynamics.js',t('Physics · JS','物理 · JS')],
    ['roads.js',t('Sensors · JS','观测 · JS')],['networks.js',t('Lanes · JS','车道 · JS')],
    ['random.js','PCG64 · JS'],['engine.js',t('Loop · JS','循环 · JS')],
    ['policies/'+kind+'.py','GitHub · 998 B'],['evaluate.py',t('GitHub · Scoring','GitHub · 评测')],
  ]};
}
export function explain(task,t){
  const {ring}=task.state;
  const title=ring?t('Is there a gap in the roundabout?','环岛里还有空位吗？'):t('Can the car change lanes safely?','这次变道安全吗？');
  const summary=t('The yellow car chooses once a second. This JavaScript port of a 998-byte Python driver reads the table, with row 0 for the driver and up to four numbered neighbors. Dots mean absent rows. The input stays fixed while the cars move. ',
    '黄色自车每秒决策一次。本页把 998 字节的 Python 策略移植为 JavaScript。观测表中第 0 行是自车，后续四行对应带编号的邻车，圆点表示缺失。车辆前进时仍保留产生动作的那一帧输入。')+
    (ring?t('Try Conflict on 70040000. Dashed lines show the last pair of forecasts. Their radii of 16 or 20 m differ from the actual lane centers at 20 and 24 m. The simulator moves at 15 Hz.',
      '在 70040000 号试试“冲突”。虚线表示刚计算的一对预测轨迹。策略用 16 或 20 米的近似半径，实际车道中心半径是 20 和 24 米。仿真每秒推进 15 帧。'):
      t('Try Margin on 70040000. Dashed lines show candidate paths. Red flags a negative margin. The thin amber trail is the car’s recent motion. The simulator moves at 5 Hz.',
      '在 70040000 号试试“余量”。虚线表示候选轨迹，红色表示余量为负，细琥珀色线为车辆实际走过的路径。仿真每秒推进 5 帧。'));
  const notes={
    ego:t('The first row holds absolute ego features. Recover the lane coordinate, forward speed in m/s and lateral speed in lanes/s. The driver ignores absolute x.',
      '首行为自车绝对观测。恢复车道坐标、以米每秒计的纵向速度和以车道每秒计的横向速度。策略忽略绝对 x。'),
    intent:t('Each neighbor row uses relative position and velocity. Estimate the intended lane by looking 0.45 s ahead laterally.',
      '邻车行使用相对位置与速度。横向外推 0.45 秒，估计对方想去的车道。'),
    full:t('Use memory only after the first decision and only if four other vehicles filled the table.',
      '首次决策之后，只有观测表已被四辆邻车占满时才考虑记忆。'),
    reach:t('Add 3 m to the largest longitudinal distance in the current observation. This is the threshold for reviving a remembered car.',
      '在当前观测的最大纵向距离上再加 3 米，作为恢复记忆车辆的门槛。'),
    unseen:t('Recover previously estimated vehicles farther ahead. Gold diamonds indicate their estimated positions when visible. Vehicle IDs never enter the driver.',
      '把估计位置还在前方更远处的旧车辆加入考虑。若在视野内，金色菱形表示推测位置。策略无法读取车辆编号。'),
    remember:t('For each of the four current neighbors, store its projected relative x after one second, intended lane, speed and lane again.',
      '对当前最多四辆邻车，记录一秒后的相对纵向位置、目标车道、车速和再次记录的车道。'),
    legal:t('Test the road boundaries and whether the previous lane change has progressed enough. The output gives depth, command, lane and legality.',
      '检查道路边界与上次变道的进度。输出依次为搜索深度、动作、车道和合法性。'),
    candidate:t('Start one legal alternative. Stages one and two try slower, left, right, hold and faster. The final stage tests a low-speed escape.',
      '开始推演一个合法候选项。前两层依次尝试降速、向左、向右、保持和提速。最后一层检查低速避险路径。'),
    settle:t('Retain 40% of the lateral speed and add the distance to the intended lane center.',
      '保留横向速度的 40%，加上与目标车道中心的偏差。'),
    predict:t('Advance the hypothetical position by 0.2 s. The first two stages use five updates apiece. The last stage uses eight.',
      '在预测里前进 0.2 秒。前两层各更新五次，最后一层更新八次。'),
    converge:t('Close one third of the speed error. This simplified forecast is separate from the simulator’s actuators.',
      '消除三分之一的速度误差。这是简化预测，实际车速由仿真器的执行器调节。'),
    margin:t('Keep the minimum longitudinal clearance to vehicles that may overlap laterally. The rule allows for closing speed. A value of 99 means no constraint yet.',
      '检查可能横向重叠的车辆，按追近速度调整纵向安全距离并取最小余量。99 表示尚未遇到约束。'),
    unsafe:t('Penalize a candidate with negative clearance and skip its descendants. Earlier conflicts cost more.',
      '余量为负就惩罚该路径，并跳过后续推演。越早发生冲突，惩罚越大。'),
    escape:t('The first safe final-stage escape ends this search branch. A lane change costs 0.3.',
      '最后一层首次找到安全退路时结束该分支。变道会扣 0.3。'),
    risk:t('Check whether a nearby driver could gain room by cutting into the candidate lane. This is a heuristic prediction.',
      '检查附近司机是否能通过切入候选车道获得更大空间。此处只是在预测风险。'),
    ahead:t('Estimate room ahead in the candidate lane from projected traffic. The result feeds the second stage’s score.',
      '根据外推车流估算目标车道前方空间，供第二层评分使用。'),
    gain:t('Balance speed, lane preference, cut-in risk, switching cost and the second-stage gap.',
      '结合车速、车道偏好、并线风险、变道成本与第二层前向间距评分。'),
    backup:t('Add 95% of the chosen continuation value to the current gain. The call stack shows the actual depth explored.',
      '把最佳后续价值的 95% 加到当前收益上。调用栈显示真实的递归层数。'),
    best:t('Keep a better alternative, or the lower command number on a tie. The displayed tuple gives depth, command and score.',
      '保留价值更高的方案，同分时选择动作编号较小的方案。显示深度、动作和分数。'),
    position:t('Recover absolute x and y in metres and the two velocity components. Normalization clips each speed component at ±15 m/s.',
      '还原以米计的绝对横纵坐标与速度分量。输入归一化会把每个速度分量截到 ±15 米每秒。'),
    norm:t('Compute distance to the junction center and speed from the clipped input.',
      '根据截断后的输入计算距环岛中心的距离和车速。'),
    direction:t('Use the direction of travel. Below 0.4 m/s the rule assumes the car points up the approach.',
      '取实际行进方向。车速不超过 0.4 米每秒时假定车头朝入口前方。'),
    neighbor:t('Read the next present neighbor in world coordinates. Its table row also labels the car in the scene.',
      '读取下一辆可见邻车的世界坐标。路面上的编号对应它在观测表中的行号。'),
    approach:t('Check whether the driver is in the entry zone where the inner lane can help.',
      '检查自车是否处于可以考虑内圈绕行的入口区域。'),
    bypass:t('Scan for traffic in the inner corridor and on the east approach. The two flags indicate inside clear and east busy.',
      '检查内圈与东侧入口的车流。两个布尔量分别表示内侧畅通和东侧拥挤。'),
    inside:t('If the inner corridor looks clear and the east is busy, request a left move immediately. No arc test runs on this branch.',
      '若内侧畅通且东侧拥挤，立即请求向左换道。这一分支跳过圆弧预测。'),
    radii:t('Choose 16 m or 20 m for the driver and 20 m for a neighbor. These are the planner’s approximate radii.',
      '预测时为自车选择 16 米或 20 米半径，邻车取 20 米。这些是策略使用的近似值。'),
    behind:t('Ignore a neighbor more than 5 m behind the direction of travel.',
      '沿行进方向落后超过 5 米的邻车不参与此轮预测。'),
    egoArc:t('Blend the current velocity with a proposed speed. Propagate the ego model in five increments up to this horizon.',
      '把当前速度与试探速度混合，在五个小步内推演到当前预测时刻。'),
    otherArc:t('Propagate one neighbor independently for the same time. Gold shows the second path.',
      '用相同的预测时间单独外推一辆邻车，金色虚线标示这条路径。'),
    distance:t('Compare the distance between the two forecast endpoints with the clearance buffer in metres.',
      '计算两个预测终点之间的距离，并与以米计的安全阈值对照。'),
    conflict:t('A gap below the buffer ends this check. Each pair can be tested at six horizons, from 0.45 to 2.8 seconds.',
      '间距小于门槛时立即结束本次检查。每对车辆最多检查六个预测时刻，从 0.45 秒到 2.8 秒。'),
    braking:t('If the first pass detects a conflict at the current test speed with a 10.8 m buffer, request a slower speed.',
      '首轮以当前试探速度和 10.8 米门槛判断，发现冲突就请求降速。'),
    faster:t('Test a higher speed with a 12.2 m buffer. Maintain the command if risky, otherwise request a faster speed.',
      '用 12.2 米门槛试探更高车速。存在风险就保持，否则请求提速。'),
    choice:t('Commands 0 through 4 mean left, hold, right, faster and slower. Only the present command is sent to the simulator.',
      '动作 0 到 4 依次表示向左、保持、向右、提速、降速。只把本轮的一个动作送入仿真器。'),
    apply:t('Translate the discrete command into a target lane and speed. A requested lane change may be unreachable.',
      '把离散指令换成目标车道和车速。若车道不可达，变道请求不会生效。'),
    actuator:t('At each physical frame, recompute steering in radians and acceleration in m/s² toward the targets.',
      '每个物理帧都按目标重新计算转角和加速度，单位为弧度与米每二次方秒。'),
    traffic:t('Update the other vehicles with lane following, IDM car following and eligible MOBIL lane changes.',
      '更新其余车辆，执行车道跟踪、IDM 跟驰以及满足条件时的 MOBIL 变道判断。'),
    motion:t('Integrate the bicycle model on every car and apply any stored impact. The scene changes at this operation.',
      '对每辆车积分自行车模型，并施加先前记录的碰撞位移。车辆画面在此步更新。'),
    contacts:ring?t('Check swept rectangles for every vehicle pair. An impending impact is applied at the next integration.',
      '对所有车辆对检查矩形扫掠碰撞。即将发生的撞击会在下一次积分时施加。'):
      t('The fast highway task checks swept rectangles only for pairs involving the driver.',
        '高速路快速版只检查包含自车的车辆对，使用矩形扫掠判定碰撞。'),
    clock:t('Complete one physical substep. The input table remains fixed until the next decision.',
      '完成一个物理子步。观测表会保留到下一次决策。'),
    sense:t('Collect a fresh normalized 5 × 5 observation for the next decision. The output here is its ego row.',
      '为下次决策生成新的 5 × 5 归一化观测。这里显示新观测中的自车行。'),
    onRoad:t('Check the nearest lane’s longitudinal and lateral boundaries before scoring.',
      '结算奖励前，检查车辆是否还在最近车道的纵向和横向范围内。'),
    penalty:t('A crash subtracts one before reward normalization.','碰撞会在奖励归一化之前扣一分。'),
    lateralCost:t('A left or right request costs 0.05 before normalization.','向左或向右的请求在归一化前会扣 0.05。'),
    ringRaw:t('Combine the collision penalty, discrete speed index bonus and lane-change cost.',
      '合并碰撞惩罚、离散速度挡位奖励与变道成本。'),
    ringReward:t('Scale the reward by the task’s range. Off-road steps get zero.','按任务范围缩放奖励。离开道路时奖励为零。'),
    forward:t('Use the forward component of speed. Map 20–30 m/s to zero through one and clip.',
      '用纵向速度分量，把 20 至 30 米每秒映射到零至一并截断。'),
    fastRaw:t('Combine crash penalty, target lane preference and forward progress.','合并碰撞惩罚、目标车道偏好和纵向行驶奖励。'),
    fastReward:t('Normalize the highway reward and set it to zero off the road.','归一化高速路奖励，驶离道路则记零。'),
    terminal:t('A crashed driver ends the episode at this decision boundary.','若自车已经碰撞，本次决策周期结束后终止。'),
    horizon:t('Stop at the configured time limit.','到达规定的时间上限后终止。'),
    return:t('Add this second’s reward to the return. A higher return is better.','把本秒奖励计入累计回报。回报越高越好。'),
  };
  return {title,summary,notes:task.rows.map(({key})=>{
    if(!notes[key])throw Error('Missing traffic note '+key);
    return notes[key];
  })};
}
