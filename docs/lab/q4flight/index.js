import {mountFrame,tag} from '../program-view/view.js?v=survey4';
import {drawLens} from './lens.js';
import {editor} from './editor.js?v=acro1';
import {createScene} from './scene.js?v=acro1';
import {extraModes,shortMode,pick,landmark,optionFor,controls as panelControls,slowPhase} from './acro-view.js';
import {through} from './acro.js';
import {repo,sha} from './pins.js?v=acro1';

const text=(node,s)=>{if(node.textContent!==s)node.textContent=s};
const options=list=>list.map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
const format=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
const rates=[.1,.25,.5,1,2,4];

function layout(t,menu,svg){
  const mode='<optgroup label="'+t('Circular course','环形赛道')+'">'+options([['tuned',t('Tuned · 120 mm','校正 · 120 mm')],['zero',t('No trim · 120 mm','无补偿 · 120 mm')],
    ['tight',t('Tuned · 94 mm','校正 · 94 mm')]])+'</optgroup>'+extraModes(t);
  const views=options([['follow',t('Follow','跟随')],['slot',t('Gate axis','正对门框')],['ring',t('Whole track','俯瞰环线')]]);
  return {
    id:'q4',style:new URL('./style.css?v=acro1',import.meta.url),link:'https://github.com/'+repo+'/tree/'+sha,
    top:menu+'<select class="q4-mode" aria-label="'+t('Flight maneuver or circuit','飞行动作或环形赛道')+'">'+mode+'</select>'+
      '<select class="q4-seed" aria-label="'+t('Initial perturbation','初始扰动')+'"><option value="">'+t('Nominal','标称')+'</option>'+
      Array.from({length:64},(_,i)=>'<option value="'+i+'">'+t('Seed ','种子 ')+i+'</option>').join('')+'</select>'+
      '<output class="elapsed"></output>',
    html:'<div class="q4-sky"><canvas aria-label="'+t('Q4 flying through a ring of 16 tilted gates','四旋翼环绕飞行，穿越 16 道倾斜门框')+'"></canvas>'+
      '<div class="q4-hud"><b class="q4-door"></b><span class="q4-roll"></span><span class="q4-speed"></span></div>'+
      '<div class="q4-cam"><select aria-label="'+t('Camera','视角')+'">'+views+'</select>'+
      '<button class="q4-hull" aria-pressed="false">'+t('Hull','包络')+'</button>'+
      '<button class="q4-home" title="'+t('Center the camera','恢复机位')+'">'+svg('target')+'</button></div>'+
      '<div class="q4-bottom"><span class="q4-status"></span><button class="q4-gap" aria-pressed="false"></button></div></div>'+
      '<div class="q4-gates">'+Array.from({length:16},(_,i)=>'<button data-gate="'+i+'">'+(i+1)+'</button>').join('')+'</div>'+
      '<div class="q4-motors"><div class="q4-names"><b>'+t('Motors · N','旋翼 · 牛')+'</b><small>'+t('Request','指令')+'</small><small class="q4-applied">'+t('Mean','均值')+'</small></div>'+
      [1,2,3,4].map(i=>'<div data-motor="'+i+'"><b>M'+i+'</b><span></span><output></output><i></i></div>').join('')+'</div>'+
      '<div class="q4-lens" hidden><canvas></canvas><div><b></b><span></span><small></small></div><button class="q4-back">'+t('Motors','旋翼')+'</button></div>'+
      '<div class="q4-actions"><button class="q4-min">'+t('G2 · 2.687 s','门 2 · 2.687 秒')+'</button>'+
      '<button class="q4-fit">'+t('Refit','重拟合')+'</button><button class="q4-slow" aria-pressed="true">'+t('Slow at gates','过门慢放')+'</button></div>'+
      '<div class="q4-report" hidden><div class="q4-card"><h3>'+t('Four calibration flights','四次校正试飞')+'</h3>'+
      '<p>'+t('The original code adjusts six coefficients. The highest internal bound wins. Pick a trial to fly its raw coefficients in MuJoCo. Its sampled gap can rank differently.',
        '原程序调整六个系数，以内置模型的最高保守净空下界选优。点任一轮，用未舍入系数在 MuJoCo 试飞。按采样间距排名可能不同。')+'</p>'+
      '<div class="q4-choices"></div><code></code><button class="q4-close">'+t('Back to flight','回到飞行')+'</button></div></div>'
  };
}

export function mount(args){
  const {panel,signal,tr:t,svg,pool}=args;
  mountFrame(args,layout(t,pool.selector,svg));
  const $=s=>panel.querySelector(s),all=s=>Array.from(panel.querySelectorAll(s));
  const bench=$('.bench'),play=$('.toggle'),step=$('.step'),reset=$('.reset'),prev=$('.rv-prev'),end=$('.rv-end');
  const seek=$('.rv-seek'),rate=$('.speed select'),wait=$('.rv-wait'),expand=$('.enlarge');
  const mode=$('.q4-mode'),seed=$('.q4-seed'),camera=$('.q4-cam select'),hull=$('.q4-hull'),home=$('.q4-home');
  const tight=$('.q4-min'),fit=$('.q4-fit'),slow=$('.q4-slow'),report=$('.q4-report'),gateKeys=all('[data-gate]');
  const gap=$('.q4-gap'),lens=$('.q4-lens'),motors=$('.q4-motors');
  const meters=all('[data-motor]').map(n=>({n,a:n.querySelector('span'),b:n.querySelector('output')}));
  const more=document.createElement('button');more.textContent='+1 ms';more.className='q4-tick';step.after(more);
  const controls=[play,step,reset,prev,end,more,seek,rate,mode,seed,camera,hull,home,tight,fit,slow,...gateKeys];
  const params=new URLSearchParams(location.search);
  const comfort=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const select=(el,v)=>{if([...el.options].some(o=>o.value===v))el.value=v};
  const compact=matchMedia('(max-width: 400px)');
  function seedMenu(){
    const count=through(pick(mode.value).mode)?1024:64;
    if(seed.options.length===count+1)return;
    const old=seed.value;
    seed.innerHTML='<option value="">'+t('Nominal','标称')+'</option>'+Array.from({length:count},(_,i)=>
      '<option value="'+i+'">'+t('Seed ','种子 ')+i+'</option>').join('');
    select(seed,old);
  }
  function shortMenu(){
    const mini=compact.matches&&t(true,false);
    const save=(o,short)=>{
      o.title=o.title||o.text;
      o.text=mini?short:o.title;
    };
    save($('.pool-scene select').selectedOptions[0],'Q4 flight');
    for(const [j,o] of Array.from(mode.options).entries())save(o,['Trim 120','Zero 120','Trim 94'][j]||(/fit/.test(o.value)?'Trial '+(+o.value.slice(3)+1):shortMode(o.value)));
    for(const [j,o] of Array.from(seed.options).entries())save(o,j?'#'+(j-1):'Base');
  }
  shortMenu();compact.addEventListener('change',shortMenu,{signal});
  const initialMode=params.get('q4Mode');
  select(mode,initialMode);seedMenu();shortMenu();select(seed,params.get('q4Seed'));select(camera,params.get('q4Cam'));
  const at=params.has('q4At')?Math.max(0,Math.min(24000,Math.round(Number(params.get('q4At'))||0))):null;
  const config=()=>({...pick(mode.value),seed:seed.value===''?null:Number(seed.value)});
  const url=entries=>{
    const target=new URL(location.href);
    for(const [k,v] of Object.entries(entries)){
      if(v==null||v==='')target.searchParams.delete(k);
      else target.searchParams.set(k,v);
    }
    history.replaceState(null,'',target);
  };
  tight.title=t('Nominal minimum gap at gate 2','标称最小间距所在时刻');
  text($('.program-size'),'1 kHz');
  text($('.blurb'),t('Pick gate 1, then switch off trim. Paused comparisons keep the same time up to first contact. Open the gap to see the closest pair. The rolling circuit assumes still air, full state and reversible thrust.',
    '点第 1 门，再切换到无补偿。暂停时保留同一时刻，遇到接触立即停。点间距可放大最近点。环线假设无风、状态完全已知、推力可逆。'));
  for(const [el,label] of [[prev,t('Back 1 ms','后退 1 毫秒')],[step,t('Step line','逐行')],[more,t('Complete 1 ms tick','完成 1 毫秒控制周期')],
    [seek,t('Integrate to time','积分至指定时间')],[home,home.title],[reset,t('Reset','重置')]]){
    el.title=label;el.setAttribute('aria-label',label);
  }
  text($('.step span'),t('Step line','逐行'));
  seek.min=0;seek.max=24000;seek.step=1;
  rate.innerHTML=options([['line',t('Line','逐行')],...rates.map(r=>[r,r+'×'])]);rate.value='1';
  const exercises=panelControls(panel,t);
  const worker=new Worker(new URL('./worker.js?v=acro1',import.meta.url),{type:'module'});
  let world,code,state,shape,result,viewIndex=-1,ready=false,playing=false,failed=false;
  let useLens=camera.value==='slot',lensRecord,manualLens=false;
  const resize=new ResizeObserver(()=>{if(lensRecord&&!lens.hidden)drawLens($('.q4-lens canvas'),shape,lensRecord)});
  resize.observe(lens);
  let sequence=0,work=null,queued=null,timer,clock,credit=0;

  function refresh(){
    const done=state?.done&&viewIndex===state.trace.ops.length-1;
    const label=playing?t('Pause','暂停'):done?t('Replay','重跑'):t('Run','运行');
    if(play.getAttribute('aria-label')!==label){
      play.innerHTML=svg(playing?'pause':'play')+'<span>'+label+'</span>';
      play.setAttribute('aria-label',label);
    }
    bench.dataset.ready=String(ready);bench.dataset.done=String(!!done);bench.dataset.pending=String(!!work);
    bench.classList.toggle('playing',playing);
    const modal=!report.hidden;
    for(const b of controls)b.disabled=!ready||modal;
    gap.disabled=!ready||modal||!gap.title;
    prev.disabled=!ready||modal||(!state.k&&!state.trace.ops.length);
    step.disabled=more.disabled=end.disabled=!ready||modal||!!done;
    expand.setAttribute('aria-label',bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','放大'));
    text($('.runstate'),failed?t('Error','出错'):!ready?t('Loading','加载中'):playing?t('Running','运行中'):
      work?t('Computing','计算中'):done?t('Finished','已结束'):state.trace.tick?t('Paused','已暂停'):t('Ready','就绪'));
  }
  function halt(){playing=false;cancelAnimationFrame(timer);refresh()}
  function show(message){text(wait,message);wait.hidden=!message}
  function fail(e){
    if(signal.aborted||failed)return;
    failed=true;ready=false;work=null;halt();worker.terminate();
    show(t('Could not start the verified flight.','无法启动核验后的飞行程序。'));
    tag(wait,'small','',e.message||String(e));const b=tag(wait,'button','',t('Retry','重试'));b.onclick=()=>location.reload();
  }
  function isSlow(ms){
    if(shape.acro)return slow.getAttribute('aria-pressed')==='true'&&slowPhase(shape,ms);
    const {lead,sector}=shape;
    return slow.getAttribute('aria-pressed')==='true'&&Math.abs(ms-lead-Math.round((ms-lead)/sector)*sector)<120;
  }
  function draw(manual=false){
    const {trace,cross}=state;
    const event=trace.ops[viewIndex],frame=trace.states[event?.frame??0];
    const endOfTick=viewIndex===trace.ops.length-1&&trace.completed;
    const ms=frame.ms,valid=cross.filter(h=>h.ms<=ms+1e-6);
    const contact=endOfTick&&state.contact;
    const verdict=endOfTick&&state.verdict;
    const i=shape.acro?0:Math.min(15,valid.length-(valid.length&&ms-valid.at(-1).ms<125?1:0));
    const g=shape.gates[i];
    const gaps=trace.prior.slice();
    for(let j=0;j<=viewIndex;j++){
      const info=trace.ops[j].minimum;
      if(info)gaps[info.i]=info.record;
    }
    const near=verdict?null:gaps[i];
    const best=gaps.filter(Boolean).sort((a,b)=>a.mm-b.mm)[0];
    const record=near||best;
    bench.dataset.tick=String(state.k);bench.dataset.time=String(ms);bench.dataset.line=event?.key||'';
    bench.dataset.gateId=String(i+1);bench.dataset.passes=String(valid.length);
    bench.dataset.outcome=contact?'contact':verdict?.goal?(shape.acro?'pass':'lap'):verdict?'check':'';
    bench.dataset.view=String(viewIndex);
    if(!shape.acro)gateKeys.forEach((b,n)=>{
      b.classList.toggle('q4-through',n<valid.length);
      b.classList.toggle('q4-next',n===i);
      b.classList.toggle('q4-strike',!!contact&&n===i);
      b.title=t('Gate ','门 ')+(n+1)+' · '+shape.gates[n].tilt+'° · '+(shape.lead+n*shape.sector)+' ms'+(gaps[n]?' · '+format(gaps[n].mm,3)+' mm':'');
      b.setAttribute('aria-label',b.title);
    });
    text($('.elapsed'),format(ms/1000,3)+' s');
    text($('.rv-count'),format(ms/1000,contact||frame.live?5:3)+' / '+shape.duration/1000+' s');
    seek.value=Math.round(ms);
    const hasPair=!!record?.segment;
    const showLens=hasPair&&((contact&&!manualLens)||useLens&&(manualLens||!!near||!!verdict));
    const act=shape.acro?exercises.draw(shape,state,ms,contact,verdict,valid,frame,record,showLens,trace.ops[0]?.value?.[0]):null;
    text($('.q4-door'),act?act.door:t('Gate ','门 ')+String(i+1).padStart(2,'0')+' · '+g.tilt+'°');
    text($('.q4-roll'),act?act.angle:format(frame.turns,2)+t(' rolls',' 圈')+' · '+format(Math.hypot(...frame.v))+' m/s');
    text($('.q4-speed'),(act?.rate||'ωz ')+format(frame.w[act?.axis??2]*180/Math.PI,0)+'°/s'+(playing&&isSlow(ms)&&rate.value!=='line'?t(' · slow',' · 慢放'):''));
    const name=n=>n==='chassis'?t('body','机身'):n.startsWith('disc')?t('rotor ','桨 ')+(Number(n.slice(4))+1):
      n==='post-1'?t('post −','立柱 −'):n==='post1'?t('post +','立柱 +'):
      n==='rail1'?t('top','上沿'):n==='rail-1'?t('bottom','下沿'):
      n.includes('upper')?t('top','上沿'):n.includes('lower')?t('bottom','下沿'):n.split('_').at(-1);
    const pair=p=>p.map(name).join(' × ');
    const finished=verdict?.goal?t('Lap clear','全圈无接触'):t('Check lap','核验全圈');
    text($('.q4-status'),contact?pair(contact.pair):act?act.status:verdict?finished+' · '+valid.length+'/16':valid.length+'/16 · '+
      (Math.abs(ms-(shape.lead+i*shape.sector))<=126?t('Aligning','对齐门框'):t('Rolling','横滚中')));
    text(gap,act&&!contact?act.info:(contact?t('Contact ','接触 ')+format(contact.ms,2)+' ms':
      record?(near?t('G','门 ')+(i+1):t('Lap min','全程最小'))+' · '+format(record.mm,3)+' mm':
        t('Opening ','开口 ')+format(shape.height*1000,0)+' mm')+(hasPair?(showLens?' −':' +'):''));
    gap.disabled=!hasPair;gap.setAttribute('aria-pressed',String(showLens));
    gap.title=hasPair?t('Inspect the closest pair','查看最近几何体')+' · '+pair(record.pair):'';
    lens.hidden=!showLens;motors.hidden=showLens;
    if(showLens){
      const caption=contact?t('First contact','首次接触'):format(record.mm,3)+' mm';
      text($('.q4-lens b'),caption+' · '+pair(record.pair));
      text($('.q4-lens span'),(contact?t('At ','时刻 '):t('Minimum at ','达到最小间距 '))+format(record.ms,2)+' ms');
      text($('.q4-lens small'),contact?t('Contact depth ','接触深度 ')+format(-contact.depth,6)+' mm':
        t('Closest points · projected','投影图 · 最近点'));
      if(record!==lensRecord)drawLens($('.q4-lens canvas'),shape,record);
    }
    lensRecord=showLens?record:null;
    let cmd=trace.tick>1?trace.states[0].request.slice():Array(4).fill(null);
    let activeMotor=-1;
    for(let j=0;j<=viewIndex;j++){
      const {key,value:v}=trace.ops[j];
      if(key==='c98')cmd[v[0]]=v[v[0]+1];
      if(key==='a112'||key==='p58')cmd=v.slice();
    }
    if(event){
      const {key,value:v}=event,n=Number(key.slice(1));
      if(key[0]==='m'&&n>=96&&n<=103)activeMotor=v[1];
      if(['a104','a105','a106','c95','c96','c97','c98','m91'].includes(key))activeMotor=v[0];
    }
    text($('.q4-applied'),frame.live?t('Applied','施力'):state.k||event?t('Mean','均值'):t('Initial','初值'));
    meters.forEach(({n,a,b},i)=>{
      text(a,format(cmd[i]));text(b,format(frame.force[i]));
      n.classList.toggle('q4-selected',i===activeMotor);
      n.classList.toggle('q4-reverse',frame.force[i]<0);
      n.style.setProperty('--force',Math.abs(frame.force[i])/6.8*50+'%');
    });
    const path=state.path.filter((_,idx)=>idx!==state.path.length-1||ms+1e-6>=state.k);
    world.draw({frame,gate:i,passed:valid.length,record:near,collision:contact,path});
    code.draw(state,viewIndex,manual,shape.plan);
    refresh();
  }
  function openFit(){
    halt();report.hidden=false;
    const list=$('.q4-choices');list.replaceChildren();
    result.trials.forEach((r,i)=>{
      const b=tag(list,'button','',(i+1)+' · '+format(r.boundMm,3)+' mm'+(i===result.selected?' ✓':''));
      b.onclick=()=>{report.hidden=true;mode.value=i?'fit'+i:'zero';load(false)};
    });
    text($('.q4-card code'),t('Rounded trim','舍入系数')+'  '+result.fitted.join('  '));
    refresh();$('.q4-close').focus({preventScroll:true});
  }
  function send(data,callback,manual=false){
    if(signal.aborted||failed)return;
    if(work){queued=[data,callback,manual];return}
    const id=++sequence;work={id,callback,manual};
    if(data.op==='tune')show(t('Fitting the controller on four trial flights…','正在用四轮试飞重拟合…'));
    worker.postMessage({id,...data});refresh();
  }
  function inspect(i){halt();viewIndex=i;draw(true)}
  worker.onmessage=({data:d})=>{
    if(signal.aborted)return;
    try{
      if(d.progress){show(t('Verifying source ','正在核验原文 ')+d.progress.join('/'));return}
      if(d.error)throw Error(d.error);
      if(d.id!==work?.id)return;
      const {callback,manual}=work;work=null;
      state=d.state;viewIndex=state.trace.ops.length-1;
      if(d.tuning){
        result=d.tuning;
        if(!mode.querySelector('[value="fit1"]'))for(let j=1;j<=3;j++)mode.add(new Option(t('Trial ','第 ')+(j+1)+t(' · raw',' 轮原值'),'fit'+j));
        shortMenu();
      }
      if(!queued)mode.value=optionFor(state.scenario);
      if(d.geometry){
        shape=d.geometry;
        exercises.setUp(shape,state.scenario);
        if(!queued&&d.state.scenario.seed!==undefined)seed.value=String(d.state.scenario.seed??'');
        if(!queued&&Number(new URL(location).searchParams.get('q4At'))>shape.duration)url({q4At:shape.duration});
      }
      if(!ready){
        world=createScene($('.q4-sky canvas'),shape,signal);world.camera(camera.value);world.hull(useLens);hull.setAttribute('aria-pressed',String(useLens));
        code=editor(args,d.sources,inspect,halt);
        ready=true;
      }else if(d.geometry)world.change(shape);
      show('');
      if(state.done)playing=false;
      draw(manual);
      if(queued){const next=queued;queued=null;send(...next)}
      else callback?.();
    }catch(e){fail(e)}
  };
  worker.onerror=fail;
  function frame(now){
    if(!playing||signal.aborted||document.hidden)return;
    const dt=Math.min(60,Math.max(0,now-clock));clock=now;
    if(!work){
      const byLine=rate.value==='line';
      credit+=byLine?dt/145:dt*Number(rate.value)*(isSlow(state.k)?.13:1);
      if(credit>=1){
        const n=byLine?1:Math.floor(credit);credit-=n;
        if(viewIndex<state.trace.ops.length-1){viewIndex++;draw(true)}
        else if(byLine)send({op:'line'},null,true);
        else send({op:'seek',ms:Math.min(shape.duration,state.k+n)});
      }
    }
    if(playing)timer=requestAnimationFrame(frame);
  }
  function run(){
    if(signal.aborted||playing||!ready)return;
    if(state.done&&viewIndex===state.trace.ops.length-1){load(true);return}
    code.live();
    if(rate.value!=='line'&&viewIndex<state.trace.ops.length-1){viewIndex=state.trace.ops.length-1;draw()}
    url({q4At:null});playing=true;clock=performance.now();credit=0;refresh();timer=requestAnimationFrame(frame);
  }
  function load(auto,target=null){
    halt();code?.live();
    manualLens=false;useLens=camera.value==='slot';
    world.hull(useLens);hull.setAttribute('aria-pressed',String(useLens));
    const preset=config();url({q4Mode:preset.mode==='tuned'?null:optionFor(preset),q4Seed:preset.seed,q4At:target});
    send({op:'reset',config:preset,ms:target},auto?run:null);
  }
  function to(ms){halt();code.live();url({q4At:ms});send({op:'seek',ms})}
  function switchCamera(name){
    camera.value=name;world.camera(name);url({q4Cam:name==='follow'?null:name});
    useLens=name==='slot';manualLens=false;
    hull.setAttribute('aria-pressed',String(useLens));world.hull(useLens);draw();
  }
  function toggle(el){const on=el.getAttribute('aria-pressed')!=='true';el.setAttribute('aria-pressed',String(on));return on}
  mode.onchange=seed.onchange=()=>{
    const ms=Number(bench.dataset.time);
    seedMenu();shortMenu();
    const selected=pick(mode.value);
    const keep=!playing&&ms>0&&(shape.acro?shape.mode===selected.mode:!selected.acro);
    load(!keep&&!comfort,keep?Math.ceil(ms-1e-6):null);
  };
  gap.onclick=()=>{halt();manualLens=true;useLens=lens.hidden;draw()};
  $('.q4-back').onclick=()=>{manualLens=true;useLens=false;draw()};
  play.onclick=()=>playing?halt():run();reset.onclick=()=>load(false);
  step.onclick=()=>{
    halt();code.live();
    if(viewIndex<state.trace.ops.length-1)inspect(viewIndex+1);
    else send({op:'line'},null,true);
  };
  more.onclick=()=>{
    halt();code.live();
    if(viewIndex<state.trace.ops.length-1&&state.trace.completed)inspect(state.trace.ops.length-1);
    else send({op:'tick'},null,true);
  };
  gateKeys.forEach((b,i)=>b.onclick=()=>{
    if(!shape.acro){to(shape.lead+i*shape.sector);return}
    const p=shape.phases[i];
    // First control at lift performs the slit’s compensation. Other phases
    // are easier to inspect halfway through their motion.
    to(shape.mode==='slit'&&p.name==='抬升'?p.start+1:Math.round((p.start+p.end)/2));
  });
  tight.onclick=()=>{switchCamera('slot');to(landmark(shape.mode))};
  prev.onclick=()=>to(Math.max(0,state.k-(state.trace.completed&&!state.contact?1:0)));
  seek.oninput=()=>to(Number(seek.value));end.onclick=()=>to(shape.duration);
  camera.onchange=()=>switchCamera(camera.value);
  home.onclick=()=>switchCamera('follow');
  hull.onclick=()=>world.hull(toggle(hull));
  slow.onclick=()=>toggle(slow);
  rate.onchange=()=>{credit=0;clock=performance.now()};
  fit.onclick=()=>{
    halt();
    if(!shape.acro){if(result)openFit();else send({op:'tune'},openFit);return}
    if(!through(shape.mode)){code.test();return}
    mode.value=shape.mode+(state.scenario.tight?'':'-tight');
    const ms=Math.ceil(+bench.dataset.time-1e-6);
    load(false,ms||landmark(shape.mode));
  };
  $('.q4-close').onclick=()=>{report.hidden=true;refresh();fit.focus({preventScroll:true})};
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'q4flight'}));
  expand.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));refresh()};
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.key!=='Escape')return;
    if(!report.hidden)$('.q4-close').click();
    else if(bench.classList.contains('expanded'))expand.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(timer);if(!document.hidden&&playing){clock=performance.now();timer=requestAnimationFrame(frame)}
  },{signal});
  signal.addEventListener('abort',()=>{
    resize.disconnect();worker.terminate();cancelAnimationFrame(timer);document.body.classList.remove('big-lab');
  },{once:true});
  show(t('Loading the flight controller…','正在加载飞控程序…'));
  const start=config();if(/^fit[123]$/.test(initialMode))start.mode=initialMode;
  send({op:'boot',config:start,ms:at},()=>{
    const v=params.get('view');
    if(v==='guide'||v==='raw')code.show(v);
    else if(!comfort&&at===null)run();
  });
}
