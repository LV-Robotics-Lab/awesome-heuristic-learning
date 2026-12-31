import {setup} from '../classic-golf/view.js';
import {timeline} from './timeline.js';
import {menu} from './menu.js';
import {scene} from './scene.js';
import {inspector} from './inspector.js';
import {link,policy,short} from './details.js';

function connect(progress){
  const worker=new Worker(new URL('worker.js',import.meta.url),{type:'module'});
  const pending=new Map();let serial=0;
  function fail(message){
    for(const p of pending.values())p.reject(Error(message));
    pending.clear();
  }
  worker.onerror=e=>fail(e.message);
  worker.onmessage=({data})=>{
    const p=pending.get(data.id);if(!p)return;
    if(data.stage){progress(data.stage);return}
    pending.delete(data.id);
    if(data.error)p.reject(Error(data.error));else p.resolve(data.reply);
  };
  return {
    close(){worker.terminate();fail('Closed')},
    ask(command){
      return new Promise((resolve,reject)=>{
        const id=++serial;pending.set(id,{resolve,reject});worker.postMessage({id,command});
      });
    }
  };
}

export function mount({panel,signal,svg,tr:t,pretty,switchClassic}){
  if(!document.getElementById('ip-golf-css')){
    const link=document.createElement('link');link.id='ip-golf-css';
    link.rel='stylesheet';link.href=new URL('style.css',import.meta.url);
    document.head.append(link);
  }
  const view=setup(panel,t,svg),{q,bench}=view;
  bench.classList.add('ip-golf');
  const toggle=q('.toggle'),call=q('.cg-call'),step=q('.cg-step'),end=q('.cg-end');
  const speed=q('.speed select'),slider=q('.cg-history input'),jump=q('.cg-jump input');
  const exit=q('.cg-stop-test'),output=q('.cg-response'),alts=q('.cg-alts');
  q('.cg-runtime').hidden=true;
  q('.cg-link').href=link(policy);
  q('.program-size').textContent='25 B';
  q('.lab-caption').textContent='tantansir · InvertedPendulum-v5 · MuJoCo 3.3.0 · NumPy 1.26.4';
  q('.cg-input-name').textContent=t('Angle · rad','摆角 · rad');
  q('.cg-test>span').textContent=t('Push once','单次指令');
  q('.cg-test').title=t('Change only the next motor command on a copy.','只在副本中改下一次电机指令。');
  exit.textContent=t('Return','返回');
  exit.title=t('Return to the untouched run','回到未经干预的正式运行');
  exit.setAttribute('aria-label',exit.title);
  call.title=t('Inspect one executed operation','查看一个实际执行的操作');
  call.setAttribute('aria-label',call.title);
  jump.max=1000;
  let api,sources,log,cursor=-1,trial=null,epoch=0,request=0,busy=false,playing='',timer;
  const draw=scene(q('canvas'),t,signal);
  const inspectorUI=inspector({q,t,pretty,signal,onPick:seek,pause,onExample:example});
  const controls=menu(q,t,switchClassic,()=>load(false));
  const alive=token=>!signal.aborted&&token===epoch;
  const selected=()=>log?.events[cursor];
  const available=()=>view.ready()&&!signal.aborted&&!!selected();

  function buttons(){
    const e=selected(),v=e?.state,off=!available();
    const title=playing?t('Pause','暂停'):v?.ended?t('Rerun','重跑'):t('Run','运行');
    if(toggle.title!==title){
      toggle.title=title;toggle.setAttribute('aria-label',title);
      toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+title+'</span>';
    }
    toggle.disabled=off||busy&&!playing;
    step.disabled=call.disabled=end.disabled=off||busy||!!v?.ended;
    q('.reset').disabled=off;
    speed.disabled=off;
    const min=trial?log.ends[trial.step]:0;
    slider.min=min;slider.max=Math.max(min,log?.last||0);
    slider.value=Math.max(min,cursor);
    slider.disabled=off||!log?.last;
    jump.min=trial?.step||0;
    jump.disabled=q('.cg-jump button').disabled=off||busy;
    for(const b of alts.children)b.disabled=off||busy||!!trial||v?.ended||v?.term||v?.trunc||v?.partial;
    exit.disabled=busy;
    for(const b of q('.ip-presets').children)b.disabled=off||busy;
    const old=log&&cursor<log.last;
    q('.runstate').textContent=off?t('Loading','加载中'):playing==='finish'?t('Computing','计算中'):
      playing?t('Running','运行中'):busy?t('Computing','计算中'):v.ended?t('Done','已结束'):
      old?t('Inspecting','查看中'):t('Paused','暂停');
    bench.classList.toggle('playing',!!playing);
    bench.classList.toggle('ip-trial',!!trial);
    bench.dataset.step=String(v?.step||0);
    bench.dataset.op=e?.op.key||'';
    bench.dataset.mode=playing||'paused';
    bench.dataset.trial=trial?String(trial.step+1):'';
    bench.dataset.review=String(!!old);
  }

  function pause(){
    request++;playing='';clearTimeout(timer);buttons();
  }
  function paint(){
    if(!available()){buttons();return}
    const event=selected(),v=event.state;
    const actual=v.force!=null;
    q('.cg-command').textContent=actual?t('Rail force · N','推力 · N'):t('Command','指令');
    const fill=(s,x)=>{
      const b=q(s);b.textContent=short(x);b.title=x==null?'':String(x);
    };
    fill('.cg-input',v.pose[1]);fill('.cg-raw',v.raw);
    fill('.cg-applied',actual?v.force:v.command);
    q('.cg-count').textContent=v.step+' / 1000';
    q('.cg-return').textContent=v.ret;
    const goal=q('.cg-target');
    const prefix=trial?t('Trial · ','试验 · '):'';
    if(v.ended){
      goal.textContent=prefix+(v.success?t('Passed','达标'):t('Below 950','未达标'));
      goal.dataset.ok=bench.dataset.verdict=String(v.success);
      bench.dataset.stopped=v.term?'angle':'time';
    }else{
      goal.textContent=prefix+t('Pass ≥ 950','达标 ≥ 950');
      delete goal.dataset.ok;delete bench.dataset.verdict;delete bench.dataset.stopped;
    }
    q('.cg-test>span').hidden=alts.hidden=!!trial;
    exit.hidden=!trial;
    output.textContent=trial?
      t('Trial #','试验 #')+(trial.step+1)+' · '+short(trial.strength)+
        (v.ended?(v.term?t(' · angle limit',' · 摆角超限'):t(' · time limit',' · 时限')):
        v.step>trial.step?t(' · policy resumed',' · 已交还策略'):t(' · one command',' · 仅一步')):
      (v.ended?t('Time limit','已到时限'):t('On a copy','仅限副本'));
    draw(event,log.angles,trial);
    inspectorUI.render(log,event);
    buttons();
  }
  function seek(i){
    if(!available()||!log.events[i]||(trial&&i<log.ends[trial.step]))return;
    pause();cursor=i;paint();
  }
  function failed(error,token){
    if(!alive(token))return;
    pause();busy=false;api?.close();api=null;sources=null;
    view.waiting(error);buttons();
  }
  function schedule(delay=0){
    clearTimeout(timer);
    if(!playing||!available())return;
    timer=setTimeout(()=>{
      if(document.hidden||busy){schedule(document.hidden?300:15);return}
      advance(playing==='finish'?'finish':speed.value==='trace'?'call':'step');
    },Math.max(0,delay));
  }
  function start(how='run'){
    if(!available()||busy)return;
    if(selected().state.ended){load(true);return}
    request++;playing=how;buttons();schedule();
  }

  // A request advances only a real generator segment (Call), one decision
  // (Step), or a bounded batch (Finish/Go). The slider sees computed rows only.
  async function advance(how,destination){
    if(!available()||busy)return;
    const token=epoch,action=request,begin=performance.now(),v=selected().state;
    busy=true;
    if(!playing||how==='finish')buttons();
    try{
      let target;
      if(how==='call'){
        if(cursor===log.last&&!log.final){
          const ops=await api.ask({kind:'advance',trial:!!trial});
          if(!alive(token))return;
          log.receive(ops);
        }
        target=Math.min(cursor+1,log.last);
      }else{
        const n=how==='goto'?destination:how==='finish'?1000:v.step+1;
        while(!log.final&&log.completed<n){
          const boundary=Math.min(log.completed+35,n);
          const ops=await api.ask({kind:'advance',trial:!!trial,target:boundary});
          if(!alive(token))return;
          if(!ops.length)throw Error('Environment failed to advance');
          log.receive(ops);
          if(action!==request||how==='finish')break;
        }
        target=how==='finish'?log.last:log.target(n)??log.last;
      }
      if(!alive(token))return;
      busy=false;
      if(action===request)cursor=target;
      if(selected().state.ended)playing='';
      paint();
      const duration=playing==='finish'?0:speed.value==='trace'?380:40/Number(speed.value);
      schedule(duration-(performance.now()-begin));
    }catch(error){failed(error,token)}
  }
  async function jumpTo(n){
    if(!available()||busy||!Number.isInteger(n)||n<(trial?.step||0)||n>1000)return false;
    pause();jump.value='';
    const ticket=request;
    await advance('goto',n);
    return ticket===request&&available()&&selected().state.step===n;
  }
  function restore(){
    if(!trial||busy)return;
    pause();log=trial.saved;cursor=trial.index;trial=null;
    inspectorUI.pane('trace');paint();
  }
  async function intervene(strength){
    if(!available()||busy||trial)return;
    const v=selected().state;
    if(v.term||v.trunc||v.ended||v.partial)return;
    pause();busy=true;buttons();
    const token=epoch,ticket=request;
    try{
      const rows=await api.ask({kind:'branch',seed:controls.seed,step:v.step,strength});
      if(!alive(token))return;
      busy=false;
      if(request!==ticket){buttons();return}
      const fork=log.fork(v.step,rows);
      trial={saved:log,index:cursor,strength,step:v.step};
      log=fork;cursor=log.last;
      inspectorUI.pane('trace');paint();
    }catch(error){failed(error,token)}
  }
  async function example({step,seed}){
    if(busy)return;
    if(trial)restore();
    if(seed!==controls.seed){
      controls.set(seed,false);
      if(!await load(false))return;
    }
    if(await jumpTo(step))await intervene(-3);
  }
  async function load(run){
    const token=++epoch;
    clearTimeout(timer);request++;busy=true;trial=null;playing='';
    log=timeline();cursor=-1;jump.value='';
    delete bench.dataset.verdict;delete bench.dataset.stopped;
    view.waiting(null);buttons();
    try{
      if(!api)api=connect(stage=>{
        if(!signal.aborted&&!view.ready()){
          if(stage==='physics')q('.cg-wait strong').textContent=t('Compiling MuJoCo…','正在编译 MuJoCo 场景…');
          else view.waiting(stage);
        }
      });
      if(!sources){
        const response=await api.ask({kind:'sources'});
        if(!alive(token))return false;
        if(response.versions.join()!=='3.12.1,1.26.4,1.4.0'||response.files[policy].length!==25)
          throw Error('Unexpected Python environment');
        sources=response.files;
        bench.dataset.runtime=response.versions.join('/')+'/3.3.0';
      }
      const seed=controls.seed;
      const first=await api.ask({kind:'reset',seed});
      if(!alive(token))return false;
      if(first[1].data!==seed)throw Error('Unexpected start');
      log.receive(first);cursor=log.last;
      inspectorUI.setup(sources);
      bench.dataset.seed=String(seed);bench.dataset.task='inverted-pendulum';
      busy=false;view.opened();paint();
      if(run)start();
      return true;
    }catch(error){failed(error,token);return false}
  }
  function expand(){
    const wide=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',wide);
    const b=q('.enlarge');b.title=wide?t('Collapse','收起'):t('Expand demo','放大实验');
    b.setAttribute('aria-label',b.title);
  }
  for(const strength of [-3,-1,0,1,3]){
    const b=document.createElement('button');b.type='button';
    b.value=String(strength);b.textContent=short(strength).replace('-','−');
    b.title=t('Try one command on a copy ','在副本上试一次指令 ')+b.textContent;
    b.setAttribute('aria-label',b.title);
    b.onclick=()=>intervene(strength);alts.append(b);
  }
  exit.onclick=restore;
  slider.oninput=()=>seek(Number(slider.value));
  jump.onfocus=pause;
  q('.cg-jump').onsubmit=e=>{e.preventDefault();jumpTo(Number(jump.value))};
  toggle.onclick=()=>playing?pause():start();
  step.onclick=()=>{pause();advance('step')};
  call.onclick=()=>{pause();advance('call')};
  end.onclick=()=>start('finish');
  q('.reset').onclick=q('.cg-wait button').onclick=()=>load(false);
  speed.onchange=()=>{if(playing)schedule()};
  q('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented){
      if(trial)restore();
      else if(bench.classList.contains('expanded'))expand();
    }
  },{signal});
  signal.addEventListener('abort',()=>{
    epoch++;clearTimeout(timer);api?.close();
    document.body.classList.remove('big-lab');
  },{once:true});
  load(!matchMedia('(prefers-reduced-motion: reduce)').matches);
}
