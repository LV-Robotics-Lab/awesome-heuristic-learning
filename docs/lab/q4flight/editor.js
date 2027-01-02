import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=survey4';
import {guide,lines,reading} from './guide.js?v=motor1';
import {showPlan} from './acro-plan.js';
import {acroDefs,acroText,acroValue} from './acro-guide.js';
import {repo,sha} from './pins.js?v=acro1';

const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
function reveal(row,scroller){
  if(!row||scroller.hidden||!row.offsetHeight)return;
  const dy=row.getBoundingClientRect().top-scroller.getBoundingClientRect().top;
  if(dy<0||dy+row.offsetHeight>scroller.clientHeight)scroller.scrollTop+=dy-scroller.clientHeight*.28;
}

export function editor({panel,tr:t,pretty,signal},sources,inspect,pause){
  const $=k=>panel.querySelector(k);
  const scroller=$('.scrollcode'),list=$('.listing'),raw=$('.rv-raw'),help=$('.rv-guide');
  const chooser=$('.rv-rawbar select'),source=$('.rv-raw pre'),jump=$('.rv-rawbar a');
  const fileRows=[],ui=[],versions=Array.from(panel.querySelectorAll('[data-version]'));
  const where=$('.watch span'),value=$('.watch output'),button=$('.rv-location');
  const ring=guide(t);
  let defs=[],keys,rows,exercise=null;
  const calls=tracePanel(scroller,t,(_,i)=>inspect(i),{signal,activeCall:true,
    note:t('Each row is a real stop in this 1 ms cycle. Choose a visit to see the physical substep and the values it used. × counts calls between stops. During continuous flight only the last displayed cycle is listed.',
      '每行都是当前 1 毫秒内的实际执行步骤。点选一次调用可以查看相应物理子步和变量。× 统计两次停顿之间的调用次数。连续飞行时只列出本帧最后一拍。')});
  let mode='trace',cursor=-1,choice=0,payload=null,pin=-1;
  const resizing=new ResizeObserver(()=>{
    if(mode==='trace'&&!calls.expanded&&pin>=0)reveal(ui[payload?.ops[pin]?.line]?.row,scroller);
  });
  resizing.observe(scroller);
  signal.addEventListener('abort',()=>resizing.disconnect(),{once:true});
  const selected=()=>defs[Math.max(0,choice)];
  const pathOrder=['circuit.ts','airframe.ts','mujoco.ts','course.ts','ring-check.ts','flight.ts','gate.ts',
    'controller.ts','slot.ts','slit.ts','audit.mjs','tune-circuit.mjs','verify-circuit.mjs','verify-mujoco.mjs'];
  for(const file of pathOrder){
    const item=Object.keys(sources).find(path=>path.endsWith('/'+file));
    if(item)chooser.add(new Option(file,item));
  }
  const tip=tag(raw,'p','q4-source-note',t('ZHT1235456 · verified original at ','ZHT1235456 · 已核验原文 ')+sha.slice(0,8));
  raw.insertBefore(tip,source);
  function loadRaw(path,line){
    chooser.value=path;source.replaceChildren();fileRows.length=0;
    const url='https://github.com/'+repo+'/blob/'+sha+'/'+path;
    jump.href=url+(line?'#L'+line:'');
    const fragment=document.createDocumentFragment();
    sources[path].trimEnd().split('\n').forEach((row,n)=>{
      const el=tag(fragment,'span','rv-srcrow');
      tag(el,'i','',String(n+1));tag(el,'code','',row);
      fileRows[n+1]=el;
      if(line===n+1)el.classList.add('rv-hot');
    });
    source.append(fragment);
    scroller.scrollTop=0;
    reveal(fileRows[line],scroller);
    set(where,t('Source','原文'));set(value,path.split('/').at(-1)+(line?' L'+line:''));
  }
  function configure(scenario,plan){
    const acro=scenario.acro?scenario.mode:'';
    if(acro===exercise)return;
    exercise=acro;
    const brief=acro?{...ring,...acroText(t)}:ring;
    list.replaceChildren();help.replaceChildren();ui.length=0;
    choice=0;pin=cursor=-1;payload=null;scroller.scrollTop=0;
    defs=acro?acroDefs(acro,t,lines(t)):lines(t);
    keys=new Map(defs.map((d,i)=>[d.key,i]));
    if(acro){
      const head=tag(help,'section','q4-method');
      tag(head,'h4','',t('From target pose to four motors','从目标姿态到四个电机'));
      tag(head,'p','',t('The flight program picks a phase every millisecond. The controller reads the pose, velocity and angular rate. MuJoCo integrates four quarter-millisecond substeps with motor lag. Select a phase on the left to inspect the active call.',
        '飞行程序每毫秒选择一个阶段。飞控读取位姿、速度和角速度，MuJoCo 以 0.25 毫秒的步长积分四次，包含电机延迟。在左边点选阶段可查看实际调用。'));
      const fit=tag(head,'button','q4-read',t('Open the success criteria','查看通过条件'));
      fit.onclick=()=>{show('raw');loadRaw('tests/verify-mujoco.mjs',26)};
      showPlan(head,plan,t,(file,n)=>{show('raw');loadRaw(file,n)});
    }else{
      const head=tag(help,'section','q4-method');
      tag(head,'h4','',t('Roll through the short side','让横滚对准窄边'));
      tag(head,'p','',t('Six corrections keep the craft centered at the tilted gates. Switch to zero correction or a 94 mm opening at the same start. Use “Refit” to recompute all four calibration flights with the original script.',
        '六个校正系数让飞行器对准斜门。保持同一开局，尝试零补偿或 94 毫米开口。点“重拟合”用原始脚本重算四次校正试飞。'));
      const fit=tag(head,'button','q4-read',t('Open calibration script','查看校正程序'));
      fit.onclick=()=>{show('raw');loadRaw('scripts/tune-circuit.mjs',11)};
    }
    for(const [i,def] of defs.entries()){
      const row=tag(list,'div','rv-row');row.dataset.event=def.key;
      const b=tag(row,'button','statement');
      const number=tag(b,'b','',String(def.begin));
      number.title=def.file;
      const mid=tag(b,'span','rv-statement');
      const extract=sources[def.file].split('\n').slice(def.begin-1,def.end);
      const margin=Math.min(...extract.filter(l=>l.trim()).map(l=>l.search(/\S/)));
      const statement=extract.map(l=>l.slice(margin)).join('\n');
      const preview=acro&&statement.length>170?sources[def.file].split('\n')[def.begin-1].trim()+' …':statement;
      const code=tag(mid,'code');code.append(pretty(preview));
      tag(mid,'small','',def.label);
      const out=tag(b,'output','');
      b.title=def.file+' · '+def.begin+'\n'+statement;
      b.onclick=()=>{pause();choice=i;show('guide',false)};
      const box=tag(help,'section','');
      tag(box,'h4','',def.label+' · '+def.file.split('/').at(-1)+' L'+def.begin);
      tag(box,'code','').append(pretty(statement));
      tag(box,'p','',brief[def.group]);
      const src=tag(box,'button','q4-read',t('Open this line','定位原文'));
      src.onclick=()=>{choice=i;show('raw',false)};
      const back=tag(box,'button','q4-read',t('Return to trace','回到执行'));
      back.onclick=()=>show('trace');
      ui.push({row,box,out});
    }
    rows=ui.map(u=>u.row);
  }
  function paint(force=false){
    if(!payload)return;
    const {ops,values,visited,complete,tick}=payload;
    const here=ops[pin]||ops[cursor];
    const current=here?.line??-1;
    $('.bench').dataset.activeLine=here?.key||'';
    calls.paint({trace:{seq:tick,ops,visited,complete,label:t('Tick ','拍 ')+tick},line:current,values},mode==='trace',rows,current);
    for(const [i,u] of ui.entries()){
      const text=values[i]||'';
      set(u.out,text);if(u.out.title!==text)u.out.title=text;
      u.row.classList.toggle('on',i===current);
      u.box.classList.toggle('rv-hot',choice===i);
    }
    if(mode!=='raw'){
      const idx=mode==='guide'?choice:current,def=defs[idx];
      set(where,def?def.file.split('/').at(-1).split('.')[0]+' '+def.begin:t('Initial state','初始状态'));
      set(value,!def?t('Ready to fly','准备飞行'):values[idx]||t('Not visited yet','尚未执行'));
      value.title=value.textContent;
    }
    set(button,mode==='trace'?t('Explain','讲解'):t('Live trace','逐行执行'));
    if(mode==='trace'&&!calls.expanded&&(force||current>=0))reveal(ui[current]?.row,scroller);
  }
  function show(next,follow=true){
    if(follow)choice=Math.max(0,payload?.ops[pin]?.line??0);
    mode=next;$('.bench').dataset.mode=mode;
    if(next!=='trace')calls.close();
    list.hidden=next!=='trace';help.hidden=next!=='guide';raw.hidden=next!=='raw';
    versions.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.version===next)));
    scroller.scrollTop=0;
    if(next==='raw')loadRaw(selected().file,selected().begin);
    paint(true);
    if(next==='guide')reveal(ui[choice]?.box,scroller);
  }
  versions.forEach(b=>b.onclick=()=>{
    pause();show(b.dataset.version);
    if(exercise&&mode==='guide')scroller.scrollTop=0;
  });
  chooser.onchange=()=>loadRaw(chooser.value);
  button.onclick=()=>{pause();show(mode==='trace'?'guide':'trace')};
  show('trace');
  return {
    test(){choice=keys.get('j26');show('guide',false)},
    show,live(){calls.close();if(mode!=='trace')show('trace')},
    draw(s,pos,manual,plan){
      configure(s.scenario,plan);
      const tr=s.trace;
      const ops=tr.ops.map(e=>({...e,line:keys.get(e.key),value:exercise?(acroValue(e,t)??reading(e,t)):reading(e,t),sourceLine:defs[keys.get(e.key)].begin}));
      const visited=[],values=[];
      for(let i=0;i<=pos;i++){
        const item=ops[i];visited[item.line]=tr.tick;values[item.line]=item.value;
      }
      payload={tick:tr.tick,complete:tr.completed,ops,values,visited};
      cursor=pin=pos;
      // A completed tick contains many operations. During normal flight, pin
      // the active decision rather than an advancing synthetic line counter.
      if(!manual&&tr.completed&&!s.done&&pos>=0){
        const find=k=>ops.findLastIndex(e=>e.key===k);
        const idx=find('c43'),role=tr.ops[idx]?.value[1];
        const min=find('m128'),near=find('m112');
        // Keep the actual activated phase in view, except when a new
        // closest approach or a launch-trim probe is the decision to inspect.
        if(exercise){
          const launch=find('h80');
          pin=launch>=0?launch:min>=0?min:ops.findIndex(e=>/^[fhgv]/.test(e.key)&&e.key!=='f125');
        }else pin=min>=0?min:role===0?find('c45'):role===1?idx:
          tr.ops[near]?.value[1]?find('m123'):find('c83');
        if(pin<0)pin=pos;
      }
      paint();
    }
  };
}
