export const flip=k=>/^(?:wildcat|tamedog|back|front|double_back|double_front)$/.test(k);
export const double=k=>k.startsWith('double_');
export const deg=r=>r*180/Math.PI;
export const round=(n,k=1)=>Number.isFinite(n)?String(+n.toFixed(k)):'—';
export const duration=n=>(n/500).toFixed(3)+' s';

export function names(t){
  return {
    straight:t('Straight air','直跳'),
    indy:t('Indy · right grip','Indy · 右手抓板'),
    mute:t('Mute · left grip','Mute · 左手抓板'),
    fs180:t('Frontside 180°','正转 180°'),bs180:t('Backside 180°','反转 180°'),
    fs360:t('Frontside 360°','正转 360°'),bs360:t('Backside 360°','反转 360°'),
    'fs360+mute':t('360° + Mute','正转 360° 抓板'),
    wildcat:t('Wildcat · backflip','Wildcat 后空翻'),
    tamedog:t('Tamedog · frontflip','Tamedog 前空翻'),
    back:t('Backflip','后空翻'),front:t('Frontflip','前空翻'),
    double_back:t('Double backflip','双后空翻'),double_front:t('Double frontflip','双前空翻')
  };
}
export function faults(t,r){
  const labels={distance:t('air or distance','滞空或距离'),heading:t('heading','朝向'),body:t('body contact','身体触地'),
    stance:t('stance','姿态'),hand:t('grab','抓板'),flip:t('rotation','翻转'),inversions:t('inversions','倒置次数'),
    numerical:t('numerical','数值'),short_exit:t('short exit','滑出不足')};
  return r.errors.split(' ').map(k=>labels[k]||k).join(' · ');
}

export function program(c,t){
  const airborne=flip(c.trick),twice=double(c.trick);
  const setup=c.method==='fixed'?t('The controller receives time, joint angles and joint speeds. It does not see the slope or contact forces.',
      '控制器读取时间、关节角和角速度，不读坡度和接触力。'):
    t('The builder gets the true slope once. With '+c.method+' it calibrates the left–right knee split from the 38°, 39° and 40° profiles. The controller then reads time and joint state.',
      '启动前给定真实坡度。程序从 38°、39°、40° 三组参数中'+(c.method==='linear'?'线性插值':'选取最接近的一组')+'，校准左右膝伸展差。之后控制器只读取时间和关节状态。');
  const lines=[
    [16,t('Start on the lip','助滑起点'),t('G1 and the free board start at y = −9 m, moving at ','机器人与独立板体从 y = −9 m 处以 ')+round(c.speed,2)+t(' m/s. Two bindings connect the boots to the board. ',' 米/秒出发。两处靴板约束把踝关节和板面连在一起。')+setup,'simulation.py'],
    airborne?
      [110,t('Load, extend and tuck','下蹲、伸膝、收身'),
        t('The knees extend by different amounts. This changes angular momentum before takeoff. Time windows then move the arms and hips. Each return supplies 29 joint targets in radians.',
          '两侧膝盖伸展量不同，改变起跳时的角动量。随后按时间窗移动手臂和髋部。每次返回 29 个关节的目标角，单位为弧度。'),'policy.py']:
      [76,t('Set the pose','计算目标姿势'),
        t('Smooth time windows blend the ready stance, tuck and reach. A turn with Mute calls target again for the left arm before adding the turn. The bar markers show measured and requested angles.',
          '平滑时间窗混合准备姿势、收身和伸手。正转配抓板会递归调用一次 target，先处理左手抓板，再叠加旋转。刻度显示实测和目标关节角。'),'policy.py'],
    [twice?65:138,t('Request joint torque','计算关节力矩'),
      (twice?t('The double flip adds a second tuck and a landing brace to the target. ','双空翻还会调整收身与落地缓冲的目标角。'):'')+
      t('Every 2 ms each motor gets a request from the angle error times its stiffness minus the measured speed times its damping. The displayed command precedes the actuator limit. Target and torque stops sample every 50th update.',
        '每 2 毫秒，控制器用角度误差乘刚度，减去角速度乘阻尼。显示值是电机限幅前的请求力矩。每 50 次控制更新展示一组目标与力矩返回值。'),twice?'controllers.py':'policy.py']
  ];
  if(twice)lines.push([78,t('Adjust opening time','调整展开时间'),
    t('Near 1.52 s the calibrated controller may add torque to hold the fold. Each degree below 39° adds 80 ms of delay. Fixed settings add none. The display keeps the pre-correction angle target and shows the updated torque.',
      '从 1.52 秒附近开始，校准版可用附加力矩延迟展开。标定角每低于 39° 一度就延迟 80 毫秒，固定版不延迟。这里显示修正前的目标角和修正后的力矩。'),'controllers.py']);
  lines.push(
    [77,t('Advance and measure','推进物理并读取接触'),
      t('MuJoCo takes two 1 ms steps per request. The verifier averages their contact forces and saves the state. The viewer stops every 20 ms and at first contact events. The peak records the largest sampled force since the last motion stop.',
        '每次指令后 MuJoCo 推进两个 1 毫秒的物理步，校验程序求接触力均值并保存位姿。界面每 20 毫秒及首次接触时停一次。峰值取上次运动停点以来的最大采样力。'),'verify.py'],
    [103,t('Measure the ride out','计算滑出距离'),
      t('Measure y from first landing contact to the end. A grip counts when the correct fingers exert more than 1 N in a small region on the edge. Indy and Mute require 0.25 s of such contact in flight.',
        '从首次着陆到终点沿 y 轴量距离。仅当指定手指在板边限定区域施力超过 1 牛时才累计抓板时间。Indy 与 Mute 需要空中累计至少 0.25 秒。'),'verify.py'],
    [67,t('Return the verdict','返回判定'),
      t('The verifier tests flight time, heading, body impact, stance and the requested maneuver. A double flip needs two distinct inversions. The four steep profiles require 30 m of ride-out and also return a stricter long-exit test. That extra test is shown separately.',
        '原判定检查滞空、朝向、身体碰撞、站姿以及动作要求。双空翻须出现两段分离的倒置。四种陡坡配置要求滑出 30 米，另有更严格的长距离稳定性指标，单独列出。'),'benchmark.py']
  );
  for(const row of lines)row[1]+=' · '+row[3];
  return {file:'policy.py',size:'29 × 500 Hz',lines};
}

export function value(e,c,t){
  const secs=duration(e.tick)+' · ';
  switch(e.kind){
    case 'reset':return 'y '+round(e.q[37])+' m · '+round(c.speed,2)+' m/s · '+round(c.slope,3)+'°';
    case 'target':case 'flip_target':
      return secs+t('knees ','双膝 ')+round(deg(e.target[3]))+'° / '+round(deg(e.target[9]))+'°';
    case 'policy':case 'control':case 'delayed':{
      const a=e.ctrl.map(Math.abs),i=a.indexOf(Math.max(...a));
      return secs+'τ['+i+'] '+round(e.ctrl[i],2)+' N·m';
    }
    case 'integrate':
      return secs+'y '+round(e.q[37],2)+' m · '+t('peak ','峰值 ')+round(Math.max(...e.peak))+' N';
    case 'ride':
      return 'Δy '+round(e.distance,2)+' m · '+t('grip ','抓板 ')+e.hands.map(n=>round(n,3)).join('/')+' s';
    case 'result':{
      const r=e.result;
      return (r.passed?t('Pass','通过'):faults(t,r))+' · '+round(r.ride_y,2)+' m · '+t('heading ','朝向 ')+r.final+'°';
    }
  }
  throw Error('Unknown snowboard stop '+e.kind);
}
