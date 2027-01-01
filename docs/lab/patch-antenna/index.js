import {mountFrame} from '../program-view/view.js';
import {id,layout,put} from './ui.js';
import {captions,nameOf} from './labels.js';
import {pane} from './trace.js';
import {readout} from './readout.js';
import {report} from './report.js';

export function mount(ctx){
  const {panel,tr:t,signal,svg}=ctx;
  mountFrame(ctx,layout(t));
  const $=q=>panel.querySelector(q),all=q=>[...panel.querySelectorAll(q)];
  const bench=$('.bench'),gate=$('.ant-gate'),stage=$('.ant-panel'),message=$('.ant-gate output');
  const load=$('.ant-load'),local=$('.ant-local'),files=$('.ant-files'),start=$('.ant-board');
  const buttons=all('[data-ant-model]'),phase=$('.ant-phase'),sub=$('.ant-sub');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),zoom=$('.enlarge');
  const speed=$('.speed select'),finish=$('.rv-end'),prev=$('.rv-prev'),seek=$('.rv-seek');
  const status=$('.runstate'),wait=$('.rv-wait'),count=$('.rv-count');
  const next=document.createElement('button');
  next.className='ant-next';
  put(next,t('Next stage','下一步'));
  next.title=t('Next visual checkpoint','下一可视化节点');
  $('.rv-count').after(next);
  const title=t('Step through Python events','逐个查看 Python 事件');
  step.title=title;step.setAttribute('aria-label',title);
  put(step.querySelector('span'),t('Step line','逐行'));
  prev.setAttribute('aria-label',prev.title);
  put($('.blurb'),t('A 64 × 64 metal mask goes in. Two complex field components come out in 456 directions. The colored lobe shows field magnitude, and the white mesh shows the simulation reference.',
    '输入一张 64 × 64 金属掩膜，输出 456 个方向的两种复电场分量。彩色瓣体表示相对场强，白色网格是仿真参考值。'));
  const params=new URL(location.href).searchParams;
  let index=/^\d{1,3}$/.test(params.get('patch'))&&+params.get('patch')<128?+params.get('patch'):3;
  let version=params.get('patchModel')==='9'?9:10;
  let restore=/^\d{1,6}$/.test(params.get('patchAt'))?+params.get('patchAt'):null;
  let worker,info,batch=0,scan=0,run,pair={},timer=0,playing=false,pending=false,loading=false,problem=false;
  let cursor=0,checkpoint=0;
  const cap=captions(t);
  const trace=pane(ctx,pause,visit,select);
  const world=readout(ctx,pause);
  const survey=report(ctx,{
    pause,labels:()=>info?.labels,ready:()=>!!info&&!loading&&!pending,
    cancel:()=>{scan++},
    score:(i,v)=>worker.postMessage({op:'score',ticket:++scan,index:i,version:v}),
    open:select
  });
  function select(i){
    if(loading||pending)return;
    index=i;restore=null;
    if(info){begin();return}
    const u=new URL(location.href);
    u.searchParams.set('patch',String(index));
    u.searchParams.delete('patchAt');
    if(u.href!==location.href)history.replaceState(history.state,'',u);
    controls();load.focus({preventScroll:true});
  }
  function save(){
    if(!run||playing||signal.aborted||location.hash!=='#'+id)return;
    const u=new URL(location.href);
    for(const [k,v] of [['patch',index],['patchModel',version===9?9:null],['patchAt',cursor]]){
      if(v==null)u.searchParams.delete(k);else u.searchParams.set(k,String(v));
    }
    if(u.href!==location.href)history.replaceState(history.state,'',u);
  }
  const last=()=>run&&cursor===run.events.length-1;
  function controls(){
    const ready=!!run,done=!!last();
    const label=playing?t('Pause','暂停'):done?t('Rerun','重跑'):!info?t('Load','加载'):t('Play','运行');
    if(toggle.dataset.key!==label){
      toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
      toggle.setAttribute('aria-label',label);toggle.dataset.key=label;
    }
    toggle.disabled=loading||pending;
    reset.disabled=seek.disabled=phase.disabled=speed.disabled=!ready;
    step.disabled=next.disabled=finish.disabled=!ready||done;
    prev.disabled=!ready||!cursor;
    start.disabled=!info||loading;
    if(!run&&!info){
      const label=trace.preview(index,loading);
      if(start.textContent!==label)start.replaceChildren(new Option(label,index));
    }
    load.disabled=local.disabled=loading;
    $('.ant-all').disabled=loading||pending;
    for(const button of buttons){
      button.disabled=!ready||!pair[+button.dataset.antModel];
      button.setAttribute('aria-pressed',String(+button.dataset.antModel===version));
    }
    bench.dataset.ready=String(ready);bench.dataset.done=String(done);
    bench.dataset.patchModel=version;bench.dataset.patchAt=cursor;
    bench.dataset.patch=index;
    bench.classList.toggle('playing',playing);
    put(status,problem?t('Unavailable','未就绪'):loading?t('Loading','载入中'):pending?t('Solving','求解中'):
      playing?t('Running','运行中'):!ready?t('Ready','就绪'):done?t('Complete','完成'):t('Paused','已暂停'));
    zoom.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  function tick(){
    clearTimeout(timer);
    if(!playing||!run)return;
    const next=run.marks[checkpoint+1];
    if(!next){pause();return}
    const seconds=run.marks[checkpoint][1]==='power'||next[1]==='result'?1.15:.72;
    timer=setTimeout(()=>{
      if(signal.aborted||!playing)return;
      display(next[0]);
      tick();
    },seconds*1000/Number(speed.value));
  }
  function stop(){
    clearTimeout(timer);playing=false;
  }
  function pause(){
    stop();controls();save();
  }
  function go(){
    if(!run)return;
    trace.live();playing=true;display(cursor);tick();
  }
  function display(n){
    if(!run)return;
    cursor=Math.min(run.events.length-1,Math.max(0,n));
    checkpoint=Math.max(0,run.marks.findLastIndex(m=>m[0]<=cursor));
    const [at,tag,note,d]=run.marks[checkpoint];
    if(last())stop();
    phase.value=checkpoint;
    put(sub,note);sub.title=note;
    put(count,(checkpoint+1)+' / '+run.marks.length);
    seek.max=run.marks.length-1;seek.value=checkpoint;
    seek.setAttribute('aria-valuetext',cap[tag][0]);
    bench.dataset.patchTag=tag;
    const alternate=pair[19-version];
    world.show(run,d,alternate,last());
    trace.show(cursor,{at,tag,note});
    controls();save();
  }
  function visit(n){stop();display(n)}
  function choose(v,position,play){
    stop();version=v;
    run=pair[v];trace.live();trace.use(run);
    phase.replaceChildren(...run.marks.map(([,key,,d],j)=>
      new Option((j+1)+'. '+cap[key][0]+(['path','modes','current'].includes(key)?' · '+(d.branch+1):''),j)));
    playing=!!play;
    display(position);
    if(playing)tick();
  }
  function begin(){
    stop();batch++;pair={};problem=false;pending=true;
    run=null;cursor=0;trace.reset();
    start.value=index;stage.hidden=true;gate.hidden=true;
    wait.hidden=false;put(wait,t('Computing both fields for this board…','正在求解两版辐射场…'));
    controls();
    for(const v of [version,19-version])worker.postMessage({op:'run',version:v,index,ticket:batch});
  }
  function fail(reason){
    if(signal.aborted)return;
    console.warn('Patch antenna',reason);
    worker?.terminate();worker=null;batch++;scan++;
    stop();survey.fail();info=run=null;trace.reset();pair={};problem=true;loading=pending=false;
    gate.hidden=false;stage.hidden=true;wait.hidden=true;
    put(load,t('Retry','重试'));
    put(message,t('Could not verify or run these files. Retry or select the four original files. ',
      '文件校验或运行失败，可重试或同时选择四个原件。')+String(reason).slice(-210));
    controls();
  }
  function accept({data:m}){
    if(signal.aborted)return;
    if(m.op==='error'){fail(m.reason);return}
    if(m.op==='score'){if(m.ticket===scan)survey.receive(m);return}
    if(m.op==='status'){
      put(message,({
        files:t('Checking both programs, the parameter table and all 128 masks…','核对两版程序、参数表和 128 张掩膜…'),
        runtime:t('Loading Python, NumPy and SciPy…','加载 Python、NumPy 和 SciPy…'),
        models:t('Verifying all 993 H9 values and assembling the H10 basis…','校验 993 个 H9 参数并构造 H10 的角度基…')
      })[m.status]);return;
    }
    if(m.op==='init'){
      info=m.info;loading=false;
      start.replaceChildren(...info.labels.map((r,i)=>new Option(nameOf(t,r),i)));
      trace.init(info);begin();return;
    }
    if(m.op!=='run'||m.ticket!==batch||m.run.index!==index)return;
    const result=m.run;
    let snapshot={};
    // Hold the most recent actual computed quantities for intervening scalar lines.
    for(const mark of result.marks){snapshot={...snapshot,...mark[3]};mark[3]=snapshot}
    pair[result.version]=result;
    if(pair[9]&&pair[10]){
      pending=false;wait.hidden=true;stage.hidden=false;
      const initial=restore;restore=null;
      const autoplay=initial===null&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
      choose(version,initial??0,autoplay);
    }
  }
  function request(localFiles){
    if(loading||signal.aborted)return;
    loading=true;problem=false;
    put(load,t('Loading…','加载中…'));
    put(message,t('Opening the local worker…','启动本地线程…'));
    controls();
    try{
      worker=new Worker(new URL('worker.js?v=antenna2',import.meta.url),{type:'module'});
      worker.onmessage=e=>{try{accept(e)}catch(err){fail(err)}};
      worker.onerror=e=>fail(e.message||t('Worker unavailable','无法启动工作线程'));
      worker.postMessage({op:'init',files:localFiles});
    }catch(err){fail(err)}
  }
  load.onclick=()=>request();
  local.onclick=()=>files.click();
  files.onchange=()=>{if(files.files.length)request([...files.files]);files.value=''};
  start.onchange=()=>{index=Number(start.value);restore=null;begin()};
  phase.onchange=()=>visit(run.marks[+phase.value][0]);
  speed.onchange=tick;
  speed.onblur=()=>{if(playing)tick()};
  prev.onclick=()=>{trace.live();visit(cursor-1)};
  seek.oninput=()=>{trace.live();visit(run.marks[+seek.value][0])};
  step.onclick=()=>{trace.live();visit(cursor+1)};
  next.onclick=()=>{trace.live();visit(run.marks[Math.min(run.marks.length-1,checkpoint+1)][0])};
  finish.onclick=()=>{trace.live();visit(run.events.length-1)};
  reset.onclick=()=>{trace.live();visit(0)};
  toggle.onclick=()=>{if(!info)request();else if(playing)pause();else if(last())begin();else go()};
  for(const b of buttons)b.onclick=()=>{
    const v=+b.dataset.antModel;
    if(v!==version)choose(v,0,!matchMedia('(prefers-reduced-motion: reduce)').matches);
  };
  $('.ant-compare').onclick=()=>{
    const other=19-version;
    choose(other,pair[other].events.length-1,false);
  };
  zoom.onclick=()=>{
    const expanded=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',expanded);
    zoom.innerHTML=svg('expand');
    if(expanded)zoom.querySelector('path')?.setAttribute('d','M4 9h5V4M15 4v5h5M4 15h5v5M15 20v-5h5');
    controls();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!survey.open()&&bench.classList.contains('expanded'))zoom.click();
  },{signal});
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:id}));
  signal.addEventListener('abort',()=>{
    stop();worker?.terminate();world.dispose();run=info=worker=null;pair={};
  },{once:true});
  wait.hidden=true;controls();
}
