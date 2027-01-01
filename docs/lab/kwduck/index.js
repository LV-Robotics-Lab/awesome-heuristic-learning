import {choices,development,fresh,fmt,key,layout,read,route,write,arm,pass} from './layout.js';
import {tracer} from './trace.js';
import {explain,inspector,results,verdict} from './panels.js';
import {view} from './scene.js';

function css(){
  const url=new URL('./style.css',import.meta.url).href;
  if([...document.querySelectorAll('link')].some(link=>link.href===url))return;
  const el=document.createElement('link');el.rel='stylesheet';el.href=url;document.head.append(el);
}

export function mount({panel,signal,svg,tr:t,pretty}){
  css();
  const menu=choices(t),{presets,floors,fits}=menu;
  panel.innerHTML=layout(t,svg,menu);
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const box=$('.bench'),wait=$('.kd-wait');
  const preset=$('.kd-preset'),setup=$('.kd-config'),form=$('.kd-form'),cam=$('.kd-camera');
  const seek=$('.kd-seek'),clock=$('.kd-clock'),end=$('.kd-end'),brake=$('.kd-brake');
  const toggle=$('.toggle'),line=$('.step'),tick=$('.kd-tick'),reset=$('.reset'),pace=$('.speed select');
  const expand=$('.enlarge'),joint=$('.kd-joint'),tabs=all('[data-version]'),panes=all('[data-panel]');
  const buttons=all('.kd-lane'),cards=all('.kd-data'),tags=all('.kd-tags span');
  const txt=(e,x)=>{if(e.textContent!==x)e.textContent=x};
  const explainNow=explain($('[data-panel=guide]'),t),scores=$('[data-panel=score]'),records=$('[data-panel=records]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let c=read(),revision=0,lanes,focus=0,tab='trace',worker,scene,trace,reference;
  let playing=!reduced,busy='init',failed=false,timer=0,lastTick=0,dragging=false,recordState='idle';
  let pending=null,ready=false;
  const done=()=>lanes?.every(x=>x.result);
  const elapsed=()=>lanes?Math.max(...lanes.map(l=>l.t)):0;
  const time=()=>lanes?Math.max(...lanes.map(l=>l.time)):0;
  const showWalk=()=>{if(tab==='records'||tab==='raw')show('trace')};
  function controls(){
    const finished=!!done(),lock=!ready||failed;
    box.classList.toggle('playing',playing);
    Object.assign(box.dataset,{ready:String(!lock),done:String(finished),busy,mode:tab,cursor:elapsed(),
      op:lanes?.[focus].event[0]||'',events:lanes?.[focus].events||0,case:key(c),time:fmt(time(),3)});
    const title=playing?t('Pause','暂停'):finished?t('Rerun','再运行'):t('Play','运行');
    if(toggle.getAttribute('aria-label')!==title){
      toggle.setAttribute('aria-label',title);
      toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+title+'</span>';
    }
    toggle.disabled=reset.disabled=seek.disabled=lock;
    stepDisabled(lock||finished);
    for(const el of [preset,cam,setup,joint,...tabs,...buttons,...cards,$('.kd-home')])el.disabled=lock;
    txt($('.runstate'),failed?t('Stopped','出错'):lock?t('Loading','加载中'):busy==='end'||pending?
      t('Computing…','计算中…'):playing?t('Running','运行中'):finished?t('Scored','已判分'):t('Paused','已暂停'));
    function stepDisabled(v){
      line.disabled=tick.disabled=end.disabled=v;
      brake.disabled=v||elapsed()>=64;
    }
  }
  function pause(){
    playing=false;clearTimeout(timer);controls();
  }
  function fail(detail){
    if(failed||signal.aborted)return;
    failed=true;busy='';pause();
    worker?.terminate();
    wait.hidden=false;wait.querySelector('button').hidden=false;
    txt(wait.querySelector('span'),t('Live execution stopped. Check WebGL and access to the pinned model and code. ',
      '实跑已中止，请检查 WebGL、模型与原代码的访问情况。')+String(detail).slice(-300));
    wait.querySelector('button').onclick=()=>location.reload();
  }
  function run(mode,target=0){
    if(!ready||failed||busy||done())return;
    if(lanes[focus].result&&!lanes[1-focus].result&&tab==='trace')focus=1-focus;
    trace.follow();busy=mode;controls();
    worker.postMessage({type:'run',mode,target,revision});
  }
  function play(){
    if(!playing||busy||failed||!ready||done()||signal.aborted)return;
    const at=elapsed();
    // On a guard stop the frozen lane stays visible. Let its cause be read
    // before the trace follows the other walk through braking.
    const guardPause=pace.value==='auto'&&tab==='trace'&&!!lanes[focus].result;
    const keyBeat=pace.value==='auto'&&(at===0||at===64);
    const mode={auto:keyBeat?'beat':'hip',trace:'line',beat:'beat',slow:'command',real:'command'}[pace.value];
    const delay={auto:keyBeat?255:at>=59&&at<79?102:52,trace:290,beat:176,slow:80,real:20}[pace.value];
    clearTimeout(timer);
    timer=setTimeout(()=>{lastTick=performance.now();run(mode)},Math.max(guardPause?780:0,lastTick+delay-performance.now()));
  }
  function start(config,auto=false,target=null){
    c={...config};syncControls();clearTimeout(timer);
    pending=target;playing=auto;ready=false;busy=revision?'reset':'init';
    revision++;trace?.follow();controls();
    worker.postMessage({type:busy,revision,config:c});
  }
  function syncControls(){
    const idx=presets.findIndex(([,preset])=>key(c)===key(preset));
    preset.value=idx<0?'custom':idx;
    const note=[floors[c.surface],c.name.slice(-2),fits[c.stage],String(c.seed||t('fixed','定时'))];
    if(c.original)note.push(t('old reset','旧初始化'));
    txt($('.kd-line output'),note.join(' · '));
  }
  function switchConfig(config){
    closeForm();write(config);show('trace');focus=0;
    start(config,!reduced);
  }
  function skip(to){
    pause();closeForm();showWalk();trace.follow();
    // A seek to an earlier tick always reconstructs both policies from the start.
    if(busy||to===0||to<=elapsed()||done())start(c,false,to||null);
    else run(to===114?'end':'command',to);
  }
  function refresh(){
    if(!lanes)return;
    const lane=lanes[focus];
    txt($('.kd-focus'),'AB'[focus]);
    $('.kd-focus').title=arm(lane.arm,t);
    box.dataset.focus='AB'[focus];
    let current=lane.event[0];
    if(tab==='trace')trace.update(lane);
    if(tab==='guide')explainNow(lane,c);
    if(tab==='score')results(scores,t,lanes,c,reference);
    if(tab==='records'){
      txt($('.watch span'),t('Archive','实机存档'));
      txt($('.watch output'),t('Read-only sensor checks','只读传感器复核'));
    }else{
      txt($('.watch span'),'#'+lane.t+' · '+fmt(lane.time,3)+' s');
      const summary=[current,t('tilt ','倾角 ')+fmt(lane.obs.tilt,1)+'°',
        fmt(lane.obs.peak,0)+' mA',fmt(lane.estimate,1)+' V'];
      txt($('.watch output'),summary.join(' · '));
    }
    for(let i=0;i<2;i++){
      const l=lanes[i],r=l.result,btn=buttons[i],card=cards[i];
      btn.setAttribute('aria-pressed',i===focus);
      txt(btn.querySelector('span'),arm(l.arm,t));
      txt(btn.querySelector('b'),fmt(l.along)+' cm');
      txt(btn.querySelector('small'),r?verdict(r,t):l.t<64?t('Walking','前进'):t('Braking','制动'));
      btn.dataset.pass=r?String(pass(r)):'';
      const stance=foot=>{
        const on=new Set(l.contacts.filter(contact=>contact[0]===foot).map(contact=>contact[1]));
        return on.size===2?t('both','跨界'):on.has(0)?t('mat','垫'):on.has(1)?t('wood','木'):t('air','悬');
      };
      txt(tags[i],t('L ','左 ')+stance(0)+'  ·  '+t('R ','右 ')+stance(1));
      const s=fmt(l.obs.drive,4);
      const phase=l.rows.W27?.[1];
      const value=r?fmt(r.active_ticks===64?r.distance_cm:null)+' cm':s+' rad';
      txt(card.querySelector('span'),r?t('At 64','第 64 拍'):t('Sine','正弦项'));
      txt(card.querySelector('b'),value);
      const stamp=r?(c.surface==='edge'?(r.wood_finish?t('Crossed','双足跨出'):t('No crossing','未跨出')):t('Tick ','拍 ')+l.t):
        t('Phase ','相位 ')+(phase??'—')+' / 16';
      txt(card.querySelector('output'),stamp+' ↗');
      Object.assign(btn.dataset,{arm:l.arm,op:l.event[0],t:l.t,sine:l.obs.drive??'',stop:r?.stop||'',
        distance:r?.distance_cm??'',finish:r?.finish_cm??'',wood:r?.wood_finish??'',guard:l.rows.B125?.[1]??''});
    }
    if(!dragging){seek.value=elapsed();txt(clock,elapsed()+' / 114')}
    controls();
  }
  function show(next){
    tab=next;
    tabs.forEach(b=>b.setAttribute('aria-pressed',b.dataset.version===tab));
    panes.forEach(b=>b.hidden=b.dataset.panel!==tab);
    if(tab==='raw'&&lanes){pause();trace.raw(lanes[focus])}
    if(tab==='records'&&ready){
      pause();
      if(recordState==='idle'){
        records.textContent=t('Checking packet hashes and recomputing lifts…','正在校验记录并重算抬脚事件…');
        recordState='loading';worker.postMessage({type:'hardware'});
      }
    }
    refresh();
  }
  function selectLane(i,mode='trace'){
    focus=i;trace?.follow();show(mode);
  }
  function data(e){
    if(signal.aborted||failed)return;
    const d=e.data;
    if(d.type==='error'){fail(d.error);return}
    if(d.type==='progress'){
      const note={inputs:t('Verifying program and meshes','校验程序和模型'),python:t('Python runtime','Python 环境'),
        model:t('Compiling the robot','编译机器人'),records:t('Checking telemetry','核对传感器记录')}[d.kind];
      const str=note+(d.kind==='python'?' · '+fmt(d.n/1e6,1)+' / '+fmt(d.total/1e6,1)+' MB':
        d.total>1?' · '+d.n+'/'+d.total:'')+'…';
      txt(d.kind==='records'?records:wait.querySelector('span'),str);return;
    }
    if(d.type==='hardware'){
      recordState='done';inspector(records,d.records,t);
      records.dataset.packets=Object.values(d.records).reduce((n,r)=>n+r.series.length,0);
      return;
    }
    if(d.type==='unavailable'){
      recordState='idle';records.textContent=t('Could not verify the archive. ','未能核验存档。')+d.error.slice(-180);
      return;
    }
    if(d.type==='model'){
      scene.build(d.art);
      trace=tracer(box,t,pretty,d,pause);
      return;
    }
    if(d.type!=='frame'||revision!==d.revision)return;
    lanes=d.lanes;busy='';ready=true;wait.hidden=true;
    if(pending){const target=pending;pending=null;run(target===114?'end':'command',target);return}
    if(done())playing=false;
    scene.update(lanes,c.surface);refresh();
    play();
  }

  const edit=form.elements;
  function fillNoise(seed){
    const el=edit.noise;
    el.replaceChildren();
    for(const [group,items] of [[t('Later seeds','后设种子'),edit.pair.value==='initial'?[]:fresh],
      [t('Development','开发组'),development]]){
      if(!items.length)continue;
      const opt=document.createElement('optgroup');opt.label=group;
      for(const n of items)opt.append(new Option(n||t('Fixed timing','固定时钟'),n||0));
      el.append(opt);
    }
    el.value=String(seed||0);
    if(el.selectedIndex<0)el.value='0';
  }
  function formNote(){
    const old=edit.resetMode.value==='old',initial=edit.pair.value==='initial';
    form.querySelector('p').textContent=(initial?t('Initial constants exist only for the development starts. ','初始参数只在开发组做过对照。'):
      t('Only the hip sine coefficient changes. ','两边只改髋部正弦项系数。'))+
      (old?t('The historical reset can place the feet inside the mat.','旧版初始化可能让脚一开始就陷入垫内。'):
        t('The corrected floor reset uses both materials. The refit also changes joint offsets and motor lag.','修正版考虑两种地面。重标定还会改变关节偏置和电机延迟。'));
  }
  function openForm(){
    pause();setup.setAttribute('aria-expanded','true');form.hidden=false;
    edit.pair.value=c.initial?'initial':'sine';edit.floor.value=c.surface;
    edit.pose.value=c.name;edit.fit.value=c.stage;edit.resetMode.value=c.original?'old':'reviewed';
    fillNoise(c.seed);formNote();edit.pair.focus({preventScroll:true});
  }
  function closeForm(){
    setup.setAttribute('aria-expanded','false');form.hidden=true;syncControls();
  }
  setup.onclick=()=>form.hidden?openForm():closeForm();
  $('.kd-cancel').onclick=closeForm;
  edit.pair.onchange=()=>{fillNoise(Number(edit.noise.value));formNote()};
  edit.resetMode.onchange=formNote;
  form.onsubmit=e=>{
    e.preventDefault();
    switchConfig({name:edit.pose.value,surface:edit.floor.value,stage:edit.fit.value,
      seed:Number(edit.noise.value)||null,initial:edit.pair.value==='initial',original:edit.resetMode.value==='old'});
  };
  preset.onchange=()=>preset.value==='custom'?openForm():switchConfig(presets[+preset.value][1]);
  cam.onchange=()=>scene.camera(cam.value);
  $('.kd-home').onclick=()=>{cam.value='three';scene.camera('three')};
  buttons.forEach((btn,i)=>btn.onclick=()=>selectLane(i,tab==='guide'?'guide':'trace'));
  cards.forEach((btn,i)=>btn.onclick=()=>selectLane(i,lanes[i].result?'score':'guide'));
  tabs.forEach(btn=>btn.onclick=()=>show(btn.dataset.version));
  joint.onclick=()=>{show('guide');const title=$('.kd-sub');title.parentNode.scrollTop=title.offsetTop-8};
  seek.oninput=()=>{pause();dragging=true;txt(clock,seek.value+' / 114')};
  seek.onpointercancel=()=>{dragging=false;refresh()};
  seek.onchange=()=>{dragging=false;skip(+seek.value)};
  brake.onclick=()=>skip(64);
  end.onclick=()=>skip(114);
  reset.onclick=()=>{pause();closeForm();showWalk();start(c)};
  function manual(mode){
    pause();closeForm();if(mode==='line')show('trace');else showWalk();trace.follow();
    // If a frame is in flight, wait for that actual execution pause.
    if(!busy)run(mode);
  }
  tick.onclick=()=>manual('command');
  line.onclick=()=>manual('line');
  pace.onchange=()=>{if(playing)play()};
  toggle.onclick=()=>{
    if(playing){pause();return}
    closeForm();showWalk();trace.follow();
    if(done()){show('trace');start(c,true);return}
    playing=true;controls();play();
  };
  expand.onclick=()=>{
    const big=box.classList.toggle('expanded');document.body.classList.toggle('big-lab',big);
    expand.setAttribute('aria-label',big?t('Shrink view','缩小视图'):t('Expand view','放大视图'));
    expand.innerHTML=svg('expand');
    if(big)expand.querySelector('path').setAttribute('d','M4 9h5V4M15 4v5h5M4 15h5v5M15 20v-5h5');
  };
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(!form.hidden)closeForm();
    else if(box.classList.contains('expanded'))expand.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:route}));
  signal.addEventListener('abort',()=>{clearTimeout(timer);worker?.terminate()},{once:true});
  show('trace');controls();syncControls();
  try{
    scene=view($('.kd-canvas'),signal);
    worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onmessage=e=>{try{data(e)}catch(err){fail(err)}};
    worker.onerror=e=>fail(e.message||t('Worker failed','工作线程异常'));
    fetch(new URL('./reference.json',import.meta.url),{signal}).then(r=>r.ok?r.json():null).then(ref=>{
      if(!signal.aborted){reference=ref;if(lanes&&tab==='score')refresh()}
    }).catch(()=>{});
    start(c,!reduced);
  }catch(e){fail(e)}
}
