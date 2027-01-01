import {mountFrame,tag} from '../program-view/view.js?v=survey4';
import {layout,root} from './layout.js';
import {initial,integer,urlFor,source,settings} from './setup-ui.js';
import {limit} from './tape.mjs';
import {stops,project} from './state.mjs';
import {createScene} from './scene.js';
import {sensor} from './sensor.js';
import {editor,text} from './editor.js';
import {label,describe,status} from './events.js';
import {compare} from './compare.js';

const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
const showSeconds=n=>n.toFixed(3)+' s';
export function mount(args){
  const {panel,tr:t,svg,pool,signal}=args;
  mountFrame(args,layout(t,pool,svg));
  const $=s=>panel.querySelector(s),na=s=>$('.na-'+s);
  const bench=$('.bench'),wait=$('.rv-wait'),play=$('.toggle'),step=$('.step'),speed=$('.speed select');
  const reset=$('.reset'),prev=$('.rv-prev'),slider=$('.rv-seek'),end=$('.rv-end'),expand=$('.enlarge');
  const finish=na('result'),clock=na('clock'),velocity=na('speed'),metric=na('metric');
  const compareBtn=na('compare'),cue=na('cue'),cam=na('cam'),hints=na('hints'),setup=na('setup');
  const extra=tag(document.createDocumentFragment(),'button','na-tick','+20 ms');step.after(extra);
  const lbl=$('.na-call b'),opValue=$('.na-call span'),sub=$('.na-call output');
  const motors=Array.from(panel.querySelectorAll('.na-m')).map(e=>({e,out:e.querySelector('output'),small:e.querySelector('small')}));
  const motorName=$('.na-mixer b'),counter=$('.rv-count'),state=$('.runstate');
  const params=new URLSearchParams(location.search);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let worker,requestId=0,trial=0,packet,ops=[],c,policy,input,cfg,code,sky;
  let playing=false,fail=false,ready=false,busy=false,modal='',pending=null,high=0;
  let raf=0,then=0,credits=0,marks=[],dwell=0,landmarks=false;
  let enabled=params.get('navHint')!=='0';
  const sensorPanel=sensor(panel,t),ed=editor(args,pause,seekOp);
  const comparePanel=compare(panel,t,signal,overlay,start);
  const menu=settings(panel,t,overlay,start);
  const ctrl=[play,step,prev,slider,end,extra,compareBtn,cue,na('screen'),cam,hints];
  let playingIcon=null;
  const atEnd=()=>!!c?.status;
  const linkArgs=()=>c?{navAt:c.t,navOp:c.complete?null:c.i+1}:{};
  function address(visit=null){
    if(!input||signal.aborted)return;
    const extra=visit??(!playing?linkArgs():{});
    const url=urlFor(input,extra,cam.value,enabled);
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
  function planLabel(){
    press(hints,enabled);
    text(hints,enabled?t('Hide plan','隐藏规划'):t('Show plan','显示规划'));
  }
  function sync(){
    if(signal.aborted)return;
    const active=ready&&!fail&&!modal;
    const done=atEnd();
    const icon=playing?'pause':'play';
    const name=playing?t('Pause','暂停'):done?t('Rerun','重跑'):t('Play','运行');
    if(playingIcon!==name){
      play.innerHTML=svg(icon)+'<span>'+name+'</span>';play.setAttribute('aria-label',name);
      playingIcon=name;
    }
    bench.classList.toggle('playing',playing);
    bench.dataset.ready=String(ready&&!fail);
    bench.dataset.done=String(done);
    for(const b of ctrl)b.disabled=!active;
    reset.disabled=!input||!!modal;
    setup.disabled=!input||!!modal;
    if(active){
      for(const b of [step,extra,cue])b.disabled=busy||done;
      prev.disabled=busy||(!c?.t&&c?.i<=0);
      slider.disabled=busy&&!playing||!high;
      end.disabled=busy||done;
      compareBtn.disabled=busy;
      na('screen').disabled=busy;
    }
    if(busy&&!playing)play.disabled=true;
    text(state,fail?t('Failed','失败'):!ready?t('Loading','加载中'):done?t('Complete','完成'):
      playing?t('Running','运行中'):busy?t('Computing','计算中'):t('Paused','已暂停'));
    text(compareBtn,t('Compare','对比'));
    planLabel();
  }
  function pause(update=true){
    cancelAnimationFrame(raf);raf=0;playing=false;credits=then=dwell=0;marks=[];
    landmarks=false;
    // Do not move the highlight after a pause. The worker can already be one
    // packet ahead of the painted state. Invalidate that reply only and let
    // the next manual action read its exact tick from the worker's tape.
    if(busy&&pending?.play){++requestId;pending=null;busy=false}
    if(update)address();sync();
  }
  function error(message){
    if(signal.aborted)return;
    fail=true;ready=false;busy=false;pause(false);
    wait.hidden=false;
    wait.textContent=t('This flight could not start.','本次飞行无法启动。');
    tag(wait,'small','',String(message));
    tag(wait,'button','',t('Try again','重试')).onclick=()=>start(input,false);
  }
  function setWait(message=''){wait.hidden=!message;text(wait,message)}
  function overlay(name){
    if(name)pause();
    if(modal==='match')comparePanel.stop();
    sensorPanel.open(name==='sensor');
    na('match').hidden=name!=='match';na('form').hidden=name!=='form';
    setup.setAttribute('aria-expanded',String(name==='form'));
    compareBtn.setAttribute('aria-expanded',String(name==='match'));
    modal=name;sync();
  }
  function update(){
    if(!c||signal.aborted)return;
    sky.render(c);
    sensorPanel.paint(c);
    const {t:k,i,e,pose:p,status:result,actor,cfg:config}=c;
    Object.assign(bench.dataset,{tick:k,op:i+1,step:e?.key||'',pilot:input.model,task:input.mode,actor,
      samples:e?.step||0,trials:c.count,verdict:result,time:c.time.toFixed(3)});
    text(clock,showSeconds(c.time));
    text(velocity,(c.tracking&&actor?c.target[7]:p[7]).toFixed(2)+' m/s');
    text(metric,c.nav?t('Goal ','距终点 ')+c.metric.toFixed(2)+' m':
      c.tracking?t('Visible ','可见率 ')+c.metric.toFixed(1)+'%':t('Mapped ','覆盖 ')+c.metric.toFixed(2)+'%');
    finish.hidden=!result;finish.dataset.ok=String(result===1||c.tracking&&result===3);
    text(finish,status(t,config.task,result));
    const motor=c.motor[actor],desired=c.cmd[actor];
    text(motorName,c.tracking?actor?t('Target','目标机'):t('Follower','追踪机'):t('Actual','实际值'));
    for(let j=0;j<4;j++){
      const {e:row,out,small}=motors[j];
      const reading=motor?.[j],command=desired?.[j];
      text(out,Number.isFinite(reading)?String(Math.round(reading)):'—');
      text(small,Number.isFinite(command)?'↑ '+Math.round(command):'—');
      row.style.setProperty('--rpm',Math.max(0,Math.min(100,(reading||0)/350))+'%');
      row.style.setProperty('--req',Number.isFinite(command)?Math.max(0,Math.min(99,command/350))+'%':'-3px');
      row.title=t('Actual · requested rpm','实测 · 请求转速')+'   '+out.textContent+' / '+small.textContent;
    }
    text(lbl,e?label(t,e.key):t('Ready','就绪'));
    text(opValue,e?describe(e,t):t('State → command → rotors','观测 → 动作 → 旋翼'));
    opValue.title=opValue.textContent;
    text(sub,'#'+k+' · '+Math.max(0,i+1)+'/'+ops.length);
    if(!slider.matches(':active')){
      slider.max=String(high);slider.value=String(c.t);
    }
    text(counter,'#'+k+' / '+high);
    slider.setAttribute('aria-valuetext',showSeconds(c.time));
    ed.draw(c,policy);
    sync();
  }
  function paint(j){
    if(!packet)return;
    c=project(packet,ops,Math.min(j,ops.length-1));update();
  }
  function seekOp(j){
    if(!packet||!ops.length||busy&&!pending?.play)return;
    pause(false);ed.live();paint(Math.max(0,Math.min(ops.length-1,j)));address();
  }
  // A slow first decision exposes the sensor, several actual iterations and
  // the first motor update. The main run then displays completed 20 ms ticks.
  function tour(){
    if(!ops.length)return [];
    const at=key=>ops.findIndex(e=>!e.actor&&e.key===key);
    const list=[];
    const add=(i,ms)=>{if(i>=0&&i<ops.length)list.push([i,ms])};
    const tracking=cfg.task===1,ex=cfg.task===3;
    if(tracking){
      add(ops.findIndex(e=>e.key==='escape'),360);
      add(at('measurement'),450);add(at('sightline'),420);
    }else if(ex){add(at('aim'),510);add(at('filtered'),320)}
    else{
      add(Math.max(...['scan','grid','image','obstacles'].map(at)),550);
      add(Math.max(...['stride','remember','horizon'].map(at)),360);
      if(at('score')!==-1){
        const indices=ops.map((e,i)=>e.key==='score'?i:-1).filter(i=>i>=0);
        for(const p of [0,.16,.37,.6,.82])add(indices[Math.floor(indices.length*p)],130);
        add(indices.at(-1),470);
      }else add(Math.max(at('lead'),at('pan')),400);
    }
    add(at('ref'),310);add(at('mix'),420);add(at('plant'),310);add(ops.length-1,80);
    return list.sort((a,b)=>a[0]-b[0]).filter(([i],j,a)=>j===0||a[j-1][0]!==i);
  }
  function nextFrame(){
    if(!raf&&playing&&!busy&&!document.hidden&&!signal.aborted)raf=requestAnimationFrame(stepFrame);
  }
  function stepFrame(timestamp){
    raf=0;
    if(!playing||busy||!c||signal.aborted)return;
    const delta=then?Math.min(170,Math.max(0,timestamp-then)):0;then=timestamp;
    if(dwell>0){dwell-=delta*(+speed.value);if(dwell>0){nextFrame();return}}
    if(marks.length){
      const [j,ms]=marks.shift();paint(j);dwell=ms;nextFrame();return;
    }
    if(!c.complete){paint(Infinity);nextFrame();return}
    if(atEnd()){pause(false);return}
    credits+=delta*(+speed.value)/20;
    const batch=landmarks?1:Math.min(15,Math.floor(credits));
    if(!batch){nextFrame();return}
    credits=Math.min(5,Math.max(0,credits-batch));
    request(c.t+batch,{play:true,tour:landmarks});landmarks=false;
  }
  function resume(){
    if(!ready||busy||modal)return;
    ed.live();
    if(atEnd()){start(input,true);return}
    playing=true;then=credits=0;landmarks=c?.t===0;
    sync();address();nextFrame();
  }
  function received({data:r}){
    if(signal.aborted||r.id!==requestId||r.trial!==trial)return;
    if(r.error){error(r.error);return}
    if(r.busy){setWait(t('Simulating ','正在计算 ')+r.time.toFixed(2)+' s');return}
    const req=pending;pending=null;busy=false;
    if(r.cfg){
      cfg=r.cfg;code=r.code;
      sky.configure(r.geometry,r.view.frame,cfg);
      ed.prepare(code);
      ready=true;
    }
    setWait();
    packet={...r,cfg};delete packet.geometry;delete packet.code;
    high=Math.max(high,r.view.t);
    ops=stops(r.view,code);
    if(req.tour&&playing)marks=tour();
    const idx=marks.length?marks.shift():null;
    if(idx)dwell=idx[1];
    const cursor=r.hit>=0?r.hit:req.op??Infinity;
    paint(idx?idx[0]:cursor);
    if(req.focus)ed.show(req.focus,req.focus==='raw'?null:undefined);
    if(req.cue&&r.hit<0)text(opValue,t('No later match','此后未触发'));
    if(atEnd())pause(false);
    if(!playing&&!req.initial)address();
    if(req.auto&&!atEnd()&&!modal)resume();
    else nextFrame();
  }
  function request(tick,opts={}){
    if(signal.aborted||busy)return;
    busy=true;pending=opts;
    const msg={trial,id:++requestId,at:tick,cue:opts.cue};
    if(opts.initial)msg.config=input;
    worker.postMessage(msg);
    if(!opts.play)sync();
  }
  function start(config,auto=false,tick=0,op=Infinity,first=false){
    if(!sky||signal.aborted)return;
    pause(false);overlay('');
    if(busy||fail){worker?.terminate();worker=null}
    if(!worker){
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onmessage=e=>{try{received(e)}catch(ex){error(ex.message);console.error(ex)}};
      worker.onerror=e=>error(e.message||'Flight worker');
    }
    input=config;policy=source(input);menu.apply(input);
    sky.camera(cam.value);sky.setHints(enabled);
    fail=false;ready=false;busy=false;c=null;packet=null;high=0;++trial;
    const link=$('.original-link');link.href=root+policy;
    text($('.program-size'),(config.model==='compact'?'Compact':'Perf')+' · 50 Hz');
    text($('.blurb'),sceneText(t,config));
    if(!first)address(tick?{navAt:tick}:{});
    setWait(t('Building the flight scene…','正在生成飞行场景…'));
    request(tick,{initial:true,auto,op,focus:first&&['raw','guide'].includes(params.get('view'))?params.get('view'):null,
      cue:first?params.get('navCue'):null});
  }
  function manual(at,opts={}){
    if(!ready||busy&&!pending?.play||signal.aborted)return;
    pause(false);ed.live();request(at,opts);
  }
  play.onclick=()=>playing?pause():resume();
  prev.onclick=()=>{if(c.i>0)seekOp(c.i-1);else if(c.t)manual(c.t-1)};
  step.onclick=()=>{if(!c.complete)seekOp(c.i+1);else manual(c.t+1,{op:0})};
  reset.onclick=()=>start(input,false);
  extra.onclick=()=>manual(c.t+1);
  end.onclick=()=>manual(limit);
  slider.onpointerdown=()=>pause(false);
  slider.onchange=()=>manual(Number(slider.value));
  cue.onchange=()=>{const key=cue.value;cue.value='';if(key)manual(c.t+1,{cue:key})};
  speed.onchange=()=>{then=credits=0};
  compareBtn.onclick=()=>comparePanel.begin(input);
  na('leave').onclick=()=>overlay('');
  na('dismiss').onclick=()=>overlay('');
  na('screen').onclick=()=>overlay('sensor');
  na('back').onclick=()=>overlay('');
  cam.onchange=()=>{sky.camera(cam.value);address()};
  hints.onclick=()=>{enabled=!enabled;sky.setHints(enabled);planLabel();address()};
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'flight-lab'}));
  expand.onclick=()=>document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(raf);raf=0;then=0;nextFrame();
  },{signal});
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.key!=='Escape')return;
    if(modal)overlay('');
    else if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    worker?.terminate();cancelAnimationFrame(raf);document.body.classList.remove('big-lab');
  },{once:true});
  if([...cam.options].some(o=>o.value===params.get('navCam')))cam.value=params.get('navCam');
  try{sky=createScene(na('field'),signal)}
  catch(ex){error(ex.message);return}
  const auto=!reduced&&!['navAt','navCue','navOp','calls','view'].some(a=>params.has(a));
  start(initial(params),auto,integer(params.get('navAt'),limit),params.has('navOp')?Math.max(0,integer(params.get('navOp'))-1):Infinity,true);
}

function sceneText(t,input){
  if(input.mode==='tracking')return t('The pursuer reads a delayed estimate. Jump to a lost update to see it extrapolate.',
    '追踪机读取带延迟的目标估计。跳到“未收到更新”，看它如何外推。');
  if(input.mode.startsWith('static'))return t('Follow the teal route to the green ring. Click the sensor view to inspect the measurements.',
    '沿青色路线飞向绿色终点。点开左上角查看传感器测量。');
  if(input.mode.startsWith('dynamic'))return t('Dodge the orange columns. Try “LiDAR vs depth” under the map button, then compare the four flights.',
    '避开橙色移动柱。点地图按钮选“雷达与深度”，再对比四次飞行。');
  return t('Find 95% of the reachable space. Compare the two depth pilots on Rooms.','探明 95% 的可达空间。在房间地图对比两套深度相机飞控。');
}
