import {fmt,vector,reason,phases,modes} from './guide.js';
import {faultTests} from './state.js';

const tr=body=>'<tr>'+body+'</tr>';
const cells=(data,tag='td')=>data.map(v=>'<'+tag+'>'+v+'</'+tag+'>').join('');
const table=(cols,rows)=>'<table><thead>'+tr(cells(cols,'th'))+'</thead><tbody>'+rows.map(r=>tr(cells(r))).join('')+'</tbody></table>';
const note=s=>'<p>'+s+'</p>';
const title=s=>'<h4>'+s+'</h4>';
const details=rows=>'<dl>'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
const joints=['FL','FR','RL','RR'],types=['abd','hip','knee'];
const dim=(v,n,u)=>v==null?'—':fmt(v,n)+u;
const array=(a,i,n=3)=>fmt(a?.[i],n);
const xyz=(a,n=3)=>vector(a,n);
const m=v=>dim(v,3,' m');
const ms=v=>dim(v==null?null:v*1000,1,' ms');
const deg=v=>dim(v,2,'°');
const bool=(v,t)=>v==null?'—':v?t('Yes','是'):t('No','否');
const percent=v=>dim(v==null?null:v*100,1,'%');

export function published(archive,c){
  const rows=archive.exam[c.test],n=c.seed-rows[0][0],data=rows[n];
  if(data)return {kind:'exam',value:Object.fromEntries(archive.columns.map((v,i)=>[v,data[i]])),index:n+1};
  if([5000000,5000001].includes(c.seed)){
    const [passed,forward_m,torque_ratio,safety_delay_s]=archive.check[c.test][c.seed-5000000];
    return {kind:'check',value:{passed,forward_m,torque_ratio,safety_delay_s}};
  }
  return null;
}

export function about(s,c,t,archive,upstream){
  const p=s?.p,clock=s?.clocks,setup=s?.setup,official=c.test.startsWith('official');
  const bar=archive.exam[c.test],r=published(archive,c);
  const tag=r?.kind==='exam'?t('Exam 4 · ','第四卷 · ')+'#'+r.index:r?.kind==='check'?t('Self-check','原作自测'):t('Custom','自选');
  const lesson={
    main:t('The policy decides when to walk. The judge starts its clock at that decision.',
      '程序自行决定何时起步，判分从这个时刻开始。'),
    push:t('A horizontal push lasting 0.1 s adds an impulse of 0.5 m/s times total mass. The direction and start time depend on the seed.',
      '水平推力持续 0.1 秒，冲量等于总质量乘以 0.5 米每秒。方向和时间由种子决定。'),
    topple:t('Twist the body about its long axis. Once it crosses 60°, check damping delay and final motion.',
      '绕机身长轴施加扭矩，翻过 60° 后考查阻尼生效时刻和最终速度。'),
    sensor_dead:t('Freeze the last packet while walking. The packet age increases by 4 ms at each decision.',
      '行走中冻结上一帧读数。每次决策时帧龄增加 4 毫秒。'),
    sensor_blink:t('Schedule ten 4–12 ms gaps. Each decision with no fresh packet uses the last sample.',
      '安排十次 4 至 12 毫秒的断帧。没有新报文时程序沿用上次读数。'),
    slip:t('Use a pyramidal friction cone with impratio 1. On a slope, feet can drift together after the stop.',
      '用金字塔摩擦锥与 impratio 1。在倾斜重力下，停步后四只脚仍可能一同打滑。')
  };
  const src=upstream+'results/exam4/zou4_'+c.test+'.jsonl';
  let html=title(modes(t)[c.test]+' · '+tag)+note(lesson[c.test]||t('The author’s offline fang3 bridge uses the Unitree model, an independent packet clock and 2 ms motor updates. It runs in simulation without DDS or hardware.',
    '作者的离线 fang3 接口使用宇树模型，报文时钟与 2 毫秒电机更新独立。仿真不使用 DDS，也不连接硬件。'))+
    '<form class="gw-custom"><label>'+t('Seed','种子')+' <input type="number" min="0" max="4294967295" step="1" required value="'+c.seed+'"></label>'+
    '<button type="submit">'+t('Load','载入')+'</button></form>'+
    note('<a target="_blank" rel="noopener noreferrer" href="'+src+'">'+t('Author’s trials','作者记录')+' ↗</a> · '+bar.filter(x=>x[1]).length+' / '+bar.length+
      ' · '+bar[0][0]+'–'+bar.at(-1)[0]);
  if(!s)return html;
  const rows=[
    [t('Model','模型'),official?'Unitree · 1eb6642':'Menagerie · 3b78155'],
    [t('Physics / policy','物理步长 / 决策间隔'),ms(s.model.dt)+' / 4 ms'],
    [t('Cone','摩擦锥'),s.model.pyramid?t('Pyramidal','金字塔'):t('Elliptic','椭圆')],
    ['impratio',s.model.impratio],
    [t('Release yaw','开局朝向'),deg(p.chaoxiang*180/Math.PI)],
  ];
  if(official){
    rows.push([t('Step / PD / packet phases','物理、PD、报文相位'),clock?clock.slice(0,3).map(ms).join(' / '):'—']);
  }else{
    rows.push([t('Friction','摩擦系数'),fmt(p.mocha,4)],
      [t('Base mass change','机身质量变化'),fmt(p.zhiliang)+' kg'],
      [t('COM shift · m','重心偏移 · 米'),xyz(p.zhongxin,4)],
      [t('Drive damping','关节阻尼'),fmt(p.zuni,4)],
      [t('Dry friction','干摩擦'),fmt(p.ganmoca,4)+' N·m'],
      [t('Command delay','指令延迟'),ms(p.yanchi)+' → '+ms(Math.round(p.yanchi/.002)*.002)],
      [t('Tilted gravity','倾斜重力'),deg(p.podu)+' · '+deg(p.poxiang*180/Math.PI)],
      [t('161 × 161 height field','161 × 161 高度场'),fmt(1000*p.qifu,2)+' mm'],
      [t('Noise scale','噪声系数'),fmt(p.zaosheng)],
      [t('Gyro bias · rad/s','陀螺仪偏差 · rad/s'),xyz(p.gpian,4)],
      [t('Acc. bias · m/s²','加速度偏差 · m/s²'),xyz(p.apian,4)]);
    if(setup&&c.test==='push')rows.push([t('Push after start','起步后施力'),fmt(setup[2])+' s · '+deg(setup[3]*180/Math.PI)]);
    if(setup&&faultTests.includes(c.test))rows.push([t('Fault after start','起步后故障'),fmt(setup[4])+' s']);
  }
  html+=details(rows);
  if(setup&&c.test==='sensor_blink')html+=table([t('From exam start','相对考场开始'),t('Duration','时长')],setup[5].map((x,i)=>[fmt(x,5)+' s',ms(setup[6][i])]));
  if(!official)html+=table([t('Joint','关节'),t('Drive gain','出力倍率'),t('Offset · rad','零偏 · rad')],p.dianji.map((v,i)=>[joints[i/3|0]+' '+types[i%3],fmt(v,4),fmt(p.lingwei[i],5)]));
  return html;
}

export function sensors(s,c,t){
  if(!s)return '';
  const o=s.read,f=phases(t),a=s.rp;
  let out=title(t('Last input to P.step','P.step 最近一次输入'))+
    note(t('The policy sees one 30-value sample, packet age and desired speed. It gets no base position, orientation, true velocity, seed or disturbance schedule.',
      '控制器只接收 30 个传感器值、帧龄和速度指令。它不知道机身位置、朝向、真实速度、开局种子或扰动安排。'))+
    details([[t('Decision','决策'),o?'#'+s.lastRead+' · '+f[o[6]]:'—'],
      [t('Age at read','读取时帧龄'),ms(o?.[4])],[t('Desired speed','指令速度'),dim(o?.[5],2,' m/s')],
      [t('Gyro · rad/s','陀螺仪 · rad/s'),xyz(o?.[2],4)],
      [t('Acceleration · m/s²','加速度计 · m/s²'),xyz(o?.[3],4)]]);
  if(c.test.startsWith('official'))out+=note(t('fang3 sets age to zero even though the sensor values come from MuJoCo’s last pre-integration evaluation.',
    'fang3 把帧龄设为零，实际报文中的值来自上一次积分前的传感器计算。'));
  out+=title(t('Controller estimates','控制器估计'))+details([
    [t('Gyro bias','陀螺仪零偏'),xyz(s.bias?.[1],4)],
    [t('Roll / pitch · rad','横滚 / 俯仰 · rad'),xyz(a,4)],
    [t('Forward / lateral · m/s','前向 / 侧向 · m/s'),xyz(s.estimate,4)],
    [t('Weight','重量'),dim(s.scale?.[2],2,' N')],
    [t('COM · m','重心 · 米'),xyz(s.scale?.[3],4)],
    [t('Step adjustment · m','落脚修正 · 米'),xyz(s.aim?.[1],4)]]);
  if(s.plan)out+=table([t('Foot','足端'),t('Phase','步相'),t('Hip frame · m','相对髋座 · 米')],joints.map((k,i)=>[k,s.plan[2][i]?t('Stance','支撑'):t('Swing','摆动'),xyz(s.plan[0][i])]));
  out+=title(t('Simulator only','仅仿真器可见'))+details([
    [t('Base XYZ · m','机身 XYZ · 米'),xyz(s.q.slice(0,3),4)],
    [t('World velocity · m/s','世界坐标速度 · m/s'),xyz(s.velocity,4)],
    [t('Measured tilt','实测倾角'),deg(s.tilt)],
    [t('Shove · N','外力 · N'),xyz(s.pad.slice(0,3),2)],
    [t('Twist · N·m','外力矩 · N·m'),xyz(s.pad.slice(3),2)]]);
  return out;
}

export function actuators(s,c,t){
  if(!s)return '';
  const official=c.test.startsWith('official');
  let output=title(t('Angles and motor writes','关节角与电机写入'))+
    note(t('q and dq are the last policy input. u is its newest target. a is the target in effect. τ is requested torque. ctrl is the MuJoCo input before any actuator clamp.',
      'q、dq 为上次决策输入。u 是最新目标，a 是当前电机目标。τ 是力矩请求，ctrl 是进入 MuJoCo 驱动器限幅前的输入。'))+
    details([[t('Actuator mode','电机模式'),s.soft==null?'—':s.soft?t('Damping only','纯阻尼'):'PD · 60 / 2'],
      [t('Latest request / limit','最近请求 / 峰值'),percent(s.ratio)],
      [t('Max request / limit','最大请求 / 峰值'),percent(s.peak)],
      [t('Max speed / limit','最大速度 / 峰值'),percent(s.maxSpeed)]]);
  if(!official)output+=details([[t('Last queued tick → due','最近入队步 → 到达步'),s.queue?s.queue[0]+' → '+s.queue[1]:'—'],
    [t('Last delivery tick','最近执行步'),s.release??'—']]);
  output+=note(t('Angles in rad, rates in rad/s, demands in N·m. FL, FR, RL, RR. A, H and K stand for abduction, hip and knee. A damping command ignores the target angle.',
    '角度用弧度、角速度用弧度每秒、力矩用牛米。FL、FR、RL、RR 顺序为左前、右前、左后、右后。A、H、K 是侧摆、大腿和膝关节。阻尼模式不使用目标角。'))+
    '<div class="gw-wide">'+table(['','q','dq','u','a','τ','ctrl'],Array.from({length:12},(_,i)=>[
      joints[i/3|0]+'·'+'AHK'[i%3],array(s.read?.[0],i),array(s.read?.[1],i,2),array(s.next,i),s.soft?'—':array(s.target,i),array(s.pd,i,2),array(s.ctrl,i,2)]))+'</div>';
  if(s.ik)output+=title(t('Swing drag and support','摆腿阻力与负荷'))+
    details([['B',fmt(s.ik[2],5)],[t('Load per leg','各腿负荷比例'),xyz(s.assist?.[1],3)]]);
  return output;
}
export function score(s,c,t,archive,upstream){
  const ref=published(archive,c),data=ref?.value||{},live=s?.result||{},safe=faultTests.includes(c.test);
  const rows=[
    ['passed',t('Pass','通过'),x=>bool(x,t)],
    ['start_time_s',t('Walk starts','起步'),x=>dim(x,2,' s')],
    ...(safe?[['safety_delay_s',t('Safety delay','阻尼延迟'),ms]]:
      [['walked',t('Ignoring motor limits','忽略电机超限'),x=>bool(x,t)],
       ['forward_m',t('10 s forward','十秒前进'),m],
       ['max_sideways_m',t('Side drift','最大侧偏'),m],
       ['max_yaw_deg',t('Yaw change','最大偏航'),deg],
       ['moved_after_stop_m',t('Stop drift','停稳位移'),m],
       ['torque_ratio',t('Torque / limit','力矩比'),percent],
       ['speed_ratio',t('Speed / limit','转速比'),percent],
       ['max_tilt_deg',t('Max tilt','最大倾角'),deg]])
  ];
  const label=ref?.kind==='exam'?t('Exam 4','第四卷'):ref?t('check.py','自测'):'—';
  let out=title(t('Simulation','仿真')+' · '+modes(t)[c.test]+' · '+c.seed)+
    note(safe?t('Damping must engage within 100 ms and remain active. The judge checks subsequent torque and the last 0.5 s of motion. Frozen sensors also require a final height ≤20 cm and tilt ≤45° after the fault.',
        '100 毫秒内进入并保持阻尼。判分检查后续力矩与末半秒运动。冻结还要求最终机身高度不超过 20 厘米，故障后倾角不超过 45°。'):
      t('Start within 8 s. Travel 4–6 m in 10 s. Stay within 1 m laterally and 20° in yaw. After braking, move at most 5 cm and 5° over 2 s. Check tilt, foot-only contact, damping and motor limits.',
        '8 秒内起步。十秒前进 4 到 6 米，侧偏不超 1 米，偏航不超 20°。刹车后两秒内位移不超 5 厘米、转角不超 5°。另查倾角、足外触地、阻尼与电机上限。'));
  if(!s?.result)out+=note(t('Finish to obtain the browser verdict.','运行到结束后显示本次判定。'));
  out+=table([t('Rule','判据'),t('Browser','本次网页'),label],rows.map(([k,name,show])=>[name,show(live[k]),show(data[k])]));
  const names=ds=>!ds?'—':!ds.length?t('None','无'):ds.map(k=>reason(k,t)).join(' · ');
  out+=details([[t('Current failures','本次未过项'),names(live.reasons)],[t('Published failures','原作未过项'),names(data.reasons)]]);
  if(s?.safe)out+=details([[t('Final speed window max','末半秒速度峰值'),dim(s.safe[1],4,' m/s')],
    [t('Final height','最终高度'),m(s.safe[2])],[t('Tilt after fault','故障后最大倾角'),deg(s.safe[3])]]);
  if(s?.still)out+=details([[t('Stop yaw change','停稳最大转角'),deg(s.still[1])]]);
  if(ref){
    const href=upstream+(ref.kind==='exam'?'results/exam4/zou4_'+c.test+'.jsonl#L'+ref.index:'expected.json');
    out+=note('<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+t('Published reference','作者对照记录')+' ↗</a> · '+
      t('The simulator draws this seed again. Different builds can produce different contacts and verdicts.',
        '本次按种子重新计算。不同构建的接触轨迹及最终判定可能不同。'));
  }else out+=note(t('This seed has no published reference for this test.','该种子不在这项测试的公开记录里。'));
  return out;
}
