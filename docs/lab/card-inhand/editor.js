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
    note:t('Each entry comes from a probe in the original policy or its caller. One step lasts 1 ms. The shape loop visits one part at a time. Choose any visit to see its values.',
      '事件采自作者策略及调用它的代码。一个物理步为 1 毫秒，形状循环逐个访问部件。点击任一次执行可查看当时的数值。')});
  $('.exec-button').addEventListener('click',pause,{signal});
  let packet,mode='trace';
  for(const ext of ['policy','motion'])chooser.add(new Option(ext+'.js',ext));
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
    link.href=root+ext+'.js'+(line?'#L'+line:'');
    watch.textContent=ext+'.js';
    value.textContent=new TextEncoder().encode(files[ext]).length+' B';
    if(line)reveal(pre.children[line-1],scroll);
  }
  chooser.onchange=()=>read(chooser.value);
  function show(next,line=packet?.line??0,follow=false){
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
    if(mode==='raw'){
      const n=defs[keys[line]][2];
      if(n>0||follow)read(n>0?'policy':'motion',Math.abs(n));
      else read('policy');
    }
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
  tag(lead,'h4','',t('How does the hand keep the object spinning?','手指如何让物体持续旋转？'));
  tag(lead,'p','',t('The shape determines how far apart to place the gripping fingers. Their two drives turn in opposite directions. When the object slows down, both drives speed up. The other fingers curl on a timer.',
    '物体几何决定夹持间距。两侧驱动的方向相反，物体减速时两侧同时加速。其余三根手指按固定节奏弯曲。'));
  tag(lead,'p','',t('Live trace expands the formulas for reading. Each value comes from the original JavaScript at that step. Open Original to see the byte-sized policy and its simulation wrapper.',
    '逐行执行使用展开的公式方便阅读。数值来自该步实际运行的原始 JavaScript。原始代码可查看紧凑策略及仿真调用。'));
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
    tag(sec,'button','',(n>0?'policy':'motion')+'.js L'+Math.abs(n)).onclick=()=>show('raw',i,true);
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
  function draw(frame,cursor=-1){
    const seq=frame.tick+1,visited=[],values=[];
    const base=frame.tick?'Hand.advance':'new Hand';
    const events=cursor<0?frame.events:frame.events.slice(0,cursor+1);
    let component=0;
    const ops=events.map(({op,args})=>{
      const [,,n,fmt]=defs[op],line=keys.indexOf(op);
      if(op==='span')component++;
      const number=['span','nearest','width'].includes(op)?component+'/'+frame.parts+' ':'';
      const value=number+fmt(...args);
      visited[line]=seq;values[line]=value;
      const owner=base+(n>0?' › policy':op==='pulse'?' › applyPush':op==='forward'?' › _world_forward':
        op==='advance'?' › _world_step':op==='issue'?' › ctrl.set':' › q.set');
      return {line,owner,value};
    });
    const line=ops.at(-1).line;
    const label=frame.tick?'#'+frame.tick:t('Init','初始化');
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
