import {mountFrame} from '../program-view/view.js?v=line2';
import {schedule,atTime,operation,machine,signed} from './schedule.js';
import {renderFloor} from './floor.js';
import {editor,observations,sourceURL} from './trace.js';

const id='kori-shop';
const modes=[1,2,3,6],seeds=[8191,16381,32771];
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const options=(list,format=String)=>list.map(x=>'<option value="'+x+'">'+format(x)+'</option>').join('');
const dom=(name,label,content='')=>'<select class="ks-'+name+'" aria-label="'+label+'">'+content+'</select>';
function ui(t){
  const modeLabel={1:t('1 · Descent','1 · 下降'),2:t('2 · Tabu','2 · 禁忌'),3:t('3 · Restart','3 · 重启'),6:t('6 · Stages','6 · 分段')};
  return {
    id,style:new URL('./style.css',import.meta.url),link:sourceURL,
    top:'<span class="ks-picker"></span>'+dom('case',t('Instance','实例'))+
      dom('mode',t('Search rule','搜索策略'),options(modes,m=>modeLabel[m]))+
      dom('seed',t('Random seed','随机种子'),options(seeds)),
    html:`<div class="ks-board">
      <div class="ks-top">
        <div class="ks-switch" role="group" aria-label="${t('Playback','播放内容')}">
          <button data-floor="floor">${t('Floor','车间')}</button>
          <button data-floor="search">${t('Search','搜索')}</button>
          <button data-floor="lines" title="${t('Step through the C++ evaluator','逐行查看 C++ 求解器')}">${t('By line','逐行')}</button>
        </div>
        <button class="ks-first">${t('First','首次')} <b>—</b></button>
        <button class="ks-best">${t('Best','最好')} <b>—</b></button>
        <span class="ks-bound">${t('Ref.','参考')} <b>—</b></span>
      </div>
      <div class="ks-factory">
        <div class="ks-status"><output></output><span></span></div>
        <canvas class="ks-shop" title="${t('Select a machine to follow it.','点选设备可跟踪。')}"></canvas>
      </div>
      <div class="ks-body">
        <div class="ks-current">${dom('focus',t('Follow a machine or job','跟随设备或工件'))}<b></b><output></output></div>
        <div class="ks-detail"></div>
        <div class="ks-route" role="group" aria-label="${t('Machine sequence for the selected job','所选工件的加工路线')}"></div>
      </div>
      <canvas class="ks-chart" title="${t('Select a bar to inspect it. Pale stripes mark critical operations.','点选工序可查看详情，浅色顶线标记关键工序。')}"></canvas>
      <div class="ks-nav">
        <label>${t('Evaluation','评估')} <input type="number" min="1" max="16384" value="1" inputmode="numeric" aria-label="${t('Evaluation number, 1 to 16384','评估序号，1 至 16384')}"><span class="ks-budget"> / 16384</span></label>
        <output></output>
        <button class="ks-next">${t('Next best','下次改善')} ↗</button>
      </div>
    </div>`
  };
}

export function mount(context){
  const {panel,signal,svg,tr:t,logisticsPicker}=context;
  mountFrame(context,ui(t));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const bench=$('.bench'),pick=$('.ks-picker'),inputCase=$('.ks-case'),mode=$('.ks-mode'),seed=$('.ks-seed');
  const canvas=$('.ks-shop'),chart=$('.ks-chart'),focus=$('.ks-focus'),choice=$('.ks-nav input');
  const first=$('.ks-first'),best=$('.ks-best'),next=$('.ks-next'),wait=$('.rv-wait');
  const toggle=$('.toggle'),step=$('.step'),prev=$('.rv-prev'),seek=$('.rv-seek'),reset=$('.reset'),finish=$('.rv-end');
  const params=new URLSearchParams(location.search),speed=$('.speed select'),expand=$('.enlarge');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  let data,refs,show,problem,report,plan,state,geometry,request=0,scheduled=0,clock=0,tick=0;
  let search=params.get('ksCue')==='search',playing=false,busy=true,error=false;
  let now=0,pin=-1,traceKey='',pending=null,byLine=false,linePos=0;
  if(logisticsPicker)pick.replaceWith(logisticsPicker(id));else pick.textContent=t('Job shop','车间调度');
  mode.value=modes.includes(+params.get('ksMode'))?params.get('ksMode'):6;
  seed.value=seeds.includes(+params.get('ksSeed'))?params.get('ksSeed'):seeds[0];
  $('.program-size').textContent='C++ · Wasm';
  wait.textContent=t('Loading machine routes…','加载工序路线…');
  const selected=()=>inputCase.value+'-'+seed.value+'-'+mode.value;
  const index=()=>report.saves.findLastIndex(r=>r[0]<=plan.stage.i);
  const active=()=>plan&&!busy&&!error;
  const done=()=>!!plan&&(byLine?linePos===plan.stage.visits.length-1:search?plan.stage.i>=report.best:now>=plan.cost);
  function controls(){
    const lock=!active(),end=done();
    bench.classList.toggle('playing',playing);bench.dataset.done=String(end);
    bench.dataset.ready=String(!!plan&&!error&&!busy);bench.dataset.mode=byLine?'lines':search?'search':'floor';
    const name=playing?t('Pause','暂停'):end?t('Replay','重播'):t('Play','运行');
    toggle.innerHTML=svg(playing?'pause':'play')+'<span>'+name+'</span>';
    toggle.setAttribute('aria-label',name);prev.setAttribute('aria-label',prev.title);
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'));
    $('.runstate').textContent=error?t('Error','错误'):lock?t('Computing','求解中'):end?t('Complete','完成'):playing?t('Running','运行中'):t('Paused','暂停');
    step.disabled=finish.disabled=lock||end;toggle.disabled=seek.disabled=reset.disabled=lock;
    focus.disabled=choice.disabled=first.disabled=best.disabled=lock;
    next.disabled=lock||plan.stage.i>=report.best;
    for(const b of all('[data-floor]')){
      b.disabled=lock;b.setAttribute('aria-pressed',String(b.dataset.floor===(byLine?'lines':search?'search':'floor')));
    }
    if(!lock){
      seek.max=byLine?plan.stage.visits.length-1:search?report.saves.length-1:plan.cost;
      seek.setAttribute('aria-label',byLine?t('C++ source visit','C++ 源码访问'):search?t('Improvement number','改善记录号'):t('Schedule time','排程时间'));
      $('.step span').textContent=byLine?t('Step line','下一行'):search?t('Next best','下次改善'):t('Next operation','下道工序');
      prev.disabled=byLine?linePos===0:search?index()<=0:now===0&&pin<0;
    }
  }
  function pause(){
    playing=false;cancelAnimationFrame(scheduled);scheduled=0;clock=0;controls();
  }
  function fail(msg){
    if(signal.aborted)return;
    error=true;pause();wait.hidden=false;wait.textContent=t('Cannot run this schedule.','无法运行此排程。');
    const e=document.createElement('small');e.textContent=msg;wait.append(e);
  }
  function fetchStage(i,options={}){
    const {run=false,init=false,atEnd=false,inspect=false}=options;
    cancelAnimationFrame(scheduled);clock=0;tick=0;
    playing=run;busy=true;pending={run,atEnd,inspect};
    if(init){
      plan=null;report=null;error=false;wait.hidden=false;
      wait.textContent=t('Evaluating 16,384 schedules…','正在计算 16,384 个排程…');
      controls();
    }
    worker.postMessage({request:++request,index:i,...(init?{input:problem,seed:+seed.value,mode:+mode.value}:{})});
  }
  function start(cue){
    problem=data[inputCase.value];
    search=cue==='search';byLine=cue==='lines';
    const [j,m]=problem;
    focus.innerHTML='<option value="auto">'+t('Follow','跟随')+'</option>'+
      '<optgroup label="'+t('Machines','设备')+'">'+options(Array.from({length:m},(_,i)=>'m'+i),a=>'M'+(+a.slice(1)+1))+'</optgroup>'+
      '<optgroup label="'+t('Jobs','工件')+'">'+options(Array.from({length:j},(_,i)=>'j'+i),a=>'J'+(+a.slice(1)+1))+'</optgroup>';
    fetchStage(cue==='first'||search?1:0,{init:true,atEnd:cue==='end',run:(!cue||search||byLine)&&!reduced});
  }
  function jump(index,options={}){
    if(!active())return;
    const k=clamp(Math.round(index),1,report.summary[0]);
    fetchStage(k,options);
  }
  worker.onerror=e=>fail(e.message);
  worker.onmessage=({data:msg})=>{
    if(signal.aborted||msg.request!==request)return;
    if(msg.error){fail(msg.error);return}
    if(msg.report)report=msg.report;
    plan=schedule(problem,msg.stage,msg.parent);
    const {run,atEnd,inspect}=pending;
    busy=false;traceKey='';pin=-1;playing=run;
    const {summary}=report,ref=refs[selected()];
    first.querySelector('b').textContent=summary[1];best.querySelector('b').textContent=summary[2];
    $('.ks-bound b').textContent=ref;
    first.setAttribute('aria-pressed',String(msg.stage.i===1));
    best.setAttribute('aria-pressed',String(msg.stage.i===report.best));
    if(byLine)lineAt(0);
    else if(search||inspect){
      pin=plan.pivot.x;now=plan.pivot.start;focus.value='auto';
    }else now=atEnd?plan.cost:0;
    if(done())playing=false;
    choice.value=plan.stage.i;wait.hidden=true;
    const split=report.split?t('The first '+report.split+' machines form a shared stage.','前 '+report.split+' 道工序使用同一组设备。'):
      +mode.value===6?t('No common split here. Mode 6 follows mode 3.','该例无共同分段，模式 6 沿用模式 3。'):'';
    $('.blurb').textContent=t('Select a machine or bar to see why a job waits. Search follows new records. ',
      '点设备或色块查看工件为何等待。搜索模式播放历次改善。')+split;
    draw();controls();
    if(playing)scheduled=requestAnimationFrame(frame);
  };
  function lineAt(i){
    linePos=clamp(i,0,plan.stage.visits.length-1);
    pin=plan.stage.visits[linePos]%1000;
    now=plan.ops[pin].start;focus.value='auto';
  }
  function setLine(i){
    pause();lineAt(i);draw();controls();
  }
  function draw(){
    if(!plan||signal.aborted)return;
    state=atTime(plan,now,focus.value,pin);
    geometry=renderFloor(canvas,chart,plan,state,t);
    const o=state.selected,s=plan.stage;
    const active=state.active+' / '+plan.M,finished=state.finished+' / '+plan.J;
    $('.ks-status output').textContent=t('Active ','加工 ')+active+'   '+t('Waiting ','等待 ')+state.waiting;
    $('.ks-status span').textContent=t('Done ','完工 ')+finished;
    $('.ks-current b').textContent=operation(o)+' → '+machine(o);
    $('.ks-current output').textContent=o.start+' – '+o.end+' · '+(o.slack===0?t('Critical','关键工序'):t('Slack ','松弛 ')+o.slack);
    $('.ks-detail').textContent=search&&s.parent&&o.machine===plan.ops[s.a].machine?
      machine(o)+' · '+operation(plan.ops[s.a])+' ⇄ '+operation(plan.ops[s.b])+' · '+plan.delta+t(' starts moved',' 道工序改期')+' · Δ '+signed(s.cost-plan.parent.cost):
      t('Job ready ','工件就绪 ')+o.ready+'   '+t('Machine free ','设备空闲 ')+o.free+'   '+t('Wait ','等待 ')+o.wait+'   '+t('Run ','加工 ')+o.p;
    $('.ks-nav output').textContent=t('Finish ','工期 ')+s.cost;
    $('.rv-count').textContent=byLine?(linePos+1)+' / '+s.visits.length:search?(index()+1)+' / '+report.saves.length:'t '+Math.floor(now)+' / '+plan.cost;
    seek.value=byLine?linePos:search?index():Math.floor(now);
    prev.disabled=byLine?linePos===0:search?index()<=0:now===0&&pin<0;
    const activeLine=byLine?Math.floor(s.visits[linePos]/1000):search?s.best?144:s.parent?171:86:now===plan.cost?54:now<o.start?43:now>=o.end?50:49;
    const key=[s.i,search,byLine,o.x,activeLine].join('/');
    if(key!==traceKey){
      let entries=observations(plan,state,search,report.split,t);
      show(entries,'#'+s.i+' · '+operation(o),activeLine,byLine);
      const route=$('.ks-route');
      if(route.children.length!==plan.M){
        route.replaceChildren();
        for(let i=0;i<plan.M;i++){
          const btn=document.createElement('button');
          btn.onclick=()=>{
            const x=state.selected.job*plan.M+i;
            if(byLine){setLine(plan.stage.visits.indexOf(49000+x));return}
            focus.value='j'+state.selected.job;
            seekTime(plan.ops[x].start,x);
          };
          route.append(btn);
        }
      }
      for(let i=0;i<plan.M;i++){
        const v=plan.ops[o.job*plan.M+i],btn=route.children[i];
        btn.textContent=(plan.M<=10?'M':'')+String(v.machine+1);
        btn.title=operation(v)+' → '+machine(v)+' · '+v.start+'–'+v.end;
        btn.setAttribute('aria-label',btn.title);
        btn.dataset.state=v.x===o.x?'focus':v.end<=now?'done':'next';
      }
      traceKey=key;
      bench.dataset.cursor=String(byLine?linePos:search?s.i:o.rank);bench.dataset.operation=String(o.x);
    }
    bench.dataset.time=String(Math.floor(now));
    bench.dataset.eval=String(s.i);bench.dataset.cost=String(s.cost);
  }
  function frame(tickTime){
    if(!playing||!active()||signal.aborted)return;
    const dt=clock?Math.min(80,tickTime-clock)*Number(speed.value):0;clock=tickTime;
    if(byLine){
      tick+=dt;
      if(tick>=140){
        tick-=140;
        lineAt(linePos+1);draw();
        if(done()){pause();return}
      }
    }else if(search){
      tick+=dt;
      if(tick>=320){
        const target=report.saves[index()+1];
        if(!target){pause();return}
        jump(target[0],{run:true});return;
      }
    }else{
      pin=-1;
      now=Math.min(plan.cost,now+dt*plan.cost/clamp(plan.n*170,11500,48000));
      draw();
      if(done()){pause();return}
    }
    scheduled=requestAnimationFrame(frame);
  }
  function play(){
    if(!active())return;
    if(playing)return pause();
    if(done()&&search)return jump(1,{run:true});
    if(done()){if(byLine)lineAt(0);else now=0}
    playing=true;clock=0;controls();scheduled=requestAnimationFrame(frame);
  }
  function seekTime(time,x=-1){
    if(!active())return;
    pause();now=clamp(time,0,plan.cost);pin=x;draw();controls();
  }
  for(const btn of all('[data-floor]'))btn.onclick=()=>{
    if(!active()||btn.getAttribute('aria-pressed')==='true')return;
    pause();search=btn.dataset.floor==='search';byLine=btn.dataset.floor==='lines';traceKey='';
    if(byLine){setLine(0);return}
    if(search)jump(1,{run:!reduced});
    else {pin=-1;focus.value='auto';now=0;draw();controls();if(!reduced)play()}
  };
  function byStep(dir){
    if(!active())return;
    pause();
    if(byLine){setLine(linePos+dir);return}
    if(search){
      const i=index()+(dir<0&&report.saves[index()][0]<plan.stage.i?0:dir);
      jump(report.saves[clamp(i,0,report.saves.length-1)][0]);return;
    }
    const events=plan.chronological;
    const idx=pin>=0?events.findIndex(o=>o.x===pin)+dir:
      dir>0?events.findIndex(o=>o.start>now):events.findLastIndex(o=>o.start<now);
    if(idx<0||idx>=events.length){seekTime(dir>0?plan.cost:0);return}
    const o=events[idx];focus.value='auto';seekTime(o.start,o.x);
  }
  toggle.onclick=play;step.onclick=()=>byStep(1);prev.onclick=()=>byStep(-1);
  reset.onclick=()=>{if(!active())return;pause();focus.value='auto';if(byLine)setLine(0);else if(search)jump(1);else seekTime(0)};
  finish.onclick=()=>{pause();if(byLine)setLine(plan.stage.visits.length-1);else if(search)jump(report.best);else seekTime(plan.cost)};
  seek.oninput=()=>{if(!plan)return;pause();if(byLine)setLine(+seek.value);else if(search)fetchStage(report.saves[Number(seek.value)][0]);else seekTime(+seek.value)};
  first.onclick=()=>jump(1);best.onclick=()=>jump(report.best);
  next.onclick=()=>{const target=report?.saves[index()+1];if(target)jump(target[0])};
  choice.onfocus=pause;
  choice.onchange=()=>{if(!active())return;const v=choice.valueAsNumber;jump(Number.isFinite(v)?v:plan.stage.i)};
  choice.onkeydown=e=>{if(e.key==='Enter')choice.blur()};
  focus.onchange=()=>{
    pin=-1;traceKey='';
    if(byLine){
      const dest=atTime(plan,now,focus.value).selected.x;
      setLine(plan.stage.visits.indexOf(49000+dest));return;
    }
    draw()
  };
  canvas.onclick=e=>{
    if(!geometry||!active())return;
    const k=geometry.boxes.findIndex(([x,y,w,h])=>e.offsetX>=x&&e.offsetX<x+w&&e.offsetY>=y&&e.offsetY<y+h);
    if(k<0)return;
    focus.value=focus.value==='m'+k?'auto':'m'+k;focus.onchange();
  };
  chart.onclick=e=>{
    if(!geometry||!active())return;
    const {left,width,dy}=geometry.chart;
    const m=clamp(Math.floor((e.offsetY-4)/dy),0,plan.M-1);
    const t=clamp(Math.floor((e.offsetX-left)/width*plan.cost),0,plan.cost);
    const o=plan.machines[m].find(x=>x.start<=t&&x.end>t);
    focus.value='m'+m;
    if(byLine){setLine(plan.stage.visits.indexOf(49000+(o||atTime(plan,t,focus.value).selected).x));return}
    seekTime(t,o?.x??-1);
  };
  for(const el of [mode,seed,inputCase])el.onchange=()=>{
    if(!data)return;
    pause();const url=new URL(location.href);
    for(const [k,v] of [['ksCase',inputCase.value],['ksMode',mode.value],['ksSeed',seed.value]])url.searchParams.set(k,v);
    url.searchParams.delete('ksCue');history.replaceState(history.state,'',url);
    start(byLine?'lines':search?'search':'');
  };
  expand.onclick=()=>{
    const big=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',big);controls();
  };
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&bench.classList.contains('expanded')&&!e.defaultPrevented)expand.click()},{signal});
  const resize=new ResizeObserver(()=>{traceKey='';draw()});resize.observe(canvas);resize.observe(chart);
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(scheduled);worker.terminate();resize.disconnect();document.body.classList.remove('big-lab');
  },{once:true});
  controls();
  async function load(file){
    const res=await fetch(new URL(file,import.meta.url),{signal});
    if(!res.ok)throw Error(file+' · '+res.status);return res.text();
  }
  Promise.all(['instances.json','shop.cpp.txt','shop.csv'].map(load)).then(([instances,src,results])=>{
    if(signal.aborted)return;
    data=JSON.parse(instances);
    refs=Object.fromEntries(results.trim().split(/\r?\n/).slice(1).map(row=>{
      const fields=row.split(',');return [fields.slice(0,3).join('-'),+fields[5]];
    }));
    show=editor(context,src,pause);
    for(const [name,[j,m]] of Object.entries(data)){
      const option=new Option(name,name);option.title=j+' × '+m;inputCase.add(option);
    }
    inputCase.value=Object.hasOwn(data,params.get('ksCase'))?params.get('ksCase'):'orb03';
    start(params.get('ksCue'));
  }).catch(e=>fail(e.message));
}
