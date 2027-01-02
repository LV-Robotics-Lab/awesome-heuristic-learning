import {mountFrame,tag} from '../program-view/view.js';
import {methods,seeds,upstream,dataURL} from './engine.js';
import {titles,guide,valueFor,keyFor} from './guide.js';
import {editor} from './editor.js';
import {board} from './board.js';

const id='kori-sets',url=n=>new URL(n,import.meta.url);
function layout(t,svg){
  const link=' target="_blank" rel="noopener noreferrer"';
  return {id,style:url('style.css'),link:upstream+'USAGE.md',
    top:'<select class="kset-task" aria-label="'+t('Problem','问题')+'">'+
      '<option value="cover">'+t('Set cover','集合覆盖')+'</option><option value="cut">'+t('Max-Cut','最大割')+'</option></select>'+
      '<select class="kset-case" aria-label="'+t('Instance','实例')+'"></select>'+
      '<select class="kset-seed" aria-label="'+t('Random seed','随机种子')+'"></select>',
    html:'<div class="kset-wrap">'+
      '<div class="kset-scene"><canvas class="kset-canvas" role="img"></canvas></div>'+
      '<div class="kset-box"><button class="kset-prev" aria-label="'+t('Previous switch','上一个开关')+'">'+svg('left')+'</button>'+
      '<output class="kset-picked"></output><input type="range" min="0" max="0" value="0" class="kset-switch" aria-label="'+t('Inspect switch','检查开关')+'">'+
      '<button class="kset-next" aria-label="'+t('Next switch','下一个开关')+'">'+svg('right')+'</button></div>'+
      '<div class="kset-caption"><b></b><output></output><button class="kset-jump"></button></div>'+
      '<div class="kset-title"><span></span><a class="kset-data"'+link+'></a><a class="kset-pub"'+link+'>'+t('Published','作者成绩')+' ↗</a></div>'+
      '<div class="kset-methods">'+[0,1,2,3].map(()=>'<button data-method=""><span></span><output>—</output><small></small></button>').join('')+'</div></div>'};
}

export function mount(ctx){
  const {tr:t,svg,signal,panel}=ctx;
  mountFrame(ctx,layout(t,svg));
  const $=s=>panel.querySelector(s),bench=$('.bench'),wait=$('.rv-wait');
  const picker=$('.kset-case'),jump=$('.kset-jump'),speed=$('.speed select'),resize=$('.enlarge');
  const family=$('.kset-task'),seed=$('.kset-seed'),cards=titles(t);
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),finish=$('.rv-end'),prev=$('.rv-prev'),seek=$('.rv-seek');
  const buttons=[...panel.querySelectorAll('[data-method]')];
  const pickerMain=ctx.logisticsPicker(id),wideTitle=pickerMain.selectedOptions[0].text;
  $('.stage-head').prepend(pickerMain);
  const tight=matchMedia('(max-width:525px),(max-width:990px) and (min-width:821px)');
  function labels(){
    pickerMain.selectedOptions[0].text=tight.matches?t('Sets','集合'):wideTitle;
    family.options[0].text=tight.matches?t('Cover','集合覆盖'):t('Set cover','集合覆盖');
    for(const opt of seed.options)opt.text=(tight.matches?'':t('Seed ','种子 '))+opt.value;
  }
  tight.addEventListener('change',labels,{signal});
  const worker=new Worker(url('worker.js'),{type:'module'}),draw=board(ctx,pause),notes=guide(t);
  const u=new URL(location.href).searchParams,reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let task=u.get('setTask')==='cut'?'cut':'cover';
  let method=methods[task].includes(Number(u.get('setMode')??-1))?+u.get('setMode'):methods[task].at(-1);
  let choices,pane,trial,index=0,timer=0,playing=false,failed=false,seq=0,checkpoint=-1;
  const results=new Map();
  const events=()=>trial.events;
  const ready=()=>!!trial&&!failed&&!signal.aborted;
  const done=()=>ready()&&index===events().length-1;
  const auto=()=>!reduce.matches&&bench.dataset.mode==='trace'&&u.get('calls')!=='1';
  const landmarks=new Map([
    [96,t('First','首解')],[69,t('Undo','拆除')],[50,t('Skip','过滤')],[34,t('Save','保留')],
    [55,t('Pick','选择')],[93,t('Merge','合并')],[103,t('Swap','翻转')],[105,t('Check','检查')],[23,t('Best','最优')]
  ]);
  function save(){
    const loc=new URL(location.href);
    for(const [k,v] of Object.entries({setTask:task,setCase:picker.value,setMode:method,setSeed:seed.value}))loc.searchParams.set(k,v);
    history.replaceState(history.state,'',loc);
  }
  function configure(initial=false){
    family.value=task;picker.replaceChildren();seed.replaceChildren();
    for(const key of choices[task])picker.add(new Option(key,key));
    for(const key of seeds[task])seed.add(new Option(t('Seed ','种子 ')+key,key));
    labels();
    if(initial&&choices[task].includes(u.get('setCase')))picker.value=u.get('setCase');
    if(initial&&seeds[task].includes(+u.get('setSeed')))seed.value=u.get('setSeed');
    buttons.forEach((b,i)=>{
      const mode=methods[task][i];b.dataset.method=mode;
      b.querySelector('span').textContent=mode+' · '+cards[task][i];
    });
    const cover=task==='cover';
    $('.kset-data').href=dataURL[task];$('.kset-data').textContent=(cover?'OR-Library':'Gset')+' ↗';
    $('.kset-pub').href=upstream+task+'.csv';
    $('.blurb').textContent=cover?t(
      'Light every lamp for the lowest fee. Each switch buys one set of lamps. Compare 2 and 5 on the same seed to see what happens when repairs skip expensive switches. The browser has 60 ms.',
      '让所有灯都亮起来，费用越低越好。每个开关能点亮一组灯。用同一种子对比模式 2 与 5，观察修补时跳过高价开关的影响。浏览器限时 60 毫秒。'):t(
      'A cable scores +1 or −1 only if its switches are on opposite sides. Maximize the total. Compare 3 and 4 on the same seed to see how a group swap changes the score. The browser has 70 ms.',
      '每条线缆只在两端开关分属不同组时计 +1 或 −1 分，目标是让总分最高。用相同种子比较模式 3 和 4，看看整组翻转的效果。浏览器限时 70 毫秒。');
  }
  function controls(){
    const lock=!ready(),finished=done();
    Object.assign(bench.dataset,{done:finished,ready:!lock,cursor:index,method,case:picker.value,task,seed:seed.value});
    bench.classList.toggle('playing',playing);
    const label=playing?t('Pause','暂停'):finished?t('Rerun','重新运行'):t('Play','运行');
    if(toggle.ariaLabel!==label){toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';toggle.ariaLabel=label}
    prev.ariaLabel=prev.title;step.ariaLabel=t('Step one operation','执行一步');reset.ariaLabel=t('Reset','重置');
    for(const b of [toggle,picker,seed,family,reset,seek,speed])b.disabled=lock;
    step.disabled=finish.disabled=lock||finished;prev.disabled=lock||index===0;
    jump.disabled=lock||finished||checkpoint<0;
    jump.textContent=(checkpoint>=0&&!lock?landmarks.get(events()[checkpoint].line):t('Next','继续'))+' →';
    for(const b of buttons){b.disabled=lock;b.setAttribute('aria-pressed',+b.dataset.method===method)}
    seek.max=lock?0:events().length-1;seek.value=index;
    $('.rv-count').textContent=lock?'—':(index+1)+' / '+events().length;
    $('.runstate').textContent=failed?t('Error','错误'):lock?t('Loading','加载中'):playing?t('Running','运行中'):
      finished?t('Complete','已完成'):t('Paused','已暂停');
    resize.ariaLabel=bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开');
  }
  function pause(){
    clearTimeout(timer);playing=false;
    if(ready())draw(trial,events()[index],0);
    controls();
  }
  function updateCards(){
    const {id,seed,archive,metrics,reference,ms}=trial;
    $('.kset-title span').textContent=t('Reference ','参考值 ')+reference;
    results.set([id,seed,method].join(),{score:metrics[0],ms,steps:metrics[1]});
    for(const b of buttons){
      const k=+b.dataset.method,r=results.get([id,seed,k].join()),published=archive[seed+'_'+k];
      b.querySelector('output').textContent=r?t('Run ','本次 ')+r.score:t('Run','运行')+' →';
      b.querySelector('small').textContent=t('Pub. ','作者 ')+published;
      b.title=r?r.steps+t(' steps · ',' 步 · ')+r.ms+' ms':t('Run this method','运行此方法');
      b.dataset.bound=String(r?.score===reference);b.dataset.count=r?.score??'';
    }
  }
  function duration(){
    const n=events()[index].line;
    const base=[96,69,50,93,103,105,23].includes(n)?740:
      [20,25,46].includes(n)?340:n===34?420:220;
    return Math.max(36,Math.round(base/+speed.value));
  }
  function show(i){
    index=i;
    if(done())playing=false;
    const e=events()[i],n=e.line;
    const important=task==='cover'?[96,69,50]:[93,103,105,23];
    checkpoint=events().findIndex((q,j)=>j>i&&important.includes(q.line));
    if(checkpoint<0)checkpoint=events().findIndex((q,j)=>j>i&&landmarks.has(q.line));
    pane.paint(trial,method,i);
    draw(trial,e,playing&&!reduce.matches?Math.min(duration()*.83,230):0);
    $('.kset-caption b').textContent=notes.get(keyFor(task,n)).name;
    $('.kset-caption output').textContent=valueFor(e,t);
    controls();
  }
  function advance(){
    if(!ready()||done())return;
    show(index+1);queue();
  }
  function queue(){
    clearTimeout(timer);if(playing&&ready()&&!done())timer=setTimeout(advance,duration());
  }
  function inspect(i){
    if(!ready()||i<0||i>=events().length)return;
    clearTimeout(timer);playing=false;show(i);
  }
  function fail(reason){
    failed=true;pause();wait.hidden=false;wait.textContent=t('Cannot start this run.','无法开始运行。');
    tag(wait,'small','',reason);tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function run(play){
    clearTimeout(timer);playing=play;trial=null;index=0;
    controls();wait.hidden=false;wait.textContent=t('Running the C++ solver…','正在运行 C++ 求解器…');
    worker.postMessage({task,id:picker.value,mode:method,seed:+seed.value,seq:++seq});
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.seq!=null&&m.seq!==seq)return;
    if(m.type==='error'){fail(m.reason);return}
    if(m.type==='init'){
      pane=editor(ctx,m.text,inspect,pause);
      choices=m.choices;configure(true);run(auto());return;
    }
    trial=m.trial;wait.hidden=true;updateCards();show(0);queue();
  };
  worker.onerror=e=>fail(e.message);
  for(const b of buttons)b.onclick=()=>{method=+b.dataset.method;save();run(auto())};
  reset.onclick=()=>inspect(0);
  toggle.onclick=()=>{
    if(playing){pause();return}
    if(bench.dataset.mode!=='trace'||!$('.exec-list').hidden)pane.show('trace');
    if(done()){run(true);return}
    playing=true;controls();queue();
  };
  step.onclick=()=>{pause();advance()};
  seek.oninput=()=>inspect(+seek.value);prev.onclick=()=>inspect(index-1);
  finish.onclick=()=>inspect(events().length-1);
  jump.onclick=()=>inspect(checkpoint);
  speed.onchange=()=>queue();picker.onchange=seed.onchange=()=>{save();run(auto())};
  family.onchange=()=>{task=family.value;method=methods[task].at(-1);configure();save();run(auto())};
  resize.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls()};
  document.addEventListener('keydown',e=>{
    if(!e.defaultPrevented&&e.key==='Escape'&&bench.classList.contains('expanded'))resize.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  signal.addEventListener('abort',()=>{clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  controls();wait.textContent=t('Loading C++…','正在载入 C++…');ctx.onFrame?.();
  worker.postMessage({});
}
