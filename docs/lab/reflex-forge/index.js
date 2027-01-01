import {mountFrame,tag} from '../program-view/view.js?v=survey4';
import {createFlight,presets,seeds,variants} from './flight.js?v=swing2';
import {programs} from './listings.js?v=swing2';
import {editor,set,labels,github,revision} from './editor.js?v=swing2';
import {painter} from './scene.js';
import {MAX_STEPS} from './runtime.js?v=swing2';

const batches=[0,1,2,3,4];
const allSeeds=batches.flatMap(seeds);
const opts=o=>Object.entries(o).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
function layout(t,pool){
  const selector=pool.selector.replace('MuJoCo environment','Environment').replace('MuJoCo 环境','环境');
  const seedMenu=batches.map(i=>{
    const label=i?t('New batch ','新种子组 ')+i:t('Development','开发组');
    return '<optgroup label="'+label+'">'+seeds(i).map(s=>'<option value="'+s+'">'+t('Seed ','种子 ')+s+'</option>').join('')+'</optgroup>';
  }).join('');
  const action=(key,text,title)=>'<button class="rf-'+key+'" aria-pressed="false" title="'+title+'">'+text+'</button>';
  const options=opts({base:t('Original','原场景'),floor:t('Floor wall','落地墙'),ceiling:t('Overhead','悬挂墙')});
  const judge='<button class="rf-judge" title="'+t('Inspect the revised score for this step','查看本步修订版得分计算')+'">'+t('Scores A → B','得分 A → B')+'</button>';
  return {
    id:'rf',style:new URL('./style.css?v=swing2',import.meta.url),link:github+'/tree/'+revision,
    top:selector+
      '<select class="rf-policy" aria-label="'+t('Policy','策略')+'">'+opts(labels(t))+'</select>'+
      '<select class="rf-seed" aria-label="'+t('Initial seed','初始种子')+'">'+seedMenu+'</select>'+
      '<button class="rf-compare" aria-expanded="false">'+t('Compare','对比')+'</button>',
    html:'<div class="rf-options">'+
      '<select class="rf-layout" aria-label="'+t('Wall layout','墙体布局')+'">'+options+'</select>'+
      action('wind',t('Wind','风'),t('Toggle wind and resample gate phases','切换风力并重采样闸门相位'))+
      action('draw',t('Draw','画墙'),t('Drag a rectangle to add a barrier','拖出矩形添加障碍'))+
      action('erase',t('Erase','擦除'),t('Select a wall to remove it','点击移除墙体'))+
      action('rays',t('Rays','射线'),t('Show both sets of eight ranges','显示两组八条测距射线'))+
      action('ghost',t('Overlay','叠加'),t('Overlay the alternate Lab run on this seed','叠加同种子的另一版 Lab 轨迹'))+
      '</div><div class="rf-view"><canvas width="800" height="500" aria-label="'+
      t('Drone carrying a box through two moving gates','无人机吊运货箱穿过两道移动闸门')+'"></canvas>'+
      '<output class="rf-hud"></output><output class="rf-wind-read"></output></div>'+
      '<div class="rf-readouts">'+[t('Box speed','箱速'),t('Swing','绳角'),t('Swing rate','角速度'),judge].map(name=>
      '<div><span>'+name+'</span><b></b><small></small></div>').join('')+'</div>'+
      '<section class="rf-batch" hidden><div><b>'+t('Same eight starts','同一组八个开局')+
      '</b><button class="rf-close">'+t('Close','关闭')+' ×</button></div><p class="rf-batch-note"></p>'+
      '<div class="rf-matrix"></div><button class="rf-timeout">'+t('Try the overhead wall · 505','试试悬挂墙 · 505')+' ↗</button><p class="rf-batch-limit"></p></section>',
  };
}
const pressed=(el,yes)=>el.setAttribute('aria-pressed',String(yes));
const number=(a,n)=>Number.isFinite(a)?a.toFixed(n):'—';
const bound=(n,low,high)=>Math.max(low,Math.min(high,n));
function parseWalls(value){
  if(!value)return;
  if(value==='empty')return [];
  const obs=[];
  for(const tuple of value.split('.')){
    if(!/^\d{1,3}(,\d{1,3}){3}$/.test(tuple)||obs.length>=24)return;
    const [x,y,w,h]=tuple.split(',').map(Number);
    if(w<14||h<14||x+w>801||y+h>501)return;
    obs.push({id:'user-'+obs.length,x,y,w,h,userAdded:true});
  }
  return obs;
}
function outcome(s,t){
  return {
    drone_wall_hit:t('Drone hit wall','机身撞墙'),cargo_wall_whip:t('Box or rope hit wall','货箱或绳碰墙'),
    drone_gate_hit:t('Drone hit gate','机身撞门'),cargo_gate_clip:t('Box or rope hit gate','货箱或绳碰门'),
    hard_delivery:t('Hard delivery','硬着陆'),clean_delivery:t('Delivered','平稳送达'),
    fuel_empty:t('Fuel exhausted','燃料耗尽'),timeout:t('Time limit','超时')
  }[s.reason]||s.reason;
}
const alternate=key=>key==='lab-final'?'lab-swing':'lab-final';
function attention(record){
  const {events,after:s}=record;
  const index=id=>events.findLastIndex(e=>e.id===id);
  if(s.done){
    if(index(402)>=0)return index(402);
    const hit=events.findLastIndex(e=>e.id===103&&e.data.out);
    return hit>=0?hit:Math.max(0,events.length-2);
  }
  if(index(-38)<0)return index(-7);
  if(index(-21)>=0)return index(-21);
  if(index(-29)>=0)return index(-29);
  const gate=events.find(e=>e.id===-19);
  if(gate){
    const g=events.find(e=>e.id===-22).data.id;
    const snap=s.gateSnapshots.find(it=>it.id===g);
    return index(s.x>=snap.x-40?-20:-19);
  }
  return index(Math.abs(s.ropeOmega)>.005?-34:-33);
}

export async function mount(args){
  const {panel,signal,tr:t,svg,onFrame,pool}=args;
  mountFrame(args,layout(t,pool));
  const $=k=>panel.querySelector(k),bench=$('.bench'),menu=$('.rf-policy'),seed=$('.rf-seed'),layoutPick=$('.rf-layout');
  const canvas=$('.rf-view canvas'),windBtn=$('.rf-wind'),hud=$('.rf-hud'),raysBtn=$('.rf-rays'),ghostBtn=$('.rf-ghost');
  const seek=$('.rv-seek'),speed=$('.speed select'),step=$('.step'),prev=$('.rv-prev'),end=$('.rv-end');
  const expand=$('.enlarge'),toggle=$('.toggle'),wait=$('.rv-wait'),compare=$('.rf-compare'),sheet=$('.rf-batch');
  const q=new URLSearchParams(location.search),names=labels(t);
  menu.value=variants.includes(q.get('rfPolicy'))?q.get('rfPolicy'):'lab-final';
  seed.value=String(allSeeds.includes(+q.get('rfSeed'))?+q.get('rfSeed'):101);
  let wind=q.get('rfWind')!=='0',rays=q.get('rfRays')==='1',ghost=q.get('rfCompare')==='1';
  let custom=parseWalls(q.get('rfWall'));
  layoutPick.value=Object.hasOwn(presets,q.get('rfLayout'))?q.get('rfLayout'):'base';
  let walls=custom||presets[layoutPick.value];
  let tool='',origin=null,draft=null,dragId=null,clock=0,credit=0,timer=0,playing=false;
  let flight,other,record,n=0,pos=-1,snapshot,framePayload,code;
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const draw=painter(canvas,t);
  const attr=(el,key)=>{el.title=key;el.setAttribute('aria-label',key)};
  attr(step,t('Step line','逐行执行'));set($('.step span'),t('Step line','逐行'));
  attr(prev,t('Previous probe','上一个执行点'));
  attr(seek,t('Flight step','飞行步数'));
  attr($('.reset'),t('Reset flight','重置飞行'));
  attr(expand,t('Expand','展开'));attr(end,t('Run to end','运行到结束'));
  seek.max=String(MAX_STEPS);
  const label=t('Two versions of zxem’s optimizer tuned our Lab controller. Compare the same starts or draw a wall.',
    '用 zxem 两版搜索器优化我们的 Lab 策略。可对比同一批开局，或画一道墙。');
  set($('.blurb'),label);
  onFrame();

  function sync(){
    if(signal.aborted)return;
    const url=new URL(location.href);
    const entries={rfPolicy:menu.value==='lab-final'?null:menu.value,rfSeed:seed.value==='101'?null:seed.value,
      rfAt:playing?null:n,rfOp:!playing&&record&&pos!==record.events.length-1?pos:null,
      rfWind:wind?null:0,rfRays:rays?1:null,rfCompare:ghost?1:null,
      rfLayout:layoutPick.value==='base'||custom?null:layoutPick.value,
      rfWall:custom?custom.map(w=>[w.x,w.y,w.w,w.h].join(',')).join('.')||'empty':null};
    for(const [key,v] of Object.entries(entries)){
      if(v===null)url.searchParams.delete(key);else url.searchParams.set(key,v);
    }
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
  function customMenu(){
    const first=layoutPick.querySelector('[value="custom"]');
    if(custom){
      if(!first)layoutPick.add(new Option(t('Custom','自定义'),'custom'));
      layoutPick.value='custom';
    }else first?.remove();
  }
  function refresh(){
    if(signal.aborted||!flight)return;
    const done=!!snapshot?.done&&pos===record?.events.length-1;
    const state=playing?'pause':done?'replay':'play';
    if(toggle.dataset.rf!==state){
      toggle.dataset.rf=state;
      toggle.innerHTML=svg(playing?'pause':'play')+(playing?t('Pause','暂停'):done?t('Replay','再放一遍'):t('Run','运行'));
    }
    set($('.runstate'),playing?t('Running','运行中'):done?t('Finished','结束'):t('Paused','已暂停'));
    bench.classList.toggle('running',playing);
    step.disabled=end.disabled=done;prev.disabled=n===0;
    seek.max=String(flight.states.at(-1).done?flight.states.at(-1).step:MAX_STEPS);
    seek.value=String(n);
    set($('.rv-count'),n+' / '+seek.max);
    pressed(windBtn,wind);pressed(raysBtn,rays);pressed(ghostBtn,ghost);
    pressed($('.rf-draw'),tool==='draw');pressed($('.rf-erase'),tool==='erase');
    canvas.dataset.mode=tool;
    const pick=alternate(menu.value);
    ghostBtn.title=t('Dashed trail · ','虚线轨迹 · ')+names[pick];
    set($('.program-size'),new TextEncoder().encode(programs[menu.value]).length.toLocaleString('en-US')+' B');
    bench.dataset.rfSeed=seed.value;
    bench.dataset.rfPolicy=menu.value;
    bench.dataset.rfStep=String(n);
    bench.dataset.rfOp=String(pos);
    bench.dataset.outcome=snapshot?.reason||'running';
    bench.dataset.rfPlaying=String(playing);
  }
  function drawFrame(){
    if(!framePayload||signal.aborted)return;
    if(ghost){
      other.to(n);
      framePayload.ghost=other.states;
    }else framePayload.ghost=null;
    draw({...framePayload,rays,draft});
    const s=framePayload.state;
    const cargoSpeed=Math.hypot(s.cargoVx,s.cargoVy);
    const values=[cargoSpeed,s.ropeAngle,s.ropeOmega],limits=[2.6,.34,.08];
    const units=[t('px/step','像素/步'),'rad',t('rad/step','弧度/步')];
    panel.querySelectorAll('.rf-readouts>div').forEach((el,i)=>{
      if(i===3){
        const avg=s.step>0?number(s.swingSum/s.step,3):'—';
        set(el.children[1],s.score+' → '+s.swingScore);
        set(el.children[2],t('Mean |θ| ','平均 |θ| ')+avg);
        el.querySelector('button').disabled=!n;
        return;
      }
      set(el.children[1],number(values[i],[2,3,4,0][i]));
      set(el.children[2],'≤ '+limits[i]+' '+units[i]);
      el.dataset.over=String(Math.abs(values[i])>limits[i]);
    });
    const stateText=tool==='draw'?t('Drag to add a wall','拖动画墙'):tool==='erase'?t('Tap a wall to erase','点墙擦除'):
      s.done?outcome(s,t):s.x<270&&walls.some(w=>w.x<=260)?t('Clear the wall','越过墙体'):
      s.x<433?t('Gate 1','闸门 1'):s.x<623?t('Gate 2','闸门 2'):t('Soft drop','平稳投放');
    set(hud,stateText);
    hud.dataset.result=s.done?s.passed?'pass':'fail':'';
    set($('.rf-wind-read'),t('Wind ','风 ')+(s.windX>=0?'→ ':'← ')+number(Math.abs(s.windX),3));
    if(!wind)set($('.rf-wind-read'),t('Wind off','风已关'));
    if(ghost)set($('.rf-wind-read'),t('Dashed · ','虚线 · ')+names[other.key]);
  }
  function show(at,op=Infinity){
    n=flight.to(Math.max(0,Math.min(MAX_STEPS,Math.trunc(at)||0))).step;
    record=flight.inspect(n);
    pos=record?bound(Math.trunc(op)||0,0,record.events.length-1):-1;
    const auto=record&&pos===record.events.length-1;
    const focus=auto?attention(record):pos;
    const e=record?.events[focus];
    const events=record?.events.slice(0,pos+1)||[];
    snapshot=record?.events[pos]?.snapshot||flight.states[0];
    const goal=events.findLast(it=>Object.hasOwn(it.data,'aim')||Object.hasOwn(it.data,'targetY'))?.data;
    framePayload={state:snapshot,states:flight.states,focus:e?.data,goal:goal?.aim??goal?.targetY,
      action:events.findLast(it=>it.id===1074)?.data};
    code.draw(menu.value,record,pos,focus,n);
    if(auto&&snapshot.done)playing=false;
    drawFrame();refresh();
    if(!playing)sync();
  }
  function stop(){
    playing=false;cancelAnimationFrame(timer);
    refresh();sync();
  }
  function frame(now){
    if(signal.aborted||!playing||document.hidden)return;
    credit+=Math.min(100,now-clock)*.06*Number(speed.value);clock=now;
    const count=Math.floor(credit);
    if(count){credit-=count;show(n+count-(pos>=0&&pos<record.events.length-1?1:0))}
    if(playing)timer=requestAnimationFrame(frame);
  }
  function hideSheet(){sheet.hidden=true;compare.setAttribute('aria-expanded','false')}
  function play(){
    if(!flight||signal.aborted)return;
    hideSheet();code.live();tool='';draft=origin=null;
    if(snapshot.done&&pos===record?.events.length-1)show(0);
    playing=true;clock=performance.now();credit=0;
    drawFrame();refresh();sync();
    cancelAnimationFrame(timer);timer=requestAnimationFrame(frame);
  }
  function start(autoplay=true,at=0,op=Infinity){
    cancelAnimationFrame(timer);playing=false;hideSheet();code.live();customMenu();
    draft=origin=null;tool='';
    flight=createFlight(menu.value,+seed.value,walls,wind);
    other=createFlight(alternate(menu.value),+seed.value,walls,wind);
    show(at,op);
    if(autoplay&&!reduce)play();
  }
  function visit(index){
    stop();hideSheet();tool='';code.live();show(n,index);
  }
  function manual(at,op){
    stop();hideSheet();tool='';code.live();show(at,op);
  }
  function compareStarts(){
    if(!sheet.hidden){hideSheet();return}
    stop();tool='';draft=origin=null;refresh();
    sheet.hidden=false;compare.setAttribute('aria-expanded','true');
    const batch=Math.floor(+seed.value/1000),group=seeds(batch);
    set($('.rf-batch-note'),t('Points A → B for one flight. A single number means equal scores. Select a cell to fly.','同一局的 A → B 得分。两版同分时只列一个数字。点击可运行。'));
    const mat=$('.rf-matrix');mat.replaceChildren();
    const order=['gen0','lab-start','lab-final','lab-swing'];
    tag(mat,'span','',t('Seed','种子'));
    for(const k of [t('Gen 0','第 0 代'),t('Lab draft','Lab 初稿'),t('Lab A','Lab A'),t('Lab B','Lab B')])tag(mat,'span','',k);
    const wins=order.map(()=>0);
    for(const startSeed of group){
      tag(mat,'b','',String(startSeed));
      order.forEach((key,i)=>{
        const result=createFlight(key,startSeed,walls,wind).to(MAX_STEPS);
        wins[i]+=Number(result.passed);
        const pair=result.score===result.swingScore?String(result.score):result.score+'→'+result.swingScore;
        const b=tag(mat,'button','',(result.passed?'✓ ':'× ')+pair);
        b.dataset.pass=String(result.passed);b.dataset.seed=startSeed;b.dataset.policy=key;
        attr(b,startSeed+' · '+names[key]+' · '+outcome(result,t)+' · '+pair+' · '+result.step+t(' steps',' 步'));
        b.onclick=()=>{seed.value=startSeed;menu.value=key;start(true,reduce?result.step:0)};
      });
    }
    tag(mat,'b','',t('Pass','送达'));for(const nPass of wins)tag(mat,'strong','',nPass+'/8');
    set($('.rf-batch-limit'),t('Lab A and B share one draft and use different searches. Turning wind off also changes gate phases.',
      'Lab A 与 B 从同一初稿出发，分别用两版搜索器调参。关闭风也会改变闸门相位。'));
  }

  try{
    code=await editor(args,visit,stop);
    if(signal.aborted)return;
  }catch(err){
    if(!signal.aborted){set(wait,t('Could not load source. Reload to retry.','源码加载失败，请刷新重试。'));tag(wait,'small','',String(err))}
    return;
  }
  wait.hidden=true;
  menu.onchange=seed.onchange=()=>start();
  layoutPick.onchange=()=>{
    if(layoutPick.value==='custom')return;
    custom=null;walls=presets[layoutPick.value];start();
  };
  windBtn.onclick=()=>{wind=!wind;start()};
  raysBtn.onclick=()=>{rays=!rays;refresh();drawFrame();sync()};
  ghostBtn.onclick=()=>{ghost=!ghost;refresh();drawFrame();sync()};
  $('.rf-judge').onclick=()=>{
    if(record)visit(record.events.length-2);
  };
  $('.rf-timeout').onclick=()=>{
    custom=null;walls=presets.ceiling;layoutPick.value='ceiling';wind=true;ghost=true;
    seed.value='505';menu.value='lab-swing';start(true,reduce?MAX_STEPS:0);
  };
  compare.onclick=compareStarts;$('.rf-close').onclick=()=>{hideSheet();compare.focus({preventScroll:true})};
  toggle.onclick=()=>playing?stop():play();
  $('.reset').onclick=()=>start(false);
  step.onclick=()=>{
    if(!n||pos>=record.events.length-1)manual(n+1,0);else manual(n,pos+1);
  };
  prev.onclick=()=>pos>0?manual(n,pos-1):manual(n-1,Infinity);
  seek.oninput=()=>manual(+seek.value,Infinity);end.onclick=()=>manual(MAX_STEPS,Infinity);
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'reflex-forge'}));
  expand.onclick=()=>{
    const big=bench.classList.toggle('expanded');document.body.classList.toggle('big-lab',big);
    attr(expand,big?t('Collapse','收起'):t('Expand','展开'));
  };
  for(const mode of ['draw','erase'])$('.rf-'+mode).onclick=()=>{
    hideSheet();stop();tool=mode===tool?'':mode;draft=origin=null;refresh();drawFrame();
  };
  function coords(e){
    const b=canvas.getBoundingClientRect();
    return {x:bound((e.clientX-b.left)*800/b.width,0,800),y:bound((e.clientY-b.top)*500/b.height,0,500)};
  }
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||(!tool&&e.button!==2)||!sheet.hidden)return;
    const p=coords(e);
    if(tool==='erase'||e.button===2){
      const i=walls.findIndex(o=>p.x>=o.x&&p.x<=o.x+o.w&&p.y>=o.y&&p.y<=o.y+o.h);
      if(i>=0){custom=walls=walls.filter((_,j)=>i!==j);start()}
      return;
    }
    if(walls.length>=24){set(hud,t('Erase a wall first','先擦除一面墙'));return}
    origin=p;dragId=e.pointerId;canvas.setPointerCapture(dragId);
  };
  canvas.onpointermove=e=>{
    if(!origin||dragId!==e.pointerId)return;
    const p=coords(e);
    draft={x:Math.min(p.x,origin.x),y:Math.min(p.y,origin.y),w:Math.abs(p.x-origin.x),h:Math.abs(p.y-origin.y)};
    drawFrame();
  };
  canvas.onpointerup=e=>{
    if(!origin||dragId!==e.pointerId)return;
    canvas.onpointermove(e);
    const w=draft;draft=origin=null;
    if(w&&w.w>=14&&w.h>=14){
      const rect=Object.fromEntries(Object.entries(w).map(([k,v])=>[k,Math.round(v)]));
      custom=walls=[...walls,{id:'user-'+Date.now(),...rect,userAdded:true}];
      start();
    }else{drawFrame();set(hud,t('Draw at least 14 × 14 px','至少画 14 × 14 像素'))}
  };
  canvas.onpointercancel=()=>{draft=origin=null;drawFrame()};
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(timer);
    if(playing&&!document.hidden){credit=0;clock=performance.now();timer=requestAnimationFrame(frame)}
  },{signal});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    if(!sheet.hidden)hideSheet();
    else if(tool){tool='';draft=origin=null;refresh();drawFrame()}
    else if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  const shortNames={'lab-final':'Lab A','lab-swing':'Lab B','lab-start':t('Draft','Lab 初稿'),gen0:t('Gen 0','第 0 代')};
  const ro=new ResizeObserver(()=>{
    const narrow=$('.stage').clientWidth<400;
    const cargo=$('.pool-scene [value="reflex-forge"]');
    if(cargo)set(cargo,narrow?t('Cargo','吊运'):t('Cargo drone','吊运无人机'));
    for(const o of menu.options)set(o,narrow?shortNames[o.value]:names[o.value]);
    for(const o of seed.options)set(o,(narrow?'':t('Seed ','种子 '))+o.value);
    drawFrame();
  });
  ro.observe(canvas);ro.observe($('.stage'));
  signal.addEventListener('abort',()=>{ro.disconnect();cancelAnimationFrame(timer);document.body.classList.remove('big-lab')},{once:true});
  start(!q.has('rfAt'),+q.get('rfAt')||0,q.has('rfOp')?+q.get('rfOp'):Infinity);
}
