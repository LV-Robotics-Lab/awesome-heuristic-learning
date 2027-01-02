import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js';
import {explainProgram} from './notes.js';
import {fmt,point,vars} from './events.js';

const set=(el,text)=>{if(el.textContent!==text)el.textContent=text};
const source='https://github.com/InfronAI/FlightBench/blob/';
const local='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/frontier-program/';

export function editor({panel,signal,tr:t,pretty},pause,inspect){
  const $=s=>panel.querySelector(s),buttons=[...panel.querySelectorAll('[data-version]')];
  const scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw');
  const head=$('.watch span'),watch=$('.watch output'),link=$('.rv-location');
  const picker=raw.querySelector('select'),external=raw.querySelector('a'),pre=raw.querySelector('pre');
  const params=new URLSearchParams(location.search);
  let mode=['guide','raw'].includes(params.get('view'))?params.get('view'):'trace';
  let files,program,rows,at,steps,run,rev,updateInputs,focus,plannerNumber,plannerCode,labels,sourceLines;
  const calls=tracePanel(scroll,t,(_,i)=>inspect(at.group.first+i),{
    signal,python:true,activeCall:true,note:t(
      'Each row is a recorded operation in the current decision. Click one to review its map and inputs. An L number follows the active score.py or program.py line. Open the operand list to see the evaluated subexpressions.',
      '每行是当前决策中已执行的一步。点击可回到对应地图和输入。行号对应当时高亮的 score.py 或 program.py。展开操作数可以检查实际求值的子表达式。')
  });
  const detail=tag($('.exec-list'),'details','ft-terms');
  const summary=tag(detail,'summary'),terms=tag(detail,'div');
  $('.exec-list').insertBefore(detail,$('.exec-list ol'));
  const reveal=(el,pad=0)=>{
    if(!el||scroll.hidden)return;
    const a=el.getBoundingClientRect(),b=scroll.getBoundingClientRect();
    if(a.top<b.top+pad||a.bottom>b.bottom)scroll.scrollTop+=a.top-b.top-scroll.clientHeight*.36;
  };
  function path(name){
    if(name==='observe.py')return local+name;
    if(name==='score.py')return program.starter?source+rev+'/tasks/frontier-program/instruction.md':
      source+rev+'/results/v13/generation.json';
    return source+rev+'/tasks/frontier-program/environment/'+name;
  }
  function rawFile(name,line=0){
    picker.value=name;
    external.href=path(name)+(line&&name!=='score.py'?'#L'+line:'');
    const frag=document.createDocumentFragment();
    const text=files[name].trimEnd().split('\n');
    sourceLines=text.map((value,i)=>{
      const el=tag(frag,'span','rv-srcrow');
      tag(el,'i','',i+1);tag(el,'code','',value||' ');
      return el;
    });
    pre.replaceChildren(frag);
    scroll.scrollTop=0;
    if(line){
      sourceLines[line-1]?.classList.add('rv-hot');
      reveal(sourceLines[line-1],46);
    }
  }
  function show(v,name,line){
    mode=v;
    for(const b of buttons)b.setAttribute('aria-pressed',String(mode===b.dataset.version));
    listing.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    scroll.scrollTop=0;
    if(mode==='raw'&&files)rawFile(name||'score.py',line);
    if(at)paint(at);
  }
  function rawLine(name,line){pause();show('raw',name,line)}
  function details(){
    if(!at||!detail.open||!at.terms)return;
    terms.replaceChildren();
    for(const [row,a,b,line,depth,value] of at.terms){
      const op=tag(terms,'button');
      op.style.setProperty('--ft-level',depth);
      const name=program.lines[row-1].slice(a,b);
      tag(op,'i','','L'+line);
      tag(op,'code','',name);
      tag(op,'output','',fmt(value,6));
      op.title=name+' = '+value;
      op.onclick=()=>rawLine('program.py',line);
    }
  }
  function row(n,text){
    const el=tag(listing,'div','rv-row'+(n?'':' ft-planner'));
    const button=tag(el,'button','statement');
    const number=tag(button,'b','',n||'');
    const code=tag(tag(button,'span','rv-statement'),'code');
    if(n){
      if(text)code.append(pretty(text));
      if(!text.trim())el.hidden=true;
      button.onclick=()=>{
        if(!at)return;
        const options=steps.slice(at.group.first,at.group.last+1);
        const e=options.find(x=>x.line===n&&x.option===at.option);
        if(e)inspect(e.index);
        else rawLine('score.py',n);
      };
    }else{
      plannerNumber=number;plannerCode=code;
      button.onclick=()=>{if(at)rawLine('program.py',at.engine)};
    }
    return el;
  }

  function load(data,p,v,key,episode,timeline){
    run=episode;steps=timeline;at=null;rev=data.revision;
    files={'score.py':data.source[key],...data.files};
    program={lines:files['score.py'].trimEnd().split('\n'),engine:files['program.py'].split('\n'),starter:key===data.starter};
    $('.program-size').textContent=new TextEncoder().encode(files['score.py']).length+' B';
    listing.replaceChildren();picker.replaceChildren();
    for(const name of Object.keys(files)){
      picker.add(new Option(name==='score.py'?name+' · '+key.slice(0,9):name,name));
    }
    rows=[row(0)];
    program.lines.forEach((text,i)=>rows.push(row(i+1,text)));
    labels=tag(listing,'div','ft-live-values');
    focus=null;
    updateInputs=explainProgram(guide,t,p,v,run,rawLine);
    show(mode);
  }
  function inputs(e,values){
    const token=[e.group.seq,e.option,e.kind==='best'].join('/');
    if(focus===token)return;
    focus=token;
    labels.replaceChildren();
    if(values){
      const path=run.decisions[e.group.d].paths[e.option];
      tag(labels,'strong','','#'+(e.option+1)+'  '+point(path.at(-1)));
      for(let i=0;i<vars.length;i++){
        const span=tag(labels,'span','',vars[i]+' ');
        tag(span,'output','',fmt(values[i]));
        span.title=String(values[i]);
      }
    }
    updateInputs(values);
  }
  function paint(e){
    if(!e||!steps)return;
    at=e;
    const {group,line}=e;
    const values=[],visited=[],ops=steps.slice(group.first,e.index+1);
    for(const op of ops){
      values[op.line]=op.value;
      visited[op.line]=group.seq;
    }
    const where=program.engine[e.engine-1].trim();
    if(plannerNumber.textContent!==String(e.engine)){
      set(plannerNumber,String(e.engine));
      plannerCode.replaceChildren(pretty(where));
      rows[0].querySelector('button').title='program.py · L'+e.engine+'\n'+where;
    }
    for(let i=0;i<rows.length;i++)rows[i].classList.toggle('on',line===i);
    const label=group.name+(e.option>=0&&!e.selected?' · #'+(e.option+1):'');
    calls.paint({trace:{seq:group.seq,ops,visited,label,complete:e.index===group.last},values},
      mode==='trace',rows,-1);
    const input=run.decisions?.[group.d]?.options[e.option]?.[0];
    inputs(e,input);
    detail.hidden=!e.terms;
    if(e.terms){
      summary.textContent=t('Operands','操作数')+' · '+e.terms.length+' · '+e.value;
      details();
    }
    if(mode==='trace'&&!calls.expanded)reveal(rows[e.line]);
    set(head,line?'score.py':'program.py');
    set(watch,e.value);
    watch.title=e.value;
    set(link,mode==='raw'?t('Trace','逐行'):'L'+e.sourceLine+' ↗');
    link.title=line?'score.py':'program.py';
  }
  for(const b of buttons)b.onclick=()=>{
    if(b.dataset.version!=='trace')pause();
    calls.close();show(b.dataset.version);
  };
  detail.ontoggle=()=>{if(detail.open){pause();details()}};
  $('.exec-button').addEventListener('click',()=>pause());
  picker.onchange=()=>{pause();rawFile(picker.value)};
  link.onclick=()=>{
    if(!at)return;
    if(mode==='raw')show('trace');
    else rawLine(at.line?'score.py':'program.py',at.sourceLine);
  };
  return {load,paint};
}
