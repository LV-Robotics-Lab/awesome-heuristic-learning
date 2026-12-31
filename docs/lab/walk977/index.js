import {css,layout,experiment} from './layout.js';
import {sceneView} from './scene.js';
import {guide} from './guide.js';
import {readouts} from './readouts.js';
import {historyOf} from './history.js';

export function mount({panel,signal,svg,tr:t,pretty}){
  css(new URL('../program-view/style.css',import.meta.url));css(new URL('./style.css',import.meta.url));
  panel.innerHTML=layout(t,svg,experiment(t));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),waiting=$('.rv-wait'),seek=$('.rv-seek'),speed=$('.speed select');
  const toggle=$('.toggle'),step=$('.step'),prev=$('.rv-prev'),reset=$('.reset'),end=$('.rv-end');
  const jump=$('.w-jump'),expand=$('.enlarge'),camera=$('.w-camera'),home=$('.w-home');
  const settings={walker:$('.w-walker'),shove:$('.w-shove'),seconds:$('.w-seconds')};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const world=sceneView($('.w-model'),signal);
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const ui={$,all,pretty,t,pause,inspect,signal};
  const trace=guide(ui),hud=readouts(ui);
  let session=0,ready=false,failed=false,waitingFor='',info,config,init,log,s;
  let intent='',timer=0,live=true;
  const set=(node,value)=>{if(node.textContent!==value)node.textContent=value};
  const equals=(index)=>index===s?.index;
  function wait(message){waiting.hidden=!message;waiting.textContent=message}
  function fail(message){
    if(failed||signal.aborted)return;
    clearTimeout(timer);ready=false;failed=true;intent='';waitingFor='';
    wait(t('Execution stopped. Verify access to both source files.','执行已中止，请检查两份原始程序是否可访问。'));
    const reason=document.createElement('small');reason.textContent=message;
    const retry=document.createElement('button');retry.textContent=t('Retry','重试');retry.onclick=()=>location.reload();
    waiting.append(reason,retry);controls();
  }
  function controls(){
    const run=['play','end','push'].includes(intent),lock=!ready||failed||!s;
    const done=!!s?.done;
    const behind=!!s&&!live&&s.index<log.size-1;
    bench.classList.toggle('playing',run);
    bench.dataset.ready=String(!lock);bench.dataset.done=String(done);
    bench.dataset.cursor=s?.index??-1;bench.dataset.op=s?.op||'';
    bench.dataset.time=s?.time??0;bench.dataset.steps=s?.steps??0;
    bench.dataset.intent=intent;bench.dataset.busy=waitingFor;
    const name=run?t('Pause','暂停'):done?t('Rerun','重新运行'):t('Play','运行');
    if(toggle.getAttribute('aria-label')!==name){
      toggle.innerHTML=svg(run?'pause':'play')+'<span>'+name+'</span>';
      toggle.setAttribute('aria-label',name);
    }
    step.setAttribute('aria-label',t('Step','单步'));reset.setAttribute('aria-label',t('Reset','重置'));
    prev.setAttribute('aria-label',prev.title);
    toggle.disabled=reset.disabled=lock;step.disabled=lock||done||!!waitingFor;
    end.disabled=lock||done||intent==='end';prev.disabled=lock||s.index<1;
    jump.hidden=!config?.shove;
    jump.disabled=lock||intent==='push'||(done&&log.push==null);
    for(const pick of Object.values(settings))pick.disabled=lock;
    camera.disabled=home.disabled=lock;
    seek.disabled=lock||log.size<2;seek.max=Math.max(0,(log?.size||0)-1);seek.value=s?.index??0;
    set($('.rv-count'),s?(s.index+1)+' / '+log.size:'—');
    set($('.runstate'),failed?t('Error','出错'):lock?t('Loading','加载中'):
      intent==='end'?t('Finishing','运行中'):intent==='push'?t('To push','到横推'):run?t('Running','运行中'):
      done?t('Complete','已完成'):waitingFor?t('Computing','计算中'):behind?t('Review','回看中'):
      s.op==='load'?t('Ready','就绪'):t('Paused','已暂停'));
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  function paint(at){
    s=log.at(at);
    if(s.done)intent='';
    bench.classList.toggle('w-decode',s.op==='params');
    if(s.op!=='params')world.render(s,log.trail);
    hud.paint(s);trace.paint(s,init);controls();
  }
  function inspect(i){
    if(!ready||i<0||i>=log.size)return;
    pause();live=i===log.size-1;paint(i);
  }
  function pause(){
    clearTimeout(timer);
    intent='';live=false;controls();
  }
  function start(action=''){
    if(!info||failed)return;
    clearTimeout(timer);
    intent=action;session++;ready=false;live=true;log=null;s=null;waitingFor='start';
    config={robot:settings.walker.value,shove:+settings.shove.value,seconds:+settings.seconds.value};
    const url=new URL(location.href);
    for(const [key,picker] of Object.entries(settings))url.searchParams.set(key,picker.value);
    if(url.href!==location.href)history.replaceState(null,'',url);
    hud.close();controls();
    wait(t('Loading the MuJoCo model…','正在载入 MuJoCo 模型…'));
    worker.postMessage({type:'start',seq:session,config});
  }
  function pace(){
    const lines=speed.value==='trace';
    const rate=Number(speed.value)||1;
    // Expose each expression on the first call. Faster motion after that
    // can group ticks, but the underlying generator still records every visit.
    const one=intent==='step'||intent==='play'&&(lines||(s.steps===0&&s.op!=='advance'));
    return {one,count:one?1:intent==='play'?Math.max(1,Math.round(rate*11)):112,
      delay:intent==='play'?(one?Math.round(270/rate):20):0};
  }
  function schedule(){
    clearTimeout(timer);
    if(!intent||waitingFor||!ready||document.hidden||s.done)return;
    timer=setTimeout(advance,pace().delay);
  }
  function advance(){
    clearTimeout(timer);
    if(!intent||waitingFor||!ready||s.done||signal.aborted)return;
    const {one,count}=pace();
    if(!live||one){
      const next=log.findNext(s,one?'single':intent,count);
      if(next>=0){
        live=next===log.size-1||(!one&&next===log.latest);
        if(intent==='step'||intent==='push'&&next===log.push)intent='';
        paint(next);schedule();return;
      }
    }
    if(log.finished){
      paint(log.size-1);return;
    }
    waitingFor=intent;live=true;
    worker.postMessage({seq:session,type:'run',count,one,push:intent==='push'});
    controls();
  }
  function play(mode){
    if(!ready)return;
    if(s.done&&mode==='play'){start(mode);return}
    hud.close();
    if(mode==='push'&&log.push!=null){inspect(log.push);return}
    if(s.done)return;
    intent=mode;controls();advance();
  }
  worker.onmessage=async({data:d})=>{
    if(signal.aborted||failed||d.seq!=null&&d.seq!==session)return;
    try{
      if(d.type==='error'){fail(d.message);return}
      if(d.type==='boot'){
        info=d.info;trace.generate(info.src);
        start(reduced?'':'play');return;
      }
      if(d.type==='start'){
        init=d.init;
        await world.load(config.robot,init,info.spec[config.robot]);
        if(signal.aborted||d.seq!==session)return;
        log=historyOf(init);
        hud.reset(init,config,{...info.src,folder:info.spec[config.robot].folder});
        ready=true;waitingFor='';wait('');paint(1);schedule();return;
      }
      if(d.type!=='run')return;
      const requested=waitingFor;waitingFor='';
      log.append(d.packet);
      // A paused user keeps exactly the pose and the operation they saw.
      // Any in-flight computation is available for explicit inspection.
      if(!intent||requested!==intent||!live){live=false;controls();schedule();return}
      const end=log.size-1;
      const tickView=intent==='play'&&d.packet.rows.length>1;
      const pos=tickView&&log.latest>=0?log.latest:end;
      if(intent==='step'||intent==='push'&&log.push!=null)intent='';
      if(!equals(pos))paint(pos);else controls();
      schedule();
    }catch(e){fail(e.message)}
  };
  worker.onerror=e=>fail(e.message||t('Simulation worker failed','仿真线程遇到错误'));
  const q=new URL(location.href).searchParams;
  for(const [name,pick] of Object.entries(settings)){
    const option=[...pick.options].find(o=>o.value===q.get(name));
    pick.value=option?.value??(name==='seconds'?'20':pick.options[0].value);
    pick.onchange=()=>start(reduced?'':'play');
  }
  camera.onchange=()=>world.camera(camera.value);
  home.onclick=()=>{camera.selectedIndex=0;world.camera(camera.value)};
  jump.onclick=()=>play('push');
  toggle.onclick=()=>intent?pause():play('play');
  step.onclick=()=>{pause();intent='step';advance()};
  reset.onclick=()=>start();
  end.onclick=()=>play('end');
  seek.oninput=()=>inspect(+seek.value);
  prev.onclick=()=>inspect(s.index-1);
  speed.onchange=()=>schedule();
  expand.onclick=()=>{
    const big=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',big);controls();
  };
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'walk977'}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()},{signal});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')&&!e.defaultPrevented)expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab');log=null;
  },{once:true});
  $('.program-size').textContent='977 B';
  wait(t('Verifying the Python source and loading NumPy and MuJoCo…','正在核验原始程序，加载 NumPy 和 MuJoCo…'));
  controls();worker.postMessage({type:'boot'});
}
