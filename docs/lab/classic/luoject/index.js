import {view,options} from './view.js';
import {trace} from './trace.js';
import {scene} from './scene.js';

function connect(){
  const worker=new Worker(new URL('worker.js',import.meta.url),{type:'module'});
  let id=0;
  const jobs=new Map();
  function fail(e){for(const j of jobs.values())j.reject(e);jobs.clear()}
  worker.onerror=e=>fail(Error(e.message));
  worker.onmessage=({data})=>{
    const job=jobs.get(data.id);
    if(!job)return;
    jobs.delete(data.id);
    if(data.error)job.reject(Error(data.error));else job.resolve(data.result);
  };
  return {
    request(kind,seed,initial){
      return new Promise((resolve,reject)=>{
        jobs.set(++id,{resolve,reject});worker.postMessage({id,kind,seed,initial});
      });
    },
    close(){worker.terminate();fail(new DOMException('Closed','AbortError'))}
  };
}

export function mount({panel,signal,svg,tr:t,pretty,switchClassic}){
  const {q,bench,wait,actions}=view(panel,t,svg);
  const menu=options(q,t,switchClassic,start);
  const program=trace(q,t,pretty,pause,signal);
  const draw=scene(q,signal,t,actions);
  const speed=q('.speed select'),toggle=q('.toggle'),reset=q('.reset'),expand=q('.enlarge');
  const line=q('.luo-line'),step=q('.luo-tick'),finish=q('.luo-end');
  let engine,token=0,timer=0,loaded=false,playing=false,busy=false,frame;
  const active=n=>!signal.aborted&&token===n;
  signal.addEventListener('abort',()=>{
    token++;clearTimeout(timer);engine?.close();
    document.body.classList.remove('big-lab');
  },{once:true});
  function state(){
    const title=playing?t('Pause','暂停'):frame?.done?t('Rerun','重跑'):t('Run','运行');
    if(toggle.dataset.label!==title){
      toggle.setAttribute('aria-label',title);toggle.title=toggle.dataset.label=title;
      toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+title+'</span>';
    }
    speed.disabled=toggle.disabled=reset.disabled=!frame;
    line.disabled=step.disabled=finish.disabled=!frame||frame.done;
    q('.runstate').textContent=!loaded?t('Loading','加载中'):frame?.done?t('Done','结束'):
        playing?t('Running','运行中'):t('Paused','暂停');
    bench.classList.toggle('playing',playing);
    bench.dataset.mode=playing?'running':'paused';
  }
  function pause(){playing=false;clearTimeout(timer);state()}
  function show(next){
    frame=next;
    if(frame.done)playing=false;
    draw(frame);program.paint(frame,menu.initial);
    const [file,n]=frame.events.at(-1);
    Object.assign(bench.dataset,{seed:frame.seed,initial:menu.initial,step:frame.step,
      state:JSON.stringify(frame.state),action:frame.action,done:frame.done,success:frame.success,
      score:frame.score,file,line:n});
    state();
  }
  function failed(e,n){
    if(!active(n))return;
    loaded=false;frame=null;busy=false;token++;pause();
    engine?.close();engine=null;wait(e);
  }
  function schedule(delay=0){
    clearTimeout(timer);
    if(!playing||signal.aborted)return;
    timer=setTimeout(()=>{
      if(document.hidden||busy)return schedule(document.hidden?250:10);
      const mode=speed.value==='line'?'line':'phase';
      advance(mode);
    },Math.max(0,delay));
  }
  let queued='';
  async function advance(mode){
    if(!frame||frame.done||signal.aborted)return;
    if(busy){queued=mode;return}
    busy=true;
    const n=token,before=performance.now();
    try{
      const next=await engine.request(mode,menu.seed,menu.initial);
      if(!active(n))return;
      busy=false;show(next);
      if(queued){const follow=queued;queued='';return advance(follow)}
      // Show the real selection, state write and reward update every 50 ms.
      const interval=speed.value==='line'?155:50/(3*Number(speed.value));
      schedule(interval-(performance.now()-before));
    }catch(e){failed(e,n)}
  }
  async function start(auto=!matchMedia('(prefers-reduced-motion: reduce)').matches){
    if(!loaded)return;
    const n=++token;
    busy=true;queued='';frame=null;pause();program.reset();
    try{
      const next=await engine.request('reset',menu.seed,menu.initial);
      if(!active(n))return;
      wait(false);busy=false;playing=auto;show(next);
      schedule(270);
    }catch(e){failed(e,n)}
  }
  async function open(){
    const n=++token;
    loaded=false;frame=null;pause();wait(true);engine?.close();
    try{
      engine=connect();
      const {texts,versions}=await engine.request('open');
      if(!active(n))return;
      bench.dataset.runtime=versions;program.install(texts);loaded=true;
      start();
    }catch(e){failed(e,n)}
  }
  toggle.onclick=()=>{
    if(playing)return pause();
    if(frame?.done)return start(true);
    program.follow();playing=true;state();schedule();
  };
  for(const [button,mode] of [[line,'line'],[step,'step'],[finish,'finish']]){
    button.onclick=()=>{pause();program.follow();advance(mode)};
  }
  reset.onclick=()=>start(false);
  q('.cg-wait button').onclick=open;
  expand.onclick=()=>{
    const on=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',on);
    expand.title=on?t('Collapse','收起'):t('Expand','放大');
    expand.setAttribute('aria-label',expand.title);
  };
  document.addEventListener('keydown',e=>{
    if(!e.defaultPrevented&&e.key==='Escape'&&bench.classList.contains('expanded'))expand.click();
  },{signal});
  open();
}
