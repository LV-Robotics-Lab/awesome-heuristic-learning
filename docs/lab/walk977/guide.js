import {tracePanel} from '../trace-panel.js?v=survey4';
import {pinned} from './pin.js';

export const source='https://github.com/'+pinned.repo+'/tree/'+pinned.sha;
const link=path=>'https://github.com/'+pinned.repo+'/blob/'+pinned.sha+'/'+path;
export const n=(x,d=3)=>x==null?'—':Number(x).toFixed(d);
const vector=a=>a.map(x=>n(x,2)).join(' ');
const text=(node,x)=>{if(node.textContent!==x)node.textContent=x};

export function labels(t){
  const walk='walk.py',run='run.py';
  return {
    params:[walk,3,t('Decode nine gains','解出九个参数'),t(
      'The same nine bytes supply all seven bodies. The exponential converts each byte to a positive weight. Open 9 gains to see the input and output of every conversion.',
      '七种机型共用这九个字节。程序以指数函数将各字节转成正数。点下方「九个参数」查看逐项换算。')],
    load:[run,35,t('Load and lower the body','加载机体并下降'),t(
      'The loader on lines 17–31 converts the actuators to torque sources, sets the starting pose and lowers the model in half-millimetre increments. It records the reference height after contact.',
      '第 17 至 31 行把执行器改为直接输出力矩，设定初始姿态，并以 0.5 毫米步长下降。接触地面后记录质心参考高度。')],
    sample:[run,39,t('Read contacts','采样接触'),t(
      'MuJoCo updates contacts and dynamics before control. Green rings mark these contact positions. The blue path traces the ground projection of the sampled centre of mass.',
      '控制前，MuJoCo 更新接触与动力学。绿圈标出接触位置，蓝线表示每次采样的质心在地面的投影。')],
    state:[walk,5,t('Read speed and inertia','读取速度和惯量'),t(
      'The policy reads the model and simulator state directly. It divides the inertia matrix by mass and uses its first three rows to estimate velocity. Target speed rises smoothly with time.',
      '策略直接读取模型和仿真状态。它将惯性矩阵除以质量，用前三行估算速度。指令速度随时间平滑上升。')],
    anchor:[walk,6,t('Store initial supports','记下初始支点'),t(
      'Only at time zero, store the original joint pose, centre of mass and local coordinates of each contact. Multiple points can belong to one foot. The controller keeps that point list even in flight.',
      '只在零时刻保存关节姿态、质心和每个接触点的局部坐标。同一只脚可能有多个点，离地后程序仍追踪这些点。')],
    pose:[walk,7,t('Compare poses','计算姿态差'),t(
      'MuJoCo measures a displacement toward the initial pose. Initial centre-of-mass height sets the time scale w of a half-cycle.',
      'MuJoCo 计算回到初始姿态所需的位移。初始质心高度决定半个步态周期的时间尺度 w。')],
    point:[walk,8,t('Update one support','更新一个支点'),t(
      'One visit per stored contact. The point Jacobian relates joint motion to point velocity. Time and body geometry decide swing or stance. During swing the orange segment points to the target. In stance nearby contacts change the weight.',
      '每个初始接触点执行一次。雅可比矩阵把关节运动映射到支点速度。时间和几何位置决定摆动或支撑。摆动时橙色线段指向目标，支撑时附近的接触会改变权重。')],
    weights:[walk,9,t('Build the weighted system','构建加权方程组'),t(
      'Combine the velocity, posture and point constraints. Columns that do not move any support point receive stronger posture weights.',
      '合并速度、姿态与支点约束。对所有支点都没有影响的列分到更大的姿态权重。')],
    solve:[walk,10,t('Solve three times','求解三轮最小二乘'),t(
      'Each solve estimates accelerations and scaled contact variables. A negative vertical component raises the penalty for that point to 99 on the next pass. The three residual norms use different weights and need not decrease. These variables are not force-sensor readings.',
      '每轮同时估计加速度和缩放后的接触变量。若竖直分量为负，下一轮将该点的惩罚系数设为 99。三轮残差因权重变化未必递减。接触变量不等同于力传感器读数。')],
    torque:[walk,11,t('Compute generalized forces','计算广义力'),t(
      'The last solution, mass-normalized dynamics and weighted point Jacobians determine the generalized force vector. The runner takes only actuated coordinates.',
      '利用最后一轮解、按质量归一化的动力学和加权支点雅可比矩阵算出广义力。运行程序只取有电机的分量。')],
    clip:[run,39,t('Limit motor torques','限制电机力矩'),t(
      'The runner selects one value per actuator, then clips each to the limits computed in load. Open Motors to compare requested and applied torques.',
      '程序从广义力中选出各执行器的值，再按加载时取得的上限逐项裁剪。点「电机」可比较原始请求和实际写入值。')],
    force:[run,40,t('Write sideways force','写入横向推力'),t(
      'For a nonzero shove, the runner writes a Y force for about 0.1 s every 3 s, alternating sides. The control command above has already been computed. The new motion can feed back only on the next cycle.',
      '开启横推后，程序每 3 秒沿 Y 轴施力约 0.1 秒，方向交替。当前控制量已算出，推力产生的运动到下一周期才反馈给策略。')],
    advance:[run,40,t('Integrate 2 ms','积分 2 毫秒'),t(
      'This call advances the live MuJoCo system. The mesh then uses the new joint pose. The contact and centre-of-mass readings stay at the sampling time shown until the next control step.',
      '这次调用让 MuJoCo 推进一个物理步。机身使用更新后的姿态，接触和质心沿用标出的采样时刻，直到下一步重新读取。')],
    test:[run,41,t('Check the height','判断是否跌倒'),t(
      'The runner checks the centre-of-mass field left by the integrator. Falling means a height below 60% of the initial value. There is no extra distance threshold.',
      '原程序检查积分后保留的质心数据。高度低于初始值的 60% 即判跌倒，没有额外的距离门槛。')],
    end:[run,43,t('Report position','报告终点位置'),t(
      'After reaching the requested duration without a fall, the runner reports elapsed time and centre-of-mass X. A floating-point time comparison can add one 2 ms tick.',
      '在指定时长内未跌倒则输出经过时间与质心 X。浮点时间比较可能多执行一个 2 毫秒的物理步。')]
  };
}

function describe(op,a,init,t,j){
  switch(op){
    case 'params':return 'G '+n(a[0],2)+' · K '+n(a[1],2)+' · z '+n(a.at(-1),2);
    case 'load':return n(a[0],2)+' kg · '+n(a[1])+' m · mj_forward ×'+a[2];
    case 'sample':return n(a[0])+' s · '+a[1].length+t(' contacts',' 个接触点');
    case 'state':return 'Vₓ '+n(a[3][0])+'   Xₓ '+n(a[4][0])+' m/s';
    case 'anchor':return a[0]+t(' bodies · ',' 个刚体 · ')+a[1].length+t(' points',' 个点');
    case 'pose':return 'w '+n(a[0],4)+' · max |e| '+n(a[1],4);
    case 'point':return '#'+j+' '+(init.bodies[a[0]]||a[0])+' · '+(a[3]?t('swing','摆动'):t('stance','支撑'))+' · u '+n(a[2],2);
    case 'weights':return 'L '+a[2]+'×'+init.nv+' · A '+a[1]+'×'+init.nv;
    case 'solve':return j+'/3 · '+a[0][0]+'×'+a[0][1]+' · '+t('rank ','秩 ')+a[0][2]+' · ‖r‖ '+n(a[0][3]);
    case 'torque':return 'max |τ| '+n(Math.max(...init.motor.map(i=>Math.abs(a[0][i]))),2)+' N·m';
    case 'clip':return n(Math.max(...a[0].map(Math.abs)),2)+' N·m · '+a[0].filter((x,i)=>Math.abs(x)>=init.limit[i]).length+'/'+init.motor.length+t(' at limit',' 达限');
    case 'force':return 'Fᵧ '+n(a[0],2)+' N';
    case 'advance':return n(a[0])+' s · '+t('base ','基座 ')+vector(a[1].slice(0,3))+' m';
    case 'test':return n(a[1][2])+(a[0]?' < ':' ≥ ')+n(init.height*.6)+' m · '+(a[0]?t('fell','跌倒'):t('upright','未倒'));
    case 'end':return n(a[0])+' s · X '+n(a[1][0])+' m';
  }
}

export function guide({$,all,t,signal,pretty,pause,inspect}){
  const specs=labels(t),keys=Object.keys(specs),rows=[],cards=[],values=[];
  const scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw');
  const select=$('.rv-raw select'),pre=$('.rv-raw pre'),where=$('.rv-location'),out=$('.watch output');
  let mode='trace',sources,original,doc=[],s,info;
  const trace=tracePanel(scroll,t,(_line,i)=>inspect(s.first+i),{signal,python:true,activeCall:true,
    note:t('Actual Python visits this control step. Choose any visit, including one of the three least-squares calls, to return to its exact scene. The slider covers every computed step.',
      '这里列出当前控制步中实际执行的 Python 操作。可点选任一访问，包括三次最小二乘调用，回到对应场景。滑块可回看所有已算出的步骤。')});
  function reveal(r,offset=0){
    if(!r||scroll.hidden||trace.expanded)return;
    const a=scroll.getBoundingClientRect(),b=r.getBoundingClientRect();
    if(b.top<a.top+offset||b.bottom>a.bottom-2)scroll.scrollTop+=b.top-a.top-scroll.clientHeight*.34;
  }
  function show(path,pos){
    if(path!==original){
      doc=[];original=path;select.value=path;pre.replaceChildren();
      for(const [i,line] of sources[path].entries()){
        const el=document.createElement('span');el.className='rv-srcrow';
        const count=document.createElement('i');count.textContent=i+1;
        const code=document.createElement('code');code.append(pretty(line||' '));
        el.append(count,code);pre.append(el);doc.push(el);
      }
      scroll.scrollTop=0;
    }
    $('.rv-raw a').href=link(path)+(pos?'#L'+pos:'');
    for(const row of doc)row.classList.toggle('rv-hot',doc[pos-1]===row);
    if(pos)reveal(doc[pos-1],42);
  }
  function generate(src){
    sources=Object.fromEntries(Object.entries(src).map(([k,b])=>[k,b.trimEnd().split('\n')]));
    for(const path of ['walk.py','run.py'])select.add(new Option(path,path));
    for(const key of keys){
      const [path,pos,title,note]=specs[key];
      let statement=sources[path][pos-1].trim();
      // run.py joins separate operations on one line. Highlight the one
      // executed at this stop. The Original tab always shows the entire file.
      if(key==='sample'||key==='clip')statement=statement.split(';')[key==='sample'?1:2].trim();
      if(key==='force'||key==='advance')statement=statement.split(';')[key==='force'?0:1].trim();
      if(key==='load')statement=statement.split(';')[3].trim();
      const r=document.createElement('div');
      r.className='rv-row';r.dataset.source=path;r.dataset.pos=pos;r.dataset.op=key;
      r.innerHTML='<button class="statement"><b>'+pos+'</b><span class="rv-statement"><small>'+title+' <output></output></small><code></code></span></button>';
      const code=r.querySelector('code');code.append(pretty(statement));code.title=statement;
      r.firstChild.onclick=()=>{
        const i=s?.rows.findLastIndex(e=>e[0]===key)??-1;
        if(i>=0)return inspect(s.first+i);
        if(key==='params'||key==='load')return inspect(key==='params'?0:1);
        if(key==='anchor'&&s?.cycle>1)return inspect(4);
        pause();choose('raw');show(path,pos);
      };
      listing.append(r);rows.push(r);values.push(r.querySelector('output'));
      const section=document.createElement('section');
      section.innerHTML='<h4>'+path+' · L'+pos+' · '+title+'</h4><p>'+note+'</p>'+
        '<a target="_blank" rel="noopener noreferrer" href="'+link(path)+'#L'+pos+'">↗ '+path+' · L'+pos+'</a>';
      guide.append(section);cards.push(section);
    }
    const url=new URL(location.href);
    choose(['raw','guide'].includes(url.searchParams.get('view'))?url.searchParams.get('view'):'trace');
  }
  function paint(next,init){
    if(!next||!init)return;
    s=next;info=init;
    const visited=[],readings=[],ops=[],seen={};
    const seq=s.cycle+1,active=keys.indexOf(s.op);
    for(const [key,a,record,owner] of s.rows){
      const line=keys.indexOf(key);
      const j=seen[key]=(seen[key]||0)+1;
      const value=describe(key,a,init,t,j);
      readings[line]=value;visited[line]=seq;
      ops.push({line,sourceLine:specs[key][1],value,owner,calls:record.map(([path,n])=>({path,n}))});
    }
    const label=s.cycle?'#'+s.cycle+' · '+ops.length:t('Setup','初始化');
    rows.forEach((r,i)=>{
      r.classList.toggle('on',i===active);cards[i].classList.toggle('rv-hot',i===active);
      text(values[i],readings[i]||'');
      r.firstChild.title=readings[i]||t('Inspect the source line','查看原始代码行');
    });
    trace.paint({trace:{seq,label,visited,ops,complete:s.done||s.op==='test'||s.op==='load'},line:active,values:readings},mode==='trace',rows,-1);
    const [file,pos,title]=specs[s.op];
    text($('.watch span'),title);
    text(out,readings[active]);out.title=readings[active];
    text(where,mode==='raw'?t('Trace','执行'):file+' L'+pos);
    if(mode==='trace')reveal(rows[active]);
    else if(mode==='guide')reveal(cards[active]);
    else show(file,pos);
  }
  function choose(name){
    mode=name;
    $('.bench').dataset.mode=name;
    for(const b of all('[data-version]'))b.setAttribute('aria-pressed',String(b.dataset.version===mode));
    listing.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    trace.close();scroll.scrollTop=0;paint(s,info);
  }
  select.onchange=()=>{pause();show(select.value,0)};
  where.onclick=()=>{pause();choose(mode==='raw'?'trace':'raw')};
  for(const b of all('[data-version]'))b.onclick=()=>choose(b.dataset.version);
  return {generate,paint};
}
