import {original,cfg} from './runtime.js';

export const fmt=(x,n=3)=>x==null?'—':Number(x).toFixed(n);
const signed=x=>x==null?'—':(x>0?'+':'')+fmt(x,2);
export function headline(pair,menu,t){
  const [a,b]=pair.lanes;
  if(pair.done){
    const end=(lane,letter)=>{
      const m=lane.result.metrics;
      const status=m.pass?'✓':m.reason==='out_of_bounds'?t('out','出界'):m.reason;
      return letter+' '+status+' '+fmt(m.time,2)+' s · RMS '+fmt(m.rms)+' m';
    };
    return end(a,'A')+'　'+end(b,'B');
  }
  if(menu.device)return t('B uses local trigonometry. Rounding can change the finish time by one tick.',
    'B 车调用本机三角函数。舍入差异可能让到达终点的时刻相差一拍。');
  if(a.done||b.done){
    const lane=a.done?a:b,m=lane.result.metrics;
    const label=a.done?'A':'B',other=a.done?'B':'A';
    return (m.pass?t(label+' finished at ',label+' 车完赛于 '):
      m.reason==='out_of_bounds'?t(label+' crossed the edge at ',label+' 车轴心越界于 '):label+' '+m.reason+' ')+
      fmt(m.time,2)+' s · '+t(other+' keeps driving.',other+' 车继续行驶。');
  }
  if(menu.id===1){
    if(pair.tick>=234&&pair.tick<=295)return t(
      'Watch the turn rates. Both wheels of V5 brake near their limit. V6 leaves room to steer.',
      '看指令与实际角速度。V5 两轮几乎同时刹到极限，V6 为转向留出轮速差。');
    return t('V5 and V6 enter the bend at speed. Watch what happens when both wheels brake.',
      'V5 与 V6 高速入弯。观察两轮一起刹车时，指令和实际角速度有何不同。');
  }
  if(menu.id===0&&b.now.at&&Math.abs(b.now.at.e)>.55)
    return t('B axle '+signed(b.now.at.e)+' m. The run stops beyond ±1.8 m, even if the probe crossed earlier.',
      'B 车轴心偏差 '+signed(b.now.at.e)+' 米。判出界看轴心是否超出 ±1.8 米，前置点可以先越线。');
  if(menu.id===0)return t('A slows for the hairpin. B asks for 6 m/s even when it must turn.',
    'A 在发卡弯前减速。B 即使急转也保持 6 米/秒的目标速度。');
  if(menu.id===4)return t('Compare how much time each car trades for a tighter line through this bend.',
    '比较两车在弯道里贴近中心线的程度，再看各自用时。');
  if(menu.id===2||menu.id===3)return t('A learned from full traces. B saw only score summaries during development.',
    '开发时 A 参考完整逐帧反馈，B 只看成绩汇总。两车现在接收同样种类的观测。');
  if(menu.id===5)return t('Compare V12’s speed and axle error with the fixed-speed V0 on two consecutive bends.',
    '同向双弯，对比 V12 与定速 V0 的用时和车轴偏差。');
  return t('Gold shows the sensor offset. The car fails when the axle passes either edge.',
    '金色标记前置点偏差，轴心越过任一条边界即告失败。');
}

export function describe(lane,e,t){
  const n=e.row,v=e.values,s=lane.now,code=lane.key;
  if(e.key==='engine'){
    const why={
      axle:t('Project the axle onto the closest track segment. This distance is used for scoring.',
        '找到距车轴最近的赛道线段。车轴的横向偏差参与判分。'),
      probe:t('Project the point 1.2 m ahead. A positive offset means the probe lies left of the centreline.',
        '把前方 1.2 米处的探头投影到中心线，位于左侧为正。'),
      bounds:t('Check the axle against ±1.8 m, then check backtracking, progress jumps, finish and timeout.',
        '检查车轴偏差是否超出 ±1.8 米，再查倒退、进度跳变、到达终点和超时。'),
      input:t('Freeze three numbers. Neither controller receives the map or the axle error.',
        '固定本拍的三个输入。两份程序都读不到地图和车轴偏差。'),
      valid:t('The commanded mean must lie in [0, 8] m/s. Wheel targets may differ by at most 0.68 m/s.',
        '目标轮速均值须在 0 到 8 米/秒之间，两轮之差最多 0.68 米/秒。'),
      motorL:t('Update only the left wheel. Acceleration is limited to −5…+3 m/s².',
        '先更新左轮，加速度限制在 −5 到 +3 米/秒²。'),
      motorR:t('The right wheel has its own brake limit. Equal braking keeps the old speed difference.',
        '右轮独立限幅。若两轮同样减速，原本的轮速差就无法改变。'),
      integrate:t('Average old and new wheel speeds for 20 ms. Divide the difference in distances by 0.8 m to get the change in heading.',
        '分别用两轮新旧速度的平均值算 20 毫秒位移，两轮位移差除以 0.8 米得到航向变化。'),
      motion:t('Move along the midpoint heading. The next probe reading has not been calculated yet.',
        '沿本拍中点航向更新车身。下一拍的前置偏差尚未测量。'),
      end:t('The last sample counts toward RMS. The controller issues no new target on this sample.',
        '终止一拍也计入均方根偏差。该拍不会再向车轮发送新指令。')
    };
    return why[e.kind];
  }
  if(e.fn==='limit')return t('Once calls limit from line '+v.caller+' to clamp a value to its permitted range.',
    'Once 从第 '+v.caller+' 行调用 limit，将该值限制在上下界内。');
  if(e.kind==='entry')return t('Each call gets one probe reading, measured wheel speeds and a 20 ms interval. The program may ignore some inputs.',
    '每次调用收到一个前置偏差、实测左右轮速和 20 毫秒间隔。程序可只用部分输入。');
  if(e.kind==='return'){
    const [left,right]=v.result,request=(right-left)/cfg.width,actual=(s.right-s.left)/cfg.width;
    if(Math.max(left-s.left,right-s.right)<=-.6+1e-12&&Math.abs(request-actual)>.02)
      return t('Both wheels are asking for maximum braking. Their speed difference cannot grow in this tick.',
        '两轮减速请求都已触顶，本拍车轮速度差无法继续增大。');
    return t('Turn target '+signed(request)+' rad/s. The wheels currently give '+signed(actual)+' rad/s. Each motor responds separately.',
      '指令角速度 '+signed(request)+'，实测 '+signed(actual)+' 弧度/秒。两轮接下来分别响应。');
  }
  if(e.kind==='test'){
    if(code==='PID')return t(v.condition?'The integral update is allowed.':'Skip the integral update to avoid windup.',
      v.condition?'条件为真，本拍将更新积分项。':'条件为假，跳过积分更新，避免饱和时继续累积。');
    if(code==='Score')return t(v.condition?'The car is fast enough to update its heading and curvature estimates.':'Wait for a previous reading and speed above 0.65 m/s.',
      v.condition?'已有上一拍读数且速度足够，可以更新航向和曲率估计。':'等待上一拍读数，并要求速度超过 0.65 米/秒。');
    return t(v.condition?'Condition met. Enter this branch.':'Condition false. Skip this branch.',
      v.condition?'条件成立，将执行该分支。':'条件不成立，跳过该分支。');
  }
  if(code==='Once'){
    if(n<=12)return t('Use the last and current wheel speeds to estimate movement since the last sample.',
      '利用上一拍与当前轮速，估计两次观察之间的位移和转角。');
    if(n<=22)return t('Transform each stored point into the current car frame. Only samples already collected are available.',
      '逐点把已观测的线路变换到当前车身坐标系。程序只能用过去采集的点。');
    if(n<=36)return t('Look for separated points along the recent trace. Stop searching after finding the third.',
      '从历史观测中寻找有间距的点。找到第三个点就结束查找。');
    if(n<=47)return t('Estimate curvature from three points and retain recent sharp turns.',
      '用三个点估计曲率，保留最近遇到的急弯信息。');
    if(n<=61)return t('Estimate the local tangent, damp the heading error and limit the turn rate.',
      '估计局部切线，用航向误差提供阻尼，并限制角速度。');
    return t('Choose a speed that leaves enough difference between the wheel speeds to steer.',
      '兼顾弯道和循迹误差来选速，给左右轮留出转向余量。');
  }
  if(code==='Score')return n<14?t('Estimate the bend from the error change and measured wheel speeds. The map stays hidden.',
    '从偏差变化与轮速估计弯道，不读取赛道地图。'):
    t('Combine bend, offset and heading to limit speed and preserve room for steering.',
      '综合估计曲率、偏差和方向，限制速度并保留转向余量。');
  if(code==='Search')return t('Five fixed parameters tune the steering response and how strongly the car slows away from the line.',
    '五个冻结参数决定转向响应，以及偏离中心线后的减速幅度。');
  if(code==='PID')return t('Cruise stays at 3.6 m/s. Filtered error changes and a bounded integral adjust steering.',
    '巡航目标固定为 3.6 米/秒。滤波后的误差变化率与限幅积分项修正转向。');
  if('rate' in v)return t('Divide the change in probe offset by 0.02 s. A growing error can trigger braking before the axle drifts far.',
    '前置偏差的变化量除以 0.02 秒。探头偏差增大时，车轴还没偏远就可以开始制动。');
  if('step.prev' in v)return t('Store the reading for the next call. Each car starts with fresh memory.',
    '保存本次读数，供下一拍使用。每辆车每次开局都独立初始化记忆。');
  if('omega' in v)return t('Steer against the offset. The request is capped at ±0.85 rad/s.',
    '朝偏差的反方向打轮，指令角速度限制在 ±0.85 弧度/秒。');
  if('e' in v)return 'rate' in lane.locals&&n>=5&&code!=='V3'&&code!=='V4'?
    t('When the offset grows, add a term proportional to its outward rate.',
      '偏差扩大时，额外计入向外偏离的速度。'):
    t('Take the absolute probe offset so either direction can trigger a slowdown.',
      '取前置偏差的绝对值，向任意一侧偏离时都可以减速。');
  if('step.peak' in v)return t('Keep the larger of the current risk and a decaying memory. This delays acceleration at the bend exit.',
    '比较当前风险与衰减后的历史峰值，取较大者，避免在出弯时过早提速。');
  if('d' in v)return t('Multiply by half the axle width. Add this increment to one wheel and subtract it from the other.',
    '乘以轮距的一半，得到两轮相对平均速度一加一减的幅度。');
  if('v' in v&&'target' in lane.locals)return t('A wheel can lose at most 0.60 m/s across the 0.12 s response time. Raise the common target if a wheel would brake too hard.',
    '0.12 秒响应时间乘以最大减速度得到 0.60 米/秒。若某轮制动过猛，就抬高共同速度目标。');
  return t('Reduce the common speed as the recent error peak rises.',
    '近期峰值越大，两轮共同的目标速度就越低。');
}


const details={
  V0:['The original asks for 6 m/s and steers in proportion to the front offset. A sharp turn can send it off the road.',
    '初版要求保持 6 米/秒，转向只和前置偏差成比例，遇到急弯可能冲出边界。'],
  P1:['The low-speed reference uses the same steering law as V0 but requests 3 m/s.',
    '低速参照与 V0 共用转向律，巡航目标为 3 米/秒。'],
  Once:['A single submission estimates the line from up to 80 past points, then uses its inferred tangent and curvature to steer.',
    '一次提交的程序最多保留 80 个历史观测点，用估计的切向与曲率控制转向。'],
  Score:['This controller was refined using aggregate results. During driving it estimates heading and curvature from the probe and wheel speeds.',
    '开发阶段根据汇总成绩改写程序。行驶时根据前置偏差和轮速估计方向、曲率。'],
  PID:['The PID controller sets a 3.6 m/s cruise speed and limits its integral correction when steering saturates.',
    'PID 以 3.6 米/秒巡航，转向饱和时限制积分修正。'],
  Search:['The search varied five numbers in a fixed controller. Large offsets reduce its cruise target.',
    '固定程序结构，搜索五个参数。偏差越大，程序要求的巡航速度越低。'],
  V5:['V5 tries to brake earlier as the probe moves outwards. On a sharp entry both wheels can hit the same deceleration limit.',
    'V5 在偏差扩大时提前制动。高速切入急弯时，两轮可能同时触及相同的减速上限。'],
  V6:['V6 raises the common speed just enough for the slower wheel to stay within the braking limit. The faster wheel can then open a gap.',
    'V6 适当抬高共同速度，让较慢一侧不超出制动能力，这样另一侧才能拉开轮速差。'],
  V12:['After 12 rounds with frame-level feedback, V12 steers from the offset and its change, remembers recent peaks, and leaves room to brake and turn.',
    '经过 12 轮逐帧反馈，V12 用偏差与变化率转向，记住近期峰值，并为制动转向保留余量。']
};
export function explain(menu,lane,t){
  const key=lane.key==='HL'?'V12':lane.key;
  const info=details[key]||((Number(key.slice(1))<5)?
    ['This revision slows in response to a decaying peak of the probe error. V3 adds a rate term to steering.',
      '这一版用逐渐衰减的偏差峰值来减速。V3 开始给转向加入变化率。']:
    ['This revision keeps the braking margin introduced in V6. The later revisions tune memory, speed and steering gains.',
      '本版保留 V6 的制动余量，后续修改包括记忆时长、速度和转向增益。']);
  return `<h3>${menu.code} · ${t(menu.en,menu.cn)} · ${lane.key}</h3><p>${t(...info)}</p>`+
    `<h4>${t('What can each car see?','车能看到什么？')}</h4><p>${t(
    'The gold dot sits 1.2 m ahead of the axle. The program reads its signed offset in metres, the left and right wheel speeds in m/s and a fixed 20 ms interval. The map and axle offset are for viewers and the judge. The cars drive independently and cannot collide.',
    '金点在车轴前方 1.2 米。程序读取金点的有符号偏差（米）、左右轮速（米/秒）和 20 毫秒间隔。地图和车轴偏差只供观察和判分。两辆车独立运行，不会互相碰撞。')}</p>`+
    `<h4>${t('Why can steering lag?','为什么想转却转不动？')}</h4><p>${t(
    'Turn rate is (right − left) / 0.8 in rad/s. The white mark is the command. The coloured one is the measured rate. Each wheel can brake at most 5 m/s². If both decelerate at that limit, their difference stays fixed. Try D-007 at 5.00 s.',
    '角速度为（右轮速 − 左轮速）÷ 0.8，单位为弧度/秒。白标为指令，彩标为实际值。每轮最多减速 5 米/秒²。若两轮以相同极限减速，速度差就无法改变。试试 D-007 的 5.00 秒。')}</p>`+
    `<h4>${t('How to inspect a decision','怎样查看一次决策')}</h4><p>${t(
    'Choose a car and press Line to execute one statement. The 20 ms button completes the current interval and reaches the next target. Auto slows near the highlighted decision. Key step computes from the start if you have already passed it.',
    '点选小车，用「逐行」执行下一条语句。「20 ms」推进一拍并生成下一组指令。「自动」在关键处放慢。「关键拍」会在已驶过关键时刻时从开局重新计算。')}</p>`+
    `<h4>${t('Which arithmetic?','三角函数设置')}</h4><p>${t(
    'Both cars normally use the V8 reference routines for sin, cos and atan2. Switching B to device math exposes rounding differences. For E-064 with V12, Chrome 159 on the tested Mac finished at 8.86 s instead of 8.88 s. Results depend on the device.',
    '默认两车的 sin、cos 与 atan2 使用 V8 参考算法。给 B 车切换成本机函数可以检查舍入差异。E-064 的 V12 在本次 Mac 上用 Chrome 159 从 8.88 秒变为 8.86 秒，其他设备未必相同。')}</p>`;
}
export function study(t){
  const a=(path,label)=>'<a href="'+original(path)+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
  return `<h3>${t('Published F results','原作 F 组成绩')}</h3>
    <p>${t('100 fresh tracks after the controllers were frozen. Smaller RMS means a tighter line. Each row averages finished runs.',
      '程序冻结后测试 100 条新赛道。车轴均方根偏差越小，循迹越准。下表各行仅对该组完赛局求均值。')}</p>
    <table><thead><tr><th>${t('Controller','程序')}</th><th>${t('Finished','完赛')}</th><th>η</th><th>RMS · m</th></tr></thead>
    <tbody>${[['Score',100,'0.6741','0.2966'],['HL',100,'0.6533','0.1831'],['Once',100,'0.6090','0.1113'],['Search',100,'0.5449','0.3529'],['PID',100,'0.4261','0.1543'],['P1',100,'0.3558','0.2417'],['V0',24,'0.6453','0.3884']]
      .map(cols=>'<tr>'+cols.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table>
    <p>${t('Finish count comes first, followed by mean efficiency η = length / (8 × time) on common finishes. Score finished faster than HL on 77 courses. HL won 22 on time, tied one, and had 38.26% lower mean RMS. Once had the lowest RMS.',
      '先比完赛数，再在共同完赛的赛道上比较平均效率 η = 赛道长度 ÷ (8 × 用时)。Score 在 77 条赛道上更快，HL 快 22 条，另有 1 条用时相同。HL 的平均 RMS 比 Score 低 38.26%。Once 的平均 RMS 最低。')}</p>
    <p>${t('D is development. E compares V12 to the two baselines on another 100 tracks. Each method had a single development process, so these results cannot establish a causal effect of feedback type. This page reruns the frozen programs.',
      'D 是开发集。E 在另 100 条赛道上比较 V12 与两个基线。每种方法只有一次开发过程，不能据此断定反馈类型的因果作用。本页重新执行已冻结程序。')}</p>
    <p>${a('HL-Evaluation-C/RULES.md',t('Rules','判据'))} · ${a('HL-Evaluation-D/D阶段报告.md','D')} · ${a('HL-Evaluation-E/E阶段报告.md','E')} · ${a('HL-Evaluation-F/F阶段报告.md','F')} · ${a('HL-Evaluation-F/protocol.md',t('Protocol','预注册'))}</p>`;
}
