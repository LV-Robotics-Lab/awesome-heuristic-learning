import {configure} from './menu.js?v=ipgolf1';
import {setup} from './view.js';
import {inspector} from './inspector.js';
import {scene} from './scene.js';
import {applied,brief,description,metric,metricName,torque} from './details.js';
import {timeline} from './tape.js';

function client(compat,onProgress){
  const url=new URL('worker.js',import.meta.url);
  if(compat)url.searchParams.set('golfPy','312');
  const worker=new Worker(url,{type:'module'});
  const pending=new Map();let id=0;
  function fail(error){for(const p of pending.values())p.reject(error);pending.clear()}
  worker.onerror=e=>fail(Error(e.message));
  worker.onmessage=({data})=>{
    const item=pending.get(data.id);if(!item)return;
    if(data.stage){onProgress(data.stage);return}
    pending.delete(data.id);
    if(data.error)item.reject(Error(data.error));else item.resolve(data.reply);
  };
  return {
    ask:command=>new Promise((resolve,reject)=>{
      pending.set(++id,{resolve,reject});worker.postMessage({id,command});
    }),
    close(){worker.terminate();fail(new DOMException('Closed','AbortError'))}
  };
}

export function mount({panel,signal,svg,tr:t,pretty,switchClassic}){
  if(new URLSearchParams(location.search).get('env')==='inverted'){
    return import('../ip-golf/index.js').then(m=>{
      if(!signal.aborted)return m.mount({panel,signal,svg,tr:t,pretty,switchClassic});
    });
  }
  const view=setup(panel,t,svg),{q,bench}=view;
  const menu=configure(panel,t,switchClassic);
  const stage=scene(q('canvas'),t),params=new URL(location.href).searchParams;
  const info=inspector(q,t,pretty,select,pause,signal);
  const toggle=q('.toggle'),step=q('.cg-step'),call=q('.cg-call'),reset=q('.reset'),end=q('.cg-end');
  const historyBar=q('.cg-history input'),speed=q('.speed select'),test=q('.cg-test');
  const again=q('.cg-wait button'),runtime=q('.cg-runtime'),jump=q('.cg-jump input');
  let epoch=0,service,log,meta,key,pointer=-1,compat=params.get('golfPy')==='312';
  let running='',timer=0,busy=false,probe=null,probeValue=null,intent=0;
  const openNow=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const current=()=>log?.at(pointer);
  const status=()=>current()?.value;
  const inactive=()=>!view.ready()||signal.aborted;
  const valid=token=>!signal.aborted&&token===epoch;
  signal.addEventListener('abort',()=>{
    epoch++;clearTimeout(timer);service?.close();stage.dispose();
    document.body.classList.remove('big-lab');
  },{once:true});

  function buttons(){
    const now=status(),available=!inactive()&&!!now;
    const title=running?t('Pause','暂停'):now?.end?t('Rerun','重跑'):t('Run','运行');
    if(toggle.title!==title){
      toggle.title=title;toggle.setAttribute('aria-label',title);
      toggle.innerHTML=svg(running?'pause':'play')+'<span>'+title+'</span>';
    }
    toggle.disabled=!available;
    reset.disabled=!available;
    step.disabled=call.disabled=!available||!!now?.end||busy;
    end.disabled=!available||!!now?.end||running==='finish'||busy;
    speed.disabled=!available;
    historyBar.disabled=!available||!log?.last;
    jump.disabled=!available;
    q('.cg-jump button').disabled=!available||busy;
    historyBar.max=String(log?.last>0?log.last:0);
    historyBar.value=String(Math.max(0,pointer));
    const review=pointer<log?.last;
    const stat=!available?t('Loading','加载中'):probe?t('Preview','对照'):
      running==='finish'?t('Computing','计算中'):running?t('Running','运行中'):
      now.end?t('Done','已结束'):review?t('Inspecting','查看中'):t('Paused','暂停');
    q('.runstate').textContent=stat;
    bench.classList.toggle('playing',!!running);
    bench.dataset.step=String(now?.step||0);
    bench.dataset.op=current()?.op.key||'';
    bench.dataset.mode=running||'paused';
    bench.dataset.review=String(review);
    for(const b of q('.cg-alts').children){
      b.disabled=!available||busy||!!(now?.term||now?.trunc||now?.end);
      b.setAttribute('aria-pressed',String(probeValue===Number(b.value)));
    }
    q('.cg-stop-test').hidden=!probe;
  }
  function pause(){
    intent++;
    clearTimeout(timer);running='';
    buttons();
  }
  function clearProbe(){probe=null;probeValue=null}

  function paint(){
    const item=current();if(!item){buttons();return}
    const cur=item.value;
    const start=log.events[0].value;
    const input=cur.input||start.obs;
    const keyIndex=key==='cart'?2:key==='acro'?4:key==='pendulum'?0:1;
    const h=q('.cg-input');
    q('.cg-input-name').textContent=t('Input ','输入 ')+'o['+keyIndex+'] · '+meta.keys[keyIndex];
    h.textContent=brief(input[keyIndex],6);
    h.title=meta.keys.map((s,i)=>s+' '+brief(input[i],7)).join('  ');
    q('.cg-raw').textContent=cur.raw==null?'—':cur.rawType?.startsWith('bool')?(cur.raw?'True':'False'):brief(cur.raw,5);
    q('.cg-raw').title=cur.raw==null?'':String(cur.raw);
    q('.cg-command').textContent=cur.applied==null?t('Command','指令'):t('Applied','已施加');
    q('.cg-applied').textContent=applied(key,cur.action,t);
    q('.cg-count').textContent=cur.step+' / '+meta.maxSteps;
    q('.cg-return').textContent=brief(cur.ret,3);
    q('.cg-return').title=String(cur.ret);
    const response=q('.cg-response');
    let headline=null;
    const port=q('.cg-target');
    if(cur.end){
      headline=[cur.end.success?t('Passed','达标'):t('Below threshold','未达标'),cur.end.success];
      port.dataset.ok=String(cur.end.success);
      port.textContent=headline[0]+' · '+meta.limit;
      const reason=key==='acro'&&cur.term&&!cur.end.success?t('Reached after cutoff','到达但已超时'):
        cur.trunc?t('Time limit','已到时限'):t('Terminal state','进入终止状态');
      response.textContent=reason;response.removeAttribute('title');
      bench.dataset.verdict=String(cur.end.success);
    }else{
      delete port.dataset.ok;delete bench.dataset.verdict;
      port.textContent=meta.limit;
      response.textContent=t('Preview only','仅作对照');
      if(cur.step&&key==='acro'&&cur.term)response.textContent=t('Height reached','高度已到');
      if(probe){
        const endpoint=values=>brief(metric(key,values.at(-1)[0]),4);
        const horizon=Math.max(probe.normal.length,probe.changed.length);
        const a=endpoint(probe.normal),b=endpoint(probe.changed);
        const line=metricName(key,t)+'   '+a+' / '+b;
        response.textContent=line;
        response.title=t('Original / changed · ','原策略 / 改一步 · ')+line;
        const horizonText=probe.normal.length===probe.changed.length?'+'+horizon:'+'+probe.normal.length+' / +'+probe.changed.length;
        headline=[t('Green original · Amber trial ','绿 原策略 · 黄 改一步 ')+horizonText,true];
      }else response.removeAttribute('title');
    }
    stage.paint({k:key,cur,hist:log.complete,probe,headline});
    info.paint(item);
    buttons();
  }

  function select(i){
    if(inactive()||!log?.at(i))return;
    pause();clearProbe();pointer=i;paint();
  }
  function error(e,token){
    if(!valid(token))return;
    pause();busy=false;view.waiting(e);buttons();service?.close();service=null;
  }
  function schedule(when=0){
    clearTimeout(timer);
    if(!running||inactive())return;
    timer=setTimeout(()=>{
      if(document.hidden){schedule(300);return}
      if(busy){schedule(12);return}
      advance(running==='finish'?'finish':speed.value==='trace'?'call':'step');
    },Math.max(0,when));
  }
  async function advance(how){
    if(busy||inactive())return;
    const token=epoch,request=intent,began=performance.now();
    busy=true;clearProbe();
    try{
      let target=how==='finish'?-1:how==='call'?pointer+1:log.nextStep(pointer);
      if(!log.done&&(how==='finish'||!log.at(target))){
        const packets=await service.ask({kind:'advance',budget:how==='finish'?120:how==='step'?4:1,
          oneStep:how==='step'});
        if(!valid(token))return;
        for(const p of packets)log.add(p);
        if(how==='step')target=log.nextStep(pointer);
      }
      if(!valid(token))return;
      busy=false;
      if(request===intent)pointer=how==='finish'||target<0?log.last:Math.min(target,log.last);
      if(status()?.end)running='';
      paint();
      const ms=running==='finish'?0:speed.value==='trace'?280:1000/(meta.rate*Number(speed.value));
      schedule(ms-(performance.now()-began));
    }catch(e){error(e,token)}
  }
  function start(how='play'){
    if(inactive())return;
    if(status()?.end){load(true);return}
    intent++;running=how;clearProbe();paint();schedule();
  }

  async function goTo(n){
    if(inactive()||busy||!Number.isInteger(n)||n<0||n>meta.maxSteps)return;
    pause();clearProbe();busy=true;buttons();
    const token=epoch,request=intent;
    try{
      // A new target advances the original generator. A past target reveals
      // an already computed sensor/command pair from this episode.
      while(valid(token)&&request===intent&&!log.done&&
            (log.current.step<n||log.current.term||log.current.trunc)){
        const left=n-log.current.step;
        const tail=log.at(log.last).op.key;
        const partial=tail==='raw'?1:tail==='action'?2:0;
        const budget=Math.min(120,Math.max(1,left*3-partial));
        const batch=await service.ask({kind:'advance',budget});
        if(!valid(token))return;
        for(const p of batch)log.add(p);
      }
      if(!valid(token))return;
      if(request===intent){
        const target=log.events.findLast(e=>e.value.step===n&&['setup','reward','judge'].includes(e.op.key));
        pointer=target?.index??log.last;
        jump.value='';
      }
      busy=false;paint();
    }catch(e){error(e,token)}
  }

  async function compare(value){
    if(inactive()||busy||status().end)return;
    pause();clearProbe();
    const token=epoch,request=intent;
    busy=true;buttons();
    try{
      const packet=await service.ask({kind:'probe',step:status().step,value,n:meta.horizon});
      if(!valid(token))return;
      busy=false;
      if(request===intent){
        if(!packet.before.every((x,i)=>x===status().state[i]))throw Error('Different initial state');
        probe=packet;probeValue=value;
      }
      paint();
    }catch(e){error(e,token)}
  }
  function choices(){
    const choices=meta.choices.map(a=>{
      const btn=document.createElement('button');btn.type='button';btn.value=a;
      const v=torque(key,a);
      btn.textContent=v===0?'0':key==='cart'||meta.car?(v>0?'→':'←'):
        key==='acro'?(v>0?'↶':'↷'):(v>0?'+2':'−2');
      btn.title=t('Preview ','试用 ')+applied(key,a,t);
      btn.setAttribute('aria-label',btn.title);
      btn.onclick=()=>compare(a);return btn;
    });
    q('.cg-alts').replaceChildren(...choices);
    test.title=t('Change one command on a copy. The scored run is preserved.',
                 '只在副本里改动一次指令，不改变正式成绩。');
  }

  async function load(run){
    const token=++epoch;
    clearTimeout(timer);running='';busy=true;clearProbe();log=timeline();pointer=-1;
    stage.clear();
    key=menu.key;meta=description(key,t);
    const {task,seed}=menu;
    for(const key of ['step','op','verdict','task','seed','runtime'])delete bench.dataset[key];
    view.update(task,meta,compat);view.waiting(compat?{loaded:0,total:25700000}:null);choices();buttons();
    if(!service)service=client(compat,v=>{if(!signal.aborted&&inactive())view.waiting(v)});
    try{
      const {files,versions}=await service.ask({kind:'sources',task});
      if(!valid(token))return;
      if(versions[2]!=='1.4.0'||versions[1]!== (compat?'1.26.4':'2.4.6'))throw Error('Runtime mismatch');
      const first=await service.ask({kind:'reset',task,seed});
      if(!valid(token))return;
      if(files[task+'.py'].length!==meta.bytes||first.seed!==seed||first.task!==task)
        throw Error('Unexpected program or initial state');
      bench.dataset.runtime=versions.join('/');
      bench.dataset.task=task;bench.dataset.seed=String(seed);
      meta.maxSteps=first.limit;
      jump.max=first.limit;jump.value='';
      log.add(first);pointer=log.last;
      info.setup(key,meta,task,files);
      busy=false;view.opened();paint();
      if(run)start();
    }catch(e){error(e,token)}
  }
  function expand(){
    const wide=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',wide);
    const b=q('.enlarge');b.title=wide?t('Collapse','收起'):t('Expand demo','放大实验');
    b.setAttribute('aria-label',b.title);
  }
  q('.enlarge').onclick=expand;
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented){
      if(probe){clearProbe();paint()}
      else if(bench.classList.contains('expanded'))expand();
    }
  },{signal});
  runtime.onclick=()=>{
    compat=!compat;service?.close();service=null;
    const url=new URL(location.href);
    if(compat)url.searchParams.set('golfPy','312');else url.searchParams.delete('golfPy');
    history.replaceState(null,'',url);load(false);
  };
  q('.cg-stop-test').onclick=()=>{clearProbe();paint()};
  historyBar.oninput=()=>select(Number(historyBar.value));
  jump.onfocus=pause;
  q('.cg-jump').onsubmit=e=>{e.preventDefault();goTo(Number(jump.value))};
  toggle.onclick=()=>running?pause():start();
  end.onclick=()=>start('finish');
  call.onclick=()=>{pause();info.switchTo('trace');advance('call')};
  step.onclick=()=>{pause();advance('step')};
  speed.onchange=()=>{if(running)schedule()};
  reset.onclick=again.onclick=()=>load(false);
  menu.bind(()=>load(false));
  load(openNow());
}
