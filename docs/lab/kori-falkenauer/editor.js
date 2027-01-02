import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js';
import {guide,valueFor} from './guide.js';
import {fileFor,numberFor,upstream} from './engine.js';

export function editor(ctx,source,inspect,pause){
  const {panel,signal,pretty,tr:t}=ctx;
  const $=s=>panel.querySelector(s),buttons=[...panel.querySelectorAll('[data-version]')];
  const code=$('.rv-raw pre'),explain=$('.rv-guide'),raw=$('.rv-raw'),area=$('.listing');
  const at=$('.rv-location'),scroll=$('.scrollcode'),watch=$('.watch span'),value=$('.watch output');
  const trace=tracePanel(scroll,t,(_,i)=>inspect(i),{signal,python:true,note:t(
    'The timed C++ run is repeated with the same cutoff decisions. Stops show sampled placements, the first repack, selected backtracks and box-count improvements. P and R refer to pack.cpp and repair.hpp.',
    '计时运行后，C++ 按相同的截止判断再算一遍。选取部分放入、首次拆箱、部分回退与箱数改进。P 和 R 分别代表 pack.cpp 和 repair.hpp。')});
  const picker=$('.rv-raw select'),docs={},rawRows={};
  for(const [file,text] of Object.entries(source)){
    picker.add(new Option(file,file));
    docs[file]=text.trimEnd().split('\n');
    const box=tag(code,'span','kf-raw');
    box.dataset.file=file;
    docs[file].forEach((s,i)=>{
      const r=tag(box,'span','rv-srcrow');
      tag(r,'i','',i+1);tag(r,'code').append(pretty(s));
      rawRows[i+1+(file==='repair.hpp'?100:0)]=r;
    });
  }
  const initial=new URL(location.href).searchParams.get('view');
  const details=guide(t);
  let mode='trace',events,position=0,ops,rows,notes,values,numbers,last;
  function rawFile(file,active){
    picker.value=file;
    for(const box of code.children)box.hidden=box.dataset.file!==file;
    $('.rv-raw a').href=upstream+file+(active?'#L'+numberFor(active):'');
  }
  picker.onchange=()=>{
    rawFile(picker.value,fileFor(last)===picker.value?last:null);
    scroll.scrollTop=0;
  };
  function clear(){
    if(last){rawRows[last].classList.remove('rv-hot');notes[last].classList.remove('rv-hot')}
    last=null;
  }
  function load(trial,method){
    clear();events=trial.runs[method];rows=[];notes={};values=[];numbers={};
    area.replaceChildren();explain.replaceChildren();
    for(const n of new Set(events.map(e=>e.line))){
      const {name,note}=details.get(n),src=fileFor(n),num=numberFor(n);
      const k=numbers[n]=rows.length,line=tag(area,'div','rv-row');
      rows.push(line);line.dataset.source=src;line.dataset.number=num;
      const b=tag(line,'button','statement');tag(b,'b','',(n>100?'R':'P')+num);
      const inner=tag(b,'span','rv-statement'),s=docs[src][num-1].trim();
      tag(inner,'code').append(pretty(s));b.title=src+' · L'+num+' · '+s;
      values[k]=tag(inner,'output','kf-value');
      b.onclick=()=>{
        let j=events.findLastIndex((e,i)=>i<=position&&e.line===n);
        if(j<0)j=events.findIndex(e=>e.line===n);
        inspect(j);
      };
      const detail=notes[n]=tag(explain,'section');
      tag(detail,'h4','',src+' · L'+num+' · '+name);tag(detail,'p','',note);
    }
    ops=events.map(e=>({
      line:numbers[e.line],sourceLine:numberFor(e.line),owner:e.stack.join(' › '),value:valueFor(e,t),calls:[]
    }));
    scroll.scrollTop=0;
  }
  function paint(trial,method,i){
    if(events!==trial.runs[method])load(trial,method);
    position=i;
    const {line,value:resultValue}=ops[i],n=events[i].line;
    const seq=i+1,history=ops.slice(0,seq),visited=[],out=[];
    history.forEach((op,j)=>{visited[op.line]=j+1;out[op.line]=op.value});
    rows.forEach((r,j)=>{
      r.classList.toggle('on',j===line);
      if(values[j].textContent!==(out[j]||''))values[j].textContent=out[j]||'';
    });
    trace.paint({trace:{seq,label:trial.id,visited,ops:history,complete:seq===ops.length},line,values:out},mode==='trace',rows,-1);
    const different=last!==n;
    if(different){
      clear();last=n;
      notes[n].classList.add('rv-hot');rawRows[n].classList.add('rv-hot');
      $('.program-size').textContent=fileFor(n);
      rawFile(fileFor(n),n);
    }
    watch.textContent=watch.title=details.get(n).name;
    value.textContent=value.title=resultValue;
    at.textContent=mode==='raw'?t('Trace','逐行'):'L'+numberFor(n);
    at.title=fileFor(n)+' · L'+numberFor(n);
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
