import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js';
import {describe} from './guide.js';
import {upstream} from './engine.js';

function callFor(task,e){
  if(task==='tsp')return ({95:'stable_sort',103:e.fresh?'start':'kick',104:'improve',105:'cost',48:'reverse',112:'operator<<'})[e.line];
  return ({62:'sort',81:'insert',165:'insert',151:'Move::apply',212:e.fresh?'savings':'shake',
    214:'descend',216:'descend',217:'cost',230:'operator<<'})[e.line];
}
export function editor(ctx,source,inspect,pause){
  const {panel,signal,pretty,tr:t}=ctx;
  const $=s=>panel.querySelector(s),buttons=[...panel.querySelectorAll('[data-version]')];
  const code=$('.rv-raw pre'),menu=$('.rv-raw select'),explain=$('.rv-guide'),raw=$('.rv-raw'),area=$('.listing');
  const at=$('.rv-location'),scroll=$('.scrollcode'),watch=$('.watch span'),value=$('.watch output');
  const trace=tracePanel(scroll,t,(_,i)=>inspect(i),{signal,python:true,activeCall:true,note:t(
    'Selected C++ steps in execution order. See the first two attempts, first local edit of an existing plan, all new records and every stop written to output. Select a visit to restore its map.',
    '按执行顺序展示 C++ 关键步骤。包括前两轮、首次从已有方案局部调整、所有新纪录，以及最终逐站输出。点选记录可回看当时的地图。')});
  const files=['tsp','cvrp'],blocks={},rawRows={};
  for(const key of files){
    menu.add(new Option(key+'.cpp',key));
    const block=blocks[key]=tag(code,'span');
    rawRows[key]=[null,...source[key].trimEnd().split('\n').map((s,i)=>{
      const r=tag(block,'span','rv-srcrow');
      tag(r,'i','',i+1);tag(r,'code').append(pretty(s));
      return r;
    })];
  }
  const initial=new URL(location.href).searchParams.get('view');
  let mode='trace',run,index=0,task,labels,ops,rows,notes,values,numbers,last=null;
  function openFile(key,line){
    for(const f of files)blocks[f].hidden=f!==key;
    menu.value=key;
    $('.rv-raw a').href=upstream+key+'.cpp'+(line?'#L'+line:'');
  }
  function clear(){
    if(!last)return;
    rawRows[task][last].classList.remove('rv-hot');
    notes[last].classList.remove('rv-hot');
    last=null;
  }
  function load(result){
    clear();run=result;task=run.task;labels=describe(task,t);
    rows=[];notes={};values=[];numbers={};area.replaceChildren();explain.replaceChildren();
    const intro=tag(explain,'section');
    tag(intro,'h4','',task==='tsp'?t('One visit per city','每座城市只到访一次'):t('One delivery per customer','每个客户只配送一次'));
    tag(intro,'p','',task==='tsp'?
      t('Build one loop through every city. Shorter is better. Each leg uses straight-line distance rounded to the nearest integer.',
        '用一条尽量短的环线经过所有城市，每段直线距离四舍五入取整。'):
      t('Start at depot 0 and return with every truck empty. Each truck must fit its deliveries within Q. Minimize the total rounded distance.',
        '所有车辆从仓库 0 出发，空载返回。每辆车的货量不能超过容量 Q，目标是最小化总路程，每段取整。'));
    tag(intro,'p','',t('The map follows selected operations from a fresh C++ run. Use Calls to revisit a step. During dispatch the vehicle follows the printed order.',
      '地图与每次实际运行的 C++ 关键操作同步。展开调用记录可回到该时刻。配送动画遵循程序实际输出的顺序。'));
    const lines=source[task].split('\n'),seen=new Set(run.events.map(e=>e.line));
    for(const [n,{name,note}] of labels){
      if(!seen.has(n))continue;
      const k=numbers[n]=rows.length,line=tag(area,'div','rv-row');
      rows.push(line);line.dataset.source=task+'.cpp';line.dataset.number=n;
      const b=tag(line,'button','statement');tag(b,'b','',n);
      const inner=tag(b,'span','rv-statement'),s=lines[n-1].trim();
      tag(inner,'code').append(pretty(s));b.title=task+'.cpp · L'+n+' · '+s;
      values[k]=tag(inner,'output','kr-value');
      b.onclick=()=>{
        let j=run.events.findLastIndex((e,i)=>i<=index&&e.line===n);
        if(j<0)j=run.events.findIndex(e=>e.line===n);
        inspect(j);
      };
      const detail=notes[n]=tag(explain,'section');
      tag(detail,'h4','','L'+n+' · '+name);tag(detail,'p','',note);
    }
    ops=run.events.map(e=>{
      const d=labels.get(e.line),value=d.value(...e.args,e);
      const owner=task==='cvrp'&&e.line===48?'main › '+(e.fresh?'savings':'shake')+' › insert':d.owner;
      const call=callFor(task,e);
      return {line:numbers[e.line],sourceLine:e.line,owner,value,calls:call?[{path:owner+' › '+call,n:e.output&&!e.args[3]?2:1}]:[]};
    });
    $('.program-size').textContent=task+'.cpp';
    openFile(task);scroll.scrollTop=0;
  }
  function paint(result,i){
    if(run!==result)load(result);
    index=i;
    const {line,value:resultValue,sourceLine:n}=ops[i],event=run.events[i];
    const seq=i+1,history=ops.slice(0,seq),visited=[],out=[];
    history.forEach((op,j)=>{visited[op.line]=j+1;out[op.line]=op.value});
    rows.forEach((r,j)=>{
      r.classList.toggle('on',j===line);
      if(values[j].textContent!==(out[j]||''))values[j].textContent=out[j]||'';
    });
    const label=event.output?t('Output','输出'):event.iteration?'#'+event.iteration:t('Input','输入');
    trace.paint({trace:{seq,label,visited,ops:history,complete:seq===ops.length},line,values:out},mode==='trace',rows,-1);
    const different=last!==n;
    if(different){
      clear();last=n;
      notes[n].classList.add('rv-hot');rawRows[task][n].classList.add('rv-hot');
      openFile(task,n);
    }
    watch.textContent=watch.title=labels.get(n).name;
    value.textContent=value.title=resultValue;
    at.textContent=mode==='raw'?t('Trace','逐行'):'L'+n;
    at.title=task+'.cpp · L'+n;
    if(!scroll.hidden&&different){
      const r=(mode==='trace'?rows[line]:mode==='guide'?notes[n]:rawRows[task][n]).getBoundingClientRect();
      const p=scroll.getBoundingClientRect();
      if(r.bottom>p.bottom||r.top<p.top+(mode==='raw'?43:0))scroll.scrollTop+=r.top-p.top-.3*p.height;
    }
  }
  function show(next){
    if(next!=='trace')pause();
    if(trace.expanded)trace.close();
    mode=next;$('.bench').dataset.mode=mode;
    for(const b of buttons)b.setAttribute('aria-pressed',b.dataset.version===mode);
    area.hidden=mode!=='trace';raw.hidden=mode!=='raw';explain.hidden=mode!=='guide';
    clear();scroll.scrollTop=0;
    if(run)paint(run,index);
  }
  for(const b of buttons)b.onclick=()=>show(b.dataset.version);
  menu.onchange=()=>{pause();openFile(menu.value);scroll.scrollTop=0};
  at.onclick=()=>show(mode==='raw'?'trace':'raw');
  scroll.parentNode.addEventListener('click',e=>{if(e.target.closest('.exec-button'))pause()},{signal});
  show(['guide','raw'].includes(initial)?initial:'trace');
  return {paint,show};
}
