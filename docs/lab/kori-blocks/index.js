import {mountFrame,tag} from '../program-view/view.js';
import {methods,upstream,ipc} from './engine.js';
import {labels,describe} from './guide.js';
import {editor} from './editor.js';
import {tower} from './tower.js';

const id='kori-blocks',url=n=>new URL(n,import.meta.url);
function layout(t){
  const title=labels(t);
  return {id,style:url('style.css'),link:upstream+'USAGE.md',
    top:'<select class="kt-case" aria-label="'+t('IPC task','IPC 任务')+'"></select>'+
      '<a class="kt-data" rel="noopener noreferrer" target="_blank">IPC ↗</a><button class="kt-jump"></button>',
    html:'<div class="kt-wrap"><div class="kt-goal"><b>'+t('Goal ↑','目标 ↑')+'</b><div></div></div>'+
      '<div class="kt-scene"><canvas class="kt-canvas" role="img"></canvas><output hidden class="kt-tip"></output></div>'+
      '<div class="kt-caption"><span></span><b></b><output></output></div>'+
      '<div class="kt-title"><span></span><a href="'+upstream+'scores.csv" target="_blank" rel="noopener noreferrer">'+t('Published scores','作者成绩')+' ↗</a></div>'+
      '<div class="kt-methods">'+methods.map(k=>'<button data-method="'+k+'"><span>'+title[k]+'</span><output>—</output></button>').join('')+'</div></div>'};
}

export function mount(ctx){
  const {tr:t,svg,signal,panel}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s),bench=$('.bench'),wait=$('.rv-wait');
  const picker=$('.kt-case'),jump=$('.kt-jump'),speed=$('.speed select'),resize=$('.enlarge');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),finish=$('.rv-end'),prev=$('.rv-prev'),seek=$('.rv-seek');
  const buttons=[...panel.querySelectorAll('[data-method]')];
  $('.stage-head').prepend(ctx.logisticsPicker(id));
  $('.blurb').textContent=t('Read the goal from bottom to top. A correct pair can hide a misplaced block below it. Try Lock pairs on #22, then A* + blockers. All six planners run on the same stacks.',
    '目标顺序从塔底读到塔顶。两块积木的相邻顺序正确，更下方仍可能叠错。在第 22 题试试“锁定相邻块”，再换成加入障碍代价的 A*。六种方法都在相同局面实跑。');
  const worker=new Worker(url('worker.js'),{type:'module'}),draw=tower(ctx),notes=describe(t);
  const u=new URL(location.href).searchParams,reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let method=methods.includes(u.get('towerMethod'))?u.get('towerMethod'):'order';
  let pane,trial,index=0,timer=0,playing=false,failed=false,seq=0,start=-1,goal=[];
  const events=()=>trial.runs[method];
  const ready=()=>!!trial&&!failed&&!signal.aborted;
  const done=()=>ready()&&index===events().length-1;
  const auto=()=>!reduce.matches&&bench.dataset.mode==='trace'&&u.get('calls')!=='1';
  function save(){
    const loc=new URL(location.href);
    loc.searchParams.set('towerCase',picker.value);loc.searchParams.set('towerMethod',method);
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
    jump.disabled=lock||finished||start>=0&&index>=start;
    jump.textContent=(start<0?t('See stop','查看停因'):t('Build','搭塔'))+' →';
    for(const b of buttons){b.disabled=lock;b.setAttribute('aria-pressed',b.dataset.method===method)}
    seek.max=lock?0:events().length-1;seek.value=index;
    $('.rv-count').textContent=lock?'—':(index+1)+' / '+events().length;
    $('.runstate').textContent=failed?t('Error','错误'):lock?t('Loading','加载中'):playing?t('Running','运行中'):
      finished?t('Complete','已完成'):t('Paused','已暂停');
    resize.ariaLabel=bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开');
  }
  function pause(){
    clearTimeout(timer);playing=false;
    if(ready())draw(trial,method,index,0);
    controls();
  }
  function updateCards(){
    const info=trial.metrics[method];
    $('.kt-title span').textContent=t('Minimum ','最少 ')+info.opt+t(' moves',' 次搬运');
    for(const b of buttons){
      const k=b.dataset.method,r=trial.metrics[k],search=['order','anchored'].includes(k);
      const length=r.win?r.macros+t(' moves',' 次搬运'):k==='lock'?t('Blocked','被锁死'):t('No plan','未找到方案');
      const work=r.work+t(' expanded',' 次展开');
      b.querySelector('output').textContent=search?r.win?work:t('Stop · ','停止 · ')+r.work:length;
      b.title=length+' · '+(search?work:r.work+t(' tried',' 次尝试'));
      b.dataset.solved=r.win;b.dataset.work=r.work;b.dataset.moves=r.macros;
    }
  }
  function duration(){
    const line=events()[index].line;
    const base=line===91||line===92?470:line===93?200:line===132?650:
      [80,50,59].includes(line)?90:line===126?350:165;
    return Math.max(32,Math.round(base/+speed.value));
  }
  function show(i){
    index=i;
    if(done())playing=false;
    const e=events()[i],completed=done(),result=trial.metrics[method];
    pane.paint(trial,method,i);
    const building=start>=0&&index>=start;
    const height=draw(trial,method,i,playing&&!reduce.matches?duration()*.93:0);
    for(let j=0;j<goal.length;j++){
      goal[j].classList.toggle('placed',j<height);
      goal[j].classList.toggle('moving',building&&e.b===j&&e.line===91);
    }
    $('.kt-caption span').textContent=completed?result.win?t('Tower built','搭塔成功'):t('Stopped','停止'):
      building?t('Building','搭塔中'):t('Planning','规划中');
    $('.kt-caption b').textContent=[91,92].includes(e.line)?e.value:
      completed&&result.win?result.macros+t(' moves',' 次搬运'):notes.get(e.line).name;
    $('.kt-caption output').textContent=t('Stable ','已搭 ')+height+' / '+goal.length;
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
    failed=true;pause();wait.hidden=false;wait.textContent=t('Tower unavailable.','无法载入积木。');
    tag(wait,'small','',reason);tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function run(play){
    clearTimeout(timer);playing=play;trial=null;index=0;
    $('.kt-data').href=ipc+'instances/instance-'+picker.value+'.pddl';
    controls();wait.hidden=false;wait.textContent=t('Running all six planners…','正在运行六种规划方法…');
    worker.postMessage({id:+picker.value,seq:++seq});
  }
  function select(k,play){
    method=k;playing=play;
    start=events().findIndex(e=>e.line===91);
    updateCards();show(0);queue();
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.seq!=null&&m.seq!==seq)return;
    if(m.type==='error'){fail(m.reason);return}
    if(m.type==='init'){
      pane=editor(ctx,m.text,inspect,pause);
      for(const [i,n] of m.choices)picker.add(new Option('#'+i+' · '+n+t(' blocks',' 块'),i));
      picker.value=m.choices.some(([i])=>String(i)===u.get('towerCase'))?u.get('towerCase'):'22';
      run(auto());return;
    }
    trial=m.trial;wait.hidden=true;
    const goalBox=$('.kt-goal div');goalBox.replaceChildren();
    goal=trial.labels.map(x=>tag(goalBox,'i','',x));
    goalBox.style.setProperty('--blocks',Math.min(18,goal.length));
    select(method,playing);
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
  jump.onclick=()=>{playing=auto();show(start<0?events().length-1:start);queue()};
  speed.onchange=()=>queue();picker.onchange=()=>{save();run(auto())};
  resize.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls()};
  document.addEventListener('keydown',e=>{
    if(!e.defaultPrevented&&e.key==='Escape'&&bench.classList.contains('expanded'))resize.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  signal.addEventListener('abort',()=>{clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  controls();wait.textContent=t('Loading the Python planner…','正在载入 Python 规划程序…');ctx.onFrame?.();
  worker.postMessage({});
}
