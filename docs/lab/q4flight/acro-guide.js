// Line numbers in the SHA-verified source. The mode determines which callers
// belong in the listing. The trace itself records only executed operations.
const sites={
  f125:['dispatch','Current stage and elapsed time','当前阶段及其计时'],
  f53:['turn','Lift before the turn','翻转前抬升'],f54:['turn','Follow the turn','跟随翻转轨迹'],f55:['turn','Brake after the turn','翻转后制动'],
  f66:['transit','Hold at the start','起点悬停'],f69:['transit','Build forward speed','建立前向速度'],
  f78:['hold','Hover before launch','起飞前悬停'],f82:['hold','Settle upside down','倒置回稳'],
  f83:['hold','Fly inverted for 2.5 s','倒飞 2.5 秒'],f84:['hold','Hold before recovery','翻回前倒悬'],
  f87:['hold','Return to hover','回到悬停'],
  g69:['transit','Hold by the gate','门前悬停'],g38:['transit','Approach the opening','接近门框'],
  g71:['turn','Pulse the collective','抬升总推力'],g72:['turn','Pitch through the gate','前翻穿门'],
  g73:['turn','Catch the falling craft','制动托住机体'],g79:['transit','Slow past the gate','穿门后减速',82],
  g84:['transit','Settle at the finish','终点悬停'],
  v67:['transit','Hold before the slot','竖缝前悬停'],v18:['track','Lead the sideways impulse','预先抵消横向冲量',22],
  v26:['bank','Build lift','抬升'],v31:['bank','Bank 90°','侧倾 90°'],v37:['bank','Coast on edge','侧身滑行'],
  v74:['bank','Complete the roll','完成横滚'],v76:['bank','Brake the roll','横滚制动'],
  v92:['track','Ease position feedback back in','逐步恢复位置反馈',96],
  h97:['transit','Hold before the slit','横缝前悬停'],h20:['track','Climb on approach','接近时爬升',24],
  h80:['trimLaunch','Test launch height','试算抬升高度'],h29:['bank','Use the selected lift','应用选定抬升量'],
  h34:['bank','Pitch 180°','前翻 180°'],h38:['bank','Coast upside down','倒置滑行'],
  h107:['bank','Finish the flip','完成前翻'],h109:['bank','Brake the pitch','俯仰制动'],
  j26:['score','Run every acceptance check','执行所有判据',33]
};
const paths={
  back:'f78 f53 f54 f55 f87',inverted:'f78 f53 f54 f55 f82 f83 f84 f87',
  forwardRoll:'f66 f69 f53 f54 f55 v92',gate:'g69 g38 g71 g72 g73 g79 g84',
  slot:'v67 v18 v26 v31 v37 v74 v76 v92',slit:'h97 h20 h80 h29 h34 h38 h107 h109 v92'
};
const groups=[
  ['hold',[[86,'Progress on the inverted path','倒飞进度'],[87,'Symmetric window','对称窗口'],[88,'Lateral profile','横向轨迹'],
    [89,'First derivative','一阶导数'],[90,'Second derivative','二阶导数'],[91,'Pass duration','倒飞时长'],
    [92,'Position and velocity','位置与速度'],[98,'Apply position feedback','应用位置反馈',93],
    [101,'Recovery progress','回稳进度'],[102,'Horizontal gain','水平增益'],[103,'Fade in x','逐步恢复 x'],[104,'Fade in z','逐步恢复 z']]],
  ['transit',[[109,'Current position and speed','当前位置与速度'],[114,'Track the runway','跟踪直线航道',110]]],
  ['track',[[129,'Use the requested acceleration','采用目标加速度']]],
  ['level',[[134,'Direction to follow','目标方向'],[135,'Total lift','总推力'],[136,'Aim the thrust axis','对准推力轴'],
    [137,'Apply inverted orientation','叠加倒置姿态'],[138,'Zero target rate','目标角速度归零'],[139,'Zero angular feedforward','角加速度前馈归零']]],
  ['turn',[[63,'Time since lift','抬升后计时'],[64,'Turn progress','翻转进度'],[65,'Turn duration','翻转时长'],
    [66,'Quintic profile','五次轨迹'],[67,'Profile velocity','轨迹速度'],[68,'Profile acceleration','轨迹加速度'],
    [69,'Half turn?','是否半圈'],[70,'Target rotation','目标角度'],[71,'Attitude reference','目标姿态'],
    [72,'Start upside down','从倒置开始'],[73,'Body rate reference','机体角速度目标'],
    [74,'Angular feedforward','角加速度前馈'],[75,'Thrust in body weights','推重比'],
    [78,'Take-off pulse','起始推力脉冲'],[79,'Braking pulse','制动推力脉冲']]],
  ['bank',[[121,'Pitch or roll axis','俯仰或横滚轴'],[122,'Target attitude','目标姿态'],
    [123,'Desired body rate','目标机体角速度'],[124,'Desired acceleration','目标角加速度']]],
  ['actuate',[[49,'Relative orientation','相对姿态'],[50,'Choose the shorter turn','选择短弧'],
    [51,'Measured body rates','实测机体角速度'],[52,'Correct the attitude','修正姿态'],
    [53,'Rate error and feedforward','速度误差与前馈'],[54,'Convert with inertia','按转动惯量换算'],
    [55,'Compensate x torque','补偿 x 轴力矩'],[56,'Compensate y torque','补偿 y 轴力矩'],[57,'Compensate z torque','补偿 z 轴力矩']]]
];
function site(key,t){
  const [group,en,zh,last]=sites[key],begin=+key.slice(1);
  const files={f:'flight',h:'slit',v:'slot',g:'gate'};
  return {key,group,label:t(en,zh),begin,end:last||begin,file:key==='j26'?'tests/verify-mujoco.mjs':'src/sim/'+files[key[0]]+'.ts'};
}
export function acroDefs(mode,t,defs){
  const calls=(paths[mode]||paths.back).split(' ');
  const needed=new Set([...calls.map(key=>sites[key][0]),'level','actuate']);
  const out=['f125',...calls].map(k=>site(k,t));
  const add=(group,[n,en,zh,first])=>out.push({key:'p'+n,group,label:t(en,zh),begin:first||n,end:n,file:'src/sim/controller.ts'});
  for(const [group,items] of groups)if(needed.has(group))for(const item of items){
    if(mode!=='inverted'&&[72,137].includes(item[0]))continue;
    add(group,item);
  }
  out.push(...defs.filter(o=>o.key.startsWith('a')));
  add('mix',[58,'Request four thrusts','请求四桨推力']);
  out.push(...defs.filter(o=>o.key.startsWith('m')&&!['m110','m112'].includes(o.key)));
  add('feedback',[59,'Read the applied forces','读取实际施力']);
  out.push(site('j26',t));
  return out;
}
export function acroText(t){
  return {
    init:t('The aircraft starts at a nominal height of 0.205 m. Seeded starts vary each position component by up to 12 mm, velocity by 0.05 m/s, angular velocity by 0.12 rad/s and orientation by 3° around a random axis.',
      '标称悬停高度为 0.205 米。扰动开局在每个坐标轴的位置上最多增减 12 毫米，速度 0.05 米/秒，角速度 0.12 弧度/秒，另绕随机轴转动最多 3°。'),
    dispatch:t('Every millisecond the scheduler chooses one phase and passes the elapsed time within it. Each call reads the current aircraft. Only MuJoCo advances the pose.',
      '每毫秒调用当前阶段的函数，传入该阶段已用时间。每次调用都读取当下机体。只有 MuJoCo 推进位姿。'),
    trimLaunch:t('On the first lift tick the pilot copies position, velocity, rotation, rates and motor speed into a probe. It tries up to twelve boost factors and retains the one with the smallest height error. These tests leave the real flight clock still.',
      '抬升第一拍，飞控把当时的位置、速度、姿态、角速度和电机转速复制给试飞机，最多试 12 个增益，保留高度误差最小的一次。此时实际飞行时钟不动。'),
    hold:t('The position loop reads position and velocity. In the 2.5 s inverted segment its target follows a teardrop. Horizontal feedback ramps up over 260 ms after the turn.',
      '位置环读取位置与速度，2.5 秒的倒飞阶段跟踪水滴形轨迹。翻转结束后用 260 毫秒逐步恢复横向反馈。'),
    transit:t('A straight run uses a target z coordinate, speed and acceleration. Measured motion changes the acceleration request in all three directions.',
      '直线进近使用 z 轴上的目标位置、速度与加速度。飞控根据实测运动修正三个方向的加速度。'),
    track:t('The calling phase computes acceleration from the observed position and velocity. The vertical component includes gravity. Recovery restores the lateral gains gradually.',
      '当前阶段从位置和速度反馈计算加速度，竖直分量含重力补偿。减速阶段逐渐恢复横向增益。'),
    level:t('Mass times the acceleration magnitude sets the lift. A quaternion turns the thrust axis toward the desired direction. Inverted flight reverses the motors.',
      '总推力等于质量乘加速度的模。四元数把推力轴旋到所需方向，倒飞时电机反转。'),
    turn:t('The program fits two pulse amplitudes with four probe flights before the maneuver. Elapsed time includes the lift pulse. A quintic profile commands angle, rate and acceleration. Each millisecond the attitude loop corrects the error it measures.',
      '动作前用四次独立试飞校正两个推力脉冲的幅值。经过时间含抬升脉冲。五次轨迹给出角度、角速度和角加速度，每毫秒再由姿态环按实测误差修正。'),
    bank:t('The slit program pitches about x. The vertical slot calls for roll about z. The requested load is a multiple of the weight. The attitude loop still corrects the rotation when lift falls close to zero.',
      '横缝绕 x 轴俯仰，竖缝绕 z 轴横滚。推力目标以机重为单位。即使总推力接近零，姿态环仍按反馈纠正偏转。'),
    actuate:t('The inverse measured quaternion times the target gives the local attitude error. The controller adds rate error, angular feedforward, inertia, damping and gyroscopic terms before mixing four thrust requests.',
      '实测姿态四元数求逆后乘目标，得到局部姿态误差。飞控合入角速度误差和角加速度前馈，再按惯量、阻尼和陀螺项修正，最后分配四路推力。'),
    score:t('The published test checks contacts, floor clearance, attitude, number of inversions, forces, final position, velocity and rates. Each gate must clear both the swept and sampled 0.2 mm thresholds. The two traveling turns add distance and speed or tilt tests.',
      '原评测检查碰撞、离地间距、姿态、倒置次数、推力、末端位置及速度和角速度。穿门时扫掠下界和采样间距都要超过 0.2 毫米，前进侧翻与倒飞还有距离和速度或倾角要求。')
  };
}
export function acroValue(e,t){
  const {key:k,value:v}=e,fmt=(n,d=3)=>n.toFixed(d);
  if(k==='f125')return '#'+(v[0]+1)+' · '+v[1]+' ms';
  if(k==='h80')return '#'+(v[0]+1)+' · '+fmt(v[1],5)+' · '+fmt(v[2]*1000,4)+' mm';
  if(k==='j26')return (v[0]?t('Pass','通过'):t('Fail','未通过'))+' · '+fmt(v[1],4)+' mm';
  if(k==='p70')return fmt(v[0]*180/Math.PI,1)+'°';
  if(k==='p63')return v[0]+' ms';
  if(k==='p65'||k==='p91')return fmt(v[0])+' s';
  if(k==='p69')return v[0]?t('Half','半圈'):t('Full','整圈');
  if(k==='p58'||k==='p59'||k==='p135')return v.map(x=>fmt(x)).join(' ')+' N';
  if(k in sites){
    const kind=sites[k][0];
    if(kind==='turn')return v[0]+' ms · Δ'+fmt(v[1]*180/Math.PI,0)+'°';
    if(kind==='bank')return fmt(v[0]*180/Math.PI,1)+'° · '+fmt(v[3])+' × mg';
    if(kind==='hold')return (v[0]?t('Inverted','倒置'):t('Upright','正立'))+(['f82','f87','f83'].includes(k)?' · '+v[k==='f83'?1:2]+' ms':'');
    if(kind==='transit')return fmt(v[0])+' m · '+fmt(v[1])+' m/s';
    return v.map(x=>fmt(x)).join(' ')+' m/s²';
  }
}
