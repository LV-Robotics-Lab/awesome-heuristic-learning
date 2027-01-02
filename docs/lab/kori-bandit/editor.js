import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js';
import {guidance,stopValue} from './guide.js';
import {upstream,names,schedule} from './engine.js';

function path(n){
  if(n<0)return 'Arena::play';
  if(n<61)return 'Arena::play › Policy::choose';
  if(n===62||n===63)return 'Arena::play › Policy::update › Policy::evidence';
  return 'Arena::play › Policy::update';
}

export function editor({panel,tr:t,signal,pretty},source,inspect,pause){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const raw=$('.rv-raw'),menu=$('.rv-raw select'),code=$('.rv-raw pre'),area=$('.listing');
  const scroll=$('.scrollcode'),explain=$('.rv-guide'),at=$('.rv-location');
  const choices=all('[data-version]'),labels=guidance(t);
  const initial=new URL(location.href).searchParams.get('view');
  const trace=tracePanel(scroll,t,(_,visit)=>inspect(visit),{signal,python:true,activeCall:true,
    note:t('C++ calls on this pull. Select a visit to see its operands and the corresponding machine. Arena is the gallery simulator. Policy is the original decision rule.',
      '本轮的 C++ 调用。选择一行查看当时的取值与对应机器。Arena 是本站的仿真器，Policy 是作者的原策略。')});
  const fn=n=>n<0?'arena':'policies';
  const text={policies:source.policies.trimEnd().split('\n'),arena:source.arena.trimEnd().split('\n')};
  const links={policies:upstream+'policies.hpp',arena:'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/kori-bandit/arena.hpp.txt'};
  const builder=tag(explain,'section');
  tag(builder,'h4','',t('A choice under changing odds','面对变化的出奖率'));
  tag(builder,'p','',t('The machines show the true odds for you and one Thompson sample per machine for the policy. Use Next shift to see the odds change. Tap a sample to step through its calculation.',
    '机器标出的真实概率只给观众看，策略比较的是本轮抽样。点“下次切换”观察出奖率变化，点机器回看抽样。'));
  const lead=tag(builder,'a','',t('SMPyBandits schedules ↗','SMPyBandits 概率表 ↗'));
  lead.href=schedule;lead.rel='noopener noreferrer';lead.target='_blank';
  const rows=[],notes={},rawRows={},numbers={},values=[];
  let mode='trace',last,old,oldFile;
  for(const key of ['policies','arena']){
    menu.add(new Option(key==='policies'?'policies.hpp':t('arena.hpp · gallery','arena.hpp · 本站'),key));
    const block=tag(code,'span','kb-raw');
    block.dataset.file=key;
    text[key].forEach((str,i)=>{
      const r=tag(block,'span','rv-srcrow');
      rawRows[(i+1)*(key==='arena'?-1:1)]=r;
      tag(r,'i','',i+1);tag(r,'code').append(pretty(str));
    });
  }
  for(const [n,[title,body]] of labels){
    const z=Math.abs(n),k=numbers[n]=rows.length,s=text[fn(n)][z-1].trim();
    const line=tag(area,'div','rv-row');
    rows.push(line);line.dataset.number=z;line.dataset.source=fn(n)+'.hpp';
    const b=tag(line,'button','statement');tag(b,'b','',z);
    const inner=tag(b,'span','rv-statement');
    tag(inner,'code').append(pretty(s));
    values[k]=tag(b,'output','kb-result');
    b.title=fn(n)+'.hpp · '+s;
    b.onclick=()=>{
      const list=last[0].events;
      const visit=list.findLastIndex(([num],j)=>num===n&&j<=last[2]);
      const target=visit<0?list.findIndex(([num])=>num===n):visit;
      if(target>=0)inspect(target);
    };
    const desc=notes[n]=tag(explain,'section');
    tag(desc,'h4','',fn(n)+'.hpp · L'+z+' · '+title);
    tag(desc,'p','',body);
  }
  function showFile(key,line){
    menu.value=key;
    all('.kb-raw').forEach(b=>b.hidden=b.dataset.file!==key);
    $('.rv-raw a').href=links[key]+(line?'#L'+Math.abs(line):'');
    oldFile=key;
  }
  function paint(obs,side,step){
    last=[obs,side,step];
    $('.program-size').textContent=names[side]+' · C++';
    const seq=obs.turn+1,visited=[],out=[],ops=[];
    for(let i=0;i<=step;i++){
      const event=obs.events[i],[n]=event,k=numbers[n],owner=path(n);
      visited[k]=seq;out[k]=stopValue(event,t);
      ops.push({line:k,sourceLine:Math.abs(n),owner,value:out[k],
        calls:n===55?[{path:owner+' › gamma_distribution',n:2}]:[]});
    }
    const {line,value:result}=ops.at(-1),n=obs.events[step][0];
    const finished=step===obs.events.length-1;
    const executed=new Set(obs.events.map(([num])=>numbers[num]));
    rows.forEach((r,i)=>{
      r.hidden=!executed.has(i);
      r.classList.toggle('on',line===i);
      values[i].textContent=out[i]||'';
    });
    trace.paint({trace:{seq,label:names[side]+' · #'+seq,visited,ops,complete:finished},line,values:out},mode==='trace',rows,-1);
    if(mode!=='trace'){
      rawRows[old]?.classList.remove('rv-hot');notes[old]?.classList.remove('rv-hot');
      rawRows[n].classList.add('rv-hot');notes[n].classList.add('rv-hot');
      if(mode==='raw')showFile(fn(n),n);
    }
    const title=$('.watch span');title.textContent=title.title=labels.get(n)[0];
    const output=$('.watch output');output.textContent=output.title=result;
    at.textContent=mode==='raw'?t('Trace','执行'):(n<0?'Arena ':'')+'L'+Math.abs(n);
    at.title=fn(n)+'.hpp';
    if(!scroll.hidden){
      const row=mode==='trace'?rows[line]:mode==='guide'?notes[n]:rawRows[n];
      const r=row.getBoundingClientRect(),p=scroll.getBoundingClientRect();
      if((mode==='trace'||old!==n)&&(r.bottom>p.bottom||r.top<p.top+(mode==='raw'?43:0)))
        scroll.scrollTop+=r.top-p.top-.3*p.height;
    }
    old=n;
  }
  function show(next,follow=false){
    if(next!=='trace')pause();
    trace.close();
    mode=next;$('.bench').dataset.mode=mode;
    for(const b of choices)b.setAttribute('aria-pressed',b.dataset.version===mode);
    area.hidden=mode!=='trace';raw.hidden=mode!=='raw';explain.hidden=mode!=='guide';
    old=null;scroll.scrollTop=0;
    if(last)paint(...last);
    if(mode==='raw'&&!follow&&oldFile!=='policies'){showFile('policies');scroll.scrollTop=0}
  }
  for(const b of choices)b.onclick=()=>show(b.dataset.version);
  menu.onchange=()=>{pause();showFile(menu.value);scroll.scrollTop=0};
  at.onclick=()=>show(mode==='raw'?'trace':'raw',true);
  scroll.parentNode.addEventListener('click',e=>{if(e.target.closest('.exec-button'))pause()},{signal});
  show(['guide','raw'].includes(initial)?initial:'trace');
  return {paint,show};
}
