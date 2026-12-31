import {setup} from './view.js';
import {inspect} from './inspect.js';
import {controls} from './menu.js';
import {scene} from './scene.js';

function session(progress){
  const worker=new Worker(new URL('worker.js',import.meta.url),{type:'module'});
  let serial=0;
  const pending=new Map();
  const fail=e=>{for(const job of pending.values())job.reject(e);pending.clear()};
  worker.onerror=e=>fail(Error(e.message));
  worker.onmessage=({data})=>{
    const item=pending.get(data.id);
    if(!item)return;
    if(data.stage){progress(data.stage);return}
    pending.delete(data.id);
    if(data.error)item.reject(Error(data.error));
    else item.resolve(data.result);
  };
  return {
    ask(cmd){return new Promise((resolve,reject)=>{
      pending.set(++serial,{resolve,reject});
      worker.postMessage({id:serial,cmd});
    })},
    close(){worker.terminate();fail(new DOMException('Closed','AbortError'))}
  };
}

export function mount({panel,signal,svg,tr:t,pretty,switchClassic}){
  const page=setup(panel,t,svg),{q,bench}=page;
  const inspectNow=inspect(q,t,pretty,pause);
  const stage=scene(q,t,focus,signal);
  const menu=controls(q,t,switchClassic,reset);
  const toggle=q('.toggle'),speed=q('.speed select'),call=q('.cg-call'),move=q('.cg-step'),
    end=q('.cg-end'),retry=q('.cg-wait button'),again=q('.reset');
  let token=0,engine=null,now=null,busy=false,running='',timer=0;
  signal.addEventListener('abort',()=>{
    token++;clearTimeout(timer);engine?.close();
    document.body.classList.remove('big-lab');
  },{once:true});
  const valid=id=>!signal.aborted&&id===token;
  const lane=()=>now?.lanes.find(x=>x.name===now.focus);
  function render(){
    const active=lane();
    if(!active)return;
    stage(now);inspectNow.paint(active);
    bench.dataset.focus=active.name;
    bench.dataset.seed=now.seed;
    bench.dataset.op=active.events.at(-1).phase;
    bench.dataset.steps=String(active.steps);
    bench.dataset.done=String(now.done);
    if(menu.name!==now.focus)menu.focus(now.focus);
    buttons();
  }
  function buttons(){
    const title=running?t('Pause','暂停'):now?.done?t('Rerun','重跑'):t('Run','运行');
    if(toggle.title!==title||!toggle.hasAttribute('data-set')){
      toggle.dataset.set='1';toggle.title=title;toggle.setAttribute('aria-label',title);
      toggle.innerHTML=svg(running?'pause':'play')+'<span>'+title+'</span>';
    }
    toggle.disabled=again.disabled=speed.disabled=!now;
    call.disabled=move.disabled=!now||now.done||busy;
    end.disabled=!now||now.done||running==='finish';
    q('.runstate').textContent=!now?t('Loading','加载中'):running==='finish'?t('Computing','计算中'):
      running?t('Running','运行中'):now.done?t('Done','已结束'):t('Paused','暂停');
    bench.classList.toggle('playing',!!running);
    bench.dataset.mode=running||'paused';
  }
  function pause(){clearTimeout(timer);running='';buttons()}
  function error(err,id){
    if(!valid(id))return;
    token++;now=null;pause();busy=false;engine?.close();engine=null;
    page.wait(err);
  }
  function schedule(delay=0){
    clearTimeout(timer);
    if(!running||signal.aborted)return;
    timer=setTimeout(()=>{
      if(busy||document.hidden){schedule(document.hidden?300:16);return}
      const active=lane();
      const kind=running==='finish'?'finish':speed.value==='trace'?'call':
        active.status==='playing'&&active.answer!==null&&!active.applied?'step':'think';
      advance(kind);
    },Math.max(0,delay));
  }
  function play(mode){
    if(!now||signal.aborted)return;
    if(now.done){reset(menu.name,menu.seed,true);return}
    running=mode;buttons();schedule();
  }
  async function advance(kind){
    if(busy||!now||signal.aborted)return;
    const id=token,began=performance.now();
    busy=true;buttons();
    try{
      const next=await engine.ask({kind});
      if(!valid(id))return;
      now=next;busy=false;
      if(now.done)running='';
      render();
      const wait=running==='finish'?0:speed.value==='trace'?240:100/Number(speed.value);
      schedule(wait-(performance.now()-began));
    }catch(e){error(e,id)}
  }
  async function focus(name){
    if(!now||signal.aborted)return;
    pause();
    if(name===now.focus)return;
    const id=++token;
    busy=true;
    try{
      const next=await engine.ask({kind:'select',name});
      if(!valid(id))return;
      now=next;busy=false;inspectNow.reset();render();
    }catch(e){error(e,id)}
  }
  async function reset(name,seed,auto=false){
    if(!engine)return;
    const id=++token;
    now=null;busy=true;pause();page.wait('reset');
    try{
      const next=await engine.ask({kind:'reset',name,seed});
      if(!valid(id))return;
      now=next;busy=false;
      page.wait(false);inspectNow.reset();render();
      if(auto)play('play');
    }catch(e){error(e,id)}
  }
  async function load(auto=false){
    const id=++token;
    now=null;pause();page.wait(true);
    engine?.close();
    engine=session(stage=>{if(valid(id))page.wait(stage)});
    try{
      const ctx=await engine.ask({kind:'sources'});
      if(!valid(id))return;
      if(ctx.versions[2]!=='1.2.3'||ctx.starts.length!==400)throw Error('Gymnasium version or start set mismatch');
      bench.dataset.runtime=ctx.versions.join('/');
      inspectNow.install(ctx.files);
      menu.init(ctx.starts);
      await reset(menu.name,menu.seed,auto);
    }catch(e){error(e,id)}
  }
  function expand(){
    const large=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',large);
    const b=q('.enlarge');b.title=large?t('Collapse','收起'):t('Expand','放大');
    b.setAttribute('aria-label',b.title);
  }
  q('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented&&bench.classList.contains('expanded'))expand();
  },{signal});
  toggle.onclick=()=>running?pause():play('play');
  call.onclick=()=>{pause();advance('call')};
  move.onclick=()=>{pause();advance('step')};
  end.onclick=()=>play('finish');
  speed.onchange=()=>schedule();
  retry.onclick=()=>load(false);
  again.onclick=()=>reset(menu.name,menu.seed);
  if(new URL(location.href).searchParams.get('calls')==='1')q('.exec-button').click();
  load(!matchMedia('(prefers-reduced-motion: reduce)').matches);
}
