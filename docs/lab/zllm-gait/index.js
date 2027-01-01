import {mountFrame} from '../program-view/view.js';
import {names,sourceURL} from './assets.js';
import {makeLabels,parse,link,fmt,txt,matchScore} from './labels.js';
import {layout,dashboard,steps,landmarks} from './display.js';
import {editor} from './editor.js';
import {trials} from './reference.js';

export function mount(ctx){
  const {panel,signal,tr:t,svg}=ctx,labels=makeLabels(t);
  mountFrame(ctx,{id:'zllm-gait',style:new URL('./style.css',import.meta.url),link:sourceURL,...layout(t,labels)});
  const $=s=>panel.querySelector(s),all=s=>Array.from(panel.querySelectorAll(s)),bench=$('.bench');
  const toggle=$('.toggle'),step=$('.step'),wait=$('.rv-wait'),speed=$('.speed select'),reset=$('.reset');
  const prev=$('.rv-prev'),seek=$('.rv-seek'),end=$('.rv-end'),resize=$('.enlarge'),form=$('.zg-config');
  const eye=$('.zg-eye'),settings=$('.zg-setup'),trial=$('.zg-trial'),jump=$('.zg-advance');
  const meter=dashboard($,t,labels),params=new URLSearchParams(location.search);
  let {options,at}=parse(params);
  let mode='',epoch=0,worker,observer,program,cfg,frame,reference,engine,tab='input',angle='follow';
  let busy=false,ready=false,failed=false,raf=0,clock=0,balance=0,until=0,landmark='',single=false;
  let pendingEye=false,drag=null,rays=false,demand='',fallback='',queued=null;
  const prefersMotion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const autoPlay=params.get('play')==='1'||(params.get('play')!=='0'&&prefersMotion);
  const camera=$('.zg-camera'),frequency=$('.zg-frequency'),plant=$('.zg-plant'),slot=$('.zg-slot');
  const viewport=import('./scene.js').then(({viewport})=>{
    if(signal.aborted)return;
    observer=viewport($('.zg-world'),signal);
    return observer;
  }).catch(e=>{
    fallback=t('The observer needs WebGL 2. Sensor data and scores are still available.',
      '外部视角需要 WebGL 2，仍可查看传感器数据和判定。');
    console.warn(e);
  });
  step.insertAdjacentHTML('afterend',steps(t));
  const increment=$('.zg-stepBy');
  txt($('.program-size'),'C17 · 250 Hz');
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'zllm-gait'}));
  step.setAttribute('aria-label',t('Step','单步'));
  step.title=t('Advance to the next real host operation or selected time increment','执行到下一个宿主调用边界或推进选中时长');
  reset.setAttribute('aria-label',t('Reset','重置'));
  prev.setAttribute('aria-label',t('Recompute to previous complete tick','从头实算到前一个完整控制拍'));
  prev.title=prev.getAttribute('aria-label');
  seek.setAttribute('aria-label',t('Compute to a control tick. Moving back recomputes from reset.',
    '实算至所选控制拍。后退从开局重新计算。'));
  seek.title=seek.getAttribute('aria-label');

  function live(){return ready&&!failed&&!signal.aborted}
  function locationAt(n){history.replaceState(null,'',link(options,n))}
  function controls(){
    const running=!!mode,done=!!frame?.result,locked=!live(),covered=!form.hidden;
    bench.dataset.ready=String(!locked);
    bench.dataset.waiting=String(busy);
    bench.dataset.done=String(done);
    bench.dataset.outcome=!done?'':frame.result.metrics.success?'pass':'fail';
    bench.classList.toggle('playing',running);
    const name=running?t('Pause','暂停'):done?t('Rerun','重新运行'):t('Play','运行');
    if(toggle.getAttribute('aria-label')!==name){
      toggle.innerHTML=svg(running?'pause':'play')+'<span>'+name+'</span>';
      toggle.setAttribute('aria-label',name);
    }
    toggle.disabled=locked||covered;
    reset.disabled=locked||covered;
    step.disabled=end.disabled=locked||covered||done||busy&&!running;
    increment.disabled=locked||covered;
    prev.disabled=locked||covered||!frame||(frame.i===0&&frame.tick<0);
    seek.disabled=locked||covered;
    const rhythm=$('.zg-rhythm');
    if(rhythm)rhythm.disabled=locked||covered||busy||!done;
    settings.disabled=locked||covered;
    trial.disabled=locked||covered;
    jump.disabled=locked||covered||done;
    for(const el of all('[data-version],.zg-angle,.zg-joint,.zg-rays,.zg-eye,.zg-table,[data-monitor]'))el.disabled=locked;
    txt($('.runstate'),failed?t('Error','出错'):locked?t('Loading','加载中'):mode==='play'?t('Running','运行中'):
      running||busy?t('Computing','计算中'):done?t('Complete','已结束'):
      frame?.last==='start'?t('Ready','已就绪'):t('Paused','已暂停'));
    resize.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  function pause(){
    queued=null;mode=demand='';landmark='';cancelAnimationFrame(raf);clock=balance=0;controls();
  }
  function bad(error){
    if(signal.aborted)return;
    pause();failed=true;busy=ready=false;
    wait.hidden=false;wait.textContent=t('Could not run this trial.','此开局无法运行。');
    const info=document.createElement('small');info.textContent=String(error);
    const retry=document.createElement('button');
    retry.textContent=t('Retry','重试');retry.onclick=()=>restart(options);
    wait.append(info,retry);controls();console.error(error);
  }
  function beginWorker(){
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onmessage=e=>message(e.data).catch(bad);
    worker.onerror=e=>bad(e.message||'Worker');
  }
  function effect(label=''){
    const badge=$('.zg-effect');
    txt(badge,label);badge.hidden=!label;
  }
  function note(){
    const type=cfg.camera==='off'?t('camera off','相机关闭'):cfg.camera==='assist'?
      t('visual feedback','视觉反馈'):t('camera log only','相机仅记录');
    txt($('.blurb'),fallback||t(
      'Berkeley Humanoid Lite · native C path in Wasm · '+type+'. Eight MuJoCo steps per decision. Seek recomputes the simulation.',
      'Berkeley Humanoid Lite · C 原程序的 native 分支编译至 Wasm · '+type+'。每拍 8 个 MuJoCo 物理步，拖动进度条会实算。'));
  }
  function paint(){
    if(!frame||!live())return;
    const k=+$('.zg-joint').value;
    const {i,now,last,tick,sub,stamp,result}=frame;
    bench.dataset.phase=frame.status[5];bench.dataset.skill=frame.status[3];
    bench.dataset.tick=i;bench.dataset.clock=now;bench.dataset.event=last;
    bench.dataset.ordinal=tick+1;bench.dataset.sub=sub;
    bench.dataset.obs=stamp.decode??-1;bench.dataset.command=stamp.control??-1;
    bench.dataset.camera=frame.camera.key;bench.dataset.monitor=tab;
    observer?.update(frame,tab==='axes'?k:null,rays);
    meter.render(cfg,frame,tab,reference);
    program.paint(frame,cfg,k,reference,engine,single);
    if(drag==null){
      seek.value=i;
      txt($('.rv-count'),i+' / '+cfg.frames);
    }
    const msg=result?(result.metrics.success?t('Pass','通过'):t('Fail','失败'))+' · '+fmt(result.metrics.distance_m,3)+' m':fallback||
      (mode==='seek'?t('Computing','正在计算')+' · '+fmt(i*100/cfg.frames,1)+'%':'');
    effect(msg);
  }
  function monitor(name){
    tab=name;
    for(const node of all('[data-monitor]'))node.setAttribute('aria-pressed',String(node.dataset.monitor===tab));
    for(const node of all('[data-screen]'))node.hidden=node.dataset.screen!==tab;
  }
  function enlargeEye(on){
    pendingEye=on&&cfg?.camera!=='off';
    eye.setAttribute('aria-pressed',String(pendingEye));
    eye.setAttribute('aria-label',pendingEye?t('Return to free camera','返回自由视角'):eye.title);
    $('.zg-viewport').classList.toggle('zg-closeup',pendingEye);
  }
  function push(msg){
    if(busy||!live())return;
    busy=true;
    worker.postMessage({...msg,epoch});
    controls();
  }
  function pulse(ts){
    if(!mode||!live()||busy)return;
    if(mode==='seek'){push({type:'advance',until,landmark});return}
    if(!clock)clock=ts-16;
    balance=Math.min(48,balance+Math.max(0,ts-clock)*.25*Number(speed.value));
    clock=ts;
    if(balance>=1){
      const n=Math.floor(balance);balance-=n;
      push({type:'advance',until:frame.i+n});
    }else raf=requestAnimationFrame(pulse);
  }
  function play(){
    if(!live())return;
    if(mode){pause();return}
    if(frame.result){restart(options,'play');return}
    program.follow();single=false;
    mode='play';clock=balance=0;
    locationAt(0);
    controls();raf=requestAnimationFrame(pulse);
  }
  function travel(target,event=''){
    if(!live())return;
    pause();
    if(busy){queued=()=>travel(target,event);return}
    program.follow();single=false;
    until=Math.min(cfg.frames,Math.max(0,target));
    landmark=event;
    locationAt(event?0:until);
    if(frame.i>until||(frame.i===until&&frame.tick>=frame.i)){
      restart(options,until?'seek':'',until);return;
    }
    if(frame.i===until&&!event){paint();return}
    mode='seek';controls();raf=requestAnimationFrame(pulse);
  }
  function restart(input,intent='',go=0){
    pause();ready=false;drag=null;busy=true;frame=null;
    if(failed){worker.terminate();beginWorker();failed=false}
    form.hidden=true;settings.setAttribute('aria-expanded','false');
    options=input;epoch++;demand=intent;until=go;
    trial.value=options.name;locationAt(go);
    effect();wait.hidden=false;
    txt(wait,program?t('Initializing a fresh simulation…','重新初始化仿真…'):
      t('Loading C, MuJoCo and NumPy…','加载 C、MuJoCo 与 NumPy…'));
    worker.postMessage({type:'init',epoch,options});controls();
  }
  async function message(data){
    if(signal.aborted||data.epoch!==epoch)return;
    if(data.error)throw Error(data.error+'\n'+data.detail);
    if(data.init){
      const init=data.init;
      if(!program)program=editor(ctx,$,labels,init.program,pause,n=>travel(n));
      cfg=init.cfg;
      reference=trials.find(r=>matchScore(cfg,r));
      engine='MuJoCo 3.17.0 · '+init.key+' · Python '+init.version;
      bench.dataset.engine=init.key;bench.dataset.model=cfg.name;
      bench.dataset.plant=cfg.plant;bench.dataset.eye=cfg.camera;
      seek.max=cfg.frames;jump.innerHTML=landmarks(t,cfg);
      eye.hidden=cfg.camera==='off';
      $('.zg-joint').value='3';
      await (await viewport)?.load(cfg);
      if(signal.aborted||data.epoch!==epoch)return;
      enlargeEye(!!fallback||pendingEye);
      if(!observer)for(const node of all('.zg-angle,.zg-rays'))node.hidden=true;
      wait.hidden=true;ready=true;
      until=Math.min(cfg.frames,until);
      note();
      mode=demand;demand='';
      single=false;
    }
    const deferred=queued;
    queued=null;busy=false;frame=data.frame;
    if(frame.result){
      if(data.rhythmError){
        txt($('.blurb'),t('Could not load the optional SciPy check. ','可选的 SciPy 检查加载失败。')+data.rhythmError);
      }
      const missed=!!landmark&&!data.found;
      pause();monitor('score');
      if(missed)txt($('.blurb'),t('This event did not occur before the trial ended.','本局结束前没有出现该事件。'));
    }else if(mode==='seek'&&(data.found||frame.i>=until)){
      pause();locationAt(frame.i);
    }
    paint();controls();
    if(deferred){deferred();return}
    if(mode)raf=requestAnimationFrame(pulse);
  }
  function advance(){
    if(!live()||frame.result)return;
    pause();
    if(busy){queued=advance;return}
    program.follow();
    const size=+increment.value;
    single=size===0;locationAt(0);
    if(size===0){push({type:'step'});return}
    if(size===1){push({type:'advance',until:frame.i+1});return}
    travel(frame.i+size);
  }
  function closeForm(){
    form.hidden=true;settings.setAttribute('aria-expanded','false');controls();
  }
  settings.onclick=()=>{
    pause();form.hidden=false;settings.setAttribute('aria-expanded','true');
    camera.value=cfg.camera;frequency.value=cfg.fps;slot.value=cfg.phase/1000;plant.value=cfg.plant;
    camera.onchange();
    const p=cfg.params;
    txt($('.zg-conditions'),t('Seed ','种子 ')+cfg.seed+'  ·  '+fmt(p.voltage,2)+' V  ·  µ '+fmt(p.friction,3)+
      '  ·  '+t('Payload ','载荷 ')+fmt(p.payload_kg,3)+' kg  ·  '+t('Bus delay ','总线延迟 ')+fmt(p.bus_delay_us,1)+' µs');
    controls();camera.focus({preventScroll:true});
  };
  camera.onchange=()=>{
    frequency.disabled=camera.value==='off';
    if(frequency.disabled)frequency.value=25;
  };
  form.onsubmit=e=>{
    e.preventDefault();
    closeForm();
    restart({name:cfg.name,camera:camera.value,plant:plant.value,slot:+slot.value,fps:+frequency.value});
  };
  $('.zg-default').onclick=()=>{closeForm();restart({name:cfg.name})};
  $('.zg-dismiss').onclick=closeForm;
  for(const button of all('[data-monitor]'))button.onclick=()=>{monitor(button.dataset.monitor);paint()};
  $('.rv-guide').addEventListener('click',e=>{
    if(e.target.closest('.zg-rhythm')&&live()&&!busy&&frame?.result){
      pause();txt($('.zg-rhythm'),t('Loading SciPy…','加载 SciPy…'));
      push({type:'rhythm'});
    }
  },{signal});
  $('.zg-table').onclick=()=>program?.explain(tab);
  $('.zg-joint').onchange=paint;
  $('.zg-bars').onclick=e=>{
    const area=e.target.getBoundingClientRect();
    $('.zg-joint').value=String(Math.max(0,Math.min(21,Math.floor(22*(e.clientX-area.left)/area.width))));
    paint();
  };
  eye.onclick=()=>enlargeEye(!pendingEye);
  $('.zg-angle').onchange=e=>{angle=e.target.value;enlargeEye(false);observer?.view(angle)};
  $('.zg-rays').onclick=e=>{
    rays=!rays;e.currentTarget.setAttribute('aria-pressed',String(rays));enlargeEye(false);paint();
  };
  trial.onchange=()=>{
    monitor('input');restart({name:trial.value},mode==='play'?'play':'');
  };
  jump.onchange=()=>{if(jump.value)travel(cfg.frames,jump.value);jump.value=''};
  seek.oninput=()=>{
    drag=+seek.value;pause();txt($('.rv-count'),'→ '+fmt(drag*.004,3)+' s');
  };
  seek.onchange=()=>{const target=+seek.value;drag=null;travel(target)};
  prev.onclick=()=>travel(frame.tick>=frame.i?frame.i:frame.i-1);
  step.onclick=advance;
  end.onclick=()=>travel(cfg.frames);
  reset.onclick=()=>{monitor('input');restart(options)};
  toggle.onclick=play;
  resize.onclick=()=>{
    const wide=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',wide);controls();
  };
  $('.notes').addEventListener('click',pause);
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||!live())return;
    if(e.key==='Escape'){
      if(!form.hidden)closeForm();
      else if(pendingEye)enlargeEye(false);
      else if(bench.classList.contains('expanded'))resize.click();
      return;
    }
    if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||!form.hidden||
      /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(e.target.tagName))return;
    const area=bench.getBoundingClientRect();
    if(area.bottom<100||area.top>innerHeight-80)return;
    if(e.code==='Space'){e.preventDefault();play()}
    else if(e.code==='KeyR')reset.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause()},{signal});
  const width=new ResizeObserver(([{contentRect}])=>{
    meter.setWidth(contentRect.width);
    const item=$('.walking-picker option[value="zllm-gait"]');
    if(item)item.label=contentRect.width<421?'zLLM':item.textContent;
    if(frame&&live())meter.render(cfg,frame,tab,reference);
  });
  width.observe($('.zg-viewport'));
  signal.addEventListener('abort',()=>{
    width.disconnect();cancelAnimationFrame(raf);worker?.terminate();
    if(bench.classList.contains('expanded'))document.body.classList.remove('big-lab');
  },{once:true});
  beginWorker();monitor('input');
  restart(options,at?'seek':autoPlay?'play':'',at);
}
