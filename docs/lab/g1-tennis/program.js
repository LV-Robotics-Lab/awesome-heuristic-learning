import {pins} from './pins.js';
import {read} from './core.js';
import {tag} from '../program-view/view.js';
import {tracePanel} from '../trace-panel.js?v=survey4';

const upstream='https://github.com/a1henu/heuristic-humanoid-tennis';
export const source=upstream+'/tree/'+pins.repo;
export const fmt=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—';
const vec=(a,n=2)=>a?.map(v=>fmt(v,n)).join('  ')||'—';
export function reason(key,t){
  if(!key)return '—';
  const id=key.slice(0,3),who=/^p[12]_/.test(key)?id.slice(0,2).toUpperCase()+' · ':'';
  const txt=who?key.slice(3):key;
  if(txt.startsWith('physics_bad:')){
    const [,key,value]=txt.split(':');
    if(key==='joint_limit_breach')return t('Joint limit +','超关节限位 ')+fmt(parseFloat(value),1)+'°';
    if(key==='sustained_penetration')return t('Penetration ','持续穿透 ')+fmt(parseFloat(value),1)+' mm';
    if(key==='mujoco_solver_warning')return t('Solver warning','求解器警告');
    if(key.startsWith('nan_or_inf'))return t('Nonfinite state','出现非有限值');
    if(key.startsWith('runaway'))return t('Speed limit exceeded','速度超限');
    return t('Physics check failed','物理检查未通过');
  }
  const label={
    max_steps:t('80 s limit','达到 80 秒上限'),
    ball_escaped:t('Ball left arena','球飞出场地'),
    out_of_bounds:t('Out of bounds','落点出界'),
    double_bounce:t('Second bounce','二次落地'),
    body_hit:t('Body contact','碰到身体'),
    double_hit:t('Double hit','连击'),
    own_side_fault:t('Landed short','落在己方'),
    illegal_volley:t('Before bounce','未落地就击球'),
    player_fell:t('Fall','跌倒'),
  }[txt];
  if(txt.startsWith('missed_target:'))return who+t('Outside target','目标外')+' · '+fmt(parseFloat(txt.split(':')[1]))+' m';
  return who+(label||txt.replaceAll('_',' '));
}
function readout([k,p,d,n,name,v,sub],t){
  switch(k){
    case 'act':return vec(v.ball_pos)+' m';
    case 'track':return v?t('Incoming','跟踪来球'):t('No replan','暂不重算');
    case 'correct':return v?t('Accepted','接受'):t('Rejected','拒绝');
    case 'cal':return t('Contact ','触球 ')+fmt(v,3)+' s';
    case 'tune':return t('Tick ','控制步 ')+v;
    case 'fit':case 'plan':case 'intercept':return fmt(v,3)+' s';
    case 'aim':return vec(v[1])+' m';
    case 'walk':return vec(v)+' m/s';
    case 'arm':return v[1]?fmt(v[0]*1000,0)+' ms':t('Ready pose','准备姿态');
    case 'clip':return v.length+t(' targets',' 个目标角');
    case 'pd':return t('Peak ','峰值 ')+fmt(Math.max(...v.map(Math.abs)),1)+' N·m';
    case 'physics':return (v[1]-v[0]+1)+' × 0.5 ms';
    case 'sense':return vec(v)+' m';
    case 'strike':return vec(v[0])+' m';
    case 'serve':return fmt(v[0])+' m/s';
    case 'bounce':return vec(v)+' m';
    case 'land':case 'project':return (v[3]?'✓ ':'× ')+fmt(v[2],3)+' m';
    case 'net':return 'z = '+fmt(v[0])+' m';
    case 'credit':return t('On target ','有效回球 ')+v[0];
    case 'grade':return v?t('Pass','通过'):t('Fail','未通过');
    case 'done':case 'fault':return reason(v,t);
    default:return '';
  }
}
function describe(k,t){
  const docs={
    act:['Each policy gets joint and inertial readings, the previous action, a landing target and delayed motion-capture measurements. The white circle marks the observed ball. P2 sees the court rotated by 180°.',
      '策略读关节和惯性传感器、上一动作、回球目标和有延迟的动捕测量。白圈标出策略看到的球。蓝方 P2 的坐标系旋转了 180°。'],
    track:['The controller tests the recent ball positions for an incoming flight. This return value gates replanning. It may skip a fit even with the ball in view.',
      '策略从最近几次测量判断来球。这个返回值决定本步能否重算接球方案。即使能看到球，也可能跳过一次拟合。'],
    correct:['After a bounce, compare the measured ball with the forecast. A large discrepancy can invalidate the track.',
      '弹起后，用球的位置测量修正估计。偏差太大时可以放弃这段跟踪。'],
    fit:['Fit an incoming trajectory using the accumulated samples. The displayed time is the estimated bounce time on this player’s side.',
      '用积累的样本拟合来球轨迹。这里显示预计在己方场地弹起的时刻。'],
    cal:['The policy checks for an outgoing flight and can adjust its impact model. This call alone does not establish that the estimates changed.',
      '策略检查出球轨迹，条件满足时更新碰撞模型。调用这个函数不代表本步一定更新了参数。'],
    plan:['Use the ball estimate and the robot’s reach to schedule the next contact. The planned time can change as later observations arrive.',
      '把球的估计轨迹与身体可达范围合起来选击球时刻。后续观测可以改变计划。'],
    intercept:['Score possible times and return the preferred instant of contact before smoothing.',
      '给一批候选时刻打分，返回平滑处理前的击球时刻。'],
    aim:['Predict the strike point, face normal and racket velocity for this landing target. The white circle marks the planned racket point in the scene.',
      '根据落点目标计算触球位置、拍面法向和球拍速度。白圈标出计划的球拍位置。'],
    arm:['Construct upper-body position, speed and acceleration references. A missing strike point means the arm is being prepared. The time is relative to planned contact.',
      '生成上身关节位置、速度和加速度参考。没有触球点时先准备姿态。这里的时间是距离预计触球的时差。'],
    walk:['The two numbers are the requested running velocity in player coordinates. The whole-body controller combines the swing, step and balance to return joint targets.',
      '两个数是球员局部坐标系下期望的移动速度。全身控制结合挥拍、步态和平衡，输出关节目标。'],
    tune:['The dynamics observer runs during the first part of the episode. It uses motion and effort to adjust the controller to the simulated robot.',
      '动力学估计器在开局阶段运行，根据运动与施力估计本局机体参数。'],
    clip:['The runner limits 29 joint targets per G1. These angles, listed in motor order, are the actions passed to the motor loop.',
      '裁判对每台 G1 的 29 个关节目标做限幅。下面列出送进电机控制环的目标角，可与力矩逐关节对照。'],
    pd:['PD compares the requested angles with actual angles and velocities, then clips torque to each motor’s limit. Values here are from the first substep of this group.',
      'PD 根据角度误差和关节速度算力矩，再按每台电机的上限截断。下方是这一组第一个物理步的实际力矩。'],
    physics:['MuJoCo runs at 2,000 Hz. One decision lasts at most 40 steps. A contact or early exit can split the group. The view is the pose after the last step in this row.',
      'MuJoCo 以 2,000 Hz 积分。一次决策最多 40 个物理步。触球或提前终止会将它拆开。左图对应这一组最后一步的姿态。'],
    sense:['Queue a new motion-capture sample. A one-tick delay, noise and dropped frames can separate this ball reading from the simulator. P2 reads a rotated frame.',
      '新的动捕样本进入队列。一个控制步的延迟、噪声和丢帧会让策略读到的球与仿真真值不同。蓝方读到的是旋转后的坐标。'],
    serve:['The referee launches a new ball on the scheduled tick. The policy first learns about its flight from the delayed sensors.',
      '裁判按计划发出新球。策略要等延迟的传感器读数到达才能看到它。'],
    strike:['A legal racket contact starts a new shot. The shaded disk marks the target at impact. Its center stays fixed for this shot. A landing outside the court still fails.',
      '合法触拍时锁定这次回球的目标。色块标出允许偏差的范围，即使落进圈内，球出界仍不能得分。'],
    bounce:['A new floor contact has begun. The player must allow one bounce before hitting the incoming ball.',
      '检测到新的触地。接球方必须等来球落地一次才能回击。'],
    net:['The ball cleared the net. The referee interpolates the ball height where it crossed the center line.',
      '球已过网。裁判插值计算球穿越中线时的高度。'],
    land:['Measure the horizontal distance from the first landing to the target locked at impact. The shot also has to land inside the court.',
      '计算第一次落地与击球瞬间目标的水平距离。落点还要在对方界内。'],
    project:['A new serve or the time limit arrived while the shot was aloft. The single-player referee continues its free flight numerically and grades that landing.',
      '上一次回球还在空中，下一球或时限已到。单机裁判继续数值推演自由飞行，用推演落点判分。'],
    credit:['The referee has accepted one on-target landing. A complete exchange by both players can earn two returns.',
      '裁判确认一次有效落地。两边各回一拍都命中，计两次有效回球。'],
    grade:['To pass a standard trial, return at least 75% of launched serves to target, including both strokes. The runner also checks stability, coverage, smoothness and mean torque. Backhand-only trials cannot satisfy both strokes.',
      '常规局需命中实际发球的 75%，且正反手都命中过。裁判还检查稳定性、场地覆盖、平滑性和平均力矩。纯反手测试无法满足正反手同时命中的条件。'],
    fault:['This branch records a fault. Use the ball position and the previous target to check the call.',
      '这一分支记录失误。可对照球的位置和当时的目标。'],
    done:['The two-player referee returns the final number of valid landings and the reason the rally ended.',
      '双机裁判返回有效回球数和本局结束原因。'],
  };
  return t(...docs[k]);
}
const pathFor=n=>(n.startsWith('champion')?'policies/':'env/')+n;
const player=p=>p?'P'+p:'';
export function program({panel,signal,tr:t,pretty},select,pause,revisit){
  const $=s=>panel.querySelector(s),scroll=$('.scrollcode'),list=$('.listing'),guide=$('.rv-guide'),original=$('.rv-raw');
  const tab=[...panel.querySelectorAll('[data-version]')],locationButton=$('.rv-location'),files=$('.rv-raw select'),pre=$('.rv-raw pre');
  const trace=tracePanel(scroll,t,select,{signal,python:true,note:t(
    'Selected calls in execution order. P1 and P2 use separate policy instances. A × count groups consecutive physics steps. Select a row to inspect the scene.',
    '按执行先后列出关键调用。红蓝两侧各用一份独立策略。× 表示连续的物理步数。点击一行查看对应场景。')});
  const cache={},pool=[];
  let mode='trace',policy,judge,joints,items=[],active=0,raw='',last,prev=-1;
  const clear=()=>{raw='';pre.replaceChildren();list.replaceChildren();pool.length=0;guide.replaceChildren();items=[];prev=-1};
  function choose(x){
    if(x!=='trace')pause();
    mode=x;
    for(const b of tab){
      b.classList.toggle('on',b.dataset.version===mode);
      b.setAttribute('aria-pressed',String(b.dataset.version===mode));
    }
    list.hidden=mode!=='trace';guide.hidden=mode!=='guide';original.hidden=mode!=='raw';
    if(last)draw(...last,true);
  }
  tab.forEach(b=>b.onclick=()=>choose(b.dataset.version));
  function center(el){
    if(!el||scroll.hidden)return;
    const r=el.getBoundingClientRect(),box=scroll.getBoundingClientRect();
    if(r.top<box.top||r.bottom>box.bottom)scroll.scrollTop+=r.top-box.top-scroll.clientHeight*.36;
  }
  function showFile(name,n){
    if(!cache[name])return;
    const key=name+'@'+n;
    if(raw===key)return;
    const change=files.value!==name||pre.dataset.file!==name;
    raw=key;files.value=name;
    $('.rv-raw a').href=upstream+'/blob/'+pins.repo+'/'+pathFor(name)+(n?'#L'+n:'');
    if(change){
      pre.dataset.file=name;
      const frag=document.createDocumentFragment();
      cache[name].forEach((s,i)=>{
        const line=tag(frag,'span','rv-srcrow');
        tag(line,'i','',i+1);tag(line,'code','',s||' ');
      });
      pre.replaceChildren(frag);
    }
    pre.querySelector('.rv-hot')?.classList.remove('rv-hot');
    const hot=pre.children[n-1];
    if(hot){hot.classList.add('rv-hot');center(hot)}else scroll.scrollTop=0;
  }
  files.onchange=()=>showFile(files.value,0);
  locationButton.onclick=()=>choose('raw');
  $('.watch output').onclick=()=>choose('guide');
  function details(item){
    guide.replaceChildren();
    if(!item)return;
    const box=tag(guide,'section'),{row:[kind,p,d,n,name,v],value,file}=item;
    tag(box,'h4','','L'+n+' · '+item.owner);
    tag(box,'p','',describe(kind,t));
    const code=tag(box,'code','gt-snip');
    code.append(pretty(cache[file][n-1].trim()));
    const label=(k,v)=>{const e=tag(box,'div','gt-value');tag(e,'span','',k);tag(e,'output','',v)};
    if(kind==='clip'||kind==='pd'){
      const header=tag(box,'div','gt-value');
      tag(header,'span','',t('Joint','关节'));
      tag(header,'span','',player(p||1)+' '+(kind==='pd'?'N·m':'rad'));
      joints.forEach((name,j)=>label(name,fmt(v[j],4)));
    }else if(kind==='act'){
      label('time',fmt(v.time,3)+' s');
      const fields={ball_pos:'m',ball_vel_est:'m/s',return_target_xy:'m',root_pos:'m',
        root_quat:'',root_lin_vel_est:'m/s',ang_vel:'rad/s',projected_gravity:''};
      for(const [key,unit] of Object.entries(fields))label(key,vec(v[key],3)+' '+unit);
      for(const [key,unit] of [['joint_pos','rad'],['joint_vel','rad/s'],['last_action','rad']]){
        const group=tag(box,'details','gt-joints');
        tag(group,'summary','',key+'   ·   '+joints.length+'   ·   '+unit);
        joints.forEach((name,j)=>{
          const e=tag(group,'div','gt-value');tag(e,'span','',name);tag(e,'output','',fmt(v[key][j],4));
        });
      }
    }else if(kind==='aim'){
      label(t('Strike time','击球时刻'),fmt(v[0],3)+' s');
      label(t('Point','位置'),vec(v[1],3)+' m');
      label(t('Normal','法向'),vec(v[2],3));
      label(t('Racket velocity','球拍速度'),vec(v[3],3)+' m/s');
    }else if(kind==='land'||kind==='project'){
      label(t('Landing','落地'),vec(v[0],3)+' m');label(t('Target','目标'),vec(v[1],3)+' m');
      label(t('Error','偏差'),value);
    }else if(kind==='strike'){
      label(t('Ball','球'),vec(v[0],3)+' m');label(t('Target','目标'),vec(v[1],3)+' m');
    }else if(kind==='serve'){
      label(t('Launch point','发球位置'),vec(v[2],3)+' m');
      label(t('Velocity','初速度'),vec(v[3],3)+' m/s');
      label(t('Return target','回球目标'),vec(v[1],3)+' m');
    }else if(kind==='grade'||kind==='done'){
      const g=last[0].result,m=g.metrics;
      const yes=t('Pass','通过'),no=t('Fail','未通过');
      const check=(k,v,ok)=>label(k,(ok?'✓ ':'× ')+v);
      if(kind==='grade'){
        const balls=m.serve_records,ok=balls.filter(b=>b.landed_target_2p5m);
        label(t('Whole trial','综合判定'),g.passed?yes:no);
        check(t('Physics','物理检查'),g.physics_ok?yes:reason('physics_bad:'+g.physics_reason,t),g.physics_ok);
        check(t('Balance','平衡'),m.never_fell?yes:no,m.never_fell);
        check(t('On target ≥ 75%','命中率 ≥ 75%'),ok.length+'/'+balls.length+' · '+fmt(m.SR*100,1)+'%',m.SR>=.75);
        for(const side of ['forehand','backhand']){
          const count=ok.filter(b=>b.stroke===side).length;
          check(side==='forehand'?t('Forehands ≥ 1','正手命中 ≥ 1'):t('Backhands ≥ 1','反手命中 ≥ 1'),String(count),count>0);
        }
        check(t('Pelvis travel ≥ 3.5 m','骨盆路程 ≥ 3.5 m'),fmt(m.pelvis_path_m,3)+' m',m.pelvis_path_m>=3.5);
        check(t('Lateral span ≥ 1.4 m','横向跨度 ≥ 1.4 m'),fmt(m.pelvis_y_span_m,3)+' m',m.pelvis_y_span_m>=1.4);
        check(t('Smoothness ≤ 50','平滑度 ≤ 50'),fmt(m.Smth),m.Smth<=50);
        check(t('Mean torque ≤ 20 N·m','平均力矩 ≤ 20 N·m'),fmt(m.Torque_Nm)+' N·m',m.Torque_Nm<=20);
        tag(box,'h4','',t('Return to a serve','回看发球'));
        const shots=tag(box,'div','gt-shots');
        balls.forEach((b,i)=>{
          const btn=tag(shots,'button','',String(i+1)+'  '+(b.stroke==='forehand'?t('Forehand','正手'):t('Backhand','反手')));
          const result=b.landing_err_m!=null?fmt(b.landing_err_m,3)+' m':
            b.illegal_volley?t('Volley','截击'):!b.hit_racket?t('No hit','未击中'):!b.crossed_net?t('No crossing','未过网'):t('No landing','无落点');
          btn.dataset.hit=b.landed_target_2p5m;
          tag(btn,'output','',(b.landed_target_2p5m?'✓ ':'× ')+result);
          btn.onclick=()=>revisit('serve',i);
        });
      }else{
        label(t('End of rally','结束原因'),value);
        label(t('Valid returns','有效回球'),g.rally_hits);
        label(t('Measured landings','已计落点'),g.n_scored_landings);
        label(t('Mean offset','平均偏差'),g.n_scored_landings?fmt(g.mean_target_err_m,3)+' m':'—');
        label(t('Max offset','最大偏差'),g.n_scored_landings?fmt(g.max_target_err_m,3)+' m':'—');
        for(const i of [1,2])label('P'+i+t(' travel',' 路程'),fmt(g['p'+i+'_path_m'])+' m');
        check(t('Physics','物理检查'),g.physics_ok?yes:no,g.physics_ok);
        if(g.rally_hits>0){
          tag(box,'h4','',t('Return to a point','回看有效落点'));
          const points=tag(box,'div','gt-points');
          for(let i=0;i<g.rally_hits;i++)tag(points,'button','',String(i+1)).onclick=()=>revisit('credit',i);
        }
      }
    }else if(kind==='physics'){
      label(t('Substeps','物理步'),v[0]+' – '+v[1]+'   ·   '+value);
    }else label(item.row[4],value);
    const jump=tag(box,'button','gt-read',file+'  L'+n+' ↗');
    jump.onclick=()=>choose('raw');
    const intro=tag(guide,'section');
    tag(intro,'h4','',t('What does the robot know?','机器人能看到什么？'));
    tag(intro,'p','',t(
      'A controller gets twelve fields every 20 ms. The ball and root motion come from noisy, delayed motion capture. It also reads joint state, gravity, angular velocity, its last action, time and a requested target. It cannot see the other player’s future swing.',
      '每 20 毫秒输入十二个字段。球和机身位置来自带噪声和延迟的动作捕捉。策略还读取关节状态、重力、角速度、上次动作、时间和目标，无法预知对方的挥拍。'));
    tag(intro,'p','',t('Select Policy.act to inspect the full input. The np.clip calls show 29 joint targets in radians and the bounded motor torques in N·m.',
      '选 Policy.act 查看完整输入。np.clip 各行可展开 29 个关节的目标角（弧度）和限幅后的力矩（N·m）。'));
  }
  function create(i){
    const el=tag(list,'div','rv-row'),btn=tag(el,'button','statement'),num=tag(btn,'b');
    const content=tag(btn,'span','rv-statement'),summary=tag(content,'small');
    const fn=tag(summary,'span'),out=tag(summary,'output'),code=tag(content,'code');
    btn.onclick=()=>select(i);
    return {el,num,fn,out,code};
  }
  function draw(frame,selected=-1,force=false){
    last=[frame,selected];
    const seq=frame.st;
    items=frame.rows.map((row,i)=>{
      const [kind,p,depth,n,,,sub,recorded]=row;
      const file=depth?policy:judge;
      const path=p?player(p)+' · '+recorded:recorded;
      const v=row[5];
      const value=readout(row,t);
      return {line:i,sourceLine:n,owner:path,value,row,file,calls:kind==='physics'?[{path,n:v[1]-v[0]+1}]:null};
    });
    active=selected>=0?selected:items.findLastIndex(i=>['done','grade','fault','land','strike','credit','project','bounce','serve'].includes(i.row[0]));
    if(active<0)active=items.findIndex(i=>i.row[0]==='aim');
    if(active<0)active=items.findIndex(i=>i.row[0]==='arm');
    if(active<0)active=items.findIndex(i=>i.row[0]==='clip');
    if(mode==='trace'){
      items.forEach(({row,owner,sourceLine:n,file,value},i)=>{
        const o=pool[i]??(pool[i]=create(i));
        const [kind,p,depth,,name]=row;
        o.el.hidden=false;o.el.classList.toggle('on',i===active);
        o.el.dataset.actor=p;o.el.dataset.kind=kind;o.el.dataset.line=n;
        if(o.el.dataset.source!==file+n+p){
          o.el.dataset.source=file+n+p;
          const text=cache[file][n-1].trim();
          o.num.textContent=n;o.code.replaceChildren(pretty(text));o.code.title=text;
          o.fn.textContent=(p?player(p)+'   ':'')+name;
        }
        o.fn.title=owner;
        o.out.textContent=value;
      });
      for(let i=items.length;i<pool.length;i++)pool[i].el.hidden=true;
    }
    const state={line:active,values:items.map(x=>x.value),trace:{seq,ops:items,visited:items.map(()=>seq),complete:true,label:'#'+seq}};
    trace.paint(state,mode==='trace',pool.slice(0,items.length).map(x=>x.el),active);
    const item=items[active];
    locationButton.disabled=!item;
    locationButton.textContent=item?'L'+item.sourceLine:'—';
    $('.watch span').textContent=item?(player(item.row[1])+' '+item.row[4]).trim():t('Ready','就绪');
    $('.watch output').textContent=item?.value||'—';
    if(mode==='guide'&&(force||active!==prev||lastNo!==seq)){
      details(item);scroll.scrollTop=0;
    }
    if(mode==='raw'&&(force||active!==prev||lastNo!==seq))showFile(item?.file||policy,item?.sourceLine||0);
    if(mode==='trace'&&(force||selected>=0||Math.abs(active-prev)>3||prev<0))center(pool[active]?.el);
    lastNo=seq;prev=active;
  }
  let lastNo=-1;
  return {
    async set(config,info){
      const f=pins.policies[config.variant],j=config.mode==='dual'?'selfplay_arena.py':'tennis_env.py';
      const keys=[f,j,...(j==='tennis_env.py'?[]:['tennis_env.py'])];
      await Promise.all(keys.map(async k=>{if(!cache[k])cache[k]=(await read('source/'+k+'.txt',signal)).split('\n')}));
      return ()=>{
        clear();last=null;policy=f;judge=j;lastNo=-1;
        joints=info.name.actuator.slice(0,29).map(v=>v.replace(/^p1_/,'').replace(/_joint$/,''));
        files.replaceChildren(...keys.map(k=>new Option(k,k)));
        $('.program-size').textContent=pins.files['source/'+policy+'.txt'][1].toLocaleString('en-US')+' B';
        choose('trace');
      };
    },draw,
    trace(){if(mode!=='trace')choose('trace')},
    get mode(){return mode}
  };
}
