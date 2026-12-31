import {view,tag} from '../program-view/view.js?v=nav1';
import {assets} from './manifest.js';
import {program,value,result,motion,f,joint} from './guide.js';
import {stage} from './scene.js';
import {rangeImage,sample} from './ranges.js';

const courses={slalom:['Slalom','绕行'],beam:['Low beam','低梁'],threshold:['Threshold','门槛'],
  turn:['Timed turn','限时绕障'],tour:['Three stops','三站巡行'],rubble:['Rubble','碎石']};
const senses={both:['Depth + LiDAR','深度 + 激光'],depth:['Depth only','仅深度'],lidar:['LiDAR only','仅激光']};
const at={scan:63,gap:88,tuck:89,plan:87,gait:92,target:95,predict:57,torque:299,step:300,gate:117,goal:120};
const clear=(u,...names)=>names.forEach(k=>u.searchParams.delete(k));
function spec(t){
  const button=(key,title)=>'<button type="button" disabled class="nav-'+key+'">'+title+'</button>';
  const pick=(k,str)=>'<select class="nav-'+k+'" aria-label="'+str+'" disabled></select>';
  const sub=(k,str)=>'<div><small>'+str+'</small><output class="nav-'+k+'">—</output></div>';
  const sensor=(k,n)=>'<figure class="nav-im nav-'+k+'"><canvas aria-label="'+n+'"></canvas><figcaption>'+n+'<span></span></figcaption></figure>';
  return {
    id:'g1nav',style:new URL('style.css',import.meta.url),link:'https://github.com/linjiw/g1-code-as-policy/tree/'+assets.rev,
    cycles:true,showInitial:true,followFiles:true,delay:20,chunk:668,bind,
    loading:t('Loading G1, the navigation program and 78 starting layouts…','正在载入 G1、导航程序与 78 个初始布局…'),
    note:t('G1 knows the obstacle map. It checks local range, joint and inertial readings as it walks. Drag to orbit. Select a range image to locate a measured point.',
      'G1 预先知道障碍物地图，边走边读取局部距离、关节和惯性信息。拖动可旋转视角。点测距图中的像素，能在场地中找到对应的测量点。'),
    traceNote:t('Selected Python calls since the last stop, grouped by their actual call path. A planner can try many motions. Only plant.py L300 moves the scored G1.',
      '显示两次停点之间记录的 Python 调用，按实际调用路径分组。规划器可以在内部尝试多种动作。只有 plant.py 第 300 行会推进参与判分的 G1。'),
    top:'<strong class="nav-title">G1</strong>'+pick('course',t('Course','场地'))+pick('seed',t('Layout seed','场景种子')),
    html:`<div class="nav-body">
      <div class="nav-world">
        <canvas class="nav-canvas" aria-label="${t('Unitree G1 in the current MuJoCo course','宇树 G1 当前仿真场地')}"></canvas>
        <div class="nav-overlay">
          <div class="nav-caption"><strong class="nav-phase">G1</strong><output class="nav-clock">0.000 s</output></div>
          <div class="nav-cam">${pick('view',t('Camera','视角'))}${button('home','⟲')}</div>
        </div>
        <div class="nav-key"><span>${t('Route','规划路线')}</span><span>${t('Walked','已走过')}</span><span>${t('Goal','目标')}</span></div>
        <div class="nav-hint" hidden></div>
        <div class="nav-final" hidden></div>
        <div class="nav-pinned" hidden><span></span>${button('unpin','×')}</div>
        <section class="nav-joints" hidden>
          <header><strong>${t('Motor commands','关节控制')}</strong>${button('params',t('Gains','增益'))}${button('close','×')}</header>
          <div class="nav-table"></div>
        </section>
      </div>
      <div class="nav-sensors">
        ${sensor('depth',t('Depth','深度'))}${sensor('lidar',t('LiDAR','激光'))}
        <div class="nav-stats">
          ${sub('goal',t('Goal','目标'))}${sub('distance',t('Distance','剩余距离'))}${sub('speed',t('Speed','当前速度'))}${sub('count',t('Scans','扫描次数'))}
        </div>
      </div>
      <div class="nav-controls">
        <div>${pick('sensor',t('Range input','测距输入'))}${pick('pace',t('Requested speed','期望速度'))}
          ${button('side',t('Side gap','侧隙'))}${button('cloud',t('Points','点云'))}${button('motors',t('Joints','关节'))}</div>
        <div>${button('slow',t('By line','逐行播放'))}${button('next',t('Next scan','下一帧测距'))}
          ${button('step',t('Physics step','物理单步'))}<output class="nav-tick"></output></div>
      </div>
    </div>`
  };
}

function inputs(t,info,panel,pin){
  const config=JSON.parse(info.files['actuation.json'].text);
  const parts=config.joint_names.map(x=>joint(x,t));
  const table=tag(panel,'table',''),head=tag(table,'thead'),body=tag(table,'tbody');
  const titles=tag(head,'tr');
  for(const label of [t('Joint','关节'),t('Target','目标')+' · rad',t('Angle','实测')+' · rad',t('Torque','力矩')+' · N·m'])tag(titles,'th','',label);
  const rows=parts.map((name,j)=>{
    const tr=tag(body,'tr'),title=tag(tr,'th'),choice=tag(title,'button','nav-pin',name);
    choice.title=t('Locate on G1','在 G1 上定位')+' · '+config.joint_names[j];
    choice.type='button';
    choice.onclick=()=>pin(j);
    return Array.from({length:3},()=>tag(tr,'td'));
  });
  return {parts,paint(s){
    parts.forEach((_,j)=>{
      const values=[s.target?.[j],s.q?.[j+7],s.tau?.[j]];
      rows[j].forEach((el,k)=>el.textContent=f(values[k],k===2?2:4));
    });
  }};
}

function bind(api){
  const {$,t,signal}=api;
  const q=k=>$('.nav-'+k),args=new URLSearchParams(location.search);
  const sheet=q('joints'),hint=q('hint'),finish=q('final'),label=q('pinned');
  let pin=null;
  function focus(j){pin=j;sheet.hidden=true;render()}
  q('unpin').onclick=()=>focus(null);
  q('unpin').setAttribute('aria-label',t('Clear selected joint','取消关节定位'));
  const images=['depth','lidar'];
  let info,controls,world,config,event,lastFrame,rawScan,rawPath,slow=false,cloud=false,seen,landmark;
  function menu(key,items,current){
    const el=q(key);
    for(const [v,label] of items)el.add(new Option(label,v));
    if(items.some(([v])=>String(v)===current))el.value=current;
  }
  menu('course',Object.entries(courses).map(([v,label])=>[v,t(...label)]),args.get('course'));
  menu('seed',assets.seeds.map(n=>[n,'#'+n]),args.get('navSeed'));
  menu('sensor',Object.entries(senses).map(([v,label])=>[v,t(...label)]),args.get('navSense'));
  menu('pace',[.6,.9].map(v=>[v,v+' m/s']),args.get('navPace')||'0.9');
  menu('view',[['follow',t('Follow','跟随')],['map',t('Overhead','俯视')],['body',t('Close','近景')]],args.get('navView'));
  q('side').title=t('Next left or right clearance check','下一次左侧或右侧间隙检查');
  q('home').title=t('Reset camera','恢复视角');q('home').setAttribute('aria-label',q('home').title);
  q('close').setAttribute('aria-label',t('Close','关闭'));
  q('pace').title=t('Requested cruise speed. The planner may choose a different pace.','期望巡航速度。规划器可能自行调整步速。');
  q('sensor').title=t('The layout and inertial readings are still available in every mode.','每种模式均可读取地图和惯性信息。');
  const options=()=>({course:q('course').value,seed:+q('seed').value,sensor:q('sensor').value,speed:q('course').value==='slalom'?+q('pace').value:.9});
  function slowMode(on){
    slow=on;q('slow').setAttribute('aria-pressed',String(slow));
  }
  function select(){
    const u=new URL(location.href),c=options();
    u.searchParams.set('course',c.course);u.searchParams.set('navSeed',c.seed);
    u.searchParams.set('navSense',c.sensor);u.searchParams.set('navPace',c.speed);
    clear(u,'navAt','navTick');
    history.replaceState(null,'',u);sheet.hidden=true;slowMode(false);
    api.start(c);
  }
  for(const k of ['seed','course','sensor','pace'])q(k).onchange=select;
  q('view').onchange=()=>{
    const u=new URL(location.href);u.searchParams.set('navView',q('view').value);
    history.replaceState(null,'',u);render();world.home();
  };
  q('home').onclick=()=>world.home();
  q('slow').onclick=()=>slowMode(!slow);
  q('next').onclick=()=>{api.pause();api.forwardTo(e=>e.pos===63)};
  q('step').onclick=()=>{api.pause();api.forwardTo(e=>e.pos===300)};
  q('side').onclick=()=>{api.pause();api.forwardTo(e=>e.pos===89)};
  q('cloud').onclick=()=>{cloud=!cloud;render()};
  q('motors').onclick=()=>{api.pause();sheet.hidden=!sheet.hidden;render()};
  q('close').onclick=()=>{sheet.hidden=true;render()};
  q('params').onclick=()=>api.detail('actuation.json',1);
  for(const k of images){
    const canvas=q(k).querySelector('canvas');
    const read=ev=>{
      if(!event?.state?.scan)return;
      const s=event.state,a=sample(canvas,ev,k,s.scan);
      if(!a)return;
      const label=k==='depth'?t('Depth','深度'):t('LiDAR','激光');
      hint.hidden=false;
      hint.textContent=label+' ['+a.row+', '+a.col+']  '+(a.mm?f(a.mm/1000,3)+' m   →   ('+a.xyz.map(v=>f(v)).join(', ')+') m':t('No return','无回波'));
      world.highlight(s,a.xyz);
    };
    canvas.onpointermove=ev=>{if(ev.pointerType!=='touch')read(ev)};
    canvas.onpointerdown=ev=>{api.pause();read(ev)};
    canvas.onpointerleave=ev=>{if(ev.pointerType!=='touch'){hint.hidden=true;world?.highlight();if(hint.dataset.flank==='1')render()}};
  }
  function phase(s){
    if(s.result)return result(s,t);
    if(event.pos===57)return t('Predict','内部预测')+' '+s.pred+'/4';
    if(event.pos===300)return t('Physics','物理步')+' '+s.sub+'/4';
    if([88,89].includes(event.pos))return s.flank?t('Right arm','右臂'):t('Left arm','左臂');
    if(event.pos===63)return t('Scan','测距')+' #'+s.frame;
    if(event.pos===299)return t('Motor torque','写入力矩')+' '+s.servo+'/4';
    if(event.pos===87)return t('Planned','计划')+' · '+motion(s.motion,t);
    return motion(s.applied,t);
  }
  function render(){
    if(!config||!info)return;
    const s=event?.state,c=info.scenes[config.course+'-'+config.seed];
    if(!s){
      q('pace').hidden=config.course!=='slalom';
      rawPath=rawScan=lastFrame=undefined;seen=null;
      q('canvas').style.visibility='hidden';
      q('phase').textContent=t('Preparing…','准备中…');
      for(const k of ['next','step','motors','side'])q(k).disabled=true;
      q('clock').textContent='0.000 s';q('tick').textContent='';
      for(const k of ['goal','distance','speed','count'])q(k).textContent='—';
      for(const k of images){
        q(k).hidden=config.sensor!=='both'&&config.sensor!==k;
        q(k).querySelector('span').textContent='';
        rangeImage(q(k).querySelector('canvas'),k);
      }
      world.highlight();label.hidden=hint.hidden=finish.hidden=sheet.hidden=true;
      return;
    }
    q('canvas').style.visibility='';
    if(lastFrame!==s.frame||s.scan!==seen){
      lastFrame=s.frame;seen=s.scan;
      for(const k of images){
        const a=s.scan?.[k];
        rangeImage(q(k).querySelector('canvas'),k,s.scan);
        q(k).querySelector('span').textContent=a?a.hits:'—';
      }
      world.highlight();hint.hidden=true;
    }
    if([88,89].includes(event.pos)){
      hint.hidden=false;
      const dist=s.gap===null?t('Fewer than 3 points','少于 3 点'):f(s.gap,3)+' m';
      const near=event.pos===89?' · '+t('Tuck ','收臂量 ')+f(s.near[s.flank],3):'';
      hint.textContent=(s.flank?t('Right gap ','右侧间隙 '):t('Left gap ','左侧间隙 '))+dist+near;
      world.highlight(s,s.hit);
    }else if(hint.dataset.flank==='1'){
      hint.hidden=true;world.highlight();
    }
    hint.dataset.flank=[88,89].includes(event.pos)?'1':'0';
    world.show(s,c,q('view').value,cloud,pin===null?null:info.joints[pin],event.pos);
    label.hidden=pin===null||!!s.result;
    if(!label.hidden){
      const a=controls.parts[pin]+' · '+f(s.q[pin+7],4)+' rad';
      const b=t('Target','目标')+' '+f(s.target?.[pin],4)+' rad'+(s.target?' @ '+f(s.targetAt,3)+' s':'');
      const d=t('Torque','力矩')+' '+f(s.tau?.[pin])+' N·m'+(s.tau?' @ '+f(s.tauAt,3)+' s':'');
      label.firstChild.textContent=a+'\n'+b+'\n'+d;
    }
    if(!sheet.hidden)controls.paint(s);
    q('cloud').setAttribute('aria-pressed',String(cloud));
    q('motors').setAttribute('aria-pressed',String(!sheet.hidden));
    q('phase').textContent=phase(s);
    q('clock').textContent=f(s.time,3)+' s';
    q('tick').textContent='#'+event.cycle+' · '+s.sub+'/4';
    q('goal').textContent=(s.goalIndex+1)+' / '+c.goals.length;
    q('distance').textContent=f(Math.hypot(s.goal[0]-s.q[0],s.goal[1]-s.q[1]))+' m';
    q('speed').textContent=s.speed==null?'—':f(s.speed)+' m/s';
    q('count').textContent=s.frame;
    finish.hidden=!s.result;
    if(s.result){
      const r=s.result;
      finish.textContent=f(r.distance_m)+' m  ·  '+t('Peak pair ','合力峰值 ')+f(r.peak_pair_n)+' N  ·  '+t('Point ','单点 ')+f(r.peak_point_n)+' N';
    }
    q('side').disabled=q('next').disabled=q('step').disabled=!!event.last;
    q('motors').disabled=false;
  }
  return {
    files:data=>data.files,
    ready(data){
      info=data;controls=inputs(t,info,q('table'),focus);world=stage(q('canvas'),info,signal);
      for(const el of api.all('.g1nav .stage :is(button,select)[class^="nav-"]'))el.disabled=false;
      const line=at[args.get('navAt')],tick=Number(args.get('navTick')||1);
      if((Number.isInteger(line)||args.has('navTick'))&&Number.isInteger(tick)&&tick>0&&tick<=4500)
        landmark=e=>e.cycle>=tick&&(Number.isInteger(line)?e.pos===line:e.cycleEnd);
      slowMode(false);
      return options();
    },
    program:()=>program(t),value:e=>value(e,t,controls.parts),
    byLine:()=>slow,delay:()=>slow?310:event?.yieldFrame||20,landmark:()=>landmark,
    received(e){
      // Reuse unchanged arrays across worker messages. The scrubber can
      // revisit any computed event without rerunning the controller.
      if(e.pos===63)rawScan=e.state.scan;
      if(e.pos===79||e.pos===86)rawPath=e.state.path;
      if(rawScan)e.state.scan=rawScan;
      e.state.path=rawPath;
      world.receive(e);
    },
    paint(e,c){
      if(!sheet.hidden&&e!==event)sheet.hidden=true;
      event=e;config=c;render();
    }
  };
}
export function mount(options){return view(options,spec(options.tr))}
