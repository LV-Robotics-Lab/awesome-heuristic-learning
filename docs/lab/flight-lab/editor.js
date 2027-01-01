import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=survey4';
import {definitions} from './events.js?v=wind1';
import {sources,root} from './core.mjs?v=wind1';

function reveal(node,container){
  if(!node||!node.offsetHeight)return;
  const box=node.getBoundingClientRect(),stage=container.getBoundingClientRect();
  if(box.y<stage.y||box.bottom>stage.bottom)
    container.scrollTop+=box.top-stage.top-.32*stage.height;
}
const set=(n,s)=>{if(n.textContent!==s)n.textContent=s};
export function editor({panel,signal,tr:t,pretty},original,stop,inspect){
  const $=s=>panel.querySelector(s);
  const bench=$('.bench'),scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide');
  const raw=$('.rv-raw'),chooser=$('.rv-rawbar select'),jump=$('.rv-rawbar a'),pre=$('.rv-raw pre');
  const buttons=Array.from(panel.querySelectorAll('[data-version]'));
  const where=$('.watch span'),value=$('.watch output'),back=$('.rv-location');
  let mode='trace',choice=0,sourceKey='',defs=[],byLine,rows=[],local=[],details=[],selected,events=[];
  const calls=tracePanel(scroll,t,(_,i)=>inspect(i),{signal,activeCall:true,
    note:t('Each row is a sampled C++ statement within the current 10 ms step. Click to return to that visit. Each forecast groups its inner control calls. A sweep groups four motor updates.',
      '每行都是当前 10 毫秒内记录的一次 C++ 执行。点击可回到该次调用。每次预演合并其内部的控制调用，转速求解每更新四个电机记录一次。')});
  $('.exec-button').addEventListener('click',()=>stop(),{signal});
  function readFile(key,n){
    const d=sources[key],fragment=document.createDocumentFragment();
    chooser.value=key;
    const lines=original[d].trimEnd().split('\n');
    lines.forEach((s,i)=>{
      const item=tag(fragment,'span','rv-srcrow');
      tag(item,'i','',String(i+1));tag(item,'code','',s);
      if(i+1===n)item.classList.add('rv-hot');
    });
    pre.replaceChildren(fragment);
    jump.href=(d==='gust.hpp'?'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/flight-lab/gust.hpp':root+d)+(n?'#L'+n:'');scroll.scrollTop=0;
    if(n)reveal(pre.children[n-1],scroll);
    set(where,t('Original','原文'));set(value,d.split('/').at(-1)+(n?' L'+n:''));
  }
  chooser.onchange=()=>readFile(Number(chooser.value));
  function show(next,use=selected){
    choice=Math.max(0,use??0);
    mode=next;bench.dataset.mode=mode;
    if(next!=='trace')calls.close();
    buttons.forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.version===mode)));
    listing.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    scroll.scrollTop=0;
    if(mode==='raw')readFile(sources.indexOf(defs[choice].file),defs[choice].start);
    if(mode==='guide'){
      details.forEach((s,i)=>s.classList.toggle('rv-hot',choice===i));
      if(choice>0)reveal(details[choice],scroll);
    }
    paint(true);
  }
  for(const b of buttons)b.onclick=()=>{stop();show(b.dataset.version)};
  back.onclick=()=>{stop();show(mode==='trace'?'guide':'trace')};
  function change(flight){
    const key=flight.policy+flight.procedural+(flight.pair?(flight.pair.copying?'fixed'+flight.pair.base.end[0]:'wind'):'');
    if(sourceKey===key){show('trace',0);return}
    sourceKey=key;packet=null;
    defs=definitions(t,original,flight.policy==='compact',flight.procedural,flight.pair);
    byLine=new Map(defs.map((d,i)=>[d.n,i]));
    rows=[];local=[];details=[];events=[];selected=-1;
    chooser.replaceChildren();listing.replaceChildren();guide.replaceChildren();
    for(const [i,path] of sources.entries())chooser.add(new Option(path.split('/').at(-1),i));
    const lead=tag(guide,'section');
    if(flight.pair){
      tag(lead,'h4','',flight.pair.copying?t('Fixed commands','固定指令'):t('Feedback','闭环飞控'));
      tag(lead,'p','',t('Both aircraft start at the same pose and face the same gust for 0.20 s. The direction follows the second axis of the target gate at 1 s. Switch rows below the scene to move the camera and code between them.',
        '两架飞机从同一位置和姿态出发，承受同一阵 0.20 秒的侧风。方向按第 1 秒目标门的横轴固定。点画面下方的两行名称，就能切换观察对象和代码。'));
      tag(lead,'p','',t('Feedback recomputes all four commands. Fixed repeats commands from a run without the gust. The motor model, gate rules and initial wind are identical. Neither aircraft can affect the other.',
        '闭环端每步重算四路油门。固定端取自同一飞控在没有额外阵风时的指令。两端的电机模型、过门规则和初始风速相同，彼此不会撞到。'));
    }
    if(!flight.pair?.copying){
      tag(lead,'h4','',t('What does the pilot see?','飞控能读到什么？'));
      tag(lead,'p','',defs.find(d=>d.n===1035).note);
      tag(lead,'p','',flight.policy==='perf'?t(
        'At a new gate Perf estimates the wind, scores 315 pairs of leg times and previews promising paths. Try “Forecast” to freeze the next such call, then step through the alternatives.',
        'Perf 持续估计风速，换门时比较 315 组分段用时并预演候选路线。点“预演”停在下一次试飞，再逐行查看备选路径。'):
        t('Compact picks two linked arcs directly from their cost. It skips the inner flights and uses feedback to correct its path every 10 ms.',
          'Compact 直接用两段曲线的代价选择路线，省去内部试飞。每 10 毫秒仍会读取一次反馈并纠偏。'));
      const open=tag(lead,'button','',t('Read the 20 inputs','查看 20 个输入量'));
      open.onclick=()=>{show('raw');readFile(3)};
    }
    defs.forEach((d,i)=>{
      const row=tag(listing,'div','rv-row');rows.push(row);row.dataset.event=d.n;
      const b=tag(row,'button','statement');
      tag(b,'b','',String(d.start));
      const mid=tag(b,'span','rv-statement');
      tag(mid,'code').append(pretty(d.statement));
      local.push(tag(b,'output'));
      b.title=d.file+' L'+d.start+'\n'+d.statement;
      b.onclick=()=>{stop();show('guide',i)};
      const section=tag(guide,'section');details.push(section);
      tag(section,'h4','',d.file.split('/').at(-1)+' · L'+d.start);
      tag(section,'code').append(pretty(d.statement));tag(section,'p','',d.note);
      tag(section,'button','',t('Open this line','查看原文')).onclick=()=>show('raw',i);
      tag(section,'button','',t('Back to trace','回到执行')).onclick=()=>show('trace',i);
    });
    show('trace',0);
  }
  let packet;
  function paint(force=false){
    if(!packet)return;
    const {trace,values,line}=packet;
    calls.paint(packet,mode==='trace',rows,line);
    if(mode!=='raw'){
      const which=mode==='trace'?line:choice;
      const d=defs[which];
      set(where,d?(d.file==='gust.hpp'?'Lab':d.file===sources[0]?'Race':'Policy')+' L'+d.start:t('Start','起点'));
      set(value,d?(values[which]||t('No call yet','尚未调用')):t('100 Hz · 20 inputs','100 Hz · 20 个输入量'));
      value.title=value.textContent;
    }
    set(back,mode==='trace'?t('Explain','讲解'):t('Live trace','逐行执行'));
    if(mode==='trace'){
      for(let i=0;i<rows.length;i++){
        set(local[i],values[i]||'');
        const n=trace.visits[i];
        if(n>1)rows[i].dataset.times=n;
        else if(rows[i].dataset.times)delete rows[i].dataset.times;
        rows[i].classList.toggle('on',i===line);
      }
      if(!calls.expanded&&(line>=0||force))reveal(rows[Math.max(0,line)],scroll);
    }
  }
  function draw(f,manual){
    const seq=f.at;
    const values=[],visited=[],visits=[];
    events=f.events.map(({op,values:v})=>{
      const line=byLine.get(op),def=defs[line],value=def.format(v);
      const e={line,sourceLine:def.start,value,owner:def.owner};
      if(op===259)e.calls=[{path:def.owner+' › control',n:v[1]}];
      if(op===48)e.calls=[{path:def.owner,n:2}];
      values[line]=value;visited[line]=seq;visits[line]=(visits[line]||0)+1;
      return e;
    });
    // At playback speed every shown tick has actually completed. Keep the
    // applied action in view. A gate change, preview or verdict takes priority.
    let focus=events.length-1;
    if(!manual&&f.complete&&seq&&!f.result[2]){
      const use=f.passed?1046:byLine.has(2001)?2001:f.result[62]?230:f.result[64]?49:seq===2?byLine.has(78)?78:220:1037;
      const idx=events.findLastIndex(e=>defs[e.line].n===use);
      if(idx>=0)focus=idx;
    }
    selected=events[focus]?.line??-1;
    bench.dataset.activeLine=selected>=0?String(defs[selected].n):'';
    const trace={seq,ops:events,visited,visits,complete:f.complete,label:t('Tick ','拍 ')+seq};
    packet={line:selected,trace,values};
    paint();
  }
  return {change,draw,show,live(){calls.close();if(mode!=='trace')show('trace')}};
}
