import {tracePanel} from '../trace-panel.js';
import {tag} from '../program-view/view.js';
import {library,osc} from './load.js';

const fmt=(n,d=2)=>n.toFixed(d);
const vector=(a,n=2)=>Array.from(a,v=>fmt(v,n)).join(', ');
export function outcome(t,reason) {
  return {
    'crossed line':t('Crossed line','越过终点'),
    fell:t('Fell','摔倒'),
    'left lane':t('Left lane','离开赛道'),
    timeout:t('Time limit','超时')
  }[reason]||'';
}
function descriptions(t,v){
  const k=v==='pace24';
  return [
    [128,'request',t('Request walking speed','请求行走速度'),
      t('The lane follower ramps up to 1 m/s, correcting the heading from the simulated torso. It sends a forward, lateral and yaw command. The first cycle starts at zero.',
        '赛道程序根据仿真躯干朝向修正航向，逐渐把速度提到 1 米每秒。输出前进速度、横向速度和转向角速度。第 0 拍从静止指令起步。'),'demo.py',43],
    [129,'sensors',t('Read the robot','读取传感器'),
      t('The 70 values are torso velocity, pelvis gyro and gravity direction, the three commands, then 29 joint angles and 29 speeds. The noise setting affects the sensors. The controller gets no camera image, global position or foot-force reading.',
        '共 70 个数，依次为躯干速度、骨盆角速度和重力方向、三维指令、29 个关节角及 29 个角速度。噪声会影响传感器。控制器没有相机图像、世界坐标或脚底测力读数。'),v+'/state.h',5],
    [130,'look',t('Pick two patches','选两处地面'),
      t('The orange patch checks the intended landing. While standing, it checks the ground at the feet. The teal patch sweeps ahead at 4, 37 and 63 cm, alternating sides. Both centres use torso coordinates.',
        '橙色块检查计划落脚点，站立时检查脚下。青色块在前方 4、37、63 厘米处左右交替扫描。两个中心都是相对躯干的坐标。'),v+'/walk.h',33],
    [67,'cells',t('Round to a grid','落在网格上'),
      t('Each centre expands to a 7 × 7 patch at 5 cm spacing. The simulator rounds to its 33 × 21 grid, clips at the edges and shares overlapping readings.',
        '每个中心展开为 7 × 7 的采样块，间隔 5 厘米。仿真器取最近的 33 × 21 网格点，越界时截到边界。两块重叠处共享读数。'),'demo.py',60],
    [81,'mj_ray',t('Measure the ground','测量地面'),
      t('One vertical ray per distinct cell hits the course geometry. The dots mark the actual sample locations. Position drift moves the probes. Measurement noise changes their reported heights. Click a dot to compare the sampled world height z with the policy reading h.',
        '每个不同的格点只向下发一条射线。画面上的点标记真实取样位置。位置偏差会移动探针，测量噪声会改变回传高度。点击采样点，对照实际采样高度 z 与控制器收到的 h。'),'demo.py',81],
    [131,'patches',t('Read both patches','读取两块数据'),
      t('h is torso height minus 0.5 m minus ground height, with any measurement error, clipped to ±1 m. A smaller h usually means a higher surface. The robot gets 98 triples of local x, y and h.',
        'h 等于躯干高度减去 0.5 米，再减地面高度，叠加误差后限制在 ±1 米。h 越小通常表示地面越高。两块地面共返回 98 组局部 x、y 和 h。'),'demo.py',84],
    [132,'act',t('Plan the next step','规划下一步'),
      t('Pace updates a local map, checks the support underfoot and plans when and where the other foot should land. The values in the left and right bars are requested vertical forces. Actual contacts can differ.',
        'Pace 更新局部地图，判断支撑情况，选择另一只脚落地的时间和位置。左右条显示计算所需的竖直支撑力。实际接触力可能不同。'),v+'/walk.h',k?207:190],
    [133,'order',t('Set 29 motor targets','设定 29 个关节'),
      t('q is the target angle, kp and kd are position and damping gains, and ff is the feedforward torque. Inspect any of the 29 joints in Motors. numbers.h contains the controller’s fixed settings.',
        'q 是目标角，kp 和 kd 是位置和阻尼增益，ff 是前馈力矩。可打开“电机”查看任一关节。控制器的固定参数写在 numbers.h 中。'),v+'/drive.h',k?365:314],
    [140,'push',t('Change base velocity','改变基座速度'),
      t('At four-second intervals, a push adds a six-component velocity change to the base after the first physics tick. The policy gets no advance warning. The arrow shows the direction of the linear increment.',
        '有扰动时每隔 4 秒，在一拍的第一个物理步后给基座叠加六维速度变化。控制器收不到预警。箭头表示线速度增量的方向。'),'example/tape.py',39],
    [141,'motor',t('Command motor torque','计算电机力矩'),
      t('Every 2 ms the servo multiplies angle error by kp, subtracts kd times measured speed and adds ff. The readout shows the selected motor’s command before actuator limits, in N·m.',
        '每隔 2 毫秒，把角度误差乘 kp，减去 kd 乘实测角速度，再加 ff。读数显示所选电机的指令力矩，单位为牛米，尚未经过执行器限幅。'),'demo.py',141],
    [142,'mj_step',t('Advance the simulation','推进仿真'),
      t('One call integrates contacts and motion for 2 ms. The first command runs for nine ticks and later commands run for ten. Use Step to see each tick. The display takes its pose from that tick’s joint state.',
        '每次调用推进 2 毫秒的运动与接触。首条指令执行 9 步，其余执行 10 步。点“单步”可以逐次查看，机器人姿态来自该步的关节状态。'),'demo.py',142],
    [0,'score',t('Check the lane','判断本局结果'),
      t('The first applicable condition ends the trial. The robot can fall, pass outside the lane after entry, cross the line or run out of time. A crossing says nothing about its balance afterward.',
        '按顺序检查是否摔倒、入场后是否越界、是否过线和是否超时，满足任一条即停止。过线后能否保持平衡没有继续评测。'),'demo.py',116]
  ];
}

function display(f,line,tick,joint,t,selected) {
  const {obs,centres,order,motor,log,ticks}=f;
  const time=fmt(f.clock+.002*(tick+1),3)+' s';
  const left=log[35]*log[41];
  switch(line){
    case 128:return fmt(obs[9])+' m/s · '+fmt(obs[11])+' rad/s';
    case 129:return 'v = ['+vector(obs.slice(0,3))+'] m/s';
    case 130:return '('+vector(centres.slice(0,2))+')  ('+vector(centres.slice(2))+') m';
    case 67:return '2 × 7 × 7 · 5 cm';
    case 81:return f.count+t(' rays',' 条射线');
    case 131:
      if(selected>=0){
        const i=selected%49,s=selected<49?0:1;
        return 'h['+s+', '+Math.floor(i/7)+', '+(i%7)+'] = '+fmt(f.packed[s*147+i+98],4)+' m';
      }
      return 'h ∈ ['+fmt(f.lo,3)+', '+fmt(f.hi,3)+'] m';
    case 132:return t('L ','左 ')+fmt(left,1)+t(' N · R ',' N · 右 ')+fmt(log[41]-left,1)+' N';
    case 133:return 'q['+joint+'] = '+fmt(order[joint],4)+' rad';
    case 140:return 'Δv = ['+vector(f.push.slice(0,3))+'] m/s';
    case 141:return 'τ['+joint+'] = '+fmt(motor[87*tick+58+joint],3)+' N·m';
    case 142:return (tick+1)+'/'+ticks+' · '+time;
    default:return outcome(t,f.after.reason)+' · '+fmt(f.end,3)+' s';
  }
}
function callInfo(f,line){
  const path='run › ';
  if(line===130||line===132){
    const look=line===130,calls=look?f.look:f.act;
    return [{path:path+(look?'look › centres › Pace2::look':'act › step › Pace2::act'),n:1},
      {path:'MuJoCo',n:calls.length}];
  }
  const calls={
    128:['request'],129:['sensors › mj_objectVelocity'],67:['patches › cells'],
    81:['patches › mj_ray',f.count],131:['patches'],140:['pushes'],
    142:['mj_step']
  }[line];
  return calls?[{path:path+calls[0],n:calls[1]||1}]:null;
}

export function program({panel,signal,tr:t,pretty},pause,inspect) {
  const $=s=>panel.querySelector(s),scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide');
  const raw=$('.rv-raw'),picker=raw.querySelector('select'),external=raw.querySelector('a'),pre=raw.querySelector('pre');
  const buttons=[...panel.querySelectorAll('[data-version]')];
  const docs=library(),cache=new Map(),stepRows=[],detailRows=[];
  const highlight=$('.rv-location'),watch=$('.watch output'),title=$('.watch span');
  const trace=tracePanel(scroll,t,(_,i)=>inspect(i),{
    signal,python:true,activeCall:true,note:t('Calls follow the running browser code. The line numbers map each stop to demo.py. Expand the two WASM calls below to see the controller’s own MuJoCo requests in order.',
      '调用来自实际运行的浏览器代码，行号对应原作 demo.py。展开下方 WASM 详情可按顺序检查控制器内部调用的 MuJoCo 函数。')
  });
  const details=tag($('.exec-list'),'details','pc-dyn');
  const head=tag(details,'summary'),list=tag(details,'div');
  let files,rev,lines,variant,definitions,rows=[],at=null,mode='trace',drawId=0,rendered;
  const preferred=new URLSearchParams(location.search).get('view');
  if(['guide','raw'].includes(preferred))mode=preferred;
  const link=name=>osc+'/blob/'+rev+'/'+name;
  const source=name=>{
    if(cache.has(name))return Promise.resolve(cache.get(name));
    return docs.then(async lib=>{
      const text=await lib.source(name);cache.set(name,text);return text;
    });
  };
  function reveal(el,pad=0) {
    if(!el||scroll.hidden)return;
    const bounds=scroll.getBoundingClientRect(),r=el.getBoundingClientRect();
    if(r.top<bounds.top+pad||r.bottom>bounds.bottom-2)scroll.scrollTop+=r.top-bounds.top-scroll.clientHeight*.3;
  }
  async function original(name,number=0) {
    const uid=++drawId;
    picker.value=name;
    external.href=link(name)+(number?'#L'+number:'');
    if(rendered?.name!==name){
      pre.textContent=t('Checking source…','正在核对源码…');
      rendered=null;
      try{
        const text=await source(name);
        if(signal.aborted||uid!==drawId)return;
        const fragment=document.createDocumentFragment(),items=[];
        text.split('\n').forEach((line,i)=>{
          const el=tag(fragment,'span','rv-srcrow');
          items[i+1]=el;
          tag(el,'i','',i+1);tag(el,'code','',line||' ');
        });
        pre.replaceChildren(fragment);rendered={name,items};
      }catch(err){
        if(signal.aborted||uid!==drawId)return;
        pre.textContent=t('Cannot verify this file. Try the source link.','无法验证源码。请使用源码链接。')+'\n'+err.message;return;
      }
    }
    for(const marked of pre.querySelectorAll('.rv-hot'))marked.classList.remove('rv-hot');
    if(rendered?.items[number]){
      rendered.items[number].classList.add('rv-hot');reveal(rendered.items[number],47);
    }else scroll.scrollTop=0;
  }
  function switchMode(next,key,pos){
    if(!files)return;
    mode=next;
    $('.bench').dataset.mode=mode;
    for(const b of buttons)b.setAttribute('aria-pressed',String(next===b.dataset.version));
    listing.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    trace.close();scroll.scrollTop=0;
    if(mode==='raw'){
      original(key||variant+'/walk.h',pos||0);
    }
    if(at)paint(...at);
  }
  async function showDynamics(){
    if(!at||!details.open)return;
    pause();
    const [f,cursor]=at;
    list.replaceChildren();
    const bridge=(await source('web/bridge.mjs')).split('\n');
    if(!details.open||at[0]!==f||signal.aborted)return;
    for(const [which,i] of [['look',130],['act',132]]){
      if(!f.events.slice(0,cursor+1).some(([line])=>line===i))continue;
      tag(list,'strong','','Pace2::'+which+' · '+f[which].length);
      let n=0;
      for(const name of f[which]){
        const line=bridge.findIndex(x=>x.includes('mj.'+name+'('))+1;
        const label=++n+'  '+(name.startsWith('mju_')?'quat':'dyn')+' › '+name;
        const button=tag(list,'button','',label+'  ↗ L'+line);
        button.onclick=()=>switchMode('raw','web/bridge.mjs',line);
      }
    }
  }
  details.ontoggle=()=>showDynamics().catch(e=>{list.textContent=e.message});
  function build(info,config){
    files=info.files;rev=info.rev;at=null;variant=config.controller;
    cache.set('demo.py',info.driver);lines=info.driver.split('\n');
    definitions=descriptions(t,variant);
    details.open=false;
    rows=[];listing.replaceChildren();guide.replaceChildren();picker.replaceChildren();
    const count=variant==='pace24'?39:44;
    $('.bench').dataset.controller=variant;
    $('.program-size').textContent=variant==='pace24'?'Pace24':'Pace17';
    const slugs=['demo.py',variant+'/walk.h',variant+'/numbers.h','web/bridge.mjs','web/port.cpp'];
    for(const key of [...slugs,...files.filter(x=>!slugs.includes(x)&&(!x.startsWith('pace')||x.startsWith(variant+'/')))])
      picker.add(new Option(key,key));
    const intro=tag(guide,'section','pc-intro');
    tag(intro,'h4','',t('What G1 sees','G1 能看到什么'));
    tag(intro,'p','',t('A 50 Hz controller uses motion sensors and two small ground scans to choose a step. The simulator applies the resulting motor law at 500 Hz. The live lines are the matching Python statements. The controller itself runs compiled C++.',
      '50 Hz 控制器根据运动传感器和两块地形采样决定下一步，仿真器以 500 Hz 执行电机控制。逐行视图显示对应的 Python 语句，控制器实际运行编译后的 C++。'));
    tag(intro,'p','',t('Overlay runs a second simulation with the same terrain and seed. Choose the other controller to keep the disturbance unchanged, or choose a different disturbance to keep the same controller. Click the mint label to inspect that run at the same instant.',
      '叠加对照会在同一场地、相同种子下另跑一局。选另一版控制器则保持扰动不变，选另一种扰动则保持控制器不变。点青色标签可切换到对照组的同一时刻。'));
    if(config.lane==='obstacles'){
      const diff={
        'pace17:noise:17':[17.778,15.518,'fell'],
        'pace24:push:24':[19.058,22.598,'timeout'],
        'pace17:stress:24':[19.138,18.318,'left lane']
      }[[variant,config.mode,config.seed].join(':')];
      if(diff)tag(intro,'p','',t(
        'On this seed, our native reference crossed the line in '+diff[0]+' s. Our Chrome test ended differently at '+diff[1]+' s ('+outcome(t,diff[2])+'). The two engines integrate contacts independently.',
        '这个开局中，原生参考程序在 '+diff[0]+' 秒过线，Chrome 复测则在 '+diff[1]+' 秒结束（'+outcome(t,diff[2])+'）。两端独立计算接触与运动。'));
    }
    const settings=tag(intro,'button','',count+t(' tunable settings · numbers.h',' 个可调参数 · numbers.h'));
    settings.onclick=()=>{pause();switchMode('raw',variant+'/numbers.h',3)};
    definitions.forEach(([line,key,label,note,file,pos],index)=>{
      const row=tag(listing,'div','rv-row'),button=tag(row,'button','statement');
      const num=tag(button,'b','',line||'·'),body=tag(button,'span','rv-statement');
      const code=tag(body,'code'),value=tag(body,'output');
      if(line)code.append(pretty(lines[line-1].trim()));
      row.dataset.key=key;row.dataset.number=line;
      row.hidden=!line;
      button.title=label;
      button.onclick=()=>{
        if(!at)return;
        const events=at[0].events;
        const match=([n])=>line?n===line:n>=116&&n<=126;
        const previous=events.findLastIndex((v,i)=>i<=at[1]&&match(v));
        const next=events.findIndex(match);
        if(next>=0)inspect(previous>=0?previous:next);
        else{pause();switchMode('raw','demo.py',line)}
      };
      rows.push(row);
      const item=tag(guide,'section');
      tag(item,'h4','',label);
      tag(item,'p','',note);
      const visit=tag(item,'button','',file+' L'+pos);
      visit.onclick=()=>{pause();switchMode('raw',file,pos)};
      stepRows[index]={num,code,button,value};detailRows[index]=item;
    });
    switchMode(mode);
    paint(null,-1,3);
  }
  function paint(frame,cursor,joint,selected=-1){
    if(!lines)return;
    at=frame?[frame,cursor,joint,selected]:null;
    const values=[],visited=[],ops=[];
    const seq=frame?frame.n+1:0;
    let index=-1,n=0;
    if(frame)for(let i=0;i<=cursor;i++){
      const [sourceLine,tick]=frame.events[i];
      index=sourceLine>=117&&sourceLine<=126?definitions.length-1:definitions.findIndex(a=>a[0]===sourceLine);
      n=sourceLine;
      const value=display(frame,sourceLine,tick,joint,t,selected);
      visited[index]=seq;values[index]=value;
      ops.push({line:index,sourceLine,owner:'run',value,calls:callInfo(frame,sourceLine)});
    }
    const last=index===definitions.length-1;
    const verdict=stepRows.at(-1);
    if(last&&verdict.num.textContent!==String(n)){
      verdict.num.textContent=n;verdict.code.replaceChildren(pretty(lines[n-1].trim()));
      rows.at(-1).dataset.number=n;
    }
    rows.at(-1).hidden=!last;
    rows[8].hidden=!frame?.push;
    for(let j=0;j<rows.length;j++){
      rows[j].classList.toggle('on',j===index);
      detailRows[j].classList.toggle('rv-hot',j===index);
      stepRows[j].value.textContent=values[j]||'';
      stepRows[j].button.title=definitions[j][2]+(values[j]?' · '+values[j]:'');
    }
    const complete=frame&&cursor===frame.events.length-1;
    const label=frame?'n='+frame.n+' · '+ops.length:'';
    trace.paint({trace:{seq,ops,visited,label,complete},values},mode==='trace',rows,-1);
    if(frame){
      const count=(visited[2]?frame.look.length:0)+(visited[6]?frame.act.length:0);
      details.hidden=!count;
      head.textContent=t('WASM · Inspect ','WASM · 查看 ')+count+t(' MuJoCo calls',' 次 MuJoCo 调用');
    }else details.hidden=true;
    if(mode==='trace'&&!trace.expanded&&frame)reveal(rows[index]);
    if(mode==='guide'&&frame&&!complete)reveal(detailRows[index]);
    title.textContent=frame?definitions[index][2]:t('Input','输入');
    watch.textContent=watch.title=frame?values[index]:'70 + 2 × 49';
    highlight.textContent=mode==='raw'?t('Trace','逐行'):frame?'L'+n:'demo.py';
  }
  highlight.onclick=()=>{
    pause();
    if(mode==='raw')switchMode('trace');
    else switchMode('raw','demo.py',at?at[0].events[at[1]][0]:0);
  };
  picker.onchange=()=>{pause();original(picker.value)};
  for(const b of buttons)b.onclick=()=>{
    if(b.dataset.version!=='trace')pause();
    switchMode(b.dataset.version);
  };
  return {build,paint,close(){details.open=false;trace.close()},mode:()=>mode,
    settings(){pause();switchMode('raw',variant+'/numbers.h',3)}};
}
