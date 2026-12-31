export const leg=['FL','FR','RL','RR'];
export const digits=(x,n=3)=>x.toFixed(n).replace(/^-0\.0+$/,v=>v.slice(1));
export function status(code,t){
  const why={
    pass:t('Pass','通过'),finish:t('Outside finish gate','偏出终点'),
    tilt:t('Tilt over 55°','倾斜超过 55°'),body:t('Body touched ground','躯干触地'),
    low:t('Body below 16 cm','躯干低于 16 厘米'),lane:t('Outside lane','偏出跑道'),
    timeout:t('Time limit','超时'),miss:t('Missed impact','撞击不足'),
    numerical:t('Numerical failure','求解失败')
  };
  return why[code]||'';
}

// Position, label, and either a measured expression or the units of a vector.
// Positions below 100 refer to policy.cpp. The rest refer to the harness.
export function definitions(t){
  return [
    [162,t('Unlock a pendulum','释放摆锤'),'gate',t('Forward position opens the latch. Gravity drives the pendulum from here on. The controller cannot read the release time.','机身越过触发位置后，仿真撤去锁定力矩。随后只有重力和物理接触驱动摆锤，策略读不到释放时刻。')],
    [164,t('Read sensors','读取传感器'),'s',t('MuJoCo updates position and velocity sensors. The acceleration and load channels still describe the last force solve.','MuJoCo 刷新位置和速度传感器。加速度和载荷沿用上次求解力的结果。')],
    [169,t('Disturb the IMU','给惯导加扰动'),'quat',t('The stress trial rotates the measured quaternion about vertical and adds noise to the remaining channels.','压力测试对测得的四元数施加航向误差，并给其他通道叠加噪声。')],
    [170,t('Call with noisy sensors','用带噪观测调用'),'call'],
    [174,t('Call with sensors','传入观测调用'),'call'],
    [83,t('C entry','C 接口'),'qw',t('The entry point receives one persistent controller, 38 sensor readings and space for 12 torques. No position, track map or impact schedule is passed.','传入控制器状态、38 个读数和 12 路输出缓冲。没有机身位置、地形图或撞击时刻。')],
    [43,t('Controller time','控制器时钟'),'s'],
    [44,t('Joint sensors','关节观测'),'q₀ dq₀',t('Ten IMU channels come first. Twelve angles and twelve speeds follow. Each leg has hip, thigh and knee motors.','前十项是惯导，接着是十二个角度和十二个角速度。每条腿有髋外展、髋屈伸和膝三个电机。')],
    [45,t('Gait constants','步态常数'),'T duty h',t('One stride takes 0.34 s. A foot stays in stance for 58% of it. Nominal body height is 0.259 m.','每步 0.34 秒，支撑占 58%，目标高度 0.259 米。')],
    [46,t('Start the trot','启动小跑'),'ramp',t('Wait 0.30 s and blend in the stride over the next 0.48 s.','静止 0.30 秒，然后用 0.48 秒逐渐加大步幅。')],
    [47,t('Estimate drift','估计侧移'),'odom',t('The same call appears on entry and return. Compare velocity before and after the foot and IMU updates.','这个调用记录进入与返回两次。可以对照融合足底和惯导信息前后的侧向速度。')],
    [13,t('Sole loads','足底载荷'),'N',t('Front left, front right, rear left, rear right. A planted foot provides a reference for sideways motion.','依次为左前、右前、左后、右后。踩实的脚可当作测量侧移的参照。')],
    [14,t('Forward component','前向分量'),'A',t('A, B and C project a displacement in the body frame onto the lateral axis of the track.','A、B、C 把机身坐标系下的位移投到跑道的侧向轴。')],
    [15,t('Lateral component','侧向分量'),'B'],
    [16,t('Vertical component','竖直分量'),'C'],
    [17,t('Start accumulation','清零累加器'),'sum w'],
    [18,t('Foot loop','逐足估计'),'i'],
    [19,t('Read three angles','三个关节角'),'rad'],
    [20,t('Link angles and side','连杆角与左右侧'),'a b c ±'],
    [21,t('Reach along body','纵向伸出'),'m'],
    [22,t('Leg extension','腿部伸展'),'m'],
    [23,t('Side reach','侧向伸出'),'m'],
    [24,t('Vertical reach','垂向伸出'),'m'],
    [25,t('Foot relative to IMU','足相对惯导'),'m',t('Project foot position onto the lateral axis. If the foot sticks, its motion relative to the trunk runs opposite the trunk motion.','将足位置投到侧向轴。脚不滑时，脚相对躯干的位移与躯干的位移相反。')],
    [26,t('Trust a loaded foot','按载荷赋权'),'w N',t('Subtract 8 N, clamp at zero and cap at 65. A light foot contributes little.','读数减去 8 牛后限在 0 到 65，悬空的足几乎不参与。')],
    [27,t('Weight the displacement','位移加权'),'sum Δ'],
    [28,t('Add support','累加支撑'),'N'],
    [29,t('Save foot position','记住本次足位'),'m'],
    [33,t('Lateral acceleration','侧向加速度'),'m/s²',t('Rotate the IMU specific force into the lane frame. A sharp lateral acceleration can signal an impact before the feet regain traction.','把惯导比力旋到跑道坐标系。侧向加速度突变时，脚可能还在滑。')],
    [34,t('Integrate IMU','积分惯导'),'m/s'],
    [35,t('Count down','倒计时'),'s'],
    [36,t('Detect a blow','检测撞击'),'shock',t('Above 22 m/s² in either direction, restart a 250 ms timer. A threshold crossing is a sensor event. Physical contact is recorded separately.','任一方向超过 22 米每二次方秒，重新计时 250 毫秒。阈值由读数触发，物理接触另行记录。')],
    [37,t('Trust the feet?','是否采纳足部估计'),'if',t('Foot corrections require a prior sample, enough load and an expired timer. While sliding, the controller relies on acceleration alone.','必须有上一次测量、支撑力足够且计时结束才用足部校正。滑动期间只累计惯导读数。')],
    [38,t('Anchor velocity','用足部校正速度'),'m/s',t('Ease the velocity estimate toward the planted-foot reading. If the condition fails this statement never runs.','估计速度缓慢靠近足部推算的速度。条件不满足时这行不执行。')],
    [39,t('Estimated offset','估计偏移'),'m',t('Integrate sideways velocity with a small leak. The measured position used by the judge stays outside the policy.','积分侧向速度，逐渐衰减旧误差。裁判测得的真实位置不会送给策略。')],
    [40,t('Steer back','侧移修正'),'m/s',t('A positive drift calls for a negative lateral speed. This correction is capped at 0.22 m/s and smoothed.','估计向左偏就向右修正。目标侧向速度上限为每秒 0.22 米，并经过平滑。')],
    [48,t('Read yaw','读取航向'),'rad'],
    [49,t('Restore heading','回正航向'),'rad/s',t('Turn opposes the heading error and yaw rate. Lateral correction and heading correction have separate state.','转向同时抑制航向误差和偏航角速度。侧移修正与转向修正各有独立的状态量。')],
    [50,t('Plan each leg','逐腿规划'),'i'],
    [51,t('Left or right','区分左右'),'side b'],
    [53,t('Diagonal pair','对角相位'),'phase',t('Opposite corners step together. The other diagonal runs half a period later.','对角两条腿同相，另一对晚半个周期。')],
    [54,t('Swing progress','摆动进度'),'f',t('Zero means stance. During swing, f increases from zero to one.','零表示支撑，抬脚后 f 由零增至一。')],
    [55,t('Foot velocity','足端速度'),'m/s'],
    [56,t('Stroke','足端轨迹'),'s'],
    [57,t('Foot target X','足端目标 X'),'m'],
    [58,t('Side and lift','横向落点和抬脚'),'m',t('The gait offsets each foot laterally and raises it on a sine arc. The controller cannot see the slab heights.','根据侧移和转向指定横向落点，用正弦弧线抬脚。控制器看不到石板高度。')],
    [60,t('Planar distance','平面距离'),'m'],
    [61,t('Half knee angle','半膝角'),'rad'],
    [62,t('Joint targets','逆解关节角'),'rad',t('Analytic inverse kinematics converts the foot target to three joint angles for this leg.','解析逆运动学把足端目标转换成当前腿的三个关节角。')],
    [64,t('Support force','支撑力'),'N'],
    [65,t('Feedforward torque','前馈力矩'),'N·m'],
    [66,t('Motor loop','逐电机输出'),'k'],
    [67,t('Actuator index','电机索引'),'j'],
    [68,t('Target speed','期望角速度'),'rad/s'],
    [69,t('PD and feedforward','反馈和前馈'),'u',t('Add support torque, angle and velocity corrections and viscous compensation. This torque can still be modified by the toe guard.','叠加支撑力矩、角度和速度反馈及黏性补偿。接下来仍可能因卡脚而改变。')],
    [72,t('Toe caught?','脚尖是否卡住'),'if',t('Check for an unexpected load above 32 N early in a swing. Only the thigh motor gets the override.','摆动前段若仍有超过 32 牛的载荷，足尖可能卡在缝里。只覆盖大腿电机。')],
    [73,t('Free the toe','抬腿脱困'),'N·m'],
    [74,t('Torque limit','力矩限幅'),'N·m'],
    [75,t('Write torque','写入力矩'),'out',t('Twelve writes per tick. The stress setting delays application by one or two ticks after the controller returns.','每轮写入 12 次。压力测试中，仿真在控制器返回后将指令延迟一至两轮再下发。')],
    [76,t('Remember target','记住目标'),'rad'],
    [79,t('Advance the clock','控制时钟前进'),'s'],
    [84,t('Return to simulator','返回仿真器'),'Nm₀'],
    [171,t('Apply queued torques','执行队列指令'),'lag'],
    [176,t('Integrate contacts','求解接触并推进'),'step',t('Advance the world by 2 ms with the applied torques. The robot drawing changes at this step.','按实际下发的力矩让仿真推进 2 毫秒，左侧姿态在这一步更新。')],
    [187,t('Measure an impact','测量接触力'),'impact',t('Only sphere to robot contacts count. The judge integrates positive normal force over time, separately for each pendulum.','只计摆球和机器人的接触。裁判按摆锤分别对正向接触力积分。')],
    [204,t('Grade the run','本局判定'),'result',t('Cross 6.4 m within 12.5 s, finish within 30 cm of the centre and receive at least 0.5 N·s from each bob. A fall or lane violation ends the run early.','在 12.5 秒内跑过 6.4 米，终点偏差不超过 30 厘米，每个摆球冲量至少 0.5 牛秒。摔倒或越界提前终止。')]
  ];
}
const dims={13:4,17:2,19:3,20:4,26:2,27:2,38:2,44:2,45:3,51:2,55:2,58:2,62:3,65:3,169:4};
const scalar=new Set(['s','m','m/s','N','rad','rad/s','m/s²','N·m']);
function format(n,unit,a,b,c,d,t,first){
  const val=digits(typeof a==='number'?a:0);
  switch(unit){
    case 'call':return '38 → 12';
    case 'if':return a?t('yes','是'):t('no','否');
    case 'shock':return (a?'↯ ':'')+Math.round(b*1000)+' ms';
    case 'step':return digits(a)+' s · '+digits(b)+' m';
    case 'gate':return 'P'+(a+1)+' · '+digits(b)+' m';
    case 'impact':return 'P'+(a+1)+' · '+digits(b,1)+' N';
    case 'lag':return 2*a+' ms · '+digits(b)+' N·m';
    case 'odom':return (first?'↳ ':'↰ ')+digits(b*100,2)+' cm';
    case 'result':return status(a,t);
    case 'u':case 'out':case 'Nm₀':return val+' N·m';
    case 'i':case 'k':case 'j':return unit+' = '+a;
  }
  const v=[a,b,c,d].slice(0,dims[n]||1).map(x=>digits(x,dims[n]>=3?2:3)).join(' ');
  return scalar.has(unit)?v+' '+unit:v;
}
export function packet(s,defs,t){
  const index=new Map(defs.map((row,i)=>[row[0],i])),ops=[];
  let returning=false,applied=false;
  function emit(n,i,k,a,b,c,d){
    const line=index.get(n),axis=k>=0?['hip','thigh','knee'][k]:'';
    const suffix=i>=0?' · '+leg[i]+(axis?' '+axis:''):'';
    const label=n===47?(returning?' ↰':' ↳'):'';
    const owner=n>=100?'sim.run'+({164:' › mj_step1',176:' › mj_step2',187:' › mj_contactForce'}[n]||''):
      'sim.run › tick'+(n===83||n===84?'':' › Policy::tick')+(n<=40?' › odometry':'')+suffix+label;
    applied||=n===176;
    ops.push({line,sourceLine:n,i,k,owner,value:format(n,defs[line][2],a,b,c,d,t,!returning),
      applied,a,b,c,d,returning:n===47&&returning});
    if(n===47)returning=true;
  }
  for(const [n,a,b,c,d] of s.journal){
    emit(n,-1,-1,a,b,c,d);
    if(n===170||n===174){
      for(let p=0;p<s.rows.length;p+=7){
        const r=s.rows;
        emit(r[p],r[p+1],r[p+2],r[p+3],r[p+4],r[p+5],r[p+6]);
      }
    }
  }
  return ops;
}
