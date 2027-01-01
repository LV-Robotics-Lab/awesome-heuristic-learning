import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=survey4';
import {root} from './source.js';
import {descriptions} from './events.js';

function reveal(row,scroll){
  if(!row||!row.offsetHeight)return;
  const s=scroll.getBoundingClientRect(),r=row.getBoundingClientRect();
  if(r.top<s.top||r.bottom>s.bottom)scroll.scrollTop+=r.top-s.top-s.height*.35;
}
export function editor({panel,tr:t,signal,pretty},files,pause,inspect){
  const $=s=>panel.querySelector(s),bench=$('.bench');
  const nodes=['.listing','.rv-guide','.rv-raw'].map($),[listing,guide,raw]=nodes;
  const scroll=$('.scrollcode'),watch=$('.watch span'),value=$('.watch output'),back=$('.rv-location');
  const tab=[...panel.querySelectorAll('[data-version]')];
  const chooser=$('.rv-rawbar select'),link=$('.rv-rawbar a'),pre=$('.rv-raw pre');
  const defs=descriptions(t),keys=Object.keys(defs),rows=[],sections=[],values=[];
  const calls=tracePanel(scroll,t,(_,i)=>inspect(i),{signal,activeCall:true,
    note:t('The first events show the latest 15 Hz decision for this rocket. The final four show the current 60 Hz physics tick. A skipped branch has no value. Select a call to inspect its inputs.',
      '先显示这枚火箭最近一次 15 Hz 决策，再显示当前 60 Hz 物理步的四个事件。未进入的分支不显示数值。点击可查看对应状态。')});
  $('.exec-button').addEventListener('click',pause,{signal});
  let packet,mode='trace';
  for(const ext of ['js','py'])chooser.add(new Option('policy.'+ext,ext));
  function read(ext,line){
    chooser.value=ext;
    const f=document.createDocumentFragment();
    files[ext].trimEnd().split('\n').forEach((text,i)=>{
      const row=tag(f,'span','rv-srcrow');
      tag(row,'i','',String(i+1));tag(row,'code','',text);
      if(i+1===line)row.classList.add('rv-hot');
    });
    pre.replaceChildren(f);
    scroll.scrollTop=0;
    link.href=root+'policy.'+ext+(line?'#L'+line:'');
    watch.textContent='policy.'+ext;
    value.textContent=files[ext].length+' B';
    if(line)reveal(pre.children[line-1],scroll);
  }
  chooser.onchange=()=>read(chooser.value);
  function show(next,line=packet?.line??0){
    if(next!=='trace')pause();
    calls.close();
    mode=next;bench.dataset.mode=mode;
    tab.forEach((btn,i)=>{
      const active=btn.dataset.version===next;
      btn.setAttribute('aria-pressed',String(active));
      nodes[i].hidden=!active;
    });
    if(packet)calls.paint(packet,mode==='trace',rows,packet.line);
    scroll.scrollTop=0;
    back.textContent=mode==='trace'?t('Explain','讲解'):t('Live trace','逐行执行');
    if(mode==='raw')read('js',defs[keys[line]][2]);
    else if(mode==='guide'){
      sections.forEach((r,i)=>r.classList.toggle('rv-hot',i===line));
      watch.textContent='L'+(line+1);
      value.textContent=packet?.values[line]||'—';
      if(line)reveal(sections[line],scroll);
    }else if(packet)paint();
  }
  back.onclick=()=>show(mode==='trace'?'guide':'trace');
  tab.forEach(btn=>btn.onclick=()=>show(btn.dataset.version));
  const lead=tag(guide,'section');
  tag(lead,'h4','',t('Who gets the last pad?','谁能抢到最后一个平台？'));
  tag(lead,'p','',t('Each rocket independently runs the same policy. An orange ring marks its target, gold marks a contested pad and mint marks a landing. Tap a rocket to follow its decisions.',
    '每枚火箭独立运行相同的策略。橙环是当前目标，金环表示争抢，绿色表示已停稳。点击火箭可以跟踪它的决策。'));
  tag(lead,'p','',t('Live trace expands the JavaScript into readable steps. Original contains the exact JavaScript and a separate Python version. Only the JavaScript port drives this simulation.',
    '逐行执行把 JavaScript 展开为可读步骤。原始代码中可查作者的 JavaScript 与 Python 两版。仿真使用 JavaScript 的移植版本。'));
  keys.forEach((key,i)=>{
    const [code,owner,n,,note]=defs[key];
    const row=tag(listing,'div','rv-row');
    row.dataset.event=key;
    rows.push(row);
    const button=tag(row,'button','statement');
    tag(button,'b','',String(i+1));
    const mid=tag(button,'span','rv-statement');
    tag(mid,'code').append(pretty(code));
    values.push(tag(button,'output'));
    button.title=owner+'\n'+code;
    button.onclick=()=>show('guide',i);
    const sec=tag(guide,'section');
    sections.push(sec);
    tag(sec,'h4','','L'+(i+1)+' · '+owner);
    tag(sec,'code').append(pretty(code));
    tag(sec,'p','',note);
    if(n)tag(sec,'button','',t('Read policy.js','查看 policy.js')+' L'+n).onclick=()=>show('raw',i);
    else tag(sec,'a','',t('Arena source','环境源码')+' ↗').href=root+'app.js';
    tag(sec,'button','',t('Back to trace','回到执行')).onclick=()=>show('trace');
  });
  function paint(){
    if(!packet)return;
    const {line,trace}=packet;
    calls.paint(packet,mode==='trace',rows,line);
    if(mode!=='trace')return;
    for(let i=0;i<rows.length;i++){
      rows[i].classList.toggle('on',i===line);
      const s=packet.values[i]||'';
      if(values[i].textContent!==s)values[i].textContent=s;
    }
    watch.textContent='L'+(line+1);
    value.textContent=packet.values[line];
    bench.dataset.op=keys[line];
    if(!calls.expanded)reveal(rows[line],scroll);
  }
  function draw(frame,i,events,cursor=-1){
    const s=frame.after,seq=s.ticks+1;
    const visited=[],values=[];
    const ops=events.map(({op,args})=>{
      const [,branch,,fmt]=defs[op],line=keys.indexOf(op),value=fmt(...args);
      visited[line]=seq;values[line]=value;
      const owner=(frame.first?'reset':'step')+' › '+branch;
      return {line,owner,value};
    });
    let focus=cursor;
    if(focus<0){
      const terminal=frame.first||s.phase!=='flying';
      const claimed=frame.before.landed[i]<0&&s.landed[i]>=0;
      const aim=frame.issued.targets[i]!==frame.before.targets[i];
      const op=terminal?events.at(-1).op:claimed||s.stable[i]>0&&s.landed[i]<0?'settle':
        s.landed[i]>=0?'rest':aim?'rank':frame.events[i].find(o=>o.op==='avoid')?.args[4]?'avoid':'write';
      focus=events.findIndex(e=>e.op===op);
    }
    const line=ops.at(focus)?.line??ops.at(-1).line;
    const label='R'+(i+1)+' · '+(frame.first?t('Init','初始化'):'#'+s.ticks);
    packet={line,trace:{seq,ops,visited,label,complete:cursor<0},values};
    paint();
  }
  const observer=new ResizeObserver(()=>{
    if(packet&&mode==='trace'&&!calls.expanded)reveal(rows[packet.line],scroll);
  });
  observer.observe(scroll);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  show('trace');
  return {draw,live(){if(mode!=='trace'||calls.expanded)show('trace')}};
}
