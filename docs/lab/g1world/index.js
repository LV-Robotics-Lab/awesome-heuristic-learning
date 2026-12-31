import {mountFrame} from '../program-view/view.js?v=step6';
import {stage} from './scene.js';
import {inspect,upstream,commit} from './inspect.js';
import {results} from './results.js';

const f=(x,p=2)=>Number.isFinite(x)?x.toFixed(p):'—';
const seq=(a,b)=>Array.from({length:b+1-a},(_,i)=>a+i);
const aliases={original:'original',seated:'seated',gentle:'gentle',tactile:'tactile',load:'load_grip',load_grip:'load_grip'};
const cupMode=m=>['original','seated','gentle'].includes(m);
const seeds=m=>cupMode(m)?seq(1,m==='seated'?8:12):[...seq(220,225),...seq(300,319)];
const rig=upstream+'tree/'+commit;
const label=(m,t)=>({
  original:t('Cup · 0 mm','杯 · 0 mm'),seated:t('Cup · 12 mm','杯 · 12 mm'),
  gentle:t('Cup · 10 mm','杯 · 10 mm'),tactile:t('Box · Tactile','箱 · 触觉'),
  load_grip:t('Box · +Load','箱 · 加压')
})[m];
function layout(t){
  return {id:'g1world',style:new URL('./style.css',import.meta.url),link:rig,
    top:'<strong class="gw-title">G1</strong>'+
      '<select disabled class="gw-mode" aria-label="'+t('Task and control rule','任务与控制策略')+'"></select>'+
      '<select disabled class="gw-seed" aria-label="'+t('Initial condition','初始条件')+'"></select>'+
      '<button disabled class="gw-results">'+t('Tests','核对')+' ↗</button>',
    html:'<div class="gw-live">'+
      '<div class="gw-visual"><canvas class="gw-scene" aria-label="'+t('Drag to orbit the G1. Orange dots show loaded contacts.','拖动环绕 G1，橙点标出承力接触。')+'"></canvas>'+
        '<div class="gw-time"><strong></strong><span></span></div>'+
        '<div class="gw-camera"><select aria-label="'+t('Viewpoint','观察角度')+'"></select>'+
          '<button aria-label="'+t('Reset camera','相机复位')+'">↺</button></div>'+
        '<button class="gw-state"></button><button class="gw-dots" aria-pressed="true">'+t('Contacts','接触点')+'</button>'+
      '</div>'+
      '<div class="gw-live-data"><div class="gw-sensors">'+
        '<button></button>'.repeat(4)+'</div>'+
        '<div class="gw-motor"><select aria-label="'+t('Motor','电机')+'"></select>'+
        '<canvas role="img" aria-label="'+t('Measured motor torques','电机实际力矩')+'"></canvas><output></output></div>'+
      '</div>'+
      '<div class="gw-navigation"><button class="gw-switch"></button><select class="gw-jump" aria-label="'+t('Calculate to event','计算到指定事件')+'"></select>'+
        '<form><input class="gw-target" type="number" min="0" step="1" inputmode="numeric" aria-label="'+t('Tick to run to','运行目标拍')+'">'+
        '<button type="submit">'+t('Go','前往')+' →</button></form></div></div>'+
      '<div class="gw-report" role="dialog" aria-modal="false" hidden><header><strong></strong>'+
        '<button aria-label="'+t('Close','关闭')+'">×</button></header><article></article></div>'};
}
function bars(canvas,force,joint){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const screen=Math.min(2,devicePixelRatio||1),i=Math.round(w*screen),j=Math.round(h*screen);
  if(canvas.width!==i||canvas.height!==j){canvas.width=i;canvas.height=j}
  const c=canvas.getContext('2d'),pitch=w/force.length;
  c.setTransform(screen,0,0,screen,0,0);c.clearRect(0,0,w,h);
  const lim=Math.max(1,...force.map(Math.abs));
  c.fillStyle='#647570';c.fillRect(0,h/2,w,1);
  c.fillStyle='#fbb2724e';c.fillRect(joint*pitch,0,pitch,h);
  for(let k=0;k<force.length;k++){
    const v=force[k];
    c.fillStyle=k===joint?'#ffb37c':v>=0?'#83e2c9':'#8ebadb';
    if(v)c.fillRect(k*pitch+.3,h/2,Math.max(1,pitch-.8),
      -Math.sign(v)*Math.max(1,Math.abs(v)*(h*.5-.5)/lim))
  }
}

function description(t,d){
  if(d.final){
    const {verified}=d.final;
    return (verified?t('Verified','验收通过'):t('Failed','未通过'))+'  ·  '+(d.stop===336?
      d.early?t('Lost support','提前失去支撑'):d.final.clean?t('Clean landing','直立落稳'):t('Landing','落杯检查'):
      t('Gaps ','缺支撑 ')+d.gaps+t(' ticks',' 拍'))+' ↗'
  }
  if(d.gap)return t('Unsupported at ','缺支撑 · ')+d.frame;
  if(d.stop===336){
    if(d.released)return d.stable>=10?t('Released · Stable','已松手 · 稳定'):t('Released · Stable ','已松手 · 稳定 ')+d.stable+'/10';
    if(d.digits&&d.desk>0)return t('Fingers + table','手指与台面共同支撑');
    if(d.early)return t('Early loss · ','提前失去支撑 · ')+d.gaps+t(' ticks',' 拍');
    return d.holder?t('Thumb and fingers engaged','拇指和其他手指已夹住'):d.digits?
      t('Finger contact','手指接触'):d.seed%2===0?t('Moving platform','底座移动'):t('Stationary platform','固定底座')
  }
  if(d.desk>.1)return t('Shelf support','货架支撑');
  if(d.delta>0)return t('Added squeeze ','追加夹力 ')+f(d.delta)+' N';
  return d.measured==null?t('Width unknown','箱宽未知'):t('Wrist half-span ','双腕半距 ')+f(d.measured*1000,1)+' mm'
}
function phaseName(t,p){
  const title={Reach:'靠近',Align:'对准',Grip:'抓握',Lift:'抬起',Carry:'搬运',Place:'放置',Clear:'撤手',
    'Tip/Clamp':'合掌夹紧','Shelf Place':'上架','Torso Pivot':'转身'};
  return t(p,title[p]||p)
}
export function mount(ctx){
  const {panel,tr:t,svg,signal}=ctx;
  mountFrame(ctx,layout(t));
  const $=s=>panel.querySelector(s);
  const main=$('.bench'),modeBox=$('.gw-mode'),seedBox=$('.gw-seed'),cam=$('.gw-camera select'),dots=$('.gw-dots');
  const jump=$('.gw-jump'),num=$('.gw-target'),swap=$('.gw-switch'),status=$('.gw-state'),table=$('.gw-report');
  const raw=$('.gw-motor select'),meter=$('.gw-motor canvas'),torque=$('.gw-motor output');
  const sensors=[...panel.querySelectorAll('.gw-sensors button')];
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),speed=$('.speed select'),finish=$('.rv-end');
  const seek=$('.rv-seek'),prev=$('.rv-prev'),wait=$('.rv-wait'),checks=$('.gw-results'),big=$('.enlarge');
  const params=new URLSearchParams(location.search),cart=params.has('carton')||params.has('cartonMode');
  const controller=aliases[params.get(cart?'cartonMode':'cupMode')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||params.get('view')==='raw';
  let mode=cart?(['load_grip','tactile'].includes(controller)?controller:'load_grip'):
    (cupMode(controller)?controller:'gentle');
  let seed=Number(params.get(cart?'carton':'cup'));
  if(!seeds(mode).includes(seed))seed=cart?302:2;
  let busy=true,failed=false,ready=false,session=0,viewer,model,frameIndex=-1,drive=0,pending=0;
  let action=reduced?'':'auto',target=0,visible=true,historyFrames=[],freeze=false;
  const cup=()=>cupMode(mode),last=()=>cup()?336:4379,here=()=>historyFrames[frameIndex];
  const latest=()=>historyFrames.at(-1),complete=()=>!!here()?.data.final;
  const stop=()=>{action='';freeze=busy;clearTimeout(pending);buttons()};
  const program=inspect(panel,t,stop);
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
  const report=results(table,t,(m,s)=>restart(m,s,'auto'),label);
  for(const [name,opts] of [[t('Cup · extra descent','放杯 · 额外下探'),['original','seated','gentle']],
    [t('Carton · wrist feedback','搬箱 · 腕力反馈'),['tactile','load_grip']]]){
    const group=document.createElement('optgroup');group.label=name;modeBox.append(group);
    for(const m of opts)group.append(new Option(label(m,t),m))
  }
  function options(){
    modeBox.value=mode;seedBox.replaceChildren();
    const dev=modeBox.querySelector('option[value="seated"]');
    dev.disabled=cup()&&seed>8;
    dev.title=t('Only tested on the first eight starts','作者只在前八个开局评估了这版');
    for(const i of seeds(mode)){
      const suffix=cup()?(i%2?t('still','静止'):t('moving','移动')):(i<300?t('pilot','试验'):t('repeat','复测'));
      const el=new Option(i+' · '+suffix,i);
      if(cup())el.title=i<9?t('Development','开发'):t('Held out','冻结测试');
      seedBox.add(el);
    }
    seedBox.value=seed;
    const old=cam.value;cam.replaceChildren();
    const views=[t('Task','操作区'),t('Landing','落点'),t('Follow','跟随'),t('Arms','双臂'),t('Full body','全身')];
    ['work','edge','track','torso','body'].forEach((v,i)=>cam.add(new Option(views[i],v)));
    cam.value=old||'work';
    const to=cup()?[
      [72,t('Grip','闭合')],[162,t('Carry','搬运')],[225,t('Descent','下探')],
      [247,t('Release','松手')],[286,t('Clear','撤手')]
    ]:[
      [780,t('Contact','接触')],[1151,t('Load','承重')],[1211,t('Lift','抬起')],
      [1860,t('Pivot','转身')],[3330,t('Shelf','入架')],[3900,t('Release','松手')]
    ];
    jump.replaceChildren(new Option(t('Run to…','运行至…'),''));
    for(const [frame,title] of to)jump.add(new Option(title+' · '+frame,frame));
    jump.title=t('Fixed inspection ticks. Events depend on the seed.','用于检查的固定拍数，实际事件随种子而变。');
    const next=mode==='gentle'?'original':mode==='original'?'gentle':mode==='seated'?'gentle':mode==='tactile'?'load_grip':'tactile';
    swap.dataset.next=next;swap.textContent='⇄ '+label(next,t);
    swap.title=t('Recompute this exact tick with the other controller.','同一开局换版，重算到当前这一拍。');
    num.max=last();num.value=cup()?247:1211;
    const url=new URL(location.href);
    for(const key of ['cupMode','cup','cartonMode','carton'])url.searchParams.delete(key);
    url.searchParams.set(cup()?'cup':'carton',seed);
    url.searchParams.set(cup()?'cupMode':'cartonMode',mode==='load_grip'?'load':mode);
    history.replaceState(null,'',url.href);
    $('.blurb').textContent=cup()?t('kaku-san · Move the wrist lower without spilling 28 free beads. Drag to orbit. Compare tick 247 on seed 2 at 0 and 10 mm. Switching rules recomputes the same tick.',
      'kaku-san · 杯内有 28 颗自由小球。拖动旋转视角。试试开局 2 的第 247 拍，比较 0 与 10 毫米下探。换版会重算至同一拍。'):
      t('kaku-san · G1 reads joint state and wrist forces. On seed 302 compare tick 1211 under both rules. Each unsupported tick lasts 1/600 s. No camera input.',
        'kaku-san · G1 读自身状态与腕力。开局 302 可在第 1211 拍比较两版。每次缺支撑最短 1/600 秒。策略没有相机输入。');
  }


  function display(text){wait.hidden=!text;wait.textContent=text||''}
  function problem(error){
    if(signal.aborted)return;
    clearTimeout(pending);action='';busy=false;worker.terminate();failed=true;
    display(t('Could not run the original experiment.','原版实验未能运行。'));
    const m=document.createElement('small');m.textContent=String(error).slice(-560);wait.appendChild(m);
    const a=document.createElement('a');a.href=rig;a.target='_blank';a.rel='noopener noreferrer';
    a.textContent=t('Author’s project','作者项目')+' ↗';wait.appendChild(a);
    const again=document.createElement('button');again.textContent=t('Try again','重试');
    again.onclick=()=>location.reload();wait.appendChild(again);buttons()
  }
  function buttons(){
    const lock=!ready||failed||!here(),running=!!action;
    const tgl=running?t('Pause','暂停'):complete()?t('Rerun','重新运行'):t('Play','运行');
    toggle.innerHTML=svg(running?'pause':'play')+'<span>'+tgl+'</span>';
    toggle.setAttribute('aria-label',tgl);
    main.classList.toggle('playing',running);
    Object.assign(main.dataset,{playing:running,ready:!lock,pending:busy,done:complete(),cursor:frameIndex,
      trial:mode,seed,frame:here()?.data.frame??-1});
    for(const el of [toggle,modeBox,seedBox,cam,checks,reset,jump,swap,num,$('.gw-navigation form button'),raw,dots])el.disabled=lock;
    step.disabled=lock||busy||complete();
    finish.disabled=lock||complete()||action==='end';
    seek.max=last();seek.value=here()?.data.frame||0;seek.disabled=lock;
    prev.disabled=lock||frameIndex<1;
    $('.runstate').textContent=failed?t('Error','出错'):lock?t('Loading','载入中'):
      complete()?t('Complete','完成'):action==='end'?t('Finishing','计算至终点'):action==='to'?'→ '+target:
      running?t('Running','运行中'):busy?t('Working','计算中'):here()!==latest()?t('Review','回看'):t('Paused','暂停');
    big.setAttribute('aria-label',main.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开'))
  }
  function feedback(m){
    const d=m.data;
    const cells=cup()?[
      [t('Base height','杯底间隙'),f(d.height,1)+' mm',Math.max(0,d.height/90)],
      [t('Hand','手部'),f(d.palm,1)+' N',d.palm/15],
      [t('Destination','目标台'),f(d.desk,1)+' N',d.desk/15],
      [t('Sampled peak','采样峰值'),f(d.peak,1)+' N',d.peak/15]
    ]:[
      [t('Left side','左支撑'),f(d.hands[0],1)+' N',d.hands[0]/35],
      [t('Right side','右支撑'),f(d.hands[1],1)+' N',d.hands[1]/35],
      [t('Cart + shelf','车台与货架'),f(d.source+d.desk,1)+' N',(d.desk+d.source)/40],
      [t('Gaps','缺支撑'),d.gaps+t(d.gaps===1?' tick':' ticks',' 拍'),d.gaps>0?1:0]
    ];
    for(const [i,el] of sensors.entries()){
      const [name,val,prop]=cells[i];
      el.firstChild.textContent=name;el.lastChild.textContent=val;
      el.style.setProperty('--amount',Math.min(1,Math.max(0,prop))*100+'%');
      el.classList.toggle('alert',d.gap||i===3&&!cup()&&d.gaps>0);
      el.title=i===3&&!cup()&&d.gaps?t('Go to first support gap','跳至首次缺支撑'):
        t('Contact and scoring details','接触与判定说明');
    }
    bars(meter,m.torque,drive);
    torque.textContent=f(m.torque[drive],2)+' Nm';
    const text='#'+drive+'   '+f(m.actions[drive],4)+' rad';
    torque.title=raw.title=raw.selectedOptions[0]?.textContent+'  '+text;
    return text
  }
  function paint(){
    const m=here(),d=m.data;
    main.dataset.phase=d.phase;main.dataset.gaps=d.gaps;
    main.dataset.verified=d.final?String(d.final.verified):'';
    main.dataset.controls=d.final?.controls||'';
    $('.gw-time strong').textContent=phaseName(t,d.phase);
    $('.gw-time span').textContent=f(d.time,3)+' s';
    $('.rv-count').textContent=d.frame+' / '+d.stop;
    status.textContent=description(t,d);
    status.classList.toggle('bad',d.final?!d.final.verified:d.gap);
    status.classList.toggle('good',d.final?.verified||false);
    status.title=d.final?t('Compare scores','逐例核对'):t('Check support and conditions','支撑与判定详情');
    viewer.paint(m,visible);
    program.paint(m,feedback(m));buttons()
  }
  function restart(m,s,intent,until=0){
    const changed=cup()!==cupMode(m);
    session++;busy=true;target=until;action=intent;
    mode=m;seed=s;frameIndex=-1;historyFrames=[];freeze=false;
    clearTimeout(pending);table.hidden=true;
    if(changed)cam.value='work';
    options();buttons();
    display(t('Rebuilding the original scene…','正在重建原始场景…'));
    worker.postMessage({type:'reset',runId:session,mode,seed})
  }
  function schedule(ms){
    clearTimeout(pending);
    if(action&&!busy&&!document.hidden&&!signal.aborted&&!failed)pending=setTimeout(advance,ms)
  }
  function advance(){
    if(!action||busy||!ready||failed||signal.aborted||!here())return;
    const stride=Math.max(1,Math.round((cup()?2:20)*Number(speed.value)));
    const pos=here().data.frame,aim=action==='auto'?Math.min(last(),pos+stride):
      Math.min(target,pos+(cup()?45:400));
    if(pos>=aim){action='';buttons();return}
    if(pos!==latest().data.frame){
      const i=historyFrames.findIndex(m=>m.data.frame===aim);
      if(i>=0){frameIndex=i;arrival();return}
      // A past sample is for inspection only. The integration starts from the same seed.
      restart(mode,seed,action==='auto'?'to':action,action==='auto'?aim:target);
      return
    }
    busy=true;freeze=false;
    worker.postMessage({type:'step',runId:session,n:aim-pos,trace:true});
    buttons()
  }
  function arrival(){
    if(complete()||(action==='to'&&here().data.frame>=target))action='';
    display('');paint();schedule(action==='auto'?Math.max(4,25/Number(speed.value)):0);
  }
  function keep(m){
    busy=false;
    const first=!historyFrames.length;
    historyFrames.push(m);
    if(historyFrames.length>250){
      const i=historyFrames.findIndex((v,i)=>i>0&&i!==frameIndex&&!v.data.gap);
      if(i>0){historyFrames.splice(i,1);if(i<frameIndex)frameIndex--}
    }
    if(!freeze||first)frameIndex=historyFrames.length-1;
    freeze=false;arrival()
  }
  function goTo(n){
    if(!here()||failed)return;
    n=Math.max(0,Math.min(last(),Math.round(n)));
    const found=historyFrames.findIndex(v=>v.data.frame===n);
    table.hidden=true;
    if(found>=0){
      stop();frameIndex=found;paint();return
    }
    if(n<=latest().data.frame||busy){
      restart(mode,seed,'to',n);return
    }
    clearTimeout(pending);freeze=false;target=n;frameIndex=historyFrames.length-1;
    action=n===last()?'end':'to';buttons();advance()
  }
  function showResults(){
    if(!here())return;
    stop();report(here().data,cup())
  }
  function setModel(m){
    model=m;
    if(!viewer)viewer=stage($('.gw-scene'),signal);
    viewer.setup(m);
    const same=raw.options.length===m.nu;
    raw.replaceChildren();
    m.actuator_names.forEach((key,i)=>{
      const s=key||m.joint_names[m.actuator_trnid[2*i]]||'';
      raw.add(new Option(i+' · '+s.replace(/_joint$/,'').replace(/^left_/,'L ').replace(/^right_/,'R ').replaceAll('_',' '),i))
    });
    if(!same){
      drive=m.actuator_names.findIndex((name,i)=>(name||m.joint_names[m.actuator_trnid[2*i]]||'').includes('right_wrist_pitch'));
      if(drive<0)drive=0
    }
    raw.value=drive;
    m.mesh_face=m.mesh_vert=null
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||failed||m.runId!==session)return;
    try{
      if(m.type==='progress'){
        if(m.phase==='source'){
          const v=m.value;
          display(t('Verifying original files ','正在校验原件 ')+v.done+'/'+v.count+'  ·  '+
            f(v.loaded/1048576,1)+' / '+Math.ceil(v.total/1048576)+' MiB')
        }else display(m.phase==='build'?t('Compiling the G1 scene…','正在编译 G1 场景…'):
          t('Preparing MuJoCo and Python…','正在载入 MuJoCo 与 Python…'));
      }else if(m.type==='error')problem(m.error);
      else if(m.type==='model')setModel(m.model);
      else if(m.type==='sources'){program.ready(m.sources);ready=true}
      else if(m.type==='sample')keep(m)
    }catch(e){problem(e.message)}
  };
  worker.onerror=e=>problem(e.message||'Worker');
  options();
  for(const [i,b] of sensors.entries()){
    b.append(document.createElement('span'),document.createElement('strong'));
    b.onclick=()=>{
      if(!cup()&&i===3&&here()?.data.gaps){goTo(here().data.gapIndices[0]);return}
      stop();program.set('guide')
    }
  }
  modeBox.onchange=()=>{
    const m=modeBox.value,same=cupMode(m)===cup()&&seeds(m).includes(seed);
    restart(m,same?seed:cupMode(m)?2:302,same?'to':'auto',same?here().data.frame:0)
  };
  seedBox.onchange=()=>restart(mode,Number(seedBox.value),'auto');
  swap.onclick=()=>restart(swap.dataset.next,seed,'to',here().data.frame);
  jump.onchange=()=>{if(jump.value){num.value=jump.value;goTo(Number(jump.value))}jump.value=''};
  $('.gw-navigation form').onsubmit=e=>{e.preventDefault();if(num.value)goTo(+num.value)};
  cam.onchange=$('.gw-camera button').onclick=()=>viewer?.camera(cam.value);
  dots.onclick=()=>{visible=!visible;dots.setAttribute('aria-pressed',String(visible));viewer.paint(here(),visible)};
  raw.onchange=()=>{drive=Number(raw.value);paint()};
  meter.onclick=e=>{
    if(!here()||!model)return;
    drive=Math.min(model.nu-1,Math.floor(model.nu*e.offsetX/meter.clientWidth));
    raw.value=drive;paint();
  };
  meter.title=t('Measured torque. Each update scales to its largest absolute value. Select a bar to see the motor and target.','显示实际力矩，按本拍最大绝对值缩放。点柱子查看电机与目标。');
  status.onclick=checks.onclick=showResults;
  table.querySelector('header button').onclick=()=>table.hidden=true;
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'g1world'}));
  step.setAttribute('aria-label',t('Step','单步'));reset.setAttribute('aria-label',t('Reset','重置'));
  prev.setAttribute('aria-label',prev.title);
  toggle.onclick=()=>{
    if(action){stop();return}
    if(complete()){restart(mode,seed,'auto');return}
    table.hidden=true;freeze=false;action='auto';
    if(here()!==latest())frameIndex=historyFrames.length-1;
    buttons();advance()
  };
  step.onclick=()=>{program.set('trace');goTo(here().data.frame+1)};
  reset.onclick=()=>restart(mode,seed,'');
  finish.onclick=()=>goTo(last());
  prev.onclick=()=>goTo(historyFrames[frameIndex-1].data.frame);
  seek.onchange=()=>goTo(Number(seek.value));
  seek.title=t('Recompute a tick from the same start or revisit an existing sample.','计算到指定拍，或回看已算过的样本。');
  seek.setAttribute('aria-label',seek.title);
  speed.title=t('Batch size per visible update','每次显示合并的控制步数');
  big.onclick=()=>{
    document.body.classList.toggle('big-lab',main.classList.toggle('expanded'));buttons()
  };
  const resize=new ResizeObserver(()=>{if(here())feedback(here())});
  resize.observe(meter);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(0)},{signal});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented)return;
    if(!table.hidden)table.hidden=true;else if(main.classList.contains('expanded'))big.click()
  },{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(pending);worker.terminate();resize.disconnect();historyFrames=[];
    document.body.classList.remove('big-lab')
  },{once:true});
  $('.program-size').textContent='Python';
  display(t('Preparing the original G1 model · 138 MiB','正在载入原始 G1 模型 · 138 MiB'));
  buttons();worker.postMessage({type:'boot',mode,seed,runId:session})
}
