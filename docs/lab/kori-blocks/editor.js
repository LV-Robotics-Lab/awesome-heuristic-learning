import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js';
import {describe,valueFor} from './guide.js';
import {upstream} from './engine.js';

export function editor(ctx,source,inspect,pause){
  const {panel,signal,pretty,tr:t}=ctx;
  const $=s=>panel.querySelector(s),buttons=[...panel.querySelectorAll('[data-version]')];
  const code=$('.rv-raw pre'),explain=$('.rv-guide'),raw=$('.rv-raw'),area=$('.listing');
  const at=$('.rv-location'),scroll=$('.scrollcode'),watch=$('.watch span'),value=$('.watch output');
  const trace=tracePanel(scroll,t,(_,i)=>inspect(i),{signal,python:true,note:t(
    'Selected Python visits in call order. A* shows the first few expansions and then samples every 100. GN4 shows the first trial in detail and each trial length. All lifts and placements of the chosen plan are shown.',
    '按调用顺序记录 Python 关键步骤。A* 展示最初几次展开，之后每百次采样。GN4 细看第一次尝试，另记录四次长度。选定方案的每次抓放都能回看。')});
  $('.rv-raw select').add(new Option('tower.py','tower.py'));
  const lines=source.trimEnd().split('\n'),rawRows=[null,...lines.map((s,i)=>{
    const r=tag(code,'span','rv-srcrow');
    tag(r,'i','',i+1);tag(r,'code').append(pretty(s));
    return r;
  })];
  const initial=new URL(location.href).searchParams.get('view');
  const details=describe(t);
  let mode='trace',events,position=0,ops,rows,notes,values,numbers,last;
  function clear(){
    if(last){rawRows[last].classList.remove('rv-hot');notes[last].classList.remove('rv-hot')}
    last=null;
  }
  function load(trial,method){
    clear();events=trial.runs[method];rows=[];notes={};values=[];numbers={};
    area.replaceChildren();explain.replaceChildren();
    for(const n of new Set(events.map(e=>e.line))){
      const {name,note}=details.get(n);
      const k=numbers[n]=rows.length,line=tag(area,'div','rv-row');
      rows.push(line);line.dataset.source='tower.py';line.dataset.number=n;
      const b=tag(line,'button','statement');tag(b,'b','',n);
      const inner=tag(b,'span','rv-statement'),s=lines[n-1].trim();
      tag(inner,'code').append(pretty(s));b.title='tower.py · L'+n+' · '+s;
      values[k]=tag(inner,'output','kt-value');
      b.onclick=()=>{
        let j=events.findLastIndex((e,i)=>i<=position&&e.line===n);
        if(j<0)j=events.findIndex(e=>e.line===n);
        inspect(j);
      };
      const detail=notes[n]=tag(explain,'section');
      tag(detail,'h4','','L'+n+' · '+name);tag(detail,'p','',note);
    }
    ops=events.map(e=>({
      line:numbers[e.line],sourceLine:e.line,owner:e.stack.join(' › '),value:valueFor(e,trial.labels,t),calls:[]
    }));
    $('.program-size').textContent='tower.py';
    scroll.scrollTop=0;
  }
  function paint(trial,method,i){
    if(events!==trial.runs[method])load(trial,method);
    position=i;
    const {line,value:resultValue,sourceLine:n}=ops[i];
    const seq=i+1,history=ops.slice(0,seq),visited=[],out=[];
    history.forEach((op,j)=>{visited[op.line]=j+1;out[op.line]=op.value});
    rows.forEach((r,j)=>{
      r.classList.toggle('on',j===line);
      if(values[j].textContent!==(out[j]||''))values[j].textContent=out[j]||'';
    });
    const label='IPC #'+trial.id;
    trace.paint({trace:{seq,label,visited,ops:history,complete:seq===ops.length},line,values:out},mode==='trace',rows,-1);
    const different=last!==n;
    if(different){
      clear();last=n;
      notes[n].classList.add('rv-hot');rawRows[n].classList.add('rv-hot');
      $('.rv-raw a').href=upstream+'tower.py#L'+n;
    }
    watch.textContent=watch.title=details.get(n).name;
    value.textContent=value.title=resultValue;
    at.textContent=mode==='raw'?t('Trace','逐行'):'L'+n;
    at.title='tower.py · L'+n;
    if(!scroll.hidden&&different){
      const r=(mode==='trace'?rows[line]:mode==='guide'?notes[n]:rawRows[n]).getBoundingClientRect();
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
    if(events)inspect(position);
  }
  for(const b of buttons)b.onclick=()=>show(b.dataset.version);
  at.onclick=()=>show(mode==='raw'?'trace':'raw');
  scroll.parentNode.addEventListener('click',e=>{if(e.target.closest('.exec-button'))pause()},{signal});
  show(['guide','raw'].includes(initial)?initial:'trace');
  return {paint,show};
}
