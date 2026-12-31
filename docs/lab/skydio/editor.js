import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=x2flip1';
import {definitions,reading} from './guide.js';

const upstream='https://x.com/RandytheReal/status/2138573108189507783';
const sourceBase='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/skydio/';
const set=(el,x)=>{if(el.textContent!==x)el.textContent=x};
const reveal=(el,box)=>{
  if(!el||box.hidden||!el.offsetHeight)return;
  const y=el.getBoundingClientRect().top-box.getBoundingClientRect().top;
  if(y<0||y+el.offsetHeight>box.clientHeight)box.scrollTop+=y-12;
};
export function editor({panel,signal,pretty,tr:t},sources,focus,halt){
  const $=s=>panel.querySelector(s);
  const scroll=$('.scrollcode'),guide=$('.rv-guide'),list=$('.listing'),raw=$('.rv-raw');
  const rawFile=$('.rv-rawbar select'),source=$('.rv-raw pre'),linky=$('.rv-rawbar a');
  const labels=$('.watch span'),value=$('.watch output'),loc=$('.rv-location');
  const versions=[...panel.querySelectorAll('.version button')];
  const defs=definitions(t),rows=[],outputs=[],details=[];
  const lineMap=new Map(defs.map(([key],i)=>[key,i]));
  let mode='trace',s,pos=-1,chosen=-1,current=-1;
  const calls=tracePanel(scroll,t,(_,i)=>focus(i),{
    signal,note:t('This list records one control cycle in execution order. Choose an operation to inspect its inputs. The moving body updates only at mj_step.',
      '列表按真实顺序记录一拍内的执行。选中一项回看当时的输入，机身只在 mj_step 后更新。')
  });
  function explain(i){
    halt();chosen=i;
    show('guide');reveal(details[i],scroll);
  }
  for(const [i,[,cmd,label,description]] of defs.entries()){
    const row=tag(list,'div','rv-row');rows.push(row);
    const b=tag(row,'button','statement');
    tag(b,'b','',String(i+1));
    const stmt=tag(b,'code');stmt.append(pretty(cmd));
    b.title=label+' · '+cmd;
    const output=tag(b,'output');outputs.push(output);
    b.onclick=()=>explain(i);
    const detail=tag(guide,'section');details.push(detail);
    tag(detail,'h4','',String(i+1)+' · '+label);
    tag(detail,'code').append(pretty(cmd));
    tag(detail,'p','',description);
    const back=tag(detail,'button','x2-read',t('Return to trace','回到逐行执行'));
    back.onclick=()=>{show('trace');reveal(rows[i],scroll)};
  }
  const note=tag(raw,'p','x2-raw-note',t('The eight-line Python program is in ','8 行 Python 原文见'));
  const a=tag(note,'a','',t('Randy Chen’s post ↗','Randy Chen 的原帖 ↗'));
  a.href=upstream;a.target='_blank';a.rel='noopener noreferrer';
  note.append(t('. This panel shows the files running here.','。以下文件是本页实际执行的实现。'));
  raw.insertBefore(note,source);
  for(const name of Object.keys(sources))rawFile.add(new Option(name,name));
  function showRaw(){
    const file=rawFile.value;
    linky.href=sourceBase+file;
    source.replaceChildren();
    for(const [j,text] of sources[file].trimEnd().split('\n').entries()){
      const row=tag(source,'span','rv-srcrow');
      tag(row,'i','',String(j+1));tag(row,'code','',text);
    }
    scroll.scrollTop=0;
  }
  function show(newMode){
    mode=newMode;$('.bench').dataset.mode=mode;scroll.scrollTop=0;
    if(mode!=='trace')calls.close();
    list.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    versions.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.version===mode)));
    if(mode==='raw')showRaw();
    paint();
    if(mode==='guide')reveal(details[chosen],scroll);
    else if(mode==='trace')reveal(rows[current],scroll);
  }
  function paint(manual=false){
    if(!s)return;
    const review=pos<s.ops.length-1;
    const seq=s.k+(s.completed?0:Number(s.ops.length>0));
    const complete=s.completed&&!review;
    const ops=s.ops.map(e=>({...e,line:lineMap.get(e.line),value:reading(e,t)}));
    const active=ops[pos],values=[],visited=[];
    for(const op of ops.slice(0,pos+1)){values[op.line]=op.value;visited[op.line]=seq}
    const branch=ops[8];
    current=(complete&&!manual?branch:active)?.line??-1;
    const pin=mode==='guide'?chosen:current;
    calls.paint({trace:{seq,ops,complete:s.completed,visited,label:t('Tick ','周期 ')+seq},line:current,values},
      mode==='trace',rows,review||manual?current:-1);
    rows.forEach((row,i)=>{
      row.classList.toggle('on',current===i);
      row.classList.toggle('x2-skip',s.ops.length>8&&pos>=8&&[8,9,10].includes(i)&&!values[i]);
      details[i].classList.toggle('rv-hot',pin===i);
      const label=values[i]??'';
      set(outputs[i],label);outputs[i].title=label;
    });
    set(labels,mode==='raw'?t('Port','移植'):pin<0?t('Input','输入'):t('Line ','第 ')+(pin+1)+t('',' 行'));
    set(value,mode==='raw'?rawFile.value:pin<0?t('Pose, velocity, time','姿态、位置、速度和时钟'):
      values[pin]||t('Not executed in this tick','本拍尚未执行'));
    set(loc,mode==='trace'?t('Explain line','行注释'):t('Live trace','逐行执行'));
    if(mode==='trace'&&manual)reveal(rows[current],scroll);
  }
  for(const b of versions)b.onclick=()=>{
    if(b.dataset.version!=='trace')halt();
    chosen=Math.max(0,current);show(b.dataset.version);
  };
  loc.onclick=()=>mode==='trace'?explain(Math.max(0,current)):show('trace');
  rawFile.onchange=()=>{showRaw();paint()};
  $('.exec-button').addEventListener('click',()=>{if(calls.expanded)halt()});
  const first=new URLSearchParams(location.search).get('view');
  const tab=versions.find(b=>b.dataset.version==='raw');
  set(tab,t('Source','源码'));
  show(first==='raw'||first==='guide'?first:'trace');
  return {
    draw(state,idx,manual){s=state;pos=idx;paint(manual)},
    run(){calls.close();if(mode!=='trace')show('trace')},
    get mode(){return mode}
  };
}
