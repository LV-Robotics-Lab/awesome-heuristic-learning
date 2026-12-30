const f=(x,d=3)=>x.toFixed(d);
const list=x=>'['+x.map(v=>f(v)).join(', ')+']';
const mm=x=>f(x*1000,1)+' mm';

export function script(ball,t,pulse=false){
  const plan=[
    ['observe',pulse?'t, x': 'o, t',pulse?t('t counts 10 ms commands from zero. x is the 46-value hand observation. The only entry used is the height of the nail tip.','t 从零起，每次控制递增一，间隔 10 毫秒。x 是 46 维观测，程序只用钉子顶端的高度。'):ball?t(
      'Read 30 hand coordinates and three relative positions. The displayed vector points from the ball to the palm. The controller gets a simulator observation every 10 ms.',
      '每 10 毫秒读取一次仿真观测，包括手的 30 个坐标和三组相对位置。显示的向量从球心指向掌心。'):t(
      'Gymnasium provides 46 observations. This controller reads only three of them, the position of the nail. Its clock counts decisions from zero.',
      '仿真提供 46 个观测值。控制器只读取其中的钉子位置三个数。决策时钟从零开始。')],
    ...(pulse?[
      [1,'d,g,j,b,c = [.5+.5*tanh((t-i)/10) for i in (10,35,88,121,146)]',t('Five smooth transitions start the approach, grip, lift, swing and follow-through. Each reaches 0.5 on the numbered command. Read their current values in order.','这五个平滑开关依次负责接近、握紧、抬起、挥动和收尾。它们在对应的控制步取值 0.5。下方按顺序显示当前值。')],
      [2,'z = .37 - 1.85*x[-2]',t('Read the nail height in meters and convert it into a pitch correction. With a nail 1 cm higher, z decreases by 0.0185.','读取以米计的钉子高度，换算为俯仰修正量。钉子高 1 厘米，z 减小 0.0185。')],
      [3,'p = [0, 1.25*g+.5*j-1] + [2*g-1]*2',t('Four numbers move one finger. The program uses the same pattern for three fingers, then inserts an extra command before using it once more.','四个数控制一根手指。三根手指重复同一组数，插入一个独立关节指令后，再用一次。')]
    ]:ball?[
      [16,'self.phase = 0',t('Only the first call initializes the approach and saves the palm-to-target vector.','只有第一次调用会初始化接近阶段，并保存掌心与目标的相对位置。')],
      [17,'vx, vy, vz = (o[-6:-3] - self.prev) * 100',t('Estimate palm velocity in metres per second from two observations. The first estimate is zero.','相邻观测的位移乘以 100，估算掌心速度，单位为米每秒。初始速度为零。')],
      [21,'offset = 0.0 if self.mode == "center" else 0.018',t('Center approaches the ball head-on. The other two controllers aim 18 mm to one side, leaving room for the fingers.','居中策略直接对准球心。另两种策略偏移 18 毫米，给手指留出空间。')],
      [26,'self.start = t',t('Start the closing sequence when the horizontal error to the offset point is below 18 mm or the clock reaches 80. This assignment runs once.','当水平误差小于 18 毫米，或步数达到 80，记下闭合动作的起点。这次赋值只执行一次。')],
      [27,'delay = t - getattr(self, "start", 0)',t('Measure steps since the hand entered the grasp phase. The clock alone cannot start the lift before that phase.','计算开始抓取后经过的步数。进入抓取阶段前不会抬手。')],
      [30,'ex, ey, ez = -o[-3:]',t('From a delay of 50 steps, steer the ball toward the target using their measured separation.','开始抓取 50 步后，用球与目标的实际位移引导搬运。')],
      [33,'ex, ey, ez = -diff + [0, -offset, -0.018 if self.phase else 0.10]',t('While approaching, aim 100 mm above the ball. After the phase switch, lower the aim point to 18 mm below the center.','接近时对准球心上方 100 毫米。切换到抓取后，对准球心下方 18 毫米。')],
      [34,'hand = finger([-0.5, -0.45, -0.3], [0.6, 0, 0, 0, 0.2])',t('Each decision constructs an open hand first. The next two branches can each replace it before any action is sent.','每步先生成张开的手形。随后两个分支可依次覆盖它，期间不会向仿真发送动作。')],
      [36,'hand = finger([1, 1, 1], [1, 1, 0.5, -0.6, -1])',t('At a delay of 23 steps, flex the fingers. Original shows the shared finger helper from door.py.','抓取 23 步后收拢手指。原始代码页包含来自 door.py 的手指辅助函数。')],
      [39,'hand = finger([0.65, 0.65, 0.7], [1, 1, 0.5, -0.6, -1])',t('Only the steady controller reduces finger closure after 52 steps. This limits how far the ball rolls back toward the wrist.','只有放松策略会在第 52 步后减轻屈指程度，减少球被挤向手腕的距离。')],
      [41,'ax = (…) if use_arm else (…)',t('The pitch target combines the measured joint angle, vertical error and palm speed. Its coefficients change for transport.','俯仰目标综合关节角、竖直误差与掌心速度。搬运阶段使用不同系数。')],
      [46,'arm = [(0.4 * x - 2 * ex + 0.21 * vx) / 0.25, …]',t('Build eight arm and wrist commands. The first four shown here include proportional and velocity corrections.','生成八个手臂和手腕指令。显示的前四个包含位置和速度修正。')]
    ]:[
      [12,'nail = o[-4:-1]',t('Read the nail position. The last observation is impact force, which this policy does not use.','读取钉子的位置。最后一个观测值是冲击力，当前策略没有使用它。')],
      [18,'if t < 25: ax = 0.14',t('Move an open hand around the handle for the first 25 decisions. The numbers show two arm and two wrist targets.','前 25 步张开手指接近锤柄。数值依次为两个手臂和两个手腕目标。')],
      [24,'elif t < 60: ax = 0.13',t('Close the fingers, hold the handle and change wrist angle. The transition depends on time.','合拢手指握住锤柄并改变腕角。这个切换只取决于时间。')],
      [27,'ax = -0.065 if self.mode == "fixed" else -0.061 - (nail[2] - 0.17)',t('From decision 60 the fixed policy uses −0.065. The feedback policy lowers pitch by the measured height difference from 0.17 m.','从第 60 步起，固定策略使用 −0.065。反馈策略依据实测钉高与 0.17 米的差值修正俯仰目标。')],
      [28,'ay = -0.096 if t < 88 else -0.3',t('The sideways swing changes at decision 88. Both policies use the same timing.','第 88 步改变横向摆动目标。两种策略采用相同的时间表。')],
      [31,'curl = [1, 1, 1]',t('Keep a closed grip for the swing. The return statement calls the shared finger helper once.','摆动时保持握紧。返回动作时调用一次共用的手指辅助函数。')]
    ]),
    [0,pulse?'return [.17+.28*d+(z-.45)*j+(.12-z)*c, .04*j-.51*b+.39*c, .5-1.5*b+1.5*c, .12+.12*d-.19*j, *3*p, .75*g-1, *p, .44*g, 1.15*g+.85*j-1, -.66*g, .62*g, 1-.73*g-.42*j]':ball?'return [*arm, *hand]':'return [(ax + 0.075) / 0.325, ay / 0.3, *wr, *finger(curl, thumb)]',t('Return the original Python controller’s ordered action vector. No actuator has moved yet.','原 Python 控制器返回有序动作向量，此时执行器还没有运动。')],
    ['clip','a = float32(action).clip(-1, 1)',t('Cast to float32 and clip to the normalized action limits, as in trial.py. The count shows commands outside the limits before clipping.','照 trial.py 转为单精度并限制在归一化动作范围内。显示裁剪前超界的指令数。')],
    ['scale','ctrl = mean + a * range',t('Convert the normalized vector to the real actuator ranges in the original model. The values show the first two targets.','根据原模型的执行器范围换算控制量，显示前两个目标。')],
    ['physics','do_simulation(ctrl, 5)',t('Advance five 2 ms MuJoCo steps. Contacts, friction and motion are simulated live. Recompute constraint forces as Gymnasium does.','连续运行五次 2 毫秒的 MuJoCo 物理步，实时计算接触、摩擦和运动。随后按 Gymnasium 的做法更新约束力。')],
    ['reward','reward = dense_reward(state)',t('Accumulate the environment’s dense reward. A positive return alone is insufficient for final success.','累计环境的稠密奖励。正回报本身无法确定末步是否成功。')],
    ['success',ball?'success = ball_gap < 0.10':'success = nail_gap < 0.01',ball?t(
      'The ball center must be less than 100 mm from the target. Compare reaching the goal at least once with keeping it there at step 200.',
      '球心与目标的距离必须小于 100 毫米。可以对照是否曾经到达，与第 200 步是否仍在目标内。'):t(
      'The nail tip must be less than 10 mm from its final target. The trial continues through step 200 even after a successful strike.',
      '钉子的目标点与最终位置须相距小于 10 毫米。即使已经命中，仍继续运行到第 200 步。')]
  ];
  const title=pulse?t('Five smooth switches and a height reading','五个平滑开关与一次高度读数'):ball?t('A lighter grip after lifting','抬手后减轻握力'):t('A swing matched to the nail','按钉高调整挥锤动作');
  const summary=pulse?t('Advay tuned grip, lift and swing by search. The timing stays fixed. The first actuator responds to the nail height with gain j − c, strongest between lift and follow-through.','Advay 用搜索调节握紧、抬手和挥锤。时间表固定，第一个关节按 j − c 的比例使用高度修正，抬手到收尾之间最明显。'):ball?t('Keep the same start while changing the approach offset and final grip. Each policy observes the ball and the palm directly.','保持开局不变，调整接近偏移和最后的握力。每种策略都能直接读取球和掌心的相对位置。'):
    t('The hand reaches and closes on a clock. During the swing only the height-aware version uses the nail position to correct its pitch.','手按时间表接近并握紧锤柄。挥动时，只有反馈策略读取钉高并修正俯仰。');
  return {lines:plan.map(x=>x[1]),guide:{title,summary,notes:plan.map(x=>x[2])},
    emit:(key,value)=>({line:plan.findIndex(x=>x[0]===key),value})};
}
export function display(n,values,t){
  if(n===0)return values.length+t(' commands',' 个指令')+' · '+list(values.slice(0,2));
  if(n===21)return mm(values[0]);
  if(n===12)return t('height ','钉高 ')+mm(values[2]);
  if(n===27&&values.length===2)return t('phase ','阶段 ')+values[0]+' · '+values[1];
  if(n===26||n===16)return String(values[0]);
  return values.length===1?f(values[0],4):list(values);
}
