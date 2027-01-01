import {mountFrame} from '../program-view/view.js';
import {program,Hardware,core,fileLink,terms} from './assets.js';
import {programPane} from './program.js';
import {arena} from './scene.js';
import {layout,settings,meter,id} from './layout.js';
import {archive,profile,params,writeURL,txt,sprint,PY,stepCount} from './trial.js';

export function mount(ctx){
  const {panel,signal,svg,tr:t}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s),$$=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),wait=$('.rv-wait'),stage=$('.dz-world'),alert=$('.dz-alert');
  const toggle=$('.toggle'),reset=$('.reset'),step=$('.step'),speed=$('.speed select');
  const jump=$('.dz-jump'),expand=$('.enlarge'),joint=$('.dz-joint'),cam=$('.dz-camera');
  const seek=$('.rv-seek'),clock=$('.rv-count'),end=$('.rv-end'),prev=$('.rv-prev');
  const extra=document.createElement('button');
  extra.className='dz-advance';extra.textContent='+5 ms';extra.title=t('Next MuJoCo solve','下次物理求解');
  step.after(extra);
  const beat=document.createElement('button');
  beat.className='dz-next';beat.textContent=t('Tick','一拍');beat.title=t('Finish one controller tick','完成一个控制周期');
  extra.after(beat);
  const stepText=step.querySelector('span');
  txt(stepText,t('Step line','逐行'));
  const setup=settings(ctx,{pause,choose}),stats=meter(ctx);
  const initial=params(location.search),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let worker,hardware,meta,texts,expected={},scene,editor;
  let trial=sprint,pair=false,number=0,busy=false,current=null,playing=false,request=null;
  let timer=0,zero=0,from=0,drag=false,silent=false,closed=false,lastURL='';
  const live=()=>!closed&&!signal.aborted;
  const ask=msg=>{busy=true;worker.postMessage({...msg,id:number})};
  const onEnd=()=>!!current?.done;
  const notice=msg=>{txt(alert,msg);alert.hidden=!msg};
  const partial=f=>f&&f.stage!=='ready'&&f.stage!=='beat'&&!f.done;

  function save(){
    if(!current||request||playing||silent||!editor||closed)return;
    const f=current.frame;
    const event=partial(f)?editor.count()-1:-1;
    const key=[trial,pair,current.ticks,event].join(':');
    if(lastURL===key)return;
    lastURL=key;
    writeURL(trial,current.ticks,pair,event);
  }
  function pause(){
    clearTimeout(timer);
    playing=false;request=null;
    if(current&&silent){silent=false;paint()}
    notice('');controls();save();
  }
  function controls(){
    const ready=!!current&&!closed,run=playing||!!request,done=onEnd();
    bench.classList.toggle('playing',run);
    const label=run?t('Pause','暂停'):done?t('Rerun','重跑'):t('Run','运行');
    if(toggle.textContent!==label)toggle.innerHTML=svg(run?'pause':'play')+label;
    toggle.disabled=!ready;
    step.disabled=!ready||current.frame.done||!!request;
    extra.disabled=beat.disabled=end.disabled=!ready||done||!!request;
    reset.disabled=!editor||closed;
    for(const e of $$('.dz-trial,.dz-pick,.dz-joint,.dz-camera,.dz-home,.dz-score,.version button'))
      e.disabled=!ready;
    $('.dz-pair').disabled=!ready||!profile(trial).companion;
    prev.disabled=!ready||(!current.ticks&&!partial(current.frame))||!!request;
    seek.disabled=!ready||!!request;
    txt($('.runstate'),closed?t('Stopped','停止'):!ready?t('Loading','加载中'):
      request?t('Computing','计算中'):playing?t('Running','运行中'):done?t('Complete','结束'):t('Paused','已暂停'));
    jump.disabled=!ready||!!request;
  }
  function schedule(){
    clearTimeout(timer);
    if(!live()||busy||!current)return;
    if(request){ask({type:'batch',...request,budget:56});return}
    if(!playing||onEnd())return;
    // Compare simulation time with a local playback origin. Never skip a
    // physics step. Cap each call to keep pause and breakpoints responsive.
    const period=20/Number(speed.value),due=(performance.now()-zero)/period;
    const target=from+Math.floor(due);
    if(target<=current.ticks){
      timer=setTimeout(schedule,Math.max(2,(current.ticks+1-from-due)*period));return;
    }
    const goal=Math.min(target,current.ticks+8);
    ask({type:'batch',mode:'beat',goal,budget:18});
  }
  function play(){
    if(!current)return;
    setup.hide();editor.follow();notice('');
    if(current.done){begin(trial,pair,true);return}
    request=null;silent=false;playing=true;
    zero=performance.now();from=current.ticks;
    controls();schedule();
  }

  function begin(name,dual,start,command=null){
    if(!meta||closed)return;
    clearTimeout(timer);number++;trial=name;pair=!!(dual&&profile(name).companion);
    playing=false;request=command;silent=!!command&&command.event>=0;
    current=null;setup.hide();setup.sync(trial,pair);editor.follow();
    seek.max=String(Math.max(expected[trial]||1,pair?expected[profile(trial).companion]||1:0));
    seek.value='0';
    drag=false;notice(command?t('Recomputing…','重新计算…'):'');
    controls();
    if(!command&&start)playing=true;
    ask({type:'start',name:trial,pair});
  }

  function choose(name,dual){begin(name,dual,!reduced)}
  function go(command,restart=false){
    if(!current||closed)return;
    clearTimeout(timer);setup.hide();editor.follow();
    if(restart){begin(trial,pair,false,command);return}
    playing=false;request=command;
    controls();schedule();
  }
  function next(mode){
    if(!current||onEnd())return;
    go({goal:current.ticks+1,mode});
  }
  function seekTo(goal,event=-1){
    if(!current)return;
    goal=Math.max(0,Math.trunc(goal));
    const command={goal,mode:'beat',event};
    go(command,event>=0||current.ticks>=goal||current.done);
  }
  function visit(index,f){
    // A frame at a tick boundary already includes the final source visit
    // for that tick. To reach a particular visit, restart from its predecessor.
    seekTo(stepCount(f)-1,index);
  }
  function until(file,line){
    go({mode:'until',file,line,goal:3501},current.frame.done);
  }
  function destination(f){
    const p=profile(trial);
    if(p.direction&&(f.ticks<p.pushTick||f.ticks===p.pushTick&&!f.force.some(Boolean)))return [t('To push','跳至推力'),{mode:'beat',goal:p.pushTick,event:-1}];
    if(p.walk||p.turn){
      if(p.round===251&&!p.direction&&!f.off&&!f.arrival&&!f.done)
        return [t('To flight','跳至腾空'),{mode:'flight',goal:3501}];
      if(!f.state[2]&&!f.done)return [t('To brake','跳至刹车'),{mode:'brake',goal:3501}];
    }
    return [t('To score','跳至评分'),{mode:'until',file:'lab/experiments.py',line:59,goal:3501}];
  }
  function paint(){
    if(!current||!scene||!editor||closed)return;
    const f=current.frame;
    scene.show(f,current.other);
    editor.paint(f,Number(joint.value));
    stats.draw(current,meta,Number(joint.value));
    bench.dataset.trial=f.trial;
    bench.dataset.tick=current.ticks;
    bench.dataset.samples=f.samples;
    bench.dataset.phase=f.stage;
    bench.dataset.other=current.other?.samples??'';
    bench.dataset.line=editor.last()?.sourceLine??'';
    bench.dataset.file=editor.last()?.file??'';
    if(!drag){
      const time=Math.max(f.time,current.other?.time||0);
      seek.max=String(current.done?current.ticks:Math.max(+seek.max,current.ticks));
      seek.value=String(current.ticks);
      txt(clock,time.toFixed(3)+' s');
      seek.setAttribute('aria-valuetext',clock.textContent);
    }
    txt(jump,destination(f)[0]+' ↦');
    jump.hidden=f.done;
  }

  function receive(msg){
    if(msg.id!==number||!live())return;
    if(msg.error){fail(msg.error);return}
    if(msg.phase){progress();return}
    if(msg.meta){meta=msg.meta;ready();return}
    busy=false;current=msg;
    if(msg.ready){wait.hidden=true;zero=performance.now();from=0}
    const complete=msg.done||(!msg.ready&&msg.complete);
    if(request&&complete&&request.then&&!msg.done){
      request=request.then;paint();controls();schedule();return;
    }
    if(request&&complete){
      if(['until','flight','brake'].includes(request.mode)&&msg.frame.done&&
        !['c','py','solve'].includes(msg.frame.stage))
        notice(t('Finished before this stop','实验结束前未运行到这里'));
      else notice('');
      request=null;silent=false;
    }
    if(msg.done)playing=false;
    if(!silent)paint();
    controls();save();schedule();
  }

  function fail(msg){
    if(signal.aborted)return;
    closed=true;playing=false;request=null;busy=false;
    clearTimeout(timer);worker?.terminate();worker=null;
    wait.hidden=false;wait.replaceChildren(t('Could not start this trial.','实验无法启动。'));
    const detail=document.createElement('small');detail.textContent=String(msg).slice(0,400);
    const reload=document.createElement('button');
    reload.textContent=t('Reload','重新加载');reload.onclick=()=>location.reload();
    wait.append(detail,reload);controls();
  }
  function progress(){
    if(!live()||hardware?.manual||!wait.hidden&&wait.querySelector('small'))return;
    wait.replaceChildren(meta?t('Assembling the duck','正在装配小鸭'):t('Loading MuJoCo and Zero','正在加载 MuJoCo 与 Zero'));
    const p=document.createElement('span');
    p.textContent=t('Pollen Robotics meshes · ','Pollen Robotics 网格 · ')+(hardware?.meshes.size||0)+' / 38';
    wait.append(p);
    const row=document.createElement('span');
    row.innerHTML='<a target="_blank" rel="noopener noreferrer" href="'+terms+'">'+t('Hardware terms','硬件许可')+' ↗</a>';
    wait.append(row);
  }
  function fallback(msg){
    if(!live())return;
    wait.hidden=false;wait.replaceChildren(t('The simulator needs 38 original Pollen Robotics meshes.','仿真需要 Pollen Robotics 的 38 个原始网格。'));
    const detail=document.createElement('small');
    detail.textContent=msg+' · '+hardware.meshes.size+'/38';
    const link=document.createElement('a');link.href=fileLink;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent=t('Pinned mesh folder','原版网格目录')+' ↗';
    const retry=document.createElement('button');retry.textContent=t('Retry downloads','重新下载');
    retry.onclick=()=>{hardware.manual=false;wait.replaceChildren();fetchMeshes()};
    const pick=document.createElement('button');pick.textContent=t('Choose local .stl files','选择本地 .stl 文件');
    const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='.stl';input.hidden=true;
    pick.onclick=()=>input.click();
    input.onchange=async()=>{
      const bad=await hardware.pick(input.files);
      if(hardware.complete){startEngine();ready()}
      else fallback(bad.length?t('Checksum error · ','校验失败 · ')+bad.join(', '):t('Select the remaining files','请选择剩余网格'));
    };
    wait.append(detail,link,retry,pick,input);
  }
  function startEngine(){
    if(worker||!live())return;
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onerror=e=>fail(e.message||t('Simulation worker failed','仿真线程出现错误'));
    worker.onmessage=({data})=>{try{receive(data)}catch(e){fail(e)}};
    ask({type:'load',meshes:hardware.physical});
  }
  async function fetchMeshes(){
    try{
      progress();
      await hardware.fetch(core,progress);
      if(!live()||!hardware.ready)return;
      startEngine();
      await hardware.fetch(hardware.names,progress);
      if(live()&&hardware.complete)ready();
    }catch(e){fallback(e.message)}
  }
  function ready(){
    if(editor||!live()||!meta||!hardware?.complete)return;
    try{
      const rounds=archive(texts,meta);
      setup.ready(meta,rounds);
      editor=programPane(ctx,texts,meta,rounds,{pause,visit,until});
      scene=arena(stage,texts,hardware.meshes,meta);
      const selected=meta.cases.includes(initial.trial)?initial.trial:sprint;
      const review=initial.tick>0||initial.event>=0;
      begin(selected,initial.pair??profile(selected).test,!review&&!reduced,
        review?{mode:'beat',goal:initial.tick,event:initial.event}:null);
    }catch(e){fail(e)}
  }

  step.onclick=()=>next('line');
  extra.onclick=()=>next('solve');
  beat.onclick=()=>next('beat');
  reset.onclick=()=>begin(trial,pair,false);
  toggle.onclick=()=>playing||request?pause():play();
  speed.onchange=()=>{if(playing){from=current.ticks;zero=performance.now();schedule()}};
  end.onclick=()=>go({mode:'beat',goal:3501});
  jump.onclick=()=>{
    const [,{mode,goal,...other}]=destination(current.frame);
    if(mode==='beat'){
      const then={mode:'until',goal:3501,file:PY,line:81};
      go(current.ticks===goal?then:{mode:'beat',goal,then});
      return;
    }
    go({mode,goal,...other});
  };
  prev.onclick=()=>seekTo(current.ticks-(partial(current.frame)?0:1));
  seek.oninput=()=>{
    if(!drag){pause();drag=true}
    txt(clock,(Number(seek.value)*.02).toFixed(3)+' s');
  };
  seek.onchange=()=>{drag=false;seekTo(+seek.value)};
  joint.onchange=()=>{if(current){pause();editor.follow();paint()}};
  cam.onchange=()=>scene?.preset(cam.value);
  $('.dz-home').onclick=()=>scene?.preset(cam.value);
  $('.dz-score').onclick=$('.dz-lane').onclick=()=>{if(current)setup.summary(current)};
  $$('.dz-lane')[1].onclick=()=>{
    if(!current?.other)return;
    const goal=current.ticks;
    begin(current.other.trial,true,false,{mode:'beat',goal});
  };
  expand.setAttribute('aria-label',t('Expand view','放大视图'));
  expand.onclick=()=>{
    const on=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',on);
    expand.setAttribute('aria-label',on?t('Shrink view','缩小视图'):t('Expand view','放大视图'));
    expand.innerHTML=svg('expand');
    if(on)expand.querySelector('path')?.setAttribute('d','M4 9h5V4M15 4v5h5M4 15h5v5M15 20v-5h5');
  };
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(setup.isOpen())setup.hide();else if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:id}));
  txt($('.blurb'),t('Microduck Zero · Simulation. Try the same backward push at 3.72 s and 3.26 s. Select the second lane to inspect its code.',
    'Microduck Zero · 仿真。对比 3.72 秒与 3.26 秒的同一向后推力。点击第二条赛道的读数可查看其代码。'));
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker?.terminate();scene?.close();closed=true;
    if(bench.classList.contains('expanded'))document.body.classList.remove('big-lab');
  },{once:true});
  controls();progress();
  Promise.all([
    program(signal),
    fetch(new URL('./ticks.json',import.meta.url),{signal}).then(r=>r.ok?r.json():{}).catch(()=>({}))
  ]).then(([source,counts])=>{
    if(!live())return;
    texts=source.texts;expected=counts;
    hardware=new Hardware(texts,signal);
    fetchMeshes();
  }).catch(e=>fail(e));
}
