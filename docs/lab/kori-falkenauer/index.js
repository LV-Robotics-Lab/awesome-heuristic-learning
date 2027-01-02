import {mountFrame,tag} from '../program-view/view.js';
import {methods,upstream,repo,dataURL} from './engine.js';
import {titles,guide,valueFor} from './guide.js';
import {editor} from './editor.js';
import {warehouse} from './warehouse.js';

const id='kori-falkenauer',url=n=>new URL(n,import.meta.url);
function layout(t,svg){
  const title=titles(t),link=' target="_blank" rel="noopener noreferrer"';
  return {id,style:url('style.css'),link:upstream+'USAGE.md',
    top:'<select class="kf-case" aria-label="'+t('Packing instance','装箱题目')+'"></select>'+
      '<a class="kf-data" href="'+dataURL+'"'+link+'>OR-Library ↗</a><button class="kf-jump"></button>',
    html:'<div class="kf-wrap">'+
      '<div class="kf-scene"><canvas class="kf-canvas" role="img"></canvas></div>'+
      '<div class="kf-box"><button class="kf-prev" aria-label="'+t('Previous box','上一箱')+'">'+svg('left')+'</button>'+
      '<output class="kf-picked"></output><button class="kf-next" aria-label="'+t('Next box','下一箱')+'">'+svg('right')+'</button></div>'+
      '<div class="kf-caption"><span></span><b></b><output></output></div>'+
      '<div class="kf-title"><span></span><a href="'+repo+'supplement/packing.csv"'+link+'>'+t('Published counts','作者箱数')+' ↗</a></div>'+
      '<div class="kf-methods">'+methods.map(k=>'<button data-method="'+k+'"><span>'+title[k]+'</span><output>—</output><small></small></button>').join('')+'</div></div>'};
}

export function mount(ctx){
  const {tr:t,svg,signal,panel}=ctx;
  mountFrame(ctx,layout(t,svg));
  const $=s=>panel.querySelector(s),bench=$('.bench'),wait=$('.rv-wait');
  const picker=$('.kf-case'),jump=$('.kf-jump'),speed=$('.speed select'),resize=$('.enlarge');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),finish=$('.rv-end'),prev=$('.rv-prev'),seek=$('.rv-seek');
  const buttons=[...panel.querySelectorAll('[data-method]')];
  $('.stage-head').prepend(ctx.logisticsPicker(id));
  $('.blurb').textContent=t('All sizes are known up front. Try Repack on u120_07 and Triples on t60_07. Select any box to check its contents. Each search has 85 ms of browser time. The authors used CPU time.',
    '开始前已知所有物品大小。在 u120_07 试试拆箱，在 t60_07 试试三件组合。点击任意箱子检查明细。每次搜索限时 85 毫秒，浏览器按实际经过时间，作者按 CPU 时间。');
  const worker=new Worker(url('worker.js'),{type:'module'}),draw=warehouse(ctx,pause),notes=guide(t);
  const u=new URL(location.href).searchParams,reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let method=methods.includes(u.get('binMethod'))?u.get('binMethod'):'repair';
  let pane,trial,index=0,timer=0,playing=false,failed=false,seq=0,checkpoint=-1;
  const events=()=>trial.runs[method];
  const ready=()=>!!trial&&!failed&&!signal.aborted;
  const done=()=>ready()&&index===events().length-1;
  const auto=()=>!reduce.matches&&bench.dataset.mode==='trace'&&u.get('calls')!=='1';
  const landmarks=new Map([
    [154,t('Repack','拆箱')],[134,t('Triples','三件组合')],[140,t('Backtrack','回退')],
    [162,t('Merge','合并')],[79,t('Save','保留')],[85,t('Save','保留')],[72,t('Cover','覆盖')]
  ]);
  function save(){
    const loc=new URL(location.href);
    loc.searchParams.set('binCase',picker.value);loc.searchParams.set('binMethod',method);
    history.replaceState(history.state,'',loc);
  }
  function controls(){
    const lock=!ready(),finished=done();
    Object.assign(bench.dataset,{done:finished,ready:!lock,cursor:index,method,case:picker.value});
    bench.classList.toggle('playing',playing);
    const label=playing?t('Pause','暂停'):finished?t('Rerun','重新运行'):t('Play','运行');
    if(toggle.ariaLabel!==label){toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';toggle.ariaLabel=label}
    prev.ariaLabel=prev.title;step.ariaLabel=t('Step one operation','执行一步');reset.ariaLabel=t('Reset','重置');
    for(const b of [toggle,picker,reset,seek,speed])b.disabled=lock;
    step.disabled=finish.disabled=lock||finished;prev.disabled=lock||index===0;
    jump.disabled=lock||finished||checkpoint<0;
    jump.textContent=(checkpoint>=0&&!lock?landmarks.get(events()[checkpoint].line):t('Next','继续'))+' →';
    for(const b of buttons){b.disabled=lock;b.setAttribute('aria-pressed',b.dataset.method===method)}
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
    $('.kf-title span').textContent=t('Volume bound ','体积下界 ')+trial.lower+t(' boxes',' 箱');
    for(const b of buttons){
      const k=b.dataset.method,r=trial.results[k],published=trial.published[k];
      b.querySelector('output').textContent=t('Here ','本次 ')+r.count;
      b.querySelector('small').textContent=t('Published ','作者 ')+published;
      b.title=r.attempts+t(' attempts · ',' 次尝试 · ')+r.ms+' ms';
      b.dataset.bound=String(r.count===trial.lower);b.dataset.count=r.count;
    }
  }
  function duration(){
    const n=events()[index].line;
    const base=[154,158,162,140,62,72,79,85].includes(n)?760:
      [22,33,46,138].includes(n)?370:n===44?320:200;
    return Math.max(35,Math.round(base/+speed.value));
  }
  function show(i){
    index=i;
    if(done())playing=false;
    const e=events()[i],n=e.line;
    const turn=events().findIndex(x=>x.line===154||x.line===134);
    checkpoint=i<turn?turn:events().findIndex((q,j)=>j>i&&landmarks.has(q.line)&&q.line!==134);
    pane.paint(trial,method,i);
    draw(trial,e,playing&&!reduce.matches?duration()*.86:0);
    const atBound=trial.results[method].count===trial.lower;
    $('.kf-caption span').textContent=done()?t('Final','结束'):e.step?'#'+e.step:t('Start','起始');
    $('.kf-caption b').textContent=done()?atBound?t('Bound reached','达到下界'):t('Above bound','高于下界'):notes.get(n).name;
    $('.kf-caption output').textContent=valueFor(e,t);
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
    failed=true;pause();wait.hidden=false;wait.textContent=t('Packing unavailable.','无法载入装箱程序。');
    tag(wait,'small','',reason);tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function run(play){
    clearTimeout(timer);playing=play;trial=null;index=0;
    controls();wait.hidden=false;wait.textContent=t('Running the three C++ methods…','正在运行三种 C++ 方法…');
    worker.postMessage({id:picker.value,seq:++seq});
  }
  function select(k,play){
    method=k;playing=play;
    updateCards();show(0);queue();
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.seq!=null&&m.seq!==seq)return;
    if(m.type==='error'){fail(m.reason);return}
    if(m.type==='init'){
      pane=editor(ctx,m.text,inspect,pause);
      for(const code of ['u','t']){
        const group=tag(picker,'optgroup');
        group.label=code==='u'?t('Uniform · 150','均匀 · 150'):t('Triples · 100','三件组合 · 100');
        for(const key of m.choices)if(key.startsWith(code))group.append(new Option(key,key));
      }
      picker.value=m.choices.includes(u.get('binCase'))?u.get('binCase'):'u120_07';
      run(auto());return;
    }
    trial=m.trial;wait.hidden=true;select(method,playing);
  };
  worker.onerror=e=>fail(e.message);
  for(const b of buttons)b.onclick=()=>{select(b.dataset.method,auto());save()};
  reset.onclick=()=>select(method,false);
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
  speed.onchange=()=>queue();picker.onchange=()=>{save();run(auto())};
  resize.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls()};
  document.addEventListener('keydown',e=>{
    if(!e.defaultPrevented&&e.key==='Escape'&&bench.classList.contains('expanded'))resize.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  signal.addEventListener('abort',()=>{clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  controls();wait.textContent=t('Loading the C++ solver…','正在载入 C++ 装箱程序…');ctx.onFrame?.();
  worker.postMessage({});
}
