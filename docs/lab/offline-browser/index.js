import {mountFrame,tag} from '../program-view/view.js?v=survey4';
import {session} from './session.js';
import {editor} from './editor.js';
import {display} from './display.js';
import {variants,link,commit,repo} from './sources.js';
import {defaults,labels} from './describe.js';

const id='offline-browser';
function layout(t){
  return {
    id,style:new URL('style.css',import.meta.url),link:link(variants.frozen),
    top:'<strong>'+t('Offline browser','离线工作台')+'</strong>'+
      '<select class="hc-kind" aria-label="'+t('Task','任务')+'"></select>'+
      '<select class="hc-case" aria-label="'+t('Held-out request','留出任务')+'"></select>',
    html:'<div class="hc-box">'+
      '<div class="hc-head"><div class="hc-request"></div><button class="hc-before" hidden></button><button class="hc-zoom" disabled></button></div>'+
      '<div class="hc-surface"><div class="hc-world"></div><div class="hc-marks" aria-hidden="true"></div></div>'+
      '<div class="hc-data"><span class="hc-action"></span><output class="hc-result"></output>'+
        '<button disabled class="hc-details">'+t('Inspect','本步数据')+' ↗</button></div>'+
      '<div class="hc-compare" role="group" aria-label="'+t('Compare policy versions','比较各版程序')+'"></div>'+
      '</div><div class="hc-drawer" role="dialog" aria-labelledby="hc-heading" hidden><header>'+
        '<strong class="hc-heading" id="hc-heading"></strong><button class="hc-close">'+t('Close','关闭')+' ×</button></header>'+
        '<div class="hc-body" tabindex="0"></div></div>'
  };
}

export function mount(ui){
  const {panel,signal,tr:t,svg}=ui;
  mountFrame(ui,layout(t));
  const $=s=>panel.querySelector(s),bench=$('.bench'),status=$('.rv-wait');
  const type=$('.hc-kind'),trial=$('.hc-case'),speed=$('.speed select'),seek=$('.rv-seek');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),end=$('.rv-end'),prev=$('.rv-prev'),expand=$('.enlarge');
  const params=new URLSearchParams(location.search),names=labels(t);
  let stage=Object.hasOwn(variants,params.get('hcuPolicy'))?params.get('hcuPolicy'):'frozen';
  let seed=Number(params.get('hcuSeed'))||defaults.ticket;
  let ready=false,busy=false,stopped=false,run='',ticket=0,timer=0;
  let driver,screen,code,events=[],cursor=-1;
  const log=new Map(),buttons={};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const done=()=>!!events[cursor]?.last;
  const active=()=>ready&&!stopped&&!signal.aborted;
  const reviewing=()=>cursor<events.length-1;
  const auto=reduced?'':'play';
  for(const key of Object.keys(defaults))type.add(new Option(names[key],key));
  for(const key of ['02','03','frozen']){
    const button=buttons[key]=tag($('.hc-compare'),'button');
    button.dataset.stage=key;
    tag(button,'span','',names[key]);tag(button,'output');
    button.onclick=()=>choose(seed,key);
  }
  function controls(){
    const on=active(),finished=done(),playing=!!run;
    bench.classList.toggle('playing',playing);
    Object.assign(bench.dataset,{ready:String(!!on),done:String(finished),busy:String(busy),
      stage,seed:String(seed),cursor:String(cursor),op:events[cursor]?.op||''});
    const label=playing?t('Pause','暂停'):finished?t('Rerun','重跑'):t('Play','运行');
    const icon=playing?'pause':'play';
    if(toggle.getAttribute('aria-label')!==label){
      toggle.innerHTML=svg(icon)+'<span>'+label+'</span>';toggle.setAttribute('aria-label',label);
    }
    toggle.disabled=!on;
    reset.disabled=!on;step.disabled=!on||busy||finished;
    prev.disabled=!on||busy||cursor<=0;end.disabled=!on||finished||run==='end';
    seek.disabled=!on||busy||events.length<2;seek.max=Math.max(0,events.length-1);
    seek.value=Math.max(0,cursor);$('.rv-count').textContent=(cursor+1)+' / '+events.length;
    type.disabled=trial.disabled=!on;
    $('.runstate').textContent=stopped?t('Error','出错'):!ready?t('Loading','加载中'):
      run==='end'?t('Finishing','运行中'):playing?t('Running','运行中'):busy?t('Computing','计算中'):
      reviewing()?t('Review','回看'):finished?t('Complete','完成'):cursor===0?t('Ready','就绪'):t('Paused','暂停');
    for(const [key,b] of Object.entries(buttons)){
      b.disabled=!on;b.setAttribute('aria-pressed',String(key===stage));
      const result=log.get(seed+'/'+key),score=b.querySelector('output');
      score.textContent=result?((result.error?'× ':'✓ ')+result.action):'';
      score.dataset.status=result?(result.error?'fail':'pass'):'';
      b.title=result?(result.error||t('Passed','通过'))+' · '+result.action+t(' actions',' 次操作'):names[key];
    }
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
  }
  function fail(e,source=false){
    if(signal.aborted)return;
    stopped=true;run='';busy=false;clearTimeout(timer);controls();
    status.hidden=false;
    status.textContent=source?t('Could not verify all eight original files. Retry or choose this revision’s extracted browser folder.',
      '未能核实全部八份原始文件。可以重试，或选择对应提交解压后的 browser 文件夹。'):
      t('The workbench stopped before grading.','工作台在判分前停止。');
    tag(status,'small','',String(e.message||e).slice(-300));
    const retry=tag(status,'button','',t('Retry','重试'));retry.onclick=()=>location.reload();
    if(source){
      const repoLink=tag(status,'a','','↗ '+repo+' · '+commit.slice(0,7));
      repoLink.href='https://github.com/'+repo+'/tree/'+commit+'/records/browser';
      repoLink.target='_blank';repoLink.rel='noopener noreferrer';
      const choose=tag(status,'button','',t('Use a local folder','选择本机文件夹'));
      const pick=tag(status,'input');
      pick.type='file';pick.webkitdirectory=true;pick.multiple=true;pick.hidden=true;
      choose.onclick=()=>pick.click();
      pick.onchange=()=>{if(pick.files.length)boot(pick.files)};
    }
  }
  function pause(){run='';clearTimeout(timer);controls()}
  function render(){
    if(cursor<0)return;
    screen.paint(events,cursor,stage);code.paint(events,cursor);controls();
  }
  function jump(index){
    if(index<0||index>=events.length)return;
    pause();cursor=index;render();
  }
  function schedule(){
    clearTimeout(timer);
    if(!run||done()||document.hidden||busy)return;
    const ms=events[cursor]?.op==='view'?470:700;
    if(run==='end'){void advance();return}
    timer=setTimeout(advance,ms/Number(speed.value));
  }
  async function advance(){
    if(!active()||busy)return;
    clearTimeout(timer);
    if(reviewing()){
      cursor=run==='end'?events.length-1:cursor+1;
      if(done())run='';
      render();schedule();return;
    }
    if(done())return;
    const a=ticket,start=cursor;
    busy=true;controls();
    try{
      const event=await driver.next();
      if(signal.aborted||a!==ticket)return;
      if(event.last){log.set(seed+'/'+stage,{error:event.error,action:event.action});run=''}
      events.push(event);busy=false;
      if(start===cursor)cursor=events.length-1;
      render();schedule();
    }catch(e){if(a===ticket)fail(e)}
  }
  async function start(intent){
    const a=++ticket;
    clearTimeout(timer);run=intent;busy=true;
    events=[];cursor=-1;screen.clear();code.reset(stage);controls();
    try{
      const initial=await driver.reset(seed,stage);
      if(signal.aborted||a!==ticket)return;
      events=[initial];cursor=0;busy=false;
      ready=true;status.hidden=true;
      render();schedule();
    }catch(e){if(a===ticket)fail(e)}
  }
  function choose(next,version,first=false){
    if(!first&&!active())return;
    const plan=driver.info.plan;
    const spec=plan.find(p=>p.seed===next)||plan.find(p=>p.seed===defaults.ticket);
    seed=spec.seed;stage=version;type.value=spec.kind;
    trial.replaceChildren();
    for(const [i,s] of plan.entries())if(s.kind===spec.kind){
      const variation=s.remix?' · '+t('Remix','重组'):'';
      const tag='#'+(i+1)+' · L'+s.level+variation;
      const option=new Option(tag+' · '+s.seed,s.seed);
      option.title=String(s.seed);trial.add(option);
    }
    trial.value=String(seed);trial.title=t('Seed ','种子 ')+seed;
    if(!first){
      const url=new URL(location.href);
      url.searchParams.set('hcuSeed',seed);url.searchParams.set('hcuPolicy',stage);
      history.replaceState(null,'',url);
    }
    start(auto);
  }
  async function boot(folder){
    stopped=false;controls();
    status.textContent=t('Checking the workbench and three Python programs…','正在核验工作台与三份 Python 程序…');
    try{
      driver=await session({host:$('.hc-world'),signal,folder,title:t('Synthetic workbench','合成工作台')});
      if(signal.aborted)return;
      code=editor(ui,driver.files,{pause,jump});
      screen=display(ui,driver,{pause,focus:code.focus});
      if(!driver.info.jspi)note.textContent+=' '+t(
        'This engine recomputes the Python prefix at each step, using this run’s own page replies.',
        '当前引擎按本次页面回复，在每步重算此前的 Python 代码。');
      choose(seed,stage,true);
    }catch(e){fail(e,!driver)}
  }
  type.onchange=()=>choose(defaults[type.value],stage);
  trial.onchange=()=>choose(Number(trial.value),stage);
  seek.oninput=()=>jump(Number(seek.value));prev.onclick=()=>jump(cursor-1);
  reset.onclick=()=>start('');
  step.onclick=()=>{pause();advance()};
  end.onclick=()=>{run='end';advance();controls()};
  speed.onchange=()=>schedule();
  toggle.onclick=()=>{
    if(run){pause();return}
    if(done()){start('play');return}
    run='play';advance();controls();
  };
  expand.onclick=()=>{
    const state=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',state);controls();
  };
  reset.ariaLabel=t('Reset','重置');step.ariaLabel=t('Step','单步');prev.ariaLabel=prev.title;
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:id}));
  document.addEventListener('visibilitychange',()=>{clearTimeout(timer);if(!document.hidden)schedule()},{signal});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')&&$('.hc-drawer').hidden&&!e.defaultPrevented)expand.click();
  },{signal});
  signal.addEventListener('abort',()=>{ticket++;clearTimeout(timer);document.body.classList.remove('big-lab')},{once:true});
  const note=$('.blurb');
  note.textContent=t('Synthetic workbench · Compare three versions on the same request. ✓ and × show this visit’s results. The page clock keeps running during pauses, so wait counts can vary.',
    '合成工作台 · 可在同一任务上切换三版程序。✓ 和 × 标出本次判定与操作数。暂停时页面仍计时，等待次数可能不同。');
  boot();
}
