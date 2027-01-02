import {gait,order,points,positions} from './operations.js';

export const feet=['FL','FR','RL','RR'];
export const f=(v,n=0)=>Number.isFinite(v)?v.toFixed(n):'—';
export const signed=(v,n=0)=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(n):'—';
export const verdict=(v,t)=>v?t('Pass','通过'):t('Fail','未通过');
export const adjust=(k,t)=>({
  0:t('Keep','保持'),3:t('3 · steer','3 · 转向'),4:t('4 · lift','4 · 抬腿'),5:t('Wait','等待')
})[k]??String(k);
const maxAbs=a=>a.reduce((i,v,j)=>Math.abs(v)>Math.abs(a[i])?j:i,0);
export const fmtTime=x=>f(x/1000,3)+' s';
export function value({op,items:a=[],result},t){
  switch(op){
    case 'start':return a[0].rise+' mm · μ '+f(a[0].friction,3);
    case 'imu':return fmtTime(a[0])+' · '+t('pitch','俯仰')+' '+signed(a[2]*1000)+' mrad';
    case 'stance':return a[1].map(x=>f(x,2)).join('  ');
    case 'position':return 'x̂ '+f(1000*a[0])+' · ŷ '+signed(1000*a[1])+' mm';
    case 'terrain':return a[0].map(x=>signed(x,1)).join(' / ')+' mm · '+(a[2]?t('on','启用'):t('off','关闭'));
    case 'early':return '2 × ('+a[1]+' − '+a[2]+') = '+a[0];
    case 'delta':
    case 'later':return a[3]+' − ('+a[2]+') = '+a[0]+(a[0]<a[1]?' < ':' ≥ ')+a[1];
    case 'raw':return a[0]+(a[0]<=145?' ≤ ':' > ')+'145 mm';
    case 'middle':return t('score ','分值 ')+a[0]+' · '+a[1]+' mm';
    case 'archive':
    case 'action':return fmtTime(a[0])+' · '+(a[2]===false?t('closed','关闭'):adjust(a[1],t));
    case 'gate':return 'k='+a[1]+' · '+a[2]+' ms · '+(a[3]?t('eligible','可用'):t('closed','关闭'));
    case 'blend':return '#'+a[0]+' × '+f(a[1],2)+' · '+f(a[2],3)+' m/s';
    case 'turn':return signed(1000*a[0])+' mm · '+signed(a[1],3)+' m/s';
    case 'lift':return 'Δz '+signed(a[2],1)+' mm';
    case 'leg':return feet[a[0]]+' · '+a.slice(4).map(x=>f(x,2)).join('  ')+' rad';
    case 'motor':
    case 'order':{
      const j=maxAbs(a[0]),k=j/3|0;
      return (op==='motor'?feet[k]:feet[k^1])+' '+['H','T','K'][j%3]+' '+signed(a[0][j],2)+' N·m';
    }
    case 'force':return 'Y '+signed(a[1],2)+' N';
    case 'physics':return fmtTime(a[0]*2)+' · '+f(a[1][0]*1000,1)+' mm';
    case 'peaks':return t('Recovery ','恢复 ')+Math.ceil(a[1]*1000)+' / '+Math.ceil(a[2]*1000)+' mrad';
    case 'result':return verdict(result.passed,t)+' · '+result.metrics.forward_mm+' mm';
  }
}

export function program(c,t){
  const labels={
    start:[t('Set the trial','设置试验'),
      t('The simulator sets the starting pose, step height and friction, and schedules two 120 ms sideways pushes. The controller receives time, joint angles and velocities, and IMU readings. It cannot see the push schedule, base position or step height.',
      '仿真器设定初始姿态、台阶、摩擦和两次各 120 毫秒的侧推。控制器只读时间、关节角与角速度、惯性传感器。推力时刻、机身位置和台阶高度对它不可见。')],
    imu:[t('Read the IMU','读取惯性传感器'),
      t('Each controller call is 4 ms apart. Convert the IMU quaternion to roll, pitch and yaw. The body gyro reports the three angular rates in rad/s. The rule keeps 17 gyro samples rounded to mrad/s.',
      '控制周期为 4 毫秒。由姿态四元数算出横滚、俯仰与偏航角。陀螺仪给出三个轴的角速度，规则保留最近 17 个采样并取整为毫弧度每秒。')],
    stance:[t('Schedule support','规划支撑'),
      t('Diagonally opposite legs swing together. A weight near one means the leg should support the body. These are planned weights for front left, front right, rear left and rear right, in that order.',
      '对角线上的两条腿同时摆动。权重接近 1 表示计划由这条腿承重。依次为左前、右前、左后、右后。')],
    position:[t('Estimate travel','推算位移'),
      t('Treat the feet in stance as stationary. Estimate body speed from the joint velocities and angular rates, smooth it and integrate the estimate. Compare estimated x with the actual position that the evaluator measures.',
      '假设支撑脚不滑动，用关节速度和机身角速度推算机身速度，再滤波积分。可以将估计的 x 与评测器测得的真实位置比较。')],
    terrain:[t('Sense a step','感知台阶'),
      t('Compare each front foot with the opposite rear foot using joint angles and body tilt. A persistent height difference activates extra clearance. A push can bias the estimate.',
      '用关节角和机身倾斜估算各前脚与对侧后脚的高度差。高差持续出现才提高跨步高度。侧推可能影响估计。')],
    early:[t('Check the early gate','检查早期触发条件'),
      t('V29 first checks changes in the combined roll and yaw rates, then the roll rate and yaw angle. It computes 2 × pitch minus 2 × estimated forward speed using the original integer scales. Action 4 must clear this gate before the new cutoff can veto it.',
      'V29 综合横滚和偏航角速度的变化，再检查横滚角速度及偏航角。沿用原文的整数单位，以两倍俯仰角减去两倍估计前进速度。早期规则选出动作 4 后，新的阈值才有机会否决。')],
    delta:[t('Compare 32 ms of pitch','比较 32 毫秒的俯仰变化'),
      t('Subtract the pitch rate eight samples ago from the current one. If this change is strictly below the cutoff, preserve the proposed lift. Otherwise keep the baseline. At 546 mrad/s, A lies below it and B above.',
      '当前俯仰角速度减去 8 个采样前的角速度。变化值严格小于阈值时保留抬腿动作，否则沿用基线。阈值为 546 毫弧度每秒时，A 低于它，B 高于它。')],
    later:[t('Try a later correction','检查后续纠偏'),
      t('The extension first runs the frozen policy from rest. If it kept the baseline, a second run can use the first eligible later opportunity. A pitch rate change of at least −650 mrad/s over 32 ms selects action 3. Check the recovery tilt even when the dog crosses the line.',
      '扩展实验先从头运行冻结策略。若原决策为保持，第二次运行才可利用下一次合法机会。32 毫秒的俯仰角速度变化达到 −650 毫弧度每秒时选动作 3。即便越过目标线，恢复倾角也可能超标。')],
    middle:[t('Score a middle opportunity','评估中段机会'),
      t('Between 3.468 and 3.500 s V29 can weigh twice the remaining distance in mm against the pitch rate change over 8 ms. Scores at most 656 select lift, at least 690 select steering, and the gap preserves the current action.',
      '3.468 至 3.500 秒之间，V29 用两倍剩余毫米数减去 8 毫秒内的俯仰角速度变化。分数 ≤656 就抬腿，≥690 就转向，中间保留原动作。')],
    raw:[t('Use distance alone','按剩余距离选择'),
      t('The raw variant changes only the middle choice. At most 145 mm left means lift. Otherwise steer. Both variants retain the early rule.',
      'raw 版本只改中段选择。剩余距离不超过 145 毫米时抬腿，其余情况转向。两者保留相同的早期规则。')],
    action:[t('Resolve the intervention','确定插入动作'),
      t('At a legal decision, 0 leaves the base action intact, 3 changes lateral placement and steering, 4 changes body tilt and lift, and 5 asks again after 4 ms. The forced modes test the same start under each choice.',
      '有合法决策机会时，0 保持基线，3 调整横向落脚与转向，4 调整机身姿态并抬腿，5 等 4 毫秒再问。强制动作可在同一开局检验各选择。')],
    archive:[t('Evaluate a legal opportunity','评估可干预机会'),
      t('In Round 37, check the rule at each eligible opening from 3.100 to 3.760 seconds until the first intervention. A zero keeps the V20 choice.',
      '第 37 轮在 3.100 到 3.760 秒之间，每次满足条件时尝试干预，直至第一次出手。零表示沿用 V20 的选择。')],
    gate:[t('Return to the gait','回到步态控制'),
      t('The policy receives the mode k, a delay and an eligibility flag. Zero delay requests no follow-up. A nonzero k starts a brief maneuver.',
      '步态控制收到模式 k、延迟和可用标记。零延迟表示不用安排复查。k 非零时开始短时动作。')],
    blend:[t('Ease into the correction','渐进调整步速'),
      t('The gain rises and falls over 32 ms at each end. Steering lasts 416 ms and slows the pace by up to 2%. Lift lasts 288 ms and slows it by up to 7%.',
      '首尾各 32 毫秒平滑过渡。转向持续 416 毫秒，最多降速 2%。抬腿持续 288 毫秒，最多降速 7%。')],
    turn:[t('Steer the next step','修正方向'),
      t('Action 3 changes lateral foot placement and leg extension. Opposite speed offsets on the left and right feet correct heading.',
      '动作 3 改变横向落脚点与腿部伸展，左右脚施加方向相反的速度偏置来修正朝向。')],
    lift:[t('Raise the swing foot','提高摆动脚'),
      t('Action 4 adds up to 8 mm to the swing height and compensates roll and pitch. The paw trajectories respond to the latest tilt measurement.',
      '动作 4 最多额外抬脚 8 毫米，结合最新测得的横滚和俯仰调整腿部伸展。')],
    leg:[t('Solve one leg','计算单腿目标角'),
      t('For this foot, inverse kinematics converts the target x, y, z and the side of the body into hip, thigh and knee angles. This call runs four times per command.',
      '对当前脚，逆运动学由目标坐标和左右侧求髋、大腿、膝关节目标角。每条控制指令依次计算四条腿。')],
    motor:[t('Set twelve torques','生成 12 路力矩'),
      t('Each leg adds its share of body support to a joint servo with proportional gain 62 and velocity damping 2.1. The readout identifies the largest absolute command and its sign.',
      '各腿将身体承重的前馈补偿叠加到比例增益 62、速度阻尼 2.1 的关节控制上。读数标出绝对值最大的指令及方向。')],
    order:[t('Map to the motors','匹配电机顺序'),
      t('The policy lists left legs first in each pair. MuJoCo expects front right, front left, rear right, rear left. Map using the joint addresses before applying torques.',
      '策略的每对腿先左后右，模型按右前、左前、右后、左后排列。下发指令前用关节地址重新排序。')],
    force:[t('Apply lateral force','施加侧推'),
      t('The evaluator pushes the base along world Y for 60 physics steps each time. A paired control walk keeps both scheduled times but sets both forces to zero.',
      '评测器沿世界 Y 轴侧推机身，每次持续 60 个物理步。配对的无推力对照保留两个时刻，推力均置零。')],
    physics:[t('Advance 2 ms','物理步进 2 毫秒'),
      t('MuJoCo integrates the twelve motor commands, current force and contacts. The figure uses the resulting base pose and twelve joint angles. Each command is held for two physics steps.',
      'MuJoCo 综合电机指令、当前侧推和接触做积分。左图按新机身姿态和 12 个关节角刷新。一次控制跨两个物理步。')],
    peaks:[t('Measure recovery','测量恢复倾角'),
      t('The two numbers track the worst tilt from 600 to 900 ms after the onset of each push. Both must stay at or below 200 mrad. The evaluator also tracks the full run and the last half-second.',
      '两个数分别表示每次侧推开始后 600 至 900 毫秒的最大倾角。两者都不能超过 200 毫弧度。评测器还检查全程和最后半秒的状态。')],
    result:[t('Apply all seven checks','核对七项判据'),
      t('Floor the forward distance and round each upper bound measurement up. Open Score to compare the local readings with the matching archived run. A reference failure counts as a match only when the observed checks agree.',
      '前进距离向下取整，其余限值读数向上取整。打开判分可将本机结果与对应档案逐项对照。档案若未通过，须各项判据一致才算复现相符。')]
  };
  const pair=c.scene==='pair';
  const visible=op=>{
    if(['middle','raw','archive'].includes(op))return pair&&(op==='archive'||(op==='middle'&&c.mode==='V29')||(op==='raw'&&c.mode==='raw'));
    if(op==='action')return !pair;
    if(op==='early')return pair?c.mode!=='V20':['R35','early','wait','later'].includes(c.mode);
    if(op==='delta')return c.mode==='R35'||c.mode==='later';
    if(op==='later')return c.mode==='later';
    return true;
  };
  return {file:gait,size:c.mode+' · 250 Hz',lines:order.filter(visible).map(k=>[positions[k],...labels[k],points[k][0]])};
}
