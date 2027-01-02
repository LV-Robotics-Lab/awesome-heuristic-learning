import {mountFrame,tag} from '../program-view/view.js?v=survey4'
import {editor,github,pinned,armName,text,deg} from './trace.js'
import {stage} from './scene.js'
import {loader,get} from './load.mjs'
import {decode} from './reference.mjs'
import {candidates} from './proposal.mjs'
import {timeline,refMode,ikMode} from './timeline.mjs'

const labels=t=>({planner:t('Full plan','完整计划'),planner_short:t('Short plan','紧凑计划'),
  [ikMode]:t('Solve one','单点求解'),[refMode]:t('cuArms check','cuArms 复核')})
const cellTypes=t=>({low:t('Low','低位'),lifted:t('Raised','高位'),'lifted-start':t('New poses','新初值'),
  'lifted-start-rail':t('New bases','新基座'),'moved-workpiece':t('Shifted','偏移工件'),'random-boxes':t('Boxes','随机盒')})
const reason=(key,t)=>({
  reach:t('Outside wrist range','超出腕距'),
  contact:t('Route blocked','路径有接触'),early:t('Early target','提前命中'),
  budget:t('No pose in 32 tries','32 轮未解出'),
  interior:t('Between poses','姿态间碰撞'),pass:t('Route clear','路径通过')
})[key]
function layout(t,svg){
  const sel=(key,title)=>'<select class="ea-'+key+'" aria-label="'+title+'" disabled></select>'
  const btn=(key,title)=>'<button class="ea-'+key+'" type="button">'+title+'</button>'
  return {
    id:'ea',style:new URL('./style.css',import.meta.url),link:github+'/tree/'+pinned,
    top:'<strong class="ea-title">Eight Arms</strong>'+sel('scene',t('Test cell','测试工位'))+sel('plan',t('Plan or local solver','计划或在线求解')),
    html:'<div class="ea-view"><canvas aria-label="'+t('Drag to orbit. Select an arm or target to inspect it.','拖动旋转，点选机械臂或目标查看。')+'"></canvas>'+
      '<div class="ea-clock"><b></b><span></span></div><div class="ea-tools">'+
      btn('fit',t('Cell','全景'))+btn('close',t('Detail','局部'))+btn('top',t('Top','俯视'))+'</div>'+
      '<div class="ea-hud"><strong></strong><span></span></div>'+
      '<button class="ea-peek" type="button" hidden></button></div>'+
      '<div class="ea-ribbon">'+sel('arm',t('Inspect an arm','查看机械臂'))+sel('goal',t('Target','目标'))+
      '<output class="ea-detail"></output>'+btn('mesh',t('Meshes','碰撞网格'))+'</div>'
  }
}

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
const row=(v,a)=>Array.from(v.slice(7*a,7*a+7))
const fmt=(v,n=3)=>Number(v.toFixed(n)).toString()
function annotate(el,label){el.title=label;el.setAttribute('aria-label',label)}
const activeLink=github+'/blob/'+pinned+'/'
function resource(meta,plan){
  if(plan===refMode)return activeLink+'bench/run.py#L87-L117'
  if(plan===ikMode)return activeLink+'planner_short/policy.py#L16-L62'
  return activeLink+plan+'/policy.py'
}
function caption(plan,t){
  if(plan===ikMode)return t('The short planner tries one arm from home. For target T0 in Cell 0, compare Panda 6 and Panda 2.',
    '短版规划器从初始姿态试算单臂。在工位 0 的 T0 目标上，对比 Panda 6 和 Panda 2 的路径。')
  if(plan===refMode)return t('The published cuArms path runs through RoboBallet collision meshes every millisecond. The Eight Arms authors report the separate sphere test.',
    '按原时间戳每毫秒用 RoboBallet 碰撞网格复核 cuArms 路径。球体检测结果引自 Eight Arms 作者报告。')
  return t('Saved joint speeds drive MuJoCo. A blue point turns green after a 0.5 s hold. Choose Solve one to try a new route.',
    '保存的关节速度驱动 MuJoCo。蓝点驻留 0.5 秒后变绿。选“单点求解”可在线试算一条路径。')
}

export async function mount(args){
  const {panel,signal,tr:t,svg,onFrame}=args
  mountFrame(args,layout(t,svg))
  const $=s=>panel.querySelector(s),bench=$('.bench'),wait=$('.rv-wait')
  const cells=$('.ea-scene'),plans=$('.ea-plan'),arms=$('.ea-arm'),goals=$('.ea-goal'),mesh=$('.ea-mesh')
  const toggle=$('.toggle'),prev=$('.rv-prev'),step=$('.step'),end=$('.rv-end'),seek=$('.rv-seek'),speed=$('.speed select')
  const enlarge=$('.enlarge'),reset=$('.reset'),peek=$('.ea-peek'),count=$('.rv-count')
  const status=$('.ea-hud strong'),sub=$('.ea-hud span'),clock=$('.ea-clock b'),phase=$('.ea-clock span'),detail=$('.ea-detail')
  const signalText=$('.runstate'),canvas=$('.ea-view canvas')
  const query=new URL(location.href).searchParams
  const options=labels(t),kinds=cellTypes(t)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let art=loader(signal),world,renderer,code,current,mode='planner',data=[],sieve,reference,series
  let playing=false,stamp=0,raf=0,credit=0,busy=true,selection=0,goal=0,index=0,op=-1,focus=-1,last
  let stampLoad=0,meshView=query.get('eaMesh')==='1',view=['top','work','touch'].includes(query.get('eaView'))?query.get('eaView'):'all'
  const note=$('.blurb')
  text(wait,t('Loading the workcell and MuJoCo…','加载工位和 MuJoCo…'))
  annotate(step,t('Step through executed operations','逐行查看实际执行的操作'))
  text($('.step span'),t('Step line','逐行'))
  annotate(prev,t('Previous simulation step','上个仿真步'))
  annotate(seek,t('Simulation time or solver iteration','仿真时间或求解轮次'))
  annotate(mesh,t('Show the collision meshes instead of the visual shells','切换显示碰撞网格和外观模型'))
  annotate($('.ea-fit'),t('Reset camera','恢复全景'))
  annotate($('.ea-close'),t('Zoom to the workpiece or highlighted contact','放大工件或标记的接触点'))
  annotate(enlarge,t('Expand','展开'))
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'eight-arms'}))
  enlarge.onclick=()=>{
    const big=bench.classList.toggle('expanded')
    document.body.classList.toggle('big-lab',big)
    annotate(enlarge,big?t('Collapse','收起'):t('Expand','展开'))
  }
  onFrame()
  function err(e){
    if(signal.aborted||e?.name==='AbortError')return
    pause(false)
    console.error(e)
    busy=true;wait.hidden=false
    wait.replaceChildren(t('This cell could not run.','这个工位未能运行。'))
    tag(wait,'small','',e.message)
    const retry=tag(wait,'button','',t('Reload','重新加载'))
    retry.onclick=()=>location.reload()
  }
  const cancel=()=>{playing=false;cancelAnimationFrame(raf)}
  function release(){
    renderer?.clear()
    if(world)world.api.finish()
    world=null;series=null;reference=null;sieve=null;last=null
  }
  signal.addEventListener('abort',()=>{
    ++stampLoad;cancel();release();renderer?.dispose()
    document.body.classList.remove('big-lab')
  },{once:true})
  function updateURL(save=false){
    if(signal.aborted||busy||!world||location.hash!=='#eight-arms')return
    const url=new URL(location.href)
    for(const [key,value] of Object.entries({
      eaCell:current.key==='cuarms0'?null:current.key,eaPlan:mode==='planner'?null:mode,
      eaArm:world.p.arms[selection].slice(5),eaTarget:mode===ikMode?goal:null,eaAt:save?index:null,
      eaView:view==='all'?null:view,eaMesh:meshView?1:null
    })){
      if(value==null)url.searchParams.delete(key)
      else url.searchParams.set(key,value)
    }
    if(url.href!==location.href)history.replaceState(null,'',url)
  }
  function setTools(){
    const finished=!!last?.done&&op>=last.visits.length-1
    const state=playing?'play':finished?'end':'paused'
    if(toggle.dataset.state!==state){
      toggle.dataset.state=state
      toggle.innerHTML=svg(playing?'pause':'play')+(playing?t('Pause','暂停'):finished?t('Replay','重播'):t('Run','运行'))
      text(signalText,playing?t('Running','运行中'):finished?t('Complete','完成'):t('Paused','已暂停'))
    }
    bench.classList.toggle('running',playing)
    step.disabled=busy||finished
    end.disabled=busy||finished
    prev.disabled=busy||!index
    reset.disabled=toggle.disabled=seek.disabled=busy
    if(!series)return
    seek.max=String(series.limit)
    seek.value=String(index)
    text(count,mode===refMode?index+' ms':index+' / '+series.limit)
    mesh.setAttribute('aria-pressed',String(meshView))
    for(const [s,key] of [['.ea-fit','all'],['.ea-close','work'],['.ea-top','top']])$(s).setAttribute('aria-pressed',String(view===key||key==='work'&&view==='touch'))
  }
  function pause(save=true){
    cancel();setTools()
    if(save)updateURL(true)
  }
  function body(n){
    const name=world.p.names[n]
    return name?.replace('panda','P').replace('link','L').replace('tool/tool_','')||'B'+n
  }
  function waiting(frame){
    return series.kind==='plan'&&!frame.done&&frame.tick>frame.commands&&frame.owner.some(a=>a<0)&&
      !frame.wait.some(Boolean)&&frame.v.every(v=>Math.abs(v)<=1e-6)
  }
  function statusOf(frame,shown){
    const p=world.p
    peek.hidden=true
    if(mode===ikMode){
      const it=frame.i
      text(clock,'IK · '+frame.tick+' / 32')
      text(phase,'T'+goal)
      const d=sieve.dist[goal][selection]
      const complete=frame.done&&op===frame.visits.length-1
      const marginOnly=shown.blocked&&shown.current?.depth>0
      text(status,complete?marginOnly?t('Within margin','侵入余量'):reason(frame.reason,t):it?t('Testing pose','试算姿态'):t('Wrist reach','腕距筛选'))
      const loss=it?fmt(it.metres*1000,1)+' mm · '+deg(it.angle):fmt(1000*d,1)+' mm'
      const faulty=shown.current
      const separation=faulty?fmt(Math.abs(1000*faulty.depth),2)+' mm '+(faulty.depth>0?t('gap','间距'):t('overlap','穿透')):null
      text(sub,separation??(shown.blocked?'T'+series.probe.early:loss))
      if(complete){
        const other=secondArm()
        if(other>=0){
          peek.hidden=false
          text(peek,t('Try ','换 ')+armName(p,other).replace('Panda ','P')+' ↻')
          annotate(peek,t('Keep the target and try ','同一目标改用 ')+armName(p,other))
        }
      }
      text(detail,complete&&series.probe.path?series.probe.path.length+t(' poses',' 个姿态'):
        sieve.dist[goal].filter(x=>x<.902).length+'/'+p.arms.length+t(' in range',' 可试算'))
      detail.title=t('Base to wrist ','基座到腕部 ')+fmt(d*1000,1)+' mm'
      status.dataset.state=complete?frame.reason==='pass'?'pass':'warn':''
      return
    }
    const ref=mode===refMode
    text(clock,(shown.seconds||0).toFixed(ref?3:1)+' s')
    const held=shown.owner.reduce((n,a,k)=>n+(a>=0&&!shown.valid[k]?1:0),0)
    const done=frame.done&&op===frame.visits.length-1
    text(phase,ref?t('1 ms check','1 ms 核对'):frame.settles?t('Braking','制动中'):frame.tick>frame.commands?t('After plan','计划结束'):'10 Hz')
    const n=p.target_pos.length
    text(status,shown.accepted+' / '+n+' '+t('held','已驻留'))
    status.dataset.state=shown.current||done&&(shown.accepted<n||shown.contacts>0)?'warn':done?'pass':''
    if(ref){
      const hit=shown.current
      text(sub,hit?body(hit.ids[0])+' × '+body(hit.ids[1]):t('Peak ','最深 ')+fmt(-1000*shown.depth,2)+' mm')
      text(detail,hit?t('Contact ','接触 ')+fmt(-1000*hit.depth,2)+' mm':shown.contactMS+' ms '+t('in contact','有接触'))
      detail.title=t('Intervals with contacts ','发生接触的 100 毫秒区间数 ')+shown.contacts
      peek.hidden=current.reference.peak==null
      text(peek,t('Peak contact','最深接触')+' ↦');annotate(peek,peek.textContent)
    }else{
      const v=Math.max(...row(shown.v,selection).map(Math.abs))
      const label=done?t('Finish ','完成 ')+frame.report.makespan_s.toFixed(2)+' s':
        shown.wait[selection]?t('Holding ','驻留 ')+shown.wait[selection]*100+' ms':
        shown.autopark[selection]?t('Auto return','接管返程'):'|v|max '+fmt(v,2)+' rad/s'
      text(detail,label)
      detail.title=armName(p,selection)+' · v = '+row(shown.v,selection).map(x=>fmt(x,4)).join(' ')+' rad/s'
      text(sub,done?(frame.report.home?t('Home','已归位'):t('Away','未归位'))+' · '+frame.contacts+t(' contacts',' 次接触'):
        held?held+t(' holding',' 臂驻留中'):shown.samples.toLocaleString('en-US')+t(' checks',' 次复核'))
      if(waiting(frame)){
        text(sub,((series.limit-index)*.1).toFixed(1)+t(' s idle',' 秒等待'))
        text(peek,t('Skip wait','跳过等待')+' ↦')
      }else text(peek,t('Solve one','单点求解')+' ↗')
      peek.hidden=false;annotate(peek,peek.textContent)
    }
  }
  function drawFrame(){
    const frame=last
    if(!frame||signal.aborted)return
    const shown=series.fragment(frame,op)
    let target=mode===ikMode?goal:shown.owner?.findIndex((a,k)=>a===selection&&!shown.valid[k])??-1
    if(mode!==ikMode&&frame.visits[focus]?.id==='hit'&&frame.nearest[selection]?.t>=0)target=frame.nearest[selection].t
    renderer.show({q:shown.q,a:selection,t:target,history:series.trail(index,selection,op),
      valid:shown.valid,failed:shown.failed,owner:shown.owner,probe:mode===ikMode,
      contact:shown.current,collision:meshView})
    code.draw(series.kind,mode,world.p,selection,frame,op,focus)
    bench.dataset.tick=String(index)
    bench.dataset.earm=String(selection)
    bench.dataset.plan=mode
    bench.dataset.outcome=frame.report?JSON.stringify(frame.report):frame.reason||''
    statusOf(frame,shown)
    setTools()
  }
  function highlight(frame){
    if(series.kind!=='plan'||frame.done||frame.settles)return frame.op
    const pick=id=>frame.visits.findLastIndex(e=>e.id===id)
    if(frame.claimed.some(c=>c.a===selection))return pick('freeze')
    if(frame.autopark[selection])return pick('steer')
    if(frame.held[selection])return pick('dwell')>=0?pick('dwell'):pick('locked')
    if(frame.nearest[selection]?.r<.12)return pick('hit')
    if(frame.v.some(v=>Math.abs(v)>1e-6))return pick('joint')
    return frame.op
  }
  function go(n,line){
    if(!series)return
    index=clamp(Math.floor(n),0,series.limit)
    last=series.at(index)
    index=last.tick
    op=line==null?last.visits.length-1:clamp(line,-1,last.visits.length-1)
    focus=line==null?highlight(last):op
    drawFrame()
  }
  function inspect(i){
    pause();op=focus=i;drawFrame()
  }
  function animate(now){
    if(!playing||signal.aborted||busy||document.hidden)return
    credit+=Math.min(160,Math.max(0,now-stamp))*Number(speed.value)
    stamp=now
    const next=Math.floor(credit/series.period)
    if(next){
      credit-=next*series.period
      try{go(index+next)}catch(error){err(error);return}
      if(last.done){pause(false);return}
    }
    raf=requestAnimationFrame(animate)
  }
  function run(replay=true){
    if(busy||!series)return
    if(view==='touch')camera('all')
    if(replay&&last?.done&&op>=last.visits.length-1)go(0)
    code.live()
    if(series.limit===0){pause();return}
    cancel();playing=true;stamp=performance.now();credit=0
    setTools();updateURL(false)
    raf=requestAnimationFrame(animate)
  }
  function camera(next){
    view=next
    renderer?.view(view)
    setTools();updateURL(!playing)
  }
  function fillChoices(){
    const p=world.p
    const arm=selection
    arms.replaceChildren()
    p.arms.map((name,i)=>i).sort((a,b)=>Number(p.arms[a].slice(5))-Number(p.arms[b].slice(5))).forEach(i=>{
      const d=sieve.dist[goal][i]
      const label=armName(p,i)+(mode===ikMode?' · '+Math.round(d*1000)+' mm':'')
      arms.add(new Option(label,String(i)))
    })
    arms.value=String(arm)
    goals.hidden=mode!==ikMode
    goals.replaceChildren()
    p.target_pos.forEach((v,i)=>goals.add(new Option('T'+i,String(i))))
    goals.value=String(goal)
    bench.dataset.kind=mode===ikMode?'proposal':mode===refMode?'reference':'plan'
    text($('.program-size'),mode===ikMode?t('Short · IK','短版 · IK'):mode===refMode?t('Mesh check','网格复核'):mode==='planner'?t('Full · 10 Hz','完整 · 10 Hz'):t('Short · 10 Hz','短版 · 10 Hz'))
    text(note,caption(mode,t)+' ')
    const license=tag(note,'a','',t('Research and evaluation only','仅限研究与评测'))
    license.href=new URL('./NOTICE.txt',import.meta.url)
    license.target='_blank'
    license.rel='noopener noreferrer'
    $('.original-link').href=resource(current,mode)
  }
  function armFor(tid){
    const d=sieve.dist[tid]
    return d.indexOf(Math.min(...d))
  }
  function secondArm(){
    const arms=world.p.arms
    const ids=arms.map((_,i)=>i).filter(i=>sieve.dist[goal][i]<.902).sort((a,b)=>Number(arms[a].slice(5))-Number(arms[b].slice(5)))
    if(!ids.length)return -1
    const other=ids[(ids.indexOf(selection)+1)%ids.length]
    return other===selection?-1:other
  }
  async function start({key=cells.value,policy=plans.value,tId=goal,arm=selection,armNumber=null,at=0,autoplay=!reduced,changed=false}={}){
    const token=++stampLoad
    cancel()
    busy=true;setTools()
    plans.disabled=arms.disabled=goals.disabled=true
    try{
      const meta=data.find(x=>x.key===key)||data[0]
      const changedScene=current?.key!==meta.key
      if(changedScene){
        wait.hidden=false
        text(wait,t('Building the MuJoCo cell…','构建 MuJoCo 工位…'))
        const next=await art.world(meta.key)
        if(token!==stampLoad||signal.aborted){next.api.finish();return}
        release()
        current=meta;world=next;sieve=candidates(world)
        renderer.load(world)
        cells.value=key
      }
      mode=Object.hasOwn(options,policy)&&(meta.reference||policy!==refMode)?policy:'planner'
      plans.replaceChildren()
      for(const [value,label] of Object.entries(options)){
        if(value!==refMode||meta.reference)plans.add(new Option(label,value))
      }
      plans.value=mode
      if(mode===refMode&&!reference){
        text(wait,t('Loading cuArms time stamps…','加载 cuArms 时间戳…'));wait.hidden=false
        const wire=await art.read('gpu'+meta.seed+'.bin')
        reference=await decode(wire,meta.reference)
        if(token!==stampLoad||signal.aborted)return
      }
      goal=Number.isInteger(tId)?clamp(tId,0,world.p.target_pos.length-1):0
      if(armNumber!==null)arm=world.p.arms.indexOf('panda'+armNumber)
      selection=changed||arm<0||arm>=world.p.arms.length?armFor(goal):arm
      if(!current||!world)return
      series=timeline({world,policy:mode,meta,source:reference,t:goal,a:selection,sieve})
      fillChoices()
      busy=false;wait.hidden=true
      cells.disabled=plans.disabled=arms.disabled=goals.disabled=false
      const fit=view==='touch'||changedScene
      if(view==='touch'&&token!==1)view='all'
      code.live()
      go(at)
      if(fit){
        if(view==='touch'&&!last.current&&!series.fragment(last,op).current)view='all'
        renderer.view(view)
        setTools()
      }
      if(autoplay&&!last.done)run(false)
      else pause(true)
    }catch(e){if(token===stampLoad)err(e)}
  }
  function tryOne(tid=0){
    if(busy)return
    start({policy:ikMode,tId:tid,changed:true})
  }
  function changeArm(a){
    if(busy)return
    if(mode===ikMode)start({arm:a})
    else{
      code.live();selection=a;arms.value=String(a)
      if(op===last.visits.length-1)focus=highlight(last)
      drawFrame();updateURL(!playing)
    }
  }
  try{
    const jobs=await Promise.all([
      (await get('menu.json',signal)).json(),
      art.visual(),editor(args,inspect,pause)
    ])
    if(signal.aborted)return
    data=jobs[0];code=jobs[2]
    renderer=stage(canvas,jobs[1],({arm,target})=>{
      if(arm!=null)changeArm(arm)
      else if(target!=null)start({policy:ikMode,tId:target,changed:mode!==ikMode})
    })
    for(const [group,title] of [['cuarms',t('Eight arms · benchmark','八臂 · 基准')],['cells',t('Eight arms · validation','八臂 · 验证')],['four',t('Four arms','四臂')]]){
      const g=tag(cells,'optgroup');g.label=title
      for(const meta of data.filter(x=>x.group===group)){
        const name=group==='cuarms'?t('Cell ','工位 '):group==='four'?t('Four · ','四臂 · '):kinds[meta.kind]+' · '
        g.append(new Option(name+meta.seed,meta.key))
      }
    }
    const key=data.find(x=>x.key===query.get('eaCell'))?.key??data[0].key
    const jump=Number(query.get('eaAt'))
    const policy=query.get('eaPlan')||'planner'
    const num=Number(query.get('eaArm'))
    await start({key,policy,armNumber:num,tId:Number(query.get('eaTarget')),at:Number.isFinite(jump)?jump:0,autoplay:!query.has('eaAt')&&!reduced})
    if(signal.aborted)return
  }catch(e){err(e);return}
  cells.onchange=()=>start({changed:true,tId:0})
  plans.onchange=()=>start({changed:plans.value===ikMode,tId:0})
  arms.onchange=()=>changeArm(Number(arms.value))
  goals.onchange=()=>start({tId:Number(goals.value)})
  toggle.onclick=()=>playing?pause():run()
  function seekTo(n,line){
    if(busy)return
    pause(false);code.live()
    go(n,line)
    if(view==='touch'&&!series.fragment(last,op).current)camera('all')
    updateURL(true)
  }
  prev.onclick=()=>seekTo(index-1)
  step.onclick=()=>op+1<last.visits.length?seekTo(index,op+1):seekTo(index+1,0)
  end.onclick=()=>seekTo(series.limit)
  seek.oninput=()=>seekTo(Number(seek.value))
  reset.onclick=()=>{if(view==='touch')camera('all');seekTo(0)}
  mesh.onclick=()=>{
    if(busy)return
    meshView=!meshView;drawFrame();updateURL(!playing)
  }
  $('.ea-fit').onclick=()=>camera('all')
  $('.ea-close').onclick=()=>{
    if(busy)return
    const hit=series.fragment(last,op).current
    if(hit){meshView=true;drawFrame();camera('touch')}
    else camera('work')
  }
  $('.ea-top').onclick=()=>camera('top')
  peek.onclick=()=>{
    if(mode===refMode&&current.reference.peak!=null){
      meshView=true
      seekTo(current.reference.peak)
      if(last.current){
        const p=world.p
        const a=last.current.ids.map(id=>p.arms.findIndex(name=>{
          const b=p.names.indexOf(name)
          return id>=b&&id<b+18
        })).find(i=>i>=0)
        if(a!=null)changeArm(a)
        camera('touch')
      }
    }else if(mode===ikMode){
      const alternate=secondArm()
      if(alternate>=0)changeArm(alternate)
    }else if(waiting(last))seekTo(series.limit)
    else tryOne()
  }
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded'))enlarge.click()
  },{signal})
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(raf)
    if(playing&&!document.hidden){stamp=performance.now();credit=0;raf=requestAnimationFrame(animate)}
  },{signal})
}
