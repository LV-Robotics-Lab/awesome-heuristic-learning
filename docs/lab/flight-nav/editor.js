import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=survey4';
import {root} from './layout.js';
import {owner,label,describe} from './events.js';
import {explanation,reasoning} from './guide.js';
export const text=(node,s)=>{if(node.textContent!==s)node.textContent=s};
function focus(row,scroll){
  if(!row||!row.offsetHeight)return;
  const b=row.getBoundingClientRect(),c=scroll.getBoundingClientRect();
  if(b.top<c.top+8||b.bottom>c.bottom-8)scroll.scrollTop+=b.y-c.y-scroll.clientHeight*.42;
}

export function editor({panel,tr:t,pretty,signal},pause,seek){
  const $=key=>panel.querySelector(key);
  const bench=$('.bench'),scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide');
  const raw=$('.rv-raw'),chooser=$('.rv-raw select'),jump=$('.rv-raw a'),pre=$('.rv-raw pre');
  const where=$('.watch span'),value=$('.watch output'),back=$('.rv-location');
  const buttons=Array.from(panel.querySelectorAll('[data-version]'));
  let view='trace',ref,signature='',rawKey,c,packet,line,defs=[],rows=[],values=[];
  const calls=tracePanel(scroll,t,(_,i)=>seek(i),{signal,activeCall:true,note:t(
    'Recorded C++ calls in this tick. Select a visit to restore the view. A path trial has one stop per score. Motor updates have one stop every 2 ms.',
    '本拍实际记录的 C++ 调用。点选可回到当时。每条候选路径在打分时停一次，每个物理步为 2 毫秒。')});
  $('.exec-button').addEventListener('click',()=>pause(),{signal});
  function read(key,start=0){
    if(!ref)return;
    if(!ref.sources[key])key=Object.keys(ref.sources)[0];
    if(rawKey!==key){
      rawKey=key;chooser.value=key;
      const fragment=document.createDocumentFragment();
      ref.sources[key].trimEnd().split('\n').forEach((s,i)=>{
        const row=tag(fragment,'span','rv-srcrow');
        tag(row,'i','',String(i+1));tag(row,'code','',s);
      });
      pre.replaceChildren(fragment);
    }
    pre.querySelector('.rv-hot')?.classList.remove('rv-hot');
    const target=pre.children[start-1];
    target?.classList.add('rv-hot');
    jump.href=root+key+(start?'#L'+start:'');
    text(where,key.split('/').at(-1));text(value,start?'L'+start:'C++');
    scroll.scrollTop=0;if(target)focus(target,scroll);
  }
  chooser.onchange=()=>read(chooser.value);
  function show(mode,def=c?.e?.def){
    if(!ref)return;
    view=mode;bench.dataset.mode=view;
    const live=mode==='trace';
    if(!live)calls.close();
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.version===mode));
    listing.hidden=!live;guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    text(back,live?t('Explain','讲解'):t('Live trace','逐行执行'));
    if(packet)calls.paint(packet,live,rows,line);
    scroll.scrollTop=0;
    if(mode==='raw')read(def?.file||c?.source,def?.line);
    if(mode==='guide'){
      guide.replaceChildren();
      const intro=tag(guide,'section');
      tag(intro,'h4','',t('What the pilot sees','飞控能看到什么'));
      tag(intro,'p','',reasoning(t,c));
      tag(intro,'p','',t('The navigator requests a position, velocity, acceleration and heading every 20 ms. The flight controller calculates four rotor commands every 2 ms. The bars show measured rpm. Arrows mark the commands.',
        '导航程序每 20 毫秒给出位置、速度、加速度和航向等目标。底层飞控每 2 毫秒计算四路电机指令。色条表示旋翼实际转速，箭头对应指令值。'));
      if(c.nav&&c.transit)tag(intro,'p','',t('The simulator draws the moving columns at their true positions. The pilot has to estimate their motion from sensor readings.',
        '左图中的移动柱位置来自仿真器。飞控需要自己根据传感器读数推断它们的运动。'));
      tag(intro,'button','',t('Open the policy','打开策略源码')).onclick=()=>show('raw',{file:c.source});
      if(def){
        const el=tag(guide,'section','rv-hot');
        tag(el,'h4','',label(t,def.key)+' · '+def.file.split('/').at(-1)+' L'+def.line);
        tag(el,'code').append(pretty(snippet(def)));
        tag(el,'p','',explanation(t,c,{key:def.key}));
        tag(el,'button','',t('Original line','查看原文')).onclick=()=>show('raw',def);
      }
      tag(tag(guide,'section'),'button','',t('Return to trace','返回执行')).onclick=()=>show('trace');
      text(where,t('Guide','讲解'));text(value,def?label(t,def.key):'50 Hz');
    }
    if(live){if(packet){watch();focus(rows[line],scroll)}}
  }
  // The Original tab opens the selected policy, even if flight physics is
  // active. The button beside an explanation still opens its exact call site.
  for(const b of buttons)b.onclick=()=>{pause();const mode=b.dataset.version;show(mode,mode==='raw'&&c?.e?.def.file!==c?.source?null:undefined)};
  back.onclick=()=>{pause();show(view==='trace'?'guide':'trace')};
  const snippet=def=>ref.sources[def.file].split('\n').slice(def.line-1,def.line-1+def.length).map(x=>x.trim()).join(' ');
  function prepare(code){
    ref=code;signature='';rawKey=undefined;packet=null;c=null;
    chooser.replaceChildren();
    for(const k of Object.keys(code.sources))tag(chooser,'option','',k).value=k;
    show('trace');
  }
  function renderRows(id,ordered){
    signature=id;defs=ordered;rows=[];values=[];
    const fragment=document.createDocumentFragment();
    for(const op of defs){
      const d=op.def;
      const row=tag(fragment,'div','rv-row');
      row.dataset.event=op.key;row.dataset.actor=op.actor;
      const button=tag(row,'button','statement');
      tag(button,'b','',d.line);
      const middle=tag(button,'span','rv-statement');
      const top=tag(middle,'span','na-prefix');
      tag(top,'small','',(c.tracking?op.actor?t('Target · ','目标机 · '):t('Pilot · ','追踪机 · '):'')+label(t,op.key));
      values.push(tag(top,'output'));
      const source=snippet(d);
      tag(middle,'code').append(pretty(source));
      button.title=d.file+' L'+d.line+'\n'+source;
      button.onclick=()=>{pause();show('guide',d)};
      rows.push(row);
    }
    if(!ordered.length){
      const s=tag(fragment,'section','na-start');
      tag(s,'strong','',t('Start the pilot','启动飞控'));
      tag(s,'p','',reasoning(t,c));
    }
    listing.replaceChildren(fragment);
  }
  function watch(){
    const entry=defs[line]?.def;
    text(where,entry?'L'+entry.line:t('Ready','就绪'));
    text(value,entry?packet.values[line]:'50 Hz · C++');
    value.title=value.textContent;
    const last=packet.trace.visits;
    for(let i=0;i<rows.length;i++){
      const row=rows[i];text(values[i],packet.values[i]||'');
      row.classList.toggle('on',i===line);
      if(last[i]>1)row.dataset.times=last[i];else delete row.dataset.times;
    }
    if(!calls.expanded)focus(rows[line],scroll);
  }
  function draw(state,policy){
    c=state;c.source=policy;
    const order=[],byId=new Map();
    // The listing folds repeated visits to a line. The Calls panel retains
    // every measured value, including losing paths and every motor substep.
    for(const e of c.ops){
      if(byId.has(e.actor*1024+e.id))continue;
      byId.set(e.actor*1024+e.id,order.length);
      order.push(e);
    }
    const token=Array.from(byId.keys()).join('.');
    if(signature!==token||!rows.length)renderRows(token,order);
    const current=[],visited=[],visits=[],seq=c.t+1;
    const ops=c.events.map(e=>{
      const line=byId.get(e.actor*1024+e.id);
      const value=describe(e,t);
      current[line]=value;visited[line]=seq;visits[line]=(visits[line]||0)+1;
      return {line,value,sourceLine:e.def.line,owner:owner(e,c.cfg.task,c.t)};
    });
    line=ops.at(-1)?.line??-1;
    const trace={seq,ops,visited,visits,complete:c.complete,label:(c.t?'#'+c.t:t('Init','初始化'))+' · '+ops.length};
    packet={trace,line,values:current};
    const live=view==='trace';
    calls.paint(packet,live,rows,line);
    bench.dataset.line=c.e?.def.line??'';bench.dataset.file=c.e?.def.file??'';
    if(live)watch();
  }
  return {draw,prepare,show,live(){if(calls.expanded)calls.close();if(view!=='trace')show('trace')}};
}
