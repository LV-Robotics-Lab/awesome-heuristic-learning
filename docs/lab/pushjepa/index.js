import {mountFrame} from '../program-view/view.js?v=step6';
import {inspector,actionName,reason} from './inspect.js';
import {editor} from './layout.js';
import {stage} from './scene.js';
import {graphics,readout} from './instrument.js';

const project='https://github.com/lrz8/pushJEPA/tree/fb1cf8e61e3b83928391b2c6e280aa17ee65508e';
const keys=['main','direct','raw','level','stress','stress-raw','stress-level'];
const tuned=s=>[42,10000,10037].includes(s)||s>=20000&&s<20020||s>=30000&&s<30050;
const num=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—';
const choice=(name,title,keys,labels)=>'<select class="'+name+'" aria-label="'+title+'">'+keys.map(
  (k,i)=>'<option value="'+k+'">'+labels[i]+'</option>').join('')+'</select>';
function layout(t){
  return {
    id:'pushjepa',link:project,style:new URL('./style.css',import.meta.url),
    top:'<strong class="pj-title">'+t('Push JEPA','推字')+'</strong>'+
      choice('pj-mode',t('Sensor and policy','感知与策略'),keys,[t('Staging','中间点'),t('Direct','直推'),
        t('Noise','深度噪声'),t('Level','校正深度'),t('Stress','动力学扰动'),t('Stress + noise','扰动＋噪声'),
        t('Stress + level','扰动＋校正')])+
      '<div class="pj-seed"><span>#</span><input aria-label="'+t('Layout seed','布局种子')+
        '" inputmode="numeric" type="text" maxlength="9" autocomplete="off">'+
        '<select aria-label="'+t('Presets','预设开局')+'">'+
          [[42,t('Demo','演示')],[10000,t('First test','首题')],[10037,t('Detour test','绕行对照')],
            [20000,t('Stress test','动力学扰动')],[30000,t('Depth noise','噪声对照')]].map(
              ([n,k])=>'<option value="'+n+'">'+n+' · '+k+'</option>').join('')+'</select></div>',
    html:'<div class="pj-live">'+
      '<div class="pj-scene"><canvas class="pj-world" aria-label="'+t('Orbit the six-axis arm','旋转查看六轴臂')+'"></canvas>'+
        '<div class="pj-hud"><strong></strong><small></small></div>'+
        '<div class="pj-cam">'+choice('pj-angle',t('3D view','立体视角'),['board','full','overhead','tip'],
          [t('Board','桌面'),t('Arm','整臂'),t('Top','俯视'),t('Follow','跟随')])+
          '<button class="pj-guides" aria-pressed="true">'+t('Guides','指引')+'</button></div>'+
        '<button class="pj-custom">'+t('Edit layout','手摆开局')+'</button>'+
        '<button class="pj-one">'+t('Next push','下一推')+' ↦</button>'+
        '<output class="pj-badge"></output></div>'+
      '<div class="pj-meters">'+
      '<button class="pj-scan" title="'+t('Enlarge last wrist image','放大最近的腕部图')+'"><canvas></canvas><span>↗</span></button>'+
      '<div class="pj-input">'+choice('pj-layer',t('Last wrist frame','最近一次腕部图'),['fit','depth','mask'],
        [t('Fit','拟合轮廓'),t('Depth','输入深度'),t('Mask','顶面掩码')])+'<span></span><b></b><small></small></div>'+
      '<div class="pj-judge"><small>'+t('True max · scoring only','真实最大误差 · 仅计分')+'</small><b></b><div></div></div>'+
      '</div></div>'
  };
}

export function mount(ctx){
  const {panel,signal,svg,tr:t}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s);
  const box=$('.bench'),toggle=$('.toggle'),step=$('.step'),end=$('.rv-end'),one=$('.pj-one'),
    seek=$('.rv-seek'),prev=$('.rv-prev'),reset=$('.reset'),speed=$('.speed select'),enlarge=$('.enlarge'),
    wait=$('.rv-wait'),input=$('.pj-seed input'),preset=$('.pj-seed select'),selector=$('.pj-mode'),
    angle=$('.pj-angle'),guides=$('.pj-guides'),scan=$('.pj-scan'),layer=$('.pj-layer');
  const query=new URL(location.href).searchParams;
  const allowed=s=>/^\d{1,9}$/.test(s);
  let seed=allowed(query.get('seed'))?Number(query.get('seed')):42;
  let mode=keys.includes(query.get('depth'))?query.get('depth'):'main';
  if(mode.startsWith('stress')&&!tuned(seed))mode='main';
  const setChoice=()=>{
    input.value=String(seed);preset.value=String(seed);
    selector.value=mode;
    for(const option of selector.options)option.disabled=option.value.startsWith('stress')&&!tuned(seed);
    input.title=t('Enter a layout seed. Stress presets use compiled mass and friction variants.','输入布局种子。压力条件使用已编译的质量和摩擦参数。');
  };
  setChoice();
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const wantsStop=query.get('view')==='raw'||matchMedia('(prefers-reduced-motion: reduce)').matches;
  let model,manual=null;
  let run=wantsStop?'':'auto',busy=true,err=false,historyFrames=[],cursor=-1,id=1,timer=0,ready=false,
    keep=false,viewer,drawInput,marks=true,shot=null;
  const current=()=>historyFrames[cursor],done=()=>!!current()?.data.done,review=()=>cursor<historyFrames.length-1;
  function pause(){run='';keep=false;clearTimeout(timer);buttons()}
  const edit=editor($('.pj-live'),t,data=>worker.postMessage({type:'validate',id,layout:JSON.stringify(data)}));
  const program=inspector(panel,t,pause);
  const notice=message=>{wait.hidden=false;wait.textContent=message};
  function fail(why){
    if(signal.aborted)return;
    clearTimeout(timer);run='';err=true;busy=false;worker.terminate();
    notice(t('Could not load or execute the checked sources.','无法载入或执行已校验的原件。'));
    const msg=document.createElement('small');msg.textContent=String(why).slice(-560);wait.append(msg);
    const link=document.createElement('a');link.href=project;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent=t('Author’s project','查看原项目')+' ↗';wait.append(link);buttons();
  }
  function buttons(){
    const locked=!ready||err||!current(),playing=!!run;
    Object.assign(box.dataset,{ready:String(!locked),playing:String(playing),done:String(done()),pending:String(busy),
      cursor:String(cursor),seed:String(seed),depth:mode});
    box.classList.toggle('playing',playing);
    const label=playing?t('Pause','暂停'):done()?t('Run again','重跑'):t('Play','运行');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
    toggle.setAttribute('aria-label',label);
    toggle.disabled=reset.disabled=preset.disabled=selector.disabled=input.disabled=locked;
    step.disabled=locked||busy||done();end.disabled=locked||done()||run==='end';
    $('.pj-custom').disabled=locked;
    one.disabled=locked||done()||run==='push';
    prev.disabled=seek.disabled=locked||historyFrames.length<2;
    prev.disabled=prev.disabled||cursor===0;
    seek.max=String(Math.max(1,historyFrames.length-1));seek.value=String(Math.max(cursor,0));
    $('.runstate').textContent=err?t('Error','出错'):locked?t('Loading','载入中'):
      done()?t('Complete','已结束'):review()?t('Review','回看'):run==='end'?t('Finishing','计算至终点'):
      run==='push'?t('Pushing','算至推完'):playing?t('Running','执行中'):busy?t('Computing','计算中'):t('Paused','暂停中');
    enlarge.setAttribute('aria-label',box.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  const pieces=[...'JEPA'].map(ch=>{
    const e=document.createElement('span');e.textContent=ch;$('.pj-judge div').append(e);return e;
  });
  function paint(){
    const frame=current();
    if(!frame){buttons();return}
    const d=frame.data;
    Object.assign(box.dataset,{phase:d.phase,tick:String(d.ticks),pushes:String(d.pushes),serial:String(d.serial),
      reason:d.done?d.reason:'',tip:String(frame.pose.tip),capture:String(frame.shot?.seq||0)});
    viewer.draw(frame,marks);
    drawInput(d,frame.shot,layer.value,marks);
    $('.pj-hud strong').textContent=actionName(d,t);
    $('.pj-hud small').textContent=(d.session.manual?t('Custom · ','手摆 · '):'')+num(d.time,3)+' s · '+t('Push ','推送 ')+d.pushes+' / 80';
    const badge=$('.pj-badge');
    badge.textContent=d.done?reason(d.reason,t):frame.pose.tip?t('Contact','杆端接触'):
      d.phase==='hold'?d.k+' / 200':d.phase==='goal'?(d.close?t('Ready to hold','准备验收'):t('Replan','重规划')):'';
    badge.hidden=!badge.textContent;
    $('.rv-count').textContent=d.ticks.toLocaleString()+' '+t('ticks','拍');
    const labels=readout(d,t);
    $('.pj-input span').textContent=labels[0];
    $('.pj-input b').textContent=labels[1];
    $('.pj-input small').textContent=labels[2];
    $('.pj-judge b').textContent=num(d.mx[0])+' mm · '+num(d.mx[1])+'°';
    d.actual.forEach(([x,y,r],i)=>{
      const mm=Math.hypot(x-(-150+i*100),y+115),a=Math.abs(r*180/Math.PI);
      pieces[i].classList.toggle('within',mm<=8&&a<=8);
      pieces[i].classList.toggle('active',d.glyph===i&&!d.done);
      pieces[i].title=num(mm,3)+' mm · '+num(a,3)+'°';
    });
    program.paint(d);
    buttons();
  }
  function schedule(delay){
    clearTimeout(timer);
    if(!run||busy||done()||document.hidden||signal.aborted||err)return;
    timer=setTimeout(()=>advance(run),Math.max(0,delay));
  }
  function advance(action){
    if(busy||err||signal.aborted)return;
    clearTimeout(timer);
    if(review()){
      const p=current().data.pushes;
      if(action==='end')cursor=historyFrames.length-1;
      else if(action==='push'){
        while(review()&&(current().data.pushes<=p||current().data.phase!=='return'))cursor++;
        if(current().data.phase==='return')run='';
      }else cursor++;
      if(done())run='';
      paint();schedule(28/Number(speed.value));return;
    }
    if(done()){run='';buttons();return}
    busy=true;keep=false;
    const s=current().data;
    const stride=action==='auto'?Math.round((s.phase==='motion'&&s.segment===2?20:55)*Number(speed.value)):1200;
    worker.postMessage({type:'next',id,action,stride});buttons();
  }
  function start(action){
    keep=false;run=action;buttons();
    if(!busy)advance(action);
  }
  function restart(play){
    edit.close();clearTimeout(timer);id++;historyFrames=[];cursor=-1;shot=null;
    keep=false;busy=true;run=play?'auto':'';
    notice(t('Sampling the layout and settling contacts…','采样开局，等待接触稳定…'));
    worker.postMessage({type:'reset',id,seed,mode,layout:manual});buttons();
  }
  function change(n,k){
    if(!allowed(String(n))){setChoice();return}
    if(Number(n)!==seed)manual=null;
    seed=Number(n);mode=k.startsWith('stress')&&!tuned(seed)?'main':k;
    setChoice();
    const url=new URL(location.href);
    url.searchParams.set('seed',String(seed));
    if(mode==='main')url.searchParams.delete('depth');else url.searchParams.set('depth',mode);
    history.replaceState(null,'',url);restart(true);
  }
  function onFrame(msg){
    const follow=!review()&&!keep,first=!historyFrames.length;
    if(msg.image)shot=msg.image;
    historyFrames.push({data:msg.data,pose:msg.pose,shot});
    if(first||follow)cursor=historyFrames.length-1;
    if(historyFrames.length>640){
      const j=cursor===0?1:0;
      historyFrames.splice(j,1);if(cursor>j)cursor--;
    }
    busy=false;keep=false;wait.hidden=true;
    if(done()||(run==='push'&&msg.data.phase==='return'))run='';
    paint();
    const delay=run!=='auto'?0:msg.data.event==='tick'?14:
      Math.max(45,(msg.data.phase==='decision'?255:87)/Number(speed.value));
    schedule(delay);
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.id!==id)return;
    try{
      if(m.kind==='error'){fail(m.why);return}
      if(m.kind==='placement'){
        if(!edit.visible)return;
        if(m.error){edit.invalid(m.error);return}
        manual=m.layout;restart(true);return;
      }
      if(m.kind==='progress'){
        notice(({source:t('Verifying Runze Lv’s files','校验 Runze Lv 的公开原件')+' · '+m.count+' / 9',
          library:t('24,120 push predictions verified. Loading Python…','24,120 条接触预测已校验，正在载入 Python…'),
          python:t('Python ready. Checking the model…','Python 已就绪，正在校验模型…'),
          bind:t('Opening the scene and camera…','正在初始化场景和相机…')})[m.phase]);
      }else if(m.kind==='ready'){
        model=m.model;
        viewer=stage($('.pj-world'),m.model,signal);
        drawInput=graphics($('.pj-scan canvas'),m.model,t);
        program.ready(m.info);ready=true;
        if(query.get('view')==='raw')program.set('raw');
      }else if(m.kind==='frame')onFrame(m);
    }catch(e){fail(e)}
  };
  worker.onerror=e=>fail(e.message||'Module worker');
  layer.onchange=()=>{if(current())paint()};
  angle.onchange=()=>viewer?.setView(angle.value);
  scan.onclick=()=>{
    const big=$('.pj-live').classList.toggle('large');
    $('.pj-scan span').textContent=big?'↙':'↗';
    scan.setAttribute('aria-pressed',String(big));
    scan.title=big?t('Shrink wrist image','收起腕部图'):t('Enlarge wrist image','放大腕部图');
  };
  guides.onclick=()=>{
    marks=!marks;guides.setAttribute('aria-pressed',String(marks));if(current())paint();
  };
  $('.pj-custom').onclick=()=>{
    pause();const {initial,sampled}=current().data.session;edit.open(model,initial,sampled);
  };
  input.onchange=()=>{manual=null;change(input.value,mode)};
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
  preset.onchange=()=>{manual=null;change(preset.value,mode)};
  selector.onchange=()=>change(seed,selector.value);
  toggle.onclick=()=>{
    if(run)pause();
    else if(done())restart(true);
    else start('auto');
  };
  step.onclick=()=>{pause();program.set('trace');advance('step')};
  step.setAttribute('aria-label',t('Step','单步'));
  reset.onclick=()=>restart(false);reset.setAttribute('aria-label',t('Reset','重置'));
  end.onclick=()=>start('end');one.onclick=()=>start('push');
  const back=n=>{pause();keep=busy;cursor=Math.min(historyFrames.length-1,Math.max(0,n));paint()};
  seek.oninput=()=>back(+seek.value);prev.onclick=()=>back(cursor-1);prev.setAttribute('aria-label',prev.title);
  seek.title=t('Review up to 640 computed display samples','回看最近 640 个已计算的显示样本');
  enlarge.onclick=()=>{
    document.body.classList.toggle('big-lab',box.classList.toggle('expanded'));buttons();
  };
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'pushjepa'}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0)},{signal});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    if(edit.visible)edit.close();
    else if($('.pj-live').classList.contains('large'))scan.click();
    else if(box.classList.contains('expanded'))enlarge.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker.terminate();historyFrames=[];shot=null;
    document.body.classList.remove('big-lab');
  },{once:true});
  $('.blurb').textContent=t('Runze Lv · Push only. Drag to orbit and click the last depth image to inspect the fit. Try staging vs direct on #10037, or noise vs level on #30000. The simulation runs at 400 Hz and takes one wrist image per decision.',
    'Runze Lv · 只推不抓。拖动旋转，点最近的深度图查看拟合。试试 10037 中间点与直推、30000 噪声与校正。仿真以 400 Hz 积分，每推后重拍。');
  notice(t('Loading Python and the public program…','正在载入 Python 和公开原程序…'));
  buttons();worker.postMessage({type:'load',id,mode,seed});
}
