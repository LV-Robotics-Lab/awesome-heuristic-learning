// Expression text comes straight from the active program. Extra rows are the
// simulator, learning and acceptance boundaries, each keyed to a suspension.
export function program(p,t,lesson){
  const list=[];
  function line(key,code,en,zh){list.push([key,code,t(en,zh)])}
  line('drive','input = drive.next()',
    'The environment moves the cup. Only the driver knows the upcoming reversals. The controller receives the current position, velocity and acceleration.',
    '环境驱动杯子，未来的变向只对环境可见。控制器能读到当前杯子的位置、速度和加速度。');
  line('solve','plant.tick(target, closed, cup, barrier)',
    'Move the Panda servos for 10 ms. Each tick runs ten 1 ms MuJoCo steps. During release and flight, sample checks contact and interpolates the crossing at rim height.',
    '用 10 个 1 毫秒的 MuJoCo 步驱动机械臂。松手和飞行期间，sample 逐步检查接触，并在穿过杯口高度时做插值。');
  line('settle','settle()',
    'A point inside the rim is insufficient. The ball must stay in the cup with low vertical speed for half a second. If there are two, both must stay in.',
    '球过杯口后，还要在杯里连续停稳半秒才算成功。有两颗球时，两颗都必须留在杯里。');
  line('observe','observe(input)',
    'These are measured states in the simulator. Before the throw the arm has to reach its hover pose and hold the ball. During the swing and flight, the decision stays fixed.',
    '这里读取仿真中的状态量。手臂要先稳稳抓着球到达投掷准备位。挥臂和飞行时，已作出的决定不再改动。');
  const notes={
    h:['Ball height above the rim. This drives the straight drop for orange.', '球心比杯口高多少。橙球竖直下落时用它算下落时间。'],
    line:['Target Y coordinate for the throw. The cup shuttles along this axis.', '投掷的目标横坐标，杯子沿这条 Y 轴往返。'],
    vz0:['Vertical launch speed in m/s. The original uses the planned speed. The fit estimates it from the first 80 ms of free flight.', '离手时的竖直速度，单位为米每秒。原程序使用计划值，拟合后用离手后的前 80 毫秒内的自由飞行数据估算。'],
    flight:['Solve for the time the ball crosses the rim on the way down. The height inside the square root is the estimated launch height in meters.', '求解球下落到杯口时的飞行时间。根号里用到了估算的离手高度，单位为米。'],
    t:['Time from commitment until the ball reaches the rim, including the swing and the short delay until the ball clears the fingers.', '从决定出手到球过杯口的时间，包括挥臂和打开夹爪后球真正离手的延迟。'],
    w2:['Estimate squared angular frequency from observed cup motion and travel amplitude. This is the rate of the cup’s back-and-forth motion.', '从杯子的运动和行程振幅估算往复运动的角频率平方。'],
    drift:['Higher-order correction. Near a turn, continuing the current acceleration for the entire flight gives a poor prediction.', '高阶修正项。杯子快要掉头时，假定它在整个飞行期间都保持当前加速度，容易预测错位置。'],
    x:['Predicted X when the ball reaches the rim. The first ball in the pair targets the blue cup.', '球过杯口时预测的 X 坐标。双球任务先把橙球放入蓝杯。'],
    y:['Predicted Y at rim crossing. Compare this with the throw line. Original extrapolates using the current acceleration. Fitted also accounts for changes in acceleration.', '球过杯口时预测的 Y 坐标。原版按当前加速度外推，拟合版还会修正加速度变化。'],
    miss:['Predicted distance in meters. The actual miss at the rim comes later, from the moving ball and cup.', '预测偏差，单位为米。实际偏差要等球过杯口再量。']
  };
  // Leave space for the two new expressions in a teaching run. IDs stay
  // stable across the change, so old call packets retain their line numbers.
  for(const name of Object.keys(notes)){
    if(name in p.let)line(name,name+' = '+p.let[name],...notes[name]);
    else if(lesson&&['w2','drift'].includes(name))
      line(name,'// '+name+t(' · after fitting',' · 拟合后启用'),...notes[name]);
  }
  line('aim','aim = ['+p.aim.join(', ')+']',
    'The arm aims for this fixed point and chooses its timing to meet the cup there.', '机械臂瞄准这个点，等杯子和球能同时抵达再动。');
  line('open','commit = ready && !blocked && ('+p.release+')',
    'The expression runs only after the arm is ready and clear. A yes starts the red swing or opens the fingers immediately for a vertical drop.',
    '机械臂就绪且路径畅通后才判断出手条件。红球需要先挥臂，橙球则直接打开夹爪。');
  if(p.state?.waitTicks)line('waitTicks','waitTicks ← '+p.state.waitTicks,
    'A stored counter adds 14 control ticks after the first eligible throw. A new value becomes available on the next tick.',
    '首次满足出手条件后固定等待 14 拍。寄存器写入的值从下一拍开始生效。');
  line('swing','phaseTo("swing")',
    'The throw is committed. The controller cannot change its mind if a cup now reverses direction.', '挥臂开始。即使杯子现在掉头，控制器也不能撤回这次投掷。');
  line('release','release()',
    'Open halfway through the swing. The ball leaves through simulated finger contact. The controller never assigns it a velocity.',
    '挥臂过半时松爪。球通过手指接触获得速度，控制代码不会给球直接赋速。');
  if(lesson){
    line('launch','launchVz, launchZ = estimate(flight, 0.08)',
      'Use gravity to extrapolate each sample back to separation, then take medians for launch speed and height.',
      '用重力把离手后前 80 毫秒的样本逐个反推到离手瞬间，再取速度和高度的中位数。');
    line('amplitude','amplitude = median(estimates)',
      'Estimate sinusoidal travel from the first half of the pre-swing measurements. Discard samples too close to the center for a reliable estimate.',
      '用挥臂前的前半段观测估算往复振幅，去掉离中心太近、估计不可靠的样本。');
    line('forecast','rmseMm = score(policy, checks)',
      'Compare six forecasts against later cup positions in the same record. This measures prediction error. The next test checks actual catches.',
      '对同一段记录的后半段，比较六种预测式与稍后杯子位置间的均方根误差。真正的接球效果下一步再检验。');
    line('fit','candidate = parsePolicy(candidates[chosen])',
      'Extra terms must save at least 1 mm. The chosen forecast must also cut at least 20% from the original error.',
      '添加项必须至少减少 1 毫米误差，入选式还须比原预测的误差低至少 20%。');
    line('pair','before, after = runPair(scene)',
      'Run both programs on each of six starts in a separate simulator. No further fitting takes place here.',
      '在独立仿真里对六个输入分别运行原版和候选程序。此时不再调整参数。');
    line('accept','if (accepted) reset(candidate)',
      'Retry if the new controller recovers the miss and keeps all previous catches. The retry uses the same initial state.',
      '候选程序必须补救失误，并保住原来已成功的全部验证例。通过后从同一初始状态再投一次。');
  }
  return {lines:list.map(x=>x[1]),ids:Object.fromEntries(list.map(([k],i)=>[k,i])),
    guide:{title:t('When should the hand let go?','什么时候该松开手？'),
      summary:t('A red ball and a moving cup have to arrive at one spot together. Watch the gap between the forecast before the swing and the measured distance at the rim.',
      '红球和运动中的杯子需要同时到达同一点。对照挥臂前的预测与球过杯口时量到的实际距离。'),
      notes:list.map(x=>x[2])}};
}
