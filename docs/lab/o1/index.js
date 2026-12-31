import {editor} from './editor.js';
import {createScene} from './scene.js';
import {template,jointName,instruments,author} from './display.js';
import {fixed,topIndex} from './guide.js';

function style(path){
  const href=new URL(path,import.meta.url).href;
  if([...document.querySelectorAll('link[rel="stylesheet"]')].some(x=>x.href===href))return;
  const el=document.createElement('link');el.rel='stylesheet';el.href=href;
  document.head.append(el);
}

export function mount(context){
  const {panel,signal,svg,tr:t}=context;
  style('../program-view/style.css');style('./style.css');
  panel.innerHTML=template(t,svg);
  const $=k=>panel.querySelector(k),bench=$('.bench'),status=$('.rv-wait');
  const toggle=$('.toggle'),step=$('.step'),speed=$('.speed select'),reset=$('.reset'),end=$('.rv-end'),resize=$('.enlarge');
  const course=$('.o1-course'),plan=$('.o1-plan'),angle=$('.o1-angle'),joint=$('.o1-joint');
  const direction=$('.o1-dir'),mu=$('.o1-mu'),velocity=$('.o1-speed input'),eye=$('.o1-eye'),rails=$('.o1-rails');
  const previous=$('.o1-prev'),seek=$('.o1-review input');
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  let info,canvas,program,meters,mode='',waiting=true,autoplay=false,loaded=false,failed=false;
  let epoch=0,raf=0,time=0,directionSign=1,heldKey='',pressed=false,frames=[],cursor=0,complete=false,outcome='',limit=0;
  const auto=!matchMedia('(prefers-reduced-motion: reduce)').matches&&new URLSearchParams(location.search).get('play')!=='0';
  const preset=()=>plan.value==='reverse'||plan.value==='change';
  const active=()=>!signal.aborted&&!failed&&loaded;
  const reviewing=()=>cursor<frames.length-1;
  function syncURL(){
    const u=new URL(location.href);
    for(const [k,v,original] of [['course',course.value,'up16'],['o1Plan',plan.value,'test'],
      ['o1Mu',mu.value,'80'],['o1Speed',velocity.value,'40']]){
      if(v===original)u.searchParams.delete(k);else u.searchParams.set(k,v);
    }
    history.replaceState(null,'',u);
    $('.o1-author').href=author+'?course='+course.value;
  }
  function controls(){
    const locked=!active(),done=Boolean(outcome)&&!reviewing(),moving=Boolean(mode);
    bench.dataset.ready=String(!locked&&Boolean(frames.length));
    bench.dataset.done=String(done);bench.dataset.outcome=outcome;bench.dataset.plan=plan.value;
    bench.dataset.course=course.value;
    bench.classList.toggle('playing',moving);
    const name=moving?t('Pause','暂停'):done?t('Rerun','重新运行'):t('Play','运行');
    if(toggle.getAttribute('aria-label')!==name){
      toggle.setAttribute('aria-label',name);
      toggle.innerHTML=svg(moving?'pause':'play')+'<span>'+name+'</span>';
    }
    toggle.disabled=locked||!frames.length;
    step.disabled=locked||waiting||done;
    step.title=t('Stop after one computation','执行到下一个真实停点');
    step.setAttribute('aria-label',t('Step','单步'));
    reset.disabled=locked;
    reset.setAttribute('aria-label',t('Reset','重置'));
    end.disabled=locked||waiting||done||mode==='jump';
    previous.disabled=locked||!cursor||mode==='jump';
    previous.setAttribute('aria-label',t('Previous call','上一次调用'));
    seek.disabled=locked||frames.length<2||mode==='jump';
    seek.max=Math.max(0,frames.length-1);seek.value=cursor;
    $('.o1-review output').textContent=frames.length?(cursor+1)+' / '+frames.length:'—';
    $('.runstate').textContent=failed?t('Error','出错'):locked?t('Loading','加载中'):mode==='jump'?t('Computing','计算中'):
      moving?t('Running','运行中'):reviewing()?t('Inspecting','回看中'):done?t('Complete','已结束'):
      waiting?t('Computing','计算中'):frames[0]?.cycle?t('Paused','已暂停'):t('Ready','就绪');
    resize.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
    const reverse=preset();
    course.disabled=locked||reverse;plan.disabled=locked;
    mu.disabled=velocity.disabled=direction.disabled=locked||reverse;
    const cmd=reverse?(frames[cursor]?.command??(plan.value==='change'?.28:.4)):directionSign*Number(velocity.value)/100;
    direction.textContent=cmd<0?t('← Back','← 后退'):t('Forward →','前进 →');
    direction.title=t('Switch direction. Hold W or S to walk, release to pause.','点击切换方向，按住 W 或 S 行走，松开暂停。');
    $('.o1-speed output').textContent=fixed(Math.abs(cmd),2)+' m/s';
    if(reverse)velocity.value=Math.round(100*Math.abs(cmd));
  }
  function paint(){
    const e=frames[cursor];if(!e)return;
    const reviewingNow=reviewing();
    const final=outcome&&!reviewingNow;
    const cycle=e.cycle;
    bench.dataset.tick=cycle;bench.dataset.clock=e.body.time;
    bench.dataset.cursor=cursor;bench.dataset.event=e.tag;
    bench.dataset.complete=String(complete);
    canvas.pose(e.body,cycle===0);
    meters(e,+joint.value);
    program.paint(frames,cursor,complete);
    const badge=$('.o1-outcome'),message=$('.o1-end');
    badge.textContent=reviewingNow?t('Inspect','回看'):plan.value==='edge'?
      t('Tick ','控制拍 ')+cycle:cycle+' / '+limit;
    message.hidden=!final;
    if(final){
      const result={
        fall:t('Fell','跌倒'),front:t('Reached the course edge','到达前方边界'),back:t('Crossed the rear edge','越过后方边界'),
        cap:t('100 s viewer limit','已达网页时限 100 s'),window:t('No fall in this window','本时窗内未跌倒')
      }[outcome];
      message.textContent=result+' · '+fixed(e.body.time,2)+' s'+(plan.value==='reverse'?t(' / native fell at 4.10 s',' / 原生在 4.10 s 跌倒'):'');
    }
    controls();
  }
  function pause(){
    const wasJump=mode==='jump';
    mode='';autoplay=false;time=0;cancelAnimationFrame(raf);
    if(wasJump)worker.postMessage({type:'pause',epoch});
    controls();
  }
  function fail(error){
    if(signal.aborted||failed)return;
    failed=true;pause();worker.terminate();
    status.hidden=false;
    status.textContent=t('O1 stopped. Verify source access and WebGL 2.','O1 执行中止，请检查源码连接与 WebGL 2。');
    const detail=document.createElement('small');detail.textContent=String(error);status.append(detail);
    const retry=document.createElement('button');retry.textContent=t('Retry','重新加载');retry.onclick=()=>location.reload();
    const original=document.createElement('a');original.textContent=t('Author demo','作者演示')+' ↗';
    original.href=author;original.target='_blank';original.rel='noopener noreferrer';status.append(retry,original);
  }
  function inspect(i){
    if(!active()||!frames[i])return;
    pause();cursor=i;paint();
  }
  function request(type,ticks=1){
    if(!active()||waiting||outcome)return;
    waiting=true;
    worker.postMessage({epoch,type,ticks,command:directionSign*Number(velocity.value)/100});
    controls();
  }
  function loop(now){
    if(!active()||mode!=='play'||waiting||document.hidden)return;
    const byCall=speed.value==='trace',interval=byCall?270:20/Number(speed.value);
    if(!time)time=now-interval;
    const since=Math.min(now-time,110);
    if(now-time<interval-.5){raf=requestAnimationFrame(loop);return}
    const n=byCall?1:Math.min(12,Math.max(1,Math.floor(since/interval)));
    time=byCall?now:Math.max(now-130,time+n*interval);
    request(byCall?'step':'tick',n);
  }
  function schedule(){
    cancelAnimationFrame(raf);
    if(!waiting&&mode==='play'&&active()&&!document.hidden)raf=requestAnimationFrame(loop);
  }
  function start(play){
    pause();
    if(!active())return;
    epoch++;outcome='';frames=[];cursor=0;waiting=true;autoplay=play;
    if(preset()){
      course.value=plan.value==='reverse'?'flat':'up18';
      mu.value=plan.value==='reverse'?'80':'55';directionSign=1;
    }
    const name=course.value;
    canvas.show(info.courses[name],name);
    rails.hidden=!/^(up|down)/.test(name);
    canvas.rails(!rails.hidden&&rails.getAttribute('aria-pressed')==='true');
    syncURL();controls();
    worker.postMessage({type:'reset',epoch,course:name,mu:Number(mu.value)/100,
      schedule:preset()?plan.value:null,edge:plan.value==='edge'});
  }
  function run(){
    if(!active())return;
    if(outcome){start(true);return}
    cursor=Math.max(0,frames.length-1);mode='play';time=0;paint();schedule();
  }
  function walk(){
    if(mode)pause();else run();
  }
  function setup(d){
    info=d;
    const q=new URLSearchParams(location.search);
    course.value=Object.hasOwn(d.courses,q.get('course'))?q.get('course'):'up16';
    const test=q.get('o1Plan');
    plan.value=['edge','reverse','change'].includes(test)?test:'test';
    mu.value=[...mu.options].some(o=>o.value===q.get('o1Mu'))?q.get('o1Mu'):'80';
    velocity.value=/^(2\d|3\d|40)$/.test(q.get('o1Speed'))?q.get('o1Speed'):'40';
    d.robot.joints.forEach((m,i)=>joint.add(new Option(jointName(m,i,t),String(i))));
    joint.value='9';
    canvas=createScene($('.o1-world'),d.visuals,d.robot,signal);
    canvas.joint(+joint.value);
    meters=instruments($,t,d);
    program=editor(context,d,{inspect,pause,joint:()=>+joint.value});
    bench.dataset.jspi=String(d.jspi);
    loaded=true;
    for(const el of bench.querySelectorAll('[disabled]'))el.disabled=false;
    start(auto);
  }
  worker.onmessage=({data:d})=>{
    if(signal.aborted||failed)return;
    try{
      if(d.type==='progress'){
        status.textContent=t('Verifying O1 files ','校验 O1 文件 ')+d.done+' / '+d.total;
      }else if(d.type==='error'){fail(d.message)}
      else if(d.type==='loaded')setup(d);
      else if(d.type==='state'&&d.epoch===epoch){
        waiting=Boolean(d.more);
        if(d.reset){
          limit=plan.value==='reverse'?220:plan.value==='change'?250:d.horizon;
          status.hidden=true;
          if(autoplay)mode='play';autoplay=false;
        }
        frames=d.frames;complete=d.complete;outcome=d.end;cursor=frames.length-1;
        if(outcome||(mode==='jump'&&!d.more))mode='';
        paint();schedule();
      }
    }catch(e){fail(e.message);console.error(e)}
  };
  worker.onerror=e=>fail(e.message||'O1 worker');
  signal.addEventListener('abort',()=>{cancelAnimationFrame(raf);worker.terminate()},{once:true});
  worker.postMessage({type:'init'});
  speed.value=new URLSearchParams(location.search).get('calls')==='1'?'trace':'1';speed.onchange=()=>{time=0;schedule()};
  plan.onchange=()=>{
    if(!preset()&&['reverse','change'].includes(bench.dataset.plan))velocity.value='40';
    start(Boolean(mode));
  };
  course.onchange=mu.onchange=()=>start(Boolean(mode));
  direction.onclick=()=>{directionSign*=-1;controls()};
  velocity.oninput=()=>{controls();syncURL()};
  eye.onclick=()=>{
    const area=$('.o1-diagnose');area.hidden=!area.hidden;eye.setAttribute('aria-pressed',String(!area.hidden));paint();
  };
  rails.onclick=()=>{
    const next=rails.getAttribute('aria-pressed')!=='true';
    rails.setAttribute('aria-pressed',String(next));canvas.rails(next);
  };
  rails.title=t('Hidden rails still affect contacts and depth.','侧栏即使隐藏也参与碰撞与测距。');
  angle.onchange=$('.o1-home').onclick=()=>canvas.view(angle.value);
  joint.onchange=()=>{canvas.joint(+joint.value);paint()};
  $('.o1-mix').onclick=$('.o1-coeff').onclick=()=>{
    const g=frames[cursor]?.gates;
    program.inspectWeights(g?topIndex(g):null);
  };
  seek.oninput=()=>inspect(+seek.value);
  previous.onclick=()=>inspect(cursor-1);
  toggle.onclick=walk;
  step.onclick=()=>{
    pause();
    if(reviewing()){inspect(cursor+1);return}
    request('step');
  };
  end.onclick=()=>{
    pause();
    if(outcome){inspect(frames.length-1);return}
    mode='jump';request('jump');
  };
  reset.onclick=()=>{directionSign=1;start(false)};
  resize.onclick=()=>{
    const open=bench.classList.toggle('expanded');document.body.classList.toggle('big-lab',open);controls();
  };
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'o1'}));
  function release(){
    if(pressed){heldKey='';pressed=false;pause()}
  }
  window.addEventListener('blur',release,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){release()}else{time=0;schedule()}},{signal});
  document.addEventListener('keydown',e=>{
    if(!active()||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.isComposing)return;
    if(e.code==='Escape'&&bench.classList.contains('expanded')){resize.click();return}
    if(e.target.matches('input,select,textarea,[contenteditable]')||e.code==='Space'&&e.target.closest('button,a'))return;
    if(document.querySelector('dialog[open]')||!['Space','KeyW','KeyS','KeyR'].includes(e.code))return;
    const pos=bench.getBoundingClientRect();
    if(pos.bottom<80||pos.top>innerHeight-80)return;
    if(e.code==='Space'){e.preventDefault();walk()}
    else if(e.code==='KeyR'){e.preventDefault();reset.click()}
    else if(!preset()){
      e.preventDefault();heldKey=e.code;pressed=true;directionSign=e.code==='KeyW'?1:-1;
      if(mode==='jump')pause();
      run();
    }
  },{signal});
  document.addEventListener('keyup',e=>{if(e.code===heldKey)release()},{signal});
  controls();
}
