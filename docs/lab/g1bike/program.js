import {tag} from '../program-view/view.js';
export const ref='https://github.com/By-Crux/thinking-faster';
export const pin='3bc51c4efff2cfc3bd25a9d521d69f2e19c63fdc';
export const release=ref+'/tree/'+pin;
const codeLink=ref+'/blob/'+pin+'/';
const local='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/g1bike/';
export const number=(value,d=2)=>Number.isFinite(value)?value.toFixed(d):'—';
export const deg=a=>number(a*180/Math.PI,1)+'°';
export const sec=a=>number(a,2)+' s';
const host=new Set(['bridge.py','world.js','trace.py']);
const original=new Set(['env.py','rider.py','bike.py','whipple.py']);
function href(id,file){
  if(host.has(file))return local+file;
  return codeLink+(original.has(file)?'code/src/thinking_faster/':'controllers/'+id+'/code/')+file;
}
function flatten(r,worldLine){
  const src=r.trace.lines;
  const site=(stage,fn)=>r.trace.calls.find(c=>c[0]===stage&&c[4]==='env.py'&&c[5]===fn)[6];
  return [
    ['observe','env.py',site('observe','observe'),number(r.before.speed)+' m/s  ·  '+deg(r.before.lean)],
    ...src.map(([n,v,fn],i)=>['control','controller.py',n,v||((i===src.length-1)?Object.keys(r.cmd.targets).length+' → '+r.targets.length:'')]),
    ['command','env.py',site('command','command'),Object.keys(r.cmd.targets).length+' → '+r.targets.length+' · '+number(r.throttle)+' m/s'],
    ['physics','world.js',worldLine,r.physics.steps+' × '+r.physics.ms+' ms  →  '+sec(r.time)],
    ['verdict','env.py',site('verdict','_check_outcome'),r.gates+'/3 · '+number(r.distance)+' m']
  ];
}
function explain(t,pedal,free){
  return [
    [t('What does the rider know?','骑手能看到什么？'),t(
      'The G1 starts at 3 m/s. Every 50 ms it reads the direction and range to the next gate, speed, tilt, steering, torso motion, joint angles and rates. The program knows the course. It has no image, global position, friction setting, payload or advance warning of a push.',
      'G1 以 3 m/s 起步，每 50 毫秒读取下一道门的方位和距离、车速、倾角、转向、躯干运动、关节角和角速度。代码知道赛道布局，读不到图像、世界坐标、摩擦设置、负重，也不会收到侧推预告。')],
    [t('What moves the bike?','自行车靠什么驱动？'),pedal?t(
      'This bicycle has zero motor torque. The controller also reads hand contact, seat proximity, foot clips, crank angle and cadence. Once the crank overtakes the rear wheel through a 2 to 1 gear, the chain applies torque. The freewheel lets the bike coast.',
      '脚踏车电机力矩为零。控制器还读取握把、在座状态、锁踏、曲柄角与角速度。曲柄转速经 2 倍传动后超过后轮转速，链条才传递力矩。后轮可以滑行。'):free?t(
      'The motor tracks a speed command while the right hand holds the grip. Releasing it disables drive and braking. Seat proximity, pedal and hand contact are observable. The rider can slide or come off.',
      '右手握住车把时电机跟踪车速指令，右手脱把后不驱动也不制动。程序能读到身体是否靠近车座、脚踏和握把的接触状态。骑手可能滑出车座。'):t(
      'The pelvis is attached to the frame. A rear motor drives the bike. Steering still depends on the robot’s arms. The bolted setup omits the free rider’s touch sensors.',
      '骨盆与车架固定，后轮由电机驱动。机器人仍需用手臂转向。固定骑姿没有自由骑姿的接触传感输入。')],
    [t('How do I follow one decision?','怎样读一拍控制？'),t(
      'Pause and choose a highlighted source line to see the input pose and its value. The actuator target vector is clipped to 29 joint limits. Each physics call advances 1 ms. The ride view shows the output pose at the end of each cycle. Step through the control function to see the intermediate assignments.',
      '暂停后点亮起的源码行，可检查作决定时的姿态和变量。29 个关节目标按关节限位裁剪。物理引擎每次前进 1 毫秒。播放时画面显示每拍结束的姿态，单步可看控制函数里的中间赋值。')],
    [t('What earns a finish?','怎样才算完赛？'),t(
      'Cross each of three gates in order, then pass between the finish posts before the 40 s limit. A post strike counts separately. A fall, a detached rider or a timeout ends the trial. Chrome runs the original Python in simulation time with 50 MuJoCo steps per command. Wall-clock compute deadlines are off.',
      '按顺序通过三道门，在 40 秒时限内穿过终点门柱之间的线。碰杆另记。摔倒、离车或超时都会结束。Chrome 按仿真时间运行原始 Python，每条指令对应 50 次 MuJoCo 步进，不考核现实时间中的计算延迟。')]
  ];
}

export function program({panel,pretty,tr:t},callbacks){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw');
  const rawChoice=$('.rv-raw select'),pre=$('.rv-raw pre'),link=$('.rv-raw a');
  const bar=tag($('.editor'),'div','gb-codebar');
  scroll.before(bar);
  const info=tag(bar,'div','gb-brief');
  const cycle=tag(info,'b'),track=tag(info,'span'),joints=tag(info,'button','gb-inspect'),button=tag(info,'button');
  const table=tag(scroll,'div','gb-joints');
  table.hidden=true;
  let jointNames=[],inspecting=false;
  joints.title=t('Sensor values, target angles and actuator limits','传感器读数、目标角和限位');
  joints.ariaLabel=joints.title;
  const nav=tag(bar,'div','gb-steps');
  const picker=tag(nav,'select');picker.ariaLabel=t('Pipeline stage','执行阶段');
  const file=tag(nav,'button','gb-src');
  const back=tag(nav,'button','gb-one','‹'),next=tag(nav,'button','gb-one','›');
  back.ariaLabel=t('Previous execution line','上一执行行');
  next.ariaLabel=t('Next execution line','下一执行行');
  const names={
    observe:t('Observe','读传感器'),control:t('Control','骑行策略'),command:t('Apply','下发指令'),
    physics:t('Physics','物理仿真'),verdict:t('Check','判定')
  };
  for(const [k,v] of Object.entries(names))picker.add(new Option(v,k));
  const calls=tag(scroll,'div','gb-calls');calls.hidden=true;
  let source={},id='',mode='trace',rows=[],focus=-1,current='',visible=[],worldLine=0,cache=null,callOpen=false,latest=null;
  const clip=(n,max)=>Math.min(max,Math.max(0,n));
  function showRaw(name,n){
    if(!source[name])return;
    rawChoice.value=name;
    link.href=href(id,name)+(n?'#L'+n:'');
    pre.replaceChildren();
    const code=source[name].split('\n');
    code.forEach((value,i)=>{
      const line=tag(pre,'span',n===i+1?'gb-current':'',value+'\n');
      line.dataset.line=i+1;
    });
    const active=pre.querySelector('.gb-current');
    scroll.scrollTop=active?Math.max(0,active.offsetTop-scroll.clientHeight*.42):0;
    pre.scrollTop=active?Math.max(0,active.offsetTop-pre.offsetTop-pre.clientHeight*.42):0;
  }
  function rawAt(name,n){
    callbacks.pause();
    switchMode('raw');showRaw(name,n);
  }
  function switchMode(m){
    mode=m;callOpen=false;inspecting=false;table.hidden=true;
    listing.hidden=m!=='trace';nav.hidden=m!=='trace';calls.hidden=true;
    raw.hidden=m!=='raw';guide.hidden=m!=='guide';
    for(const item of all('[data-version]')){
      item.classList.toggle('on',item.dataset.version===m);
      item.setAttribute('aria-pressed',String(item.dataset.version===m));
    }
    $('.bench').dataset.mode=m;
    scroll.scrollTop=0;
    if(m==='raw')showRaw(rawChoice.value||'controller.py');
    draw(latest,focus,true);
  }
  for(const b of all('[data-version]'))b.onclick=()=>switchMode(b.dataset.version);
  rawChoice.onchange=()=>showRaw(rawChoice.value);
  function init(msg,program){
    jointNames=msg.names;
    source=msg.code;id=program;current='';visible=[];latest=null;focus=-1;cache=null;rows=[];
    listing.replaceChildren();guide.replaceChildren();rawChoice.replaceChildren();
    worldLine=source['world.js'].split('\n').findIndex(l=>l.includes('mj.mj_step(m,d)'))+1;
    for(const k of ['controller.py',...Object.keys(source).filter(k=>k!=='controller.py')]){
      rawChoice.add(new Option(k,k));
    }
    for(const [head,body] of explain(t,msg.meta.mount==='free-pedal',msg.meta.mount!=='bolted')){
      tag(guide,'h4','',head);tag(guide,'p','',body);
    }
    const extra=msg.meta.files.filter(k=>!k.endsWith('.py.txt')&&!k.endsWith('state_example.json.txt'));
    if(extra.length){
      const links=tag(guide,'div','gb-files');
      tag(links,'h4','',t('Tables used by this program','程序读取的数据表'));
      for(const f of extra){
        const name=f.split('/')[1].replace(/\.(txt|bin)$/,'');
        const a=tag(links,'a','',name+' ↗');a.href=href(id,name);a.target='_blank';a.rel='noopener noreferrer';
      }
    }
    $('.program-size').textContent='20 Hz';
    switchMode('trace');
  }
  function makeRows(name){
    current=name;listing.replaceChildren();
    visible=source[name].split('\n').map((val,i)=>{
      const row=tag(listing,'button','gb-line');
      tag(row,'span','gb-num',String(i+1));
      const code=tag(row,'code');code.append(pretty(val));
      const out=tag(row,'output');
      row.onclick=()=>{
        const indices=rows.flatMap((r,j)=>r[1]===name&&r[2]===i+1?[j]:[]);
        if(!indices.length){rawAt(name,i+1);return}
        callbacks.select(indices.find(j=>j>focus)??indices[0]);
      };
      return {row,out};
    });
  }
  function reveal(n){
    const el=visible[n-1]?.row;
    if(!el)return;
    const pos=el.getBoundingClientRect(),frame=scroll.getBoundingClientRect();
    if(pos.bottom>frame.bottom-18||pos.top<frame.top+14)scroll.scrollTop+=pos.top-frame.top-.45*frame.height;
  }
  function showJoints(r){
    table.replaceChildren();
    const before=r.before,cmd=r.cmd.targets;
    const ordered=jointNames.map((name,i)=>{
      const [angle,rate]=before.joints[name],sent=Object.hasOwn(cmd,name);
      const requested=sent?cmd[name]:before.targets[name];
      const target=r.targets[i],limited=target!==requested;
      return {name,angle,rate,sent,requested,target,limited};
    });
    const clipped=ordered.filter(x=>x.limited).length,held=ordered.filter(x=>!x.sent).length;
    tag(table,'h4','',t('Joint commands','关节指令')+' · '+sec(before.time));
    tag(table,'p','',t('Angles in radians. The measured pose enters control(). A dash keeps the last target. Orange marks a limit applied by command().',
      '角度单位为弧度。实测角送入 control()。横线表示沿用上一目标，橙色表示 command() 做了限位。'));
    tag(table,'p','',t('Updated ','更新 ')+(ordered.length-held)+' · '+t('Held ','沿用 ')+held+' · '+t('Clipped ','限位 ')+clipped);
    const grid=tag(table,'table');
    const tr=tag(tag(grid,'thead'),'tr');
    for(const s of [t('Joint','关节'),t('Read','实测'),t('Sent','指定'),t('Applied','下发')])tag(tr,'th','',s);
    const tbody=tag(grid,'tbody');
    for(const {name,angle,rate,sent,requested,target,limited} of ordered){
      const row=tag(tbody,'tr',limited?'gb-limited':'');
      const header=tag(row,'th','',name.replace(/_joint$/,'').replaceAll('_',' '));
      header.scope='row';header.title=name;
      tag(row,'td','',number(angle,4)).title=String(angle)+' rad · '+rate+' rad/s';
      tag(row,'td','',sent?number(requested,4):'—').title=String(requested);
      tag(row,'td','',number(target,4)).title=String(target);
    }
  }
  function showCalls(data,steps){
    calls.replaceChildren();
    tag(calls,'p','',t('Calls observed in this cycle, grouped by call site. Choose a row to inspect its source.',
      '本拍实际调用，按调用位置合并。点击可查看源文件。'));
    let phase='';
    for(const [section,fileName,parent,site,child,fn,line,n] of data){
      if(phase!==section){
        if(section==='verdict')addPhysics();
        tag(calls,'h4','',names[section]);phase=section;
      }
      const item=tag(calls,'button');
      tag(item,'code','',parent+' · '+site+' → '+fn);
      tag(item,'b','',child+' · '+line+(n>1?' ×'+n:''));
      item.title=fileName+'#L'+site+' → '+child+'#L'+line;
      item.onclick=()=>rawAt(child,line);
    }
    function addPhysics(){
      tag(calls,'h4','',names.physics);
      const line=tag(calls,'button');
      tag(line,'code','','advance → mj_step');
      tag(line,'b','','world.js · '+worldLine+' ×'+steps);
      line.onclick=()=>rawAt('world.js',worldLine);
    }
  }
  function draw(r,n=-1,force=false){
    latest=r;
    if(!r?.trace){
      for(const key of ['operation','cycle','pc','steps','file','line'])delete $('.bench').dataset[key];
      cycle.textContent=t('Ready','就绪');track.textContent=t('Waiting for the first observation','等待第一次观测');
      joints.textContent=t('Joints','关节');joints.disabled=true;
      button.textContent=t('Calls','调用');button.disabled=true;picker.disabled=back.disabled=next.disabled=true;
      $('.watch output').textContent='';$('.watch span').textContent='';
      if(source['controller.py']&&mode==='trace'&&current!=='controller.py'){
        makeRows('controller.py');
        reveal(source['controller.py'].split('\n').findIndex(x=>x.startsWith('def control('))+1);
      }
      return;
    }
    if(cache!==r){rows=flatten(r,worldLine);cache=r}
    focus=n;
    const index=n<0?rows.length-4:clip(n,rows.length-1);
    const [k,name,no,value]=rows[index];
    cycle.textContent=t('Cycle ','第 ')+r.cycle+(t('',' 拍'));
    track.textContent=sec(r.before.time)+' → '+sec(r.time)+' · '+r.trace.lines.length+t(' lines',' 行');
    joints.disabled=false;
    joints.textContent=inspecting?t('Code','代码'):t('Joints','关节')+' · '+jointNames.length;
    joints.setAttribute('aria-pressed',String(inspecting));
    button.setAttribute('aria-pressed',String(callOpen));
    button.textContent=(callOpen?t('Code','代码'):t('Calls','调用'))+' · '+r.trace.calls.reduce((s,x)=>s+x[7],r.physics.steps);
    picker.disabled=button.disabled=false;
    picker.value=k;file.textContent=name+' · '+no;
    back.disabled=index<=0;next.disabled=index>=rows.length-1&&r.outcome.done;
    $('.watch span').textContent=t('Line ','第 ')+no+t('',' 行');
    $('.watch output').textContent=n<0?Object.keys(r.cmd.targets).length+t(' targets',' 个目标')+' · '+deg(r.lean)+' · '+number(r.speed)+' m/s':value||r.trace.lines[index-1]?.[2]||name;
    $('.rv-location').textContent=t('Source ↗','源码 ↗');
    const bench=$('.bench');
    Object.assign(bench.dataset,{file:name,line:no,operation:k,pc:n,steps:rows.length,cycle:r.cycle});
    if(inspecting){showJoints(r);return}
    if(callOpen){showCalls(r.trace.calls,r.physics.steps);return}
    if(mode!=='trace')return;
    const changed=current!==name;
    if(changed)makeRows(name);
    const executed=new Map();
    rows.forEach((line,j)=>{
      if(line[1]===name&&(n<0||j<=index))executed.set(line[2],line[3]);
    });
    for(let i=0;i<visible.length;i++){
      const {row,out}=visible[i],on=i+1===no,did=executed.has(i+1);
      row.classList.toggle('active',on);row.classList.toggle('ran',did);
      const text=did?executed.get(i+1):'';
      if(out.textContent!==text)out.textContent=text;
    }
    if(force||changed||n>=0||r.cycle===1)reveal(no);
  }
  function go(n){
    if(!latest?.trace)return;
    if(mode!=='trace'||callOpen||inspecting)switchMode('trace');
    callbacks.select(n);
  }
  joints.onclick=()=>{
    callbacks.pause();
    const show=!inspecting;
    switchMode('trace');inspecting=show;table.hidden=!show;listing.hidden=show;nav.hidden=show;draw(latest,focus,true);
    if(show)scroll.scrollTop=0;
  };
  button.onclick=()=>{
    callbacks.pause();
    const show=!callOpen;
    switchMode('trace');callOpen=show;calls.hidden=!show;listing.hidden=show;nav.hidden=show;draw(latest,focus,true);
    if(show)scroll.scrollTop=0;
  };
  picker.onchange=()=>go(rows.findIndex(r=>r[0]===picker.value));
  back.onclick=()=>go(Math.max(0,(focus<0?rows.length-4:focus)-1));
  next.onclick=()=>go((focus<0?rows.length-4:focus)+1);
  $('.rv-location').onclick=file.onclick=()=>{
    if(latest?.trace){const a=rows[focus<0?rows.length-4:focus];rawAt(a[1],a[2])}
  };
  const resize=new ResizeObserver(()=>{if(mode==='trace'&&!callOpen&&!inspecting&&rows.length)reveal(rows[focus<0?rows.length-4:focus][2])});
  resize.observe(scroll);
  return {init,draw,trace(){if(mode!=='trace'||callOpen||inspecting)switchMode('trace')},len:()=>rows.length,dispose(){resize.disconnect()}};
}