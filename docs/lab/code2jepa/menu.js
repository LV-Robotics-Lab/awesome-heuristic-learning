import {tasks,layouts} from './fixture.js';
import {phase,verdict} from './notes.js';
import {depthView} from './cheng-cloud.js';

export function codeOptions(params,id='code2jepa'){
  const task=tasks.includes(params.get('task'))?params.get('task'):'push';
  const n=Number(params.get('layout')),seed=layouts.includes(n)?n:0;
  const xy=params.get('offset')?.split(',').map(Number);
  const offset=xy?.length===2&&xy.every(a=>Number.isFinite(a)&&Math.abs(a)<=20)?xy:[0,0];
  return {id,task,seed,offset,fixture:'contact'};
}
function el(tag,name,label){
  const n=document.createElement(tag);
  if(name)n.className=name;
  if(label!=null)n.textContent=label;
  return n;
}
function button(name,label,callback){
  const n=el('button',name,label);n.type='button';n.onclick=callback;return n;
}
// Highlight ranges in the original text node. Do not alter a single byte
// of the copyable source. Calls can contain repeated visits to the same line.
function sourceMarks(raw,lines,focus,waiting){
  const text=raw.firstChild;
  if(!globalThis.Highlight||!CSS.highlights||text?.nodeType!==Node.TEXT_NODE)return;
  CSS.highlights.delete('contact-lines');
  CSS.highlights.delete('contact-wait');
  if((!lines?.length&&!waiting)||raw.hidden)return;
  const ranges=[],visited=new Set(lines),code=text.data.split('\n');
  let focusRange;
  let at=0;
  for(const [i,row] of code.entries()){
    if(visited.has(i+1)||i+1===focus){
      const r=document.createRange();r.setStart(text,at);r.setEnd(text,at+row.length);
      if(i+1===focus){
        focusRange=r;
        if(waiting){
          const span=document.createRange();
          span.setStart(text,at+waiting.start);span.setEnd(text,at+waiting.end);
          const h=new Highlight(span);h.priority=1;
          CSS.highlights.set('contact-wait',h);focusRange=span;
        }
      }
      if(visited.has(i+1))ranges.push(r);
    }
    at+=row.length+1;
  }
  CSS.highlights.set('contact-lines',new Highlight(...ranges));
  return focusRange;
}
export function controls({panel,options,t,reload,send}){
  if(!document.querySelector('link[data-contact]')){
    const link=el('link');link.rel='stylesheet';link.dataset.contact='1';
    link.href=new URL('style.css',import.meta.url);document.head.append(link);
  }
  const {task,seed,offset,id}=options,cheng=id==='jepa999';
  const q=s=>panel.querySelector(s),view=q('.viewport'),head=q('.stage-head');
  const cloud=cheng?depthView(view,el,button,t):null;
  const names={letters:t('Letters','拼字'),push:t('Push','推移'),cube:t('Cube','魔方'),
    marker:cheng?t('Marker','插笔'):t('Markers','插笔'),bud:t('Earbuds','耳机')};
  q('.bench').classList.add('tabletop','contact-case');
  head.querySelector(':scope > strong')?.remove();
  function change(fields){
    const url=new URL(location.href);
    for(const [k,v] of Object.entries(fields))v==null?url.searchParams.delete(k):url.searchParams.set(k,String(v));
    url.searchParams.delete('line');
    history.replaceState(null,'',url);reload();
  }
  function select(label,key,choices,value){
    const n=el('select','table-'+key);n.setAttribute('aria-label',label);n.title=label;
    for(const [k,v] of Object.entries(choices))n.add(new Option(v,k));
    n.value=String(value);
    n.onchange=()=>change({[key]:n.value,offset:null});
    head.insertBefore(n,q('.elapsed'));
  }
  select(t('Task','任务'),'task',names,task);
  select(t('Start layout','起始布局'),'layout',layouts.map(i=>t('Layout ','布局 ')+i),seed);
  const control=cheng?t('Cheng’s original Python, reconstructed motion and sensing.','Zhenglin Cheng 原版 Python，动作接口和传感器由本站重建。'):
    t('The original Python reads simulated state at 50 Hz.','原版 Python 每秒读取 50 次仿真状态。');
  q('.blurb').textContent=control+t(' The grippers, contacts and checks are our local test. Green lights show loaded fingertips.',
    ' 夹爪、接触模型和判据属于本地实验。绿灯表示夹指受力。');
  if(cheng){
    const link=el('a','contact-probe',t('10 mm sensor test ↗','10 毫米感知测试 ↗'));
    const url=new URL(location.href);url.searchParams.set('fixture','probe');url.searchParams.set('task',task);
    url.searchParams.delete('line');url.hash='jepa999';link.href=url.href;q('.blurb').append(' ',link);
  }
  const info=el('span','table-status'),actions=el('div','table-actions');
  const settings=el('section','table-sheet');settings.hidden=true;
  const tune=button('contact-offset',t('Offset','偏移'),open);
  const push=button('contact-kick',t('Nudge','轻推'),()=>send('kick'));
  push.title=t('Pause and queue a push on the first piece for the next command','暂停，并在下一条指令推第一个物体');
  function hide(){if(!settings.hidden){settings.hidden=true;tune.focus({preventScroll:true})}}
  function open(){
    const values=offset.slice();settings.replaceChildren();
    const close=button('sheet-close',t('Back','返回'),hide);
    settings.append(close,el('h3','',t('Move the loose objects','整体移动活动物体')));
    for(const [i,letter] of ['X','Y'].entries()){
      const label=el('label','contact-slider'),range=el('input'),read=el('output');
      Object.assign(range,{type:'range',min:-20,max:20,step:1,value:offset[i]});
      const update=()=>{values[i]=Number(range.value);read.value=range.value+' mm'};
      range.oninput=update;update();label.append(letter,range,read);settings.append(label);
    }
    settings.append(el('p','',t('The cup, charging case and letter targets stay fixed. Each layout starts a new simulation.',
      '笔筒、充电盒和字母目标保持不动。每个布局都重新运行仿真。')));
    const row=el('div','contact-buttons');
    row.append(button('',t('Reset offset','清除偏移'),()=>change({offset:null})),
      button('',t('Apply','应用'),()=>change({offset:values.join(',')})));
    settings.append(row);settings.hidden=false;close.focus({preventScroll:true});
  }
  settings.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide()}};
  let wide=false;
  const camera=button('contact-camera',t('Wide','全景'),()=>{
    wide=!wide;camera.textContent=wide?t('Auto','自动'):t('Wide','全景');
    view.dispatchEvent(new CustomEvent('contact-camera',{detail:wide?'overview':'auto'}));
  });
  const finish=button('contact-finish',t('Finish','跑完'),()=>{
    push.disabled=finish.disabled=true;send('finish');
  });
  let inspecting=false,code=[],scrollOnce=false;
  const py=button('contact-py','Python',()=>{
    inspecting=!inspecting;scrollOnce=inspecting;
    q('[data-version="'+(inspecting?'raw':'trace')+'"]').click();
  });
  py.title=t('Highlight Python lines executed in the current command','标出当前指令执行的 Python 源码行');
  actions.append(camera,tune,push,py,finish);
  const path=el('div','contact-path');
  function paint(s){
    if(s.reset)hide();
    push.disabled=s.pending||s.done;finish.disabled=false;
    finish.hidden=s.done;
    const lines=s.python?.lines;
    cloud?.paint(s.cloud);
    const compact=q('.compact');
    inspecting=!compact.hidden;py.setAttribute('aria-pressed',String(inspecting));
    if(s.raw)code=s.raw.split('\n');
    const focus=s.active?.line??(s.active?.anchor&&lines?.includes(25)?25:lines?.at(-1));
    const waiting=cheng&&s.active?.name?s.active:null;
    const mark=sourceMarks(compact,lines,focus,waiting);
    if(mark&&(scrollOnce||cheng&&inspecting&&waiting&&s.python)){
      const box=q('.scrollcode'),viewport=box.getBoundingClientRect(),highlight=mark.getBoundingClientRect();
      if(scrollOnce||highlight.top<viewport.top||highlight.bottom>viewport.bottom){
        box.scrollTop+=highlight.top-viewport.top-box.clientHeight*.38;
      }
      scrollOnce=false;
    }
    const label=s.score?verdict(s.score,t):s.pending?t('Push queued · press Run','已安排推力 · 点击运行'):
      s.applied?t('Pushing ','推移 ')+s.applied:cheng?s.motion??t('Ready','准备'):phase(s.active,t);
    const item=!cheng&&['letters','push'].includes(task)&&Number.isInteger(s.active?.item)&&!s.score&&!s.pending&&!s.applied?
      'JEPA'[s.active.item]+' · ':'';
    const progress=!s.pending&&!s.applied&&!s.score&&s.active?.j?' '+s.active.j+'/'+s.active.n:'';
    info.textContent=t('Local','本地')+' · '+item+label+progress;
    info.classList.toggle('miss',s.score?.passed===false);
    const row=q('.listing')?.children[cheng?5:2];
    if(row&&path.parentNode!==row)row.append(path);
    path.hidden=(!lines?.length&&!waiting)||s.python?.kind==='Policy';
    if(!path.hidden){
      const source=code[focus-1];
      const excerpt=waiting?source?.slice(waiting.start,waiting.end):source?.trim();
      const stopped=s.active?.line?' ⏸ ':'  ';
      path.textContent=excerpt?'Python · L'+focus+stopped+excerpt:'Python · L'+[...new Set(lines)].join(' ');
      path.title=(s.active?.line?t('Generator suspended at ','生成器暂停在 '):'')+'L'+focus+'  '+(excerpt??'')+'\n'+
        (lines?.length?t('Interpreter line events in order','按执行顺序查看源码行')+'\n'+lines.join(' → '):
          t('Waiting for the motion helper','等待动作辅助函数返回'));
    }
  }
  return {liveSource:true,mount(){view.append(actions,info,settings);cloud?.mount()},paint,hide};
}
