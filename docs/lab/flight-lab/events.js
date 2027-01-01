import {sources} from './core.mjs?v=wind1';

export function status(n,t){
  return [t('Flying','飞行中'),t('Finished','完赛'),t('Stopped','中止'),t('Time limit','超时')][n];
}
export function failure(n,t){
  return ['',t('Gate strike','撞门'),t('Ground strike','触地'),t('Out of bounds','越界或角速过大')][n];
}
const digits=(n,d=2)=>n.toFixed(d).replace(/^-0\.00$/,'0.00');
const vec=(v,n=3)=>Array.from(v.subarray(0,n),k=>digits(k)).join('  ');
const xyz=v=>vec(v)+' m',speed=v=>vec(v)+' m/s',four=v=>vec(v,4);
const one=v=>digits(v[0],3);
const motor=v=>'M'+(v[0]+1)+'  '+digits(v[1],4);
const missed=v=>'Δyz  '+digits(v[1],3)+'  '+digits(v[2],3)+' m';
const ref=v=>vec(v)+' · '+digits(v[3])+' s';

// The regular listing follows call order on the first visit. Its row for a
// loop carries the last completed visit. Calls keeps the ordered full prefix.
export function definitions(t,original,compact,alt,pair){
  const sensor=alt?'procedural':'racing',kind=compact?'RacingCompact':'RacingPerf';
  const tick='Race::tick',op=tick+' › compute › '+kind+'::operator()';
  const plan=op+' › plan',control=op+' › control',identify=op+' › identify';
  const docs={
    observe:t('The gate frame points forward along x, right along y and down along z. Twenty numbers give relative position, velocity, attitude, body rates, rotor speeds and the next gate’s pose. The camera is for you. The controller gets no pixels.',
      '门坐标系的 x 轴向前，y 轴向右，z 轴向下。输入共 20 个数，包含相对位置、速度、姿态、机体角速度、转速和后一道门的相对位姿。画面供人观看，控制器不读像素。'),
    spin:t('The motors take time to reach a commanded speed. At takeoff, the first measured rotor speed divided by the previous target estimates how far a rotor moves toward its target in 10 ms. This branch runs just once.',
      '电机达到目标转速需要时间。起飞后，程序把首次测到的转速除以上一拍的目标，估计电机在 10 毫秒内能追上差距的几成。这一支只运行一次。'),
    identify:t('A gate change rotates the reference frame. The controller rotates the previous velocity and wind estimate with it. Comparing two velocity readings then updates its estimates of thrust, wind and drag. The simulator’s true wind stays outside the observation.',
      '换门时先旋转上一拍的速度和风速估计，使坐标系一致。再根据相邻两次速度的变化修正推力、风和阻力估计。策略读不到仿真器的真实风速。'),
    cost:t('A cubic arc reaches the target and a second arc heads for the following gate. The controller tries different travel times and exit speeds. Its score penalizes excessive acceleration and abrupt changes. A fast entry can make the next turn too tight.',
      '第一段三次曲线到达目标门，第二段连向再下一道门。程序尝试不同的用时和出门速度，给过大的加速度和过急的变化加罚。进门太快，下一弯可能刹不住。'),
    trial:t('Perf flies a candidate in a private model. Each inner control call advances that prediction by 10 ms. White marks the latest trial, teal the earlier ones. Their time never moves the real quad. The first leg skips these tests.',
      'Perf 在内部模型中试飞。每次调用 control 将预测推进 10 毫秒。白线是最新一条预演，青色是同一拍之前的预演，均不推动场上的飞机。起飞第一段会跳过这项检查。'),
    bias:t('A forecast can miss the centre even when the reference ends exactly there. Perf tries moving the reference against the predicted miss and compares costs. The physical gate never moves.',
      '参考线指向门心也可能飞偏。Perf 会沿预测偏差的反方向挪动参考终点，再试飞并比较代价。赛道上的门保持不动。'),
    follow:t('The reference changes with time. Every 10 ms the controller reads where the quad actually is and how fast it is moving, then corrects its acceleration using both errors.',
      '参考位置和速度随时间变化。每隔 10 毫秒，程序读取飞机当前位置和速度，根据两项误差修正加速度。'),
    lift:t('The same rotor speed produces different thrust in different airflows. Nine bisection steps estimate the squared rotor speed needed along the body axis. The controller also tilts to compensate for horizontal drag.',
      '同样的转速在不同气流中会产生不同推力。程序做九轮二分搜索，估计机身轴向所需的转速平方，再调整倾斜方向补偿水平阻力。'),
    torque:t('Four rotors have to lift and turn the quad at once. The solver changes one rotor at a time within its reachable speed limits. Each trace sample here follows a sweep of four updates, eight sweeps in all.',
      '四个旋翼既要提供升力又要控制转向。求解器每次在可达转速内调整一个旋翼。每轮四次更新后记录一组结果，共八轮。'),
    order:t('The command u ranges from −1 to 1. The bar shows (u + 1) / 2 as a percentage. Rotor speed underneath is measured in radians per second. The numbers can lag behind the bars.',
      '指令 u 在 −1 到 1 之间。条形图把 (u + 1) / 2 换算成百分比，下面的数值是转速，单位为弧度每秒。电机响应有延迟。'),
    move:t('The simulator proposes a new position using the previous velocity. It also integrates motor lag, aerodynamic forces and rotation. The small amber dot marks the proposed point until the gate judge allows a state update.',
      '仿真器用上一刻速度计算候选位置，同时积分电机滞后、气动力和转动。金色小点标出候选位置，通过判定后飞行状态才更新。'),
    judge:t('A crossing must go from negative to positive gate x. Every world coordinate must end within 32.5 cm of the gate centre. The judge also checks gate frames, ground, arena limits and body rates. The displayed frame margin alone cannot decide a pass.',
      '飞机须从门的负 x 侧穿到正侧，步末在世界坐标每一轴与门心的差都要小于 32.5 厘米。判定还检查门框、地面、场地边界和机体角速度。显示的门框余量本身不能决定是否通过。')
  };
  const list=[];
  function wrapper(n,start,end,owner,format,note){
    const file='gust.hpp';
    const statement=original[file].split('\n').slice(start-1,end).map(s=>s.trim().replace(/tap::[^;]+;/,'')).join(' ');
    list.push({n,owner,format,file,start,statement,note});
  }
  if(pair){
    wrapper(2008,8,9,'Lab › raceAir',v=>vec(v,2)+' m/s',t(
      'The experiment changes horizontal wind at 1.00 s and restores it at 1.20 s. The velocity is in world coordinates. The flight policy receives no wind reading.',
      '实验在 1.00 秒改变水平风速，到 1.20 秒恢复。这里显示世界坐标系下的风速，飞控的观测中没有风速。'));
  }
  if(pair?.copying){
    const call='Lab › racePlay';
    const fixed=t('Run the pilot without the added gust, save its four commands every 10 ms and apply them in order to a fresh simulation. The replay controller ignores the second flight’s observations.',
      '先让原飞控在没有额外阵风时飞一遍，每 10 毫秒记下四路油门。再从相同起点重新仿真，按顺序执行这些指令。回放端不读第二次飞行的观测。');
    wrapper(2001,15,15,call,four,fixed);
    wrapper(1039,23,23,call+' › racing::advance',xyz,docs.move);
    wrapper(alt?1043:1044,alt?27:29,alt?27:29,call+' › '+sensor+'::judge',v=>failure(v[1],t)||(v[0]?t('Pass','通过'):digits(v[2])+' m'),docs.judge);
    wrapper(1046,32,32,call,v=>t('Passed ','已过 ')+v[0],docs.judge);
    wrapper(1047,33,33,call,xyz,docs.move);
    wrapper(1051,37,37,call,v=>digits(v[0]*.01)+' s · '+(v[1]||v[0]<pair.base.end[0]?status(v[1],t):t('Tape ended','指令耗尽')),fixed);
    return list;
  }
  function row(n,owner,format,group,end){
    const file=n>1000?sources[0]:sources[compact?2:1];
    const start=n%1000;
    const statement=original[file].split('\n').slice(start-1,end||start).map(x=>x.trim()).join(' ');
    if(!statement)throw Error('Missing source line '+file+' '+start);
    list.push({n,owner,format,group,file,start,statement,note:docs[group]});
  }
  row(1035,tick,v=>t('Gate ','门 ')+(v[0]+1)+' · '+digits(v[2]*.01)+' s','observe');
  row(1036,tick+' › '+sensor+'::observe',xyz,'observe');
  if(compact){
    row(19,op,xyz,'observe');row(22,op,v=>vec(v),'observe');
    row(28,op,xyz,'cost');row(48,op+' › cost',v=>digits(v[0])+' + '+digits(v[1])+' s','cost');
    row(49,op,v=>v[4]+' × · '+digits(v[3])+' s','cost');
    row(58,op,xyz,'follow');row(60,op,v=>vec(v)+' m/s²','follow');
    row(71,op,one,'lift');row(76,op,four,'observe');row(78,op,one,'spin');
    row(81,op,v=>vec(v,2),'torque');row(89,op,four,'torque');
    row(96,op,motor,'order');row(98,op,four,'order');
  }else{
    row(213,op,xyz,'observe');row(215,op,four,'observe');
    row(217,op,v=>v[0]?t('Launch','起飞'):v[1]?t('New target','换门'):t('Same target','沿用目标'),'observe');
    row(220,op,one,'spin');
    row(37,identify,v=>'Σ w²  '+digits(v[1]),'identify');
    row(43,identify,speed,'identify');row(52,identify,one,'identify');
    row(63,identify,v=>t('Drag ','阻力 ')+digits(v[3],4),'identify');
    row(221,identify,speed,'identify');row(227,op,one,'identify');
    row(69,plan,xyz,'cost');
    row(118,plan+' › std::sort',v=>v[0]+' → 21 · '+digits(v[1])+' s','cost',120);
    row(259,plan+' › preview',v=>'#'+v[0]+' · '+v[1]+' × 10 ms','trial');
    for(const n of [135,144])row(n,plan+' › preview',missed,n===135?'trial':'bias');
    row(154,plan,ref,'cost');row(155,plan,xyz,'bias');
    for(const n of [159,163])row(n,plan+' › preview',missed,'bias');
    row(167,plan,xyz,'bias');row(169,plan,v=>digits(v[0])+' s','cost');
    row(230,plan,v=>digits(v[0])+' s · '+v[1]+t(' trials',' 次预演'),'trial');
    row(243,control,speed,'lift');row(177,control+' › guidance',xyz,'follow');
    row(178,control+' › guidance',speed,'follow');
    row(244,control+' › guidance',v=>vec(v)+' m/s²','follow');
    row(252,control,one,'lift');row(254,control,v=>vec(v),'lift');
    row(183,control+' › allocate',v=>vec(v),'torque');
    row(206,control+' › allocate',four,'torque');
    row(231,control,four,'torque');row(237,op,motor,'order');row(239,op,four,'order');
  }
  row(1037,op,four,'order');
  row(1039,tick+' › racing::advance',xyz,'move');
  row(alt?1043:1044,tick+' › '+sensor+'::judge',v=>failure(v[1],t)||(v[0]?t('Pass','通过'):digits(v[2])+' m'),'judge');
  row(1046,tick,v=>t('Passed ','已过 ')+v[0],'judge');
  row(1047,tick,xyz,'move');
  row(1051,tick,v=>digits(v[0]*.01)+' s · '+status(v[1],t),'judge');
  return list;
}
