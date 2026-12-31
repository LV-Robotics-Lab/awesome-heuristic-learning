
import {css,layout} from './layout.js';
import {stage} from './view.js';
import {guide} from './guide.js';
import {hud} from './readouts.js';

export async function mount({panel,signal,svg,tr:t,pretty}){
  css(new URL('../program-view/style.css',import.meta.url));
  css(new URL('./style.css',import.meta.url));
  panel.innerHTML=layout(t,svg);
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),wait=$('.rv-wait'),choose=$('.mp-way');
  const run=$('.toggle'),step=$('.step'),prev=$('.rv-prev'),reset=$('.reset'),end=$('.rv-end');
  const expand=$('.enlarge'),speed=$('.speed select'),seek=$('.rv-seek');
  const canvas=$('.mp-model'),camera=$('.mp-camera'),home=$('.mp-reset-view'),shapes=$('.mp-shapes');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui={$,all,signal,t,pretty,pause,inspect},info=hud(ui),trace=guide(ui);
  const model=stage(canvas,signal,info.status,[$('.mp-pick'),$('.mp-place')]);
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  let s,meta,intent='',running='',failed=false,ready=false,pending=-1,session=0,playingAt=0,paintedAt=0,timer=0;
  let advanced=null,first=true;
  const goals=['grasp','support','let','placement'];
  const set=(el,v)=>{if(el.textContent!==v)el.textContent=v};
  function busy(text){wait.hidden=!text;set(wait,text)}
  function fail(message){
    if(failed||signal.aborted)return;
    failed=true;ready=false;intent=running='';
    clearTimeout(timer);
    busy(t('Could not initialize or verify this simulation.','无法初始化或核验仿真。'));
    const note=document.createElement('small');note.textContent=message;
    const retry=document.createElement('button');retry.textContent=t('Retry','重试');retry.onclick=()=>location.reload();
    wait.append(note,retry);controls();
  }
  function controls(){
    if(signal.aborted)return;
    const moving=!!intent&&intent!=='step',disabled=!ready||failed||!s;
    const done=!!s?.done,review=s&&s.index<s.size-1;
    bench.classList.toggle('playing',moving);
    bench.dataset.ready=String(!disabled);bench.dataset.done=String(done);bench.dataset.cursor=s?.index??-1;
    bench.dataset.op=s?.op||'';bench.dataset.phase=s?.stage||'';
    bench.dataset.steps=s?.step||0;bench.dataset.intent=intent;bench.dataset.busy=running;
    bench.dataset.met=s?.met==null?'':String(s.met);
    bench.dataset.pass=s?.result==null?'':String(s.result.ok);
    const name=moving?t('Pause','暂停'):done?t('Rerun','重新运行'):t('Play','运行');
    if(run.getAttribute('aria-label')!==name){
      run.innerHTML=svg(moving?'pause':'play')+'<span>'+name+'</span>';
      run.setAttribute('aria-label',name);
    }
    run.disabled=choose.disabled=reset.disabled=speed.disabled=disabled;
    step.disabled=disabled||done||!!running;
    prev.disabled=disabled||s.index===0;end.disabled=disabled||done||intent==='end';
    camera.disabled=home.disabled=shapes.disabled=disabled||canvas.dataset.engine==='projection';
    seek.disabled=disabled||s.size<=1;
    seek.max=Math.max(0,(s?.size||1)-1);seek.value=s?.index||0;
    set($('.rv-count'),s?(s.index+1)+' / '+s.size:'—');
    set($('.runstate'),failed?t('Error','出错'):disabled?t('Loading','加载中'):
      intent==='end'?t('Finishing','算至结束'):goals.includes(intent)?t('Computing','计算中'):
      moving?t('Running','运行中'):done?t('Complete','已完成'):running?t('Computing','计算中'):
      review?t('Review','回看中'):s.op==='ready'?t('Ready','就绪'):t('Paused','已暂停'));
    for(const b of all('[data-jump]'))b.disabled=disabled||intent===b.dataset.jump||(done&&s.mark[b.dataset.jump]==null);
    step.setAttribute('aria-label',t('Step','单步'));reset.setAttribute('aria-label',t('Reset','重置'));
    prev.setAttribute('aria-label',prev.title);
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  function paint(next,snap=false){
    s=next;paintedAt=performance.now();
    model.render(s,snap);info.paint(s,meta);trace.paint(s);controls();
  }
  function pause(){
    clearTimeout(timer);intent='';playingAt=0;
    if(advanced&&s){
      s.size=advanced.size;s.mark=advanced.mark;
      advanced=null;
    }
    controls();
  }
  function inspect(index){
    if(!ready||index<0||index>=s.size)return;
    pause();pending=index;
    advance();
  }
  function start(wish=''){
    if(signal.aborted||failed)return;
    clearTimeout(timer);ready=false;s=null;meta=null;advanced=null;pending=-1;
    intent=wish;session++;playingAt=0;running='reset';first=true;
    const url=new URL(location.href);
    if(choose.value==='1')url.searchParams.set('way','1');
    else url.searchParams.delete('way');
    if(url.href!==location.href)history.replaceState(null,'',url);
    info.close();busy(t('Settling the scene for 0.5 s…','正在执行 0.5 秒初始稳定过程…'));controls();
    worker.postMessage({op:'reset',seq:session,way:+choose.value});
  }
  function schedule(){
    clearTimeout(timer);
    if((!intent&&pending<0)||running||!ready||signal.aborted||document.hidden)return;
    let delay=0;
    if(intent==='play'){
      const rate=Number(speed.value)||1;
      delay=speed.value==='trace'||first?Math.round(185/rate):Math.max(0,33-(performance.now()-playingAt));
    }
    timer=setTimeout(advance,delay);
  }
  function advance(){
    clearTimeout(timer);
    if(running||!ready||failed||signal.aborted||!s)return;
    let op=intent,index=advanced?.index??s.index,ticks=245;
    if(pending>=0){
      index=pending;pending=-1;op='view';
    }else if(op==='play'){
      const now=performance.now(),span=playingAt?now-playingAt:32;
      if(first||speed.value==='trace')op='step';
      ticks=Math.min(190,Math.max(1,Math.round(Math.min(80,span)*Number(speed.value||1)/2)||1));
      playingAt=now;
    }
    if(!op)return;
    running=op;controls();
    worker.postMessage({op,seq:session,index,ticks});
  }
  function play(wish){
    if(!ready||!s)return;
    if(s.done&&wish==='play'){start('play');return}
    if(goals.includes(wish)&&s.mark[wish]!=null){inspect(s.mark[wish]);return}
    if(s.done)return;
    intent=wish;pending=-1;advanced=null;playingAt=0;
    if(wish!=='play')first=false;
    controls();advance();
  }
  worker.onmessage=({data:d})=>{
    if(signal.aborted||failed||d.seq!=null&&d.seq!==session)return;
    try{
      if(d.type==='error'){fail(d.message);return}
      if(d.type==='boot'){start(reduce?'':'play');return}
      if(d.type==='reset'){
        meta=d.info;model.init(meta);running='';ready=true;busy('');
        paint(d.s,true);schedule();return;
      }
      const request=running;running='';
      const n=d.s;
      if(pending>=0||(!intent&&request!=='view')||(request==='view'&&intent)){
        // A finished worker batch remains inspectable without changing the paused pose.
        s.size=n.size;s.mark=n.mark;controls();schedule();return;
      }
      if(n.step>0)first=false;
      const stop=n.done||intent==='step'||(goals.includes(intent)&&n.op===intent)||request==='view';
      if(stop)intent='';
      if(stop||intent==='play'||performance.now()-paintedAt>190){
        advanced=null;paint(n,request==='view'||stop&&goals.includes(n.op));
      }else advanced=n;
      schedule();
    }catch(e){fail(e.message)}
  };
  worker.onerror=e=>fail(e.message||t('Simulation worker stopped','仿真线程中止'));
  choose.value=new URL(location.href).searchParams.get('way')==='1'?'1':'2';
  choose.onchange=()=>start(reduce?'':'play');
  camera.onchange=()=>model.camera(camera.value);
  home.onclick=()=>{camera.value='auto';model.camera('auto')};
  shapes.onclick=()=>{
    const contact=shapes.getAttribute('aria-pressed')!=='true';
    shapes.setAttribute('aria-pressed',String(contact));model.shapes(contact);
  };
  for(const b of all('[data-jump]'))b.onclick=()=>play(b.dataset.jump);
  run.onclick=()=>intent?pause():play('play');
  reset.onclick=()=>start();
  step.onclick=()=>{pause();play('step')};
  end.onclick=()=>play('end');
  prev.onclick=()=>inspect(s.index-1);
  seek.oninput=()=>inspect(+seek.value);
  speed.onchange=schedule;
  expand.onclick=()=>{
    const big=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',big);controls();
  };
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'mmpga'}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()},{signal});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented&&bench.classList.contains('expanded'))expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);worker.terminate();s=meta=advanced=null;
    document.body.classList.remove('big-lab');
  },{once:true});
  controls();busy(t('Verifying the original scene and starting MuJoCo…','正在核验原始场景并启动 MuJoCo…'));
  try{await trace.init();if(!signal.aborted)worker.postMessage({op:'boot'})}
  catch(e){fail(e.message)}
}
