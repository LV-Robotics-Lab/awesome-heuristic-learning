import {mountFrame,tag} from '../program-view/view.js';
import {upstream,modes,seeds,defaults,sourceLink} from './engine.js';
import {bestLine,summaryLine,methodName,describe} from './guide.js';
import {editor} from './editor.js';
import {atlas} from './map.js';

const id='kori-routes',url=path=>new URL(path,import.meta.url);
function layout(t){
  return {id,style:url('style.css'),link:upstream+'USAGE.md',
    top:'<select class="kr-task" aria-label="'+t('Problem','任务')+'"><option value="cvrp">CVRP</option><option value="tsp">TSP</option></select>'+
      '<select class="kr-case" aria-label="'+t('Instance','实例')+'"></select>'+
      '<select class="kr-seed" aria-label="'+t('Seed','种子')+'"></select>',
    html:'<div class="kr-wrap"><div class="kr-head"><div class="kr-method"></div>'+
      '<button class="kr-next">'+t('Next best','下一纪录')+' →</button><button class="kr-deliver"></button></div>'+
      '<div class="kr-board"><div class="kr-map"><canvas class="kr-canvas" role="img"></canvas><output hidden class="kr-tip"></output></div>'+
      '<div class="kr-info"><div class="kr-phase"><b></b><output></output></div>'+
      '<div class="kr-unit"><strong></strong><small></small><div class="kr-bars"></div></div>'+
      '<div class="kr-detail"><strong></strong><small></small></div></div></div>'+
      '<div class="kr-caption"><b></b><output></output></div>'+
      '<div class="kr-results"><div><span>'+t('Best so far','本次最短')+'</span><b class="kr-best">—</b></div>'+
      '<a class="kr-opt" target="_blank" rel="noopener noreferrer"><span>'+t('Optimum','已知最优')+' ↗</span><b></b></a>'+
      '<a class="kr-pub" target="_blank" rel="noopener noreferrer"><span>'+t('Published','作者记录')+' ↗</span><b></b></a>'+
      '<div><span>'+t('Gap','最优差距')+'</span><b class="kr-gap">—</b></div></div></div>'};
}

function readout(ctx){
  const {tr:t,panel}=ctx,$=s=>panel.querySelector(s);
  const bar=$('.kr-bars'),map=atlas(ctx),format=n=>n.toLocaleString('en-US');
  const labels={tsp:describe('tsp',t),cvrp:describe('cvrp',t)};
  const title=$('.kr-phase b'),count=$('.kr-phase output'),c1=$('.kr-unit strong'),c2=$('.kr-unit small');
  const d1=$('.kr-detail strong'),d2=$('.kr-detail small'),note=$('.kr-caption b'),facts=$('.kr-caption output');
  const canvas=$('.kr-canvas');
  const line=(label,name)=>{label.textContent=label.title=name};
  function meter(name,value,total,color){
    const b=tag(bar,'div','kr-meter'),label=tag(b,'span','',name);
    const track=tag(b,'i'),v=tag(track,'i');
    v.style.width=Math.min(100,value*100/total)+'%';
    v.style.backgroundColor=value>total?'#cd4b2c':color;
    b.title=name+' · '+value+' / '+total;label.style.color=color;
    tag(b,'output','',value);
    return b;
  }
  return (result,data,i)=>{
    const e=result.events[i],{task}=result,{points,capacity,fleet,optimum}=data,tsp=!capacity;
    const final=e.line===summaryLine(task)||e.output,complete=i===result.events.length-1;
    const {delivery,status,paths,length,bad}=map(result,data,i);
    const n=points.length-Number(!tsp),v=delivery?delivery.served:status.size;
    const full=status.size===n&&paths.length===fleet&&!bad;
    const method=labels[task].get(e.line);
    const active=delivery?.active;
    line(title,complete?t('Complete','完成'):delivery?tsp?t('Visiting','访问中'):t('Delivering','配送中'):
      tsp?t('Tour','环线'):t('Planning','规划中'));
    line(count,v+' / '+n);
    bar.replaceChildren();
    if(tsp){
      line(c1,t('Cities','城市数')+' · '+n);
      line(c2,delivery?t('At city ','当前城市 ')+delivery.id:t('On route','已安排站点'));
      meter('TSP',v,n,'#067274');
    }else if(delivery){
      const {truck,returning,id}=delivery;
      line(c1,t('Truck ','货车 ')+truck+' / '+fleet);
      line(c2,returning?t('At depot','返回仓库'):t('Stop ','站点 ')+id+' · −'+points[id][2]);
      paths.forEach((path,j)=>meter('T'+(j+1),path.left,capacity,path.color).classList.toggle('active',truck===j+1));
    }else{
      line(c1,paths.length?paths.length+t(' routes',' 条路线'):fleet+t(' trucks',' 辆货车'));
      line(c2,t('Capacity ','单车容量 ')+capacity);
      if(paths.length<=fleet)paths.forEach((path,j)=>meter('T'+(j+1),path.load,capacity,path.color));
      else meter(t('Merge','合并'),n-paths.length,n-fleet,'#0a7169');
    }
    const message=bad?bad+t(' over limit',' 辆超载'):full?t('Feasible','可行'):paths.length>fleet?t('Merging','合并中'):t('Partial','未完成');
    line(d1,!tsp&&delivery?t('Cargo left','剩余货量'):t('Length','当前路程'));
    line(d2,!tsp&&delivery?active.left+' / '+capacity:status.size?format(length):'—');
    line(note,final?complete?result.matched?t('Matches published run','与作者记录一致'):t('Check result','结果有差异'):
      delivery?tsp?t('Final tour','最终环线'):t('Dispatch','按输出配送'):t('Final plan','最终方案'):method.name);
    const detail=delivery?message+' · '+format(length):
      e.line===bestLine(task)?message+' · #'+e.iteration:e.iteration?'#'+e.iteration+' · '+format(e.used):t('Budget ','预算 ')+format(result.fields.at(-1));
    line(facts,detail);
    $('.kr-best').textContent=e.best??'—';$('.kr-opt b').textContent=optimum;
    $('.kr-pub b').textContent=result.original.cost;
    $('.kr-gap').textContent=e.best?((e.best-optimum)*100/optimum).toFixed(2)+'%':'—';
    $('.kr-gap').dataset.hit=String(e.best===optimum);
    canvas.setAttribute('aria-label',[data.name,title.textContent,count.textContent,c1.textContent,c2.textContent,d1.textContent,d2.textContent].join(' · '));
    Object.assign(canvas.dataset,{length,assigned:status.size,feasible:full,served:delivery?.served||0,load:active?.left??'',line:e.line,used:e.used});
  };
}

export function mount(ctx){
  const {panel,signal,tr:t,svg}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s),bench=$('.bench'),wait=$('.rv-wait');
  const task=$('.kr-task'),name=$('.kr-case'),seed=$('.kr-seed'),methods=$('.kr-method'),publish=$('.kr-pub');
  const next=$('.kr-next'),deliver=$('.kr-deliver'),speed=$('.speed select'),resize=$('.enlarge');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),finish=$('.rv-end'),prev=$('.rv-prev'),seek=$('.rv-seek');
  $('.stage-head').prepend(ctx.logisticsPicker(id));
  const paint=readout(ctx),worker=new Worker(url('worker.js'),{type:'module'});
  const u=new URL(location.href).searchParams,reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let which=u.get('routeTask')==='tsp'?'tsp':'cvrp',mode=+u.get('routeMode');
  task.value=which;
  seeds.forEach(s=>seed.add(new Option(String(s),s)));
  if(seeds.includes(+u.get('routeSeed')))seed.value=u.get('routeSeed');
  let catalog,pane,record,dataset,seq=0,index=0,timer=0,playing=false,failed=false,firstOut=0,best=0;
  const ready=()=>!!record&&!failed&&!signal.aborted;
  const done=()=>ready()&&index===record.events.length-1;
  const shouldPlay=()=>!reduce.matches&&bench.dataset.mode==='trace'&&u.get('calls')!=='1';
  function save(){
    const loc=new URL(location.href);
    for(const [k,v] of Object.entries({routeTask:which,routeCase:name.value,routeMode:mode,routeSeed:seed.value}))loc.searchParams.set(k,v);
    history.replaceState(history.state,'',loc);
  }
  function setup(initial){
    which=task.value;
    name.replaceChildren();methods.replaceChildren();
    for(const [n,d] of Object.entries(catalog[which])){
      const option=new Option(n,n);
      option.title=t('Optimum ','已知最优 ')+d.optimum;name.add(option);
    }
    name.value=Object.hasOwn(catalog[which],initial)?initial:defaults[which];
    if(!modes[which].includes(mode))mode=3;
    for(const k of [...modes[which]].reverse()){
      const b=tag(methods,'button','',methodName(which,k,t));
      b.dataset.method=k;b.title=t('Mode ','模式 ')+k;
      b.onclick=()=>{mode=k;run(shouldPlay(),true)};
    }
    deliver.textContent=which==='tsp'?t('Travel','出发')+' →':t('Deliver','配送')+' →';
    $('.blurb').textContent=which==='tsp'?
      t('Visit every city once and return to the start. Compare three C++ searches on the same map. The map follows selected steps, then visits each city in output order.',
        '经过每座城市一次后返回起点。在同一张地图上比较三种 C++ 算法。地图先展示实际搜索的关键步骤，再按程序输出的顺序逐站行进。'):
      t('Deliver every order within each truck’s capacity. Compare a fresh start with repairing part of a route. The map follows selected C++ steps and then the printed delivery order.',
        '给每个客户送货，每辆车的载货量都不能超限。比较重新构造和局部修复。地图先展示 C++ 搜索的关键步骤，再按程序输出顺序配送。');
  }
  function controls(){
    const lock=!ready(),finished=done();
    Object.assign(bench.dataset,{done:finished,ready:!lock,cursor:index,task:which,name:name.value,method:mode});
    bench.classList.toggle('playing',playing);
    const label=playing?t('Pause','暂停'):finished?t('Rerun','重新运行'):t('Play','运行');
    if(toggle.ariaLabel!==label){toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';toggle.ariaLabel=label}
    prev.ariaLabel=prev.title;step.ariaLabel=t('Step one operation','执行一步');reset.ariaLabel=t('Reset','重置');
    for(const b of [toggle,task,name,seed,reset,seek,speed])b.disabled=lock;
    step.disabled=finish.disabled=lock||finished;prev.disabled=lock||index===0;
    next.disabled=lock||best<0;deliver.disabled=lock||index>=firstOut;
    for(const b of methods.children){b.disabled=lock;b.setAttribute('aria-pressed',String(+b.dataset.method===mode))}
    seek.max=lock?0:record.events.length-1;seek.value=index;
    $('.rv-count').textContent=lock?'—':(index+1)+' / '+record.events.length;
    $('.runstate').textContent=failed?t('Error','错误'):lock?t('Loading','加载中'):playing?t('Running','运行中'):
      finished?t('Complete','已完成'):t('Paused','已暂停');
    resize.ariaLabel=bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开');
  }
  function pause(){clearTimeout(timer);playing=false;controls()}
  function show(i){
    index=i;
    if(done())playing=false;
    best=record.events.findIndex((e,j)=>j>index&&e.line===bestLine(which));
    pane.paint(record,index);paint(record,dataset,index);
    controls();
  }
  function advance(){
    if(!ready()||done())return;
    show(index+1);queue();
  }
  function queue(){
    clearTimeout(timer);
    if(!playing||!ready()||done())return;
    const e=record.events[index];
    const delay=e.output?(which==='tsp'?52:260):e.line===bestLine(which)?820:
      e.line===summaryLine(which)?600:[29,48,65].includes(e.line)&&which==='tsp'?29:e.line===72?88:150;
    timer=setTimeout(advance,Math.max(16,Math.round(delay/+speed.value)));
  }
  function inspect(i){
    if(!ready()||i<0||i>=record.events.length)return;
    pause();show(i);
  }
  function fail(reason){
    failed=true;pause();wait.hidden=false;wait.textContent=t('Route unavailable.','无法载入路线。');
    tag(wait,'small','',reason);tag(wait,'button','',t('Retry','重试')).onclick=()=>location.reload();
  }
  function run(auto,persist=false){
    clearTimeout(timer);playing=auto;record=null;index=0;
    dataset=catalog[which][name.value];
    publish.href=upstream+which+'.csv';$('.kr-opt').href=sourceLink(dataset);
    if(persist)save();
    controls();wait.hidden=false;wait.textContent=t('Searching routes…','正在搜索路线…');
    worker.postMessage({type:'run',seq:++seq,task:which,name:name.value,mode,seed:+seed.value});
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.seq!=null&&m.seq!==seq)return;
    if(m.type==='error'){fail(m.reason);return}
    if(m.type==='ready'){
      catalog=m.data;pane=editor(ctx,m.text,inspect,pause);
      setup(u.get('routeCase'));run(shouldPlay());return;
    }
    record=m.result;firstOut=record.events.findIndex(e=>e.output);
    wait.hidden=true;show(0);queue();
  };
  worker.onerror=e=>fail(e.message);
  reset.onclick=()=>run(false);
  toggle.onclick=()=>{
    if(playing){pause();return}
    if(bench.dataset.mode!=='trace'||!$('.exec-list').hidden)pane.show('trace');
    if(done()){run(true);return}
    playing=true;controls();queue();
  };
  step.onclick=()=>{pause();advance()};
  seek.oninput=()=>inspect(+seek.value);
  prev.onclick=()=>inspect(index-1);
  finish.onclick=()=>inspect(record.events.length-1);
  next.onclick=()=>inspect(best);
  deliver.onclick=()=>{inspect(firstOut);if(shouldPlay()){playing=true;controls();queue()}};
  speed.onchange=()=>queue();
  task.onchange=()=>{setup();run(shouldPlay(),true)};
  name.onchange=seed.onchange=()=>run(shouldPlay(),true);
  resize.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls()};
  document.addEventListener('keydown',e=>{
    if(!e.defaultPrevented&&e.key==='Escape'&&bench.classList.contains('expanded'))resize.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()},{signal});
  signal.addEventListener('abort',()=>{clearTimeout(timer);worker.terminate();document.body.classList.remove('big-lab')},{once:true});
  controls();wait.textContent=t('Loading routes…','正在载入路线…');ctx.onFrame?.();
  worker.postMessage({type:'boot'});
}
