import {tracePanel} from '../trace-panel.js?v=survey4'
import {tag} from '../program-view/view.js?v=survey4'
import {get} from './load.mjs'

export const github='https://github.com/robotlearning1234/eight-arms'
export const pinned='519ad928d0720bf5acde4689d128479584b2d08e'
const project=github+'/blob/'+pinned+'/'
const site='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/'
const implementation=site+'docs/lab/eight-arms/'
const fmt=(v,n=3)=>Number(v.toFixed(n)).toString()
const digits=(v,n=3)=>Array.from(v,x=>fmt(x,n)).join(' ')
const norm=v=>Math.hypot(...v)
const mm=v=>fmt(v*1000,2)+' mm'
export const deg=v=>fmt(v*180/Math.PI,2)+'°'
export const text=(el,v)=>{if(el.textContent!==v)el.textContent=v}
export const armName=(p,a)=>p.arms[a].replace('panda','Panda ')
const row=(v,a)=>v.slice(7*a,7*a+7)
const joints=(v,p,a)=>p.qadr[a].map(j=>v[j])
const tagOf=(p,a)=>armName(p,a).replace('Panda ','P')
const count=v=>v.filter(Boolean).length
const state=(cond,t)=>cond?t('yes','是'):t('no','否')

// The panel follows the browser port. Each ID is emitted at the named operation
// and points at its Python counterpart in the pinned tree.
const plan='advance',same='advance › inspect › sweep'
const solve='sample',route='sample › firstRoute',baseline='millisecond'
const refs={
  read:[3,295,295,plan],hold:[6,794,794,plan],locked:[6,795,796,plan],
  dock:[6,810,810,plan],steer:[6,814,816,plan],speed:[3,132,132,plan+' › clip'],
  accel:[5,219,223,plan+' › clip'],delta:[5,224,224,plan],joint:[5,228,232,plan+' › pose › mj_kinematics'],
  contact:[5,236,236,plan+' › contact › mj_collision'],hit:[6,668,672,plan+' › score'],
  freeze:[6,675,675,plan+' › score'],dwell:[3,214,215,same],sweep:[3,193,193,same+' › contact › mj_collision'],
  stationary:[3,187,188,same],stop:[3,294,294,plan],settle:[3,281,281,plan+' › clip'],
  coast:[3,282,282,plan],result:[3,318,318,plan],
  margin:[2,20,20,solve+' › margin'],wrist:[2,27,27,'candidates'],reach:[2,29,29,'candidates'],
  filter:[2,155,155,solve],seed:[2,39,40,solve+' › move › mj_kinematics'],gap:[2,41,41,solve],
  turn:[2,43,43,solve+' › rotvec'],errors:[2,44,44,solve+' › norm'],jac:[2,46,46,solve+' › jacobian › mj_jacSite'],
  weight:[2,49,50,solve],project:[2,54,54,solve],near:[2,55,55,solve+' › contact › mj_collision'],
  accept:[2,56,56,solve],normal:[2,58,59,solve+' › normal › mj_jac'],
  matrix:[2,60,60,solve],box:[2,61,61,solve+' › box › mju_boxQP'],update:[2,62,62,solve],
  envelope:[2,123,123,route],coarse:[2,125,125,route+' › contact › mj_collision'],interior:[2,126,126,route+' › contact › mj_collision'],
  time:[4,101,101,baseline],fraction:[4,102,102,baseline],interpolate:[4,105,105,baseline],
  forward:[4,106,106,baseline+' › pose › mj_kinematics'],mesh:[4,107,108,baseline+' › contact › mj_collision'],
  touch:[4,110,111,baseline],nearby:[4,112,112,baseline],orient:[4,113,113,baseline],
  clock:[4,114,114,baseline],reached:[4,115,115,baseline],baseline:[4,116,117,baseline]
}
const rows={
  plan:'read hold locked dock steer speed accel delta joint contact hit freeze dwell sweep stationary stop settle coast result',
  proposal:'wrist reach margin filter seed gap turn errors jac weight project near accept normal matrix box update envelope coarse interior',
  reference:'time fraction interpolate forward mesh touch nearby orient clock reached baseline'
}
const describe=(e,p,a,t)=>{
  const v=x=>digits(row(x,a)),q=x=>digits(joints(x,p,a))
  const mode=(hand,other)=>hand[a]?t('this arm','当前臂'):other
  const found=v=>v?t('clear','通过'):t('blocked','受阻')
  const id=e.id
  switch(id){
    case 'read':return (e.fallback?t('After plan','计划结束'):'k='+e.k)+' · '+v(e.input)+' rad/s'
    case 'hold':return tagOf(p,a)+' · '+e.held[a]+' / 5'
    case 'locked':return count(e.held)+t(' held',' 臂驻留')+' · '+mode(e.held,t('other arms','其他臂'))
    case 'dock':return 'max |Δq| = '+fmt(Math.max(...row(e.d,a).map(Math.abs)),5)+' rad'
    case 'steer':return e.autopark[a]?'v = '+v(e.requested):count(e.autopark)+t(' other arms',' 条其他臂')
    case 'speed':return 'v ≤ 2.175 · '+v(e.bounded)
    case 'accel':return 'v = '+v(e.v)+' rad/s'
    case 'delta':return 'Δq = '+v(e.delta)+' rad'
    case 'joint':case 'coast':case 'interpolate':return 'q = '+q(e.q)+' rad'
    case 'contact':case 'mesh':case 'near':return (e.contacts??e.n)+t(' contacts',' 个接触')+(e.depth<=0?' · '+mm(-e.depth):'')
    case 'hit':{
      const best=e.claimed.find(c=>c.a===a)||e.closest[a]
      return best.t<0?t('No test for this arm','当前臂无需检测'):'T'+best.t+' · '+mm(best.r)+' · '+deg(Math.acos(Math.max(-1,Math.min(1,best.cos))))
    }
    case 'freeze':return e.claimed.map(x=>tagOf(p,x.a)+' → T'+x.t).join(' · ')
    case 'dwell':return e.held.map(k=>'T'+k).join(' ')+' · '+e.completed+t(' verified',' 已核验')
    case 'sweep':return e.n+t(' samples',' 个采样点')+' · '+e.intersections+t(' intervals with contact',' 段有接触')
    case 'stationary':return 'max |Δq| < 1e−7 rad'
    case 'stop':return t('Parked ','归位 ')+state(e.parked,t)+' · '+(e.terminal?t('end','结束'):t('continue','继续'))
    case 'settle':return 'v = '+v(e.v)+' rad/s'
    case 'result':case 'baseline':return e.solved+'/'+p.target_pos.length+' · '+e.makespan_s.toFixed(2)+' s · '+t('home ','归位 ')+state(e.home,t)
    case 'margin':return mm(e.margin)
    case 'wrist':return 'r = '+digits(e.local,4)+' m'
    case 'reach':return mm(e.dist)
    case 'filter':return mm(e.dist)+(e.dist<.902?' < ':' ≥ ')+'902 mm'
    case 'seed':case 'accept':return 'q = '+digits(e.q)+' rad'
    case 'gap':return digits(e.gap.map(z=>1000*z),2)+' mm'
    case 'turn':return digits(e.turn)+' rad'
    case 'errors':return 'x = '+fmt(e.x)+' · y = '+fmt(e.y)
    case 'jac':return '6 × 7 · max |J| = '+fmt(e.max)
    case 'weight':return '‖error‖ = '+fmt(e.norm,6)
    case 'project':return '0.19×'
    case 'normal':return 'd = '+mm(e.d)
    case 'matrix':return e.rows+' × 7 → 7 × 7'
    case 'box':return 'Δq = '+digits(e.step)+' rad'
    case 'update':return 'q = '+digits(e.q)+' rad'
    case 'envelope':return e.length+t(' poses',' 个姿态')+' · '+fmt(e.reach)+' rad'
    case 'coarse':return e.coarse+t(' poses',' 个姿态')+' · '+found(!e.reason)+(e.impact?' · d = '+mm(e.impact.depth):e.early>=0?' · T'+e.early:'')
    case 'interior':return e.fine+t(' probes',' 次检测')+' · '+found(!e.reason)+(e.impact?' · d = '+mm(e.impact.depth):'')
    case 'time':return e.time.toFixed(3)+' s · k = '+e.k
    case 'fraction':return 'f = '+fmt(e.f,6)
    case 'forward':return 'xyz = '+digits(e.tip[a],4)+' m'
    case 'touch':return 't['+e.bin+'] · '+digits(e.point)+' m'
    case 'nearby':return e.count+t(' within 25 mm',' 对在 25 mm 内')
    case 'orient':return e.oriented+t(' also within 15°',' 对同时满足 15°')
    case 'clock':return tagOf(p,a)+' · '+Math.round(1000*Math.max(0,...e.hold.slice(40*a,40*a+40)))+' ms'
    case 'reached':return '+'+e.held+' · '+e.n+' / 40'
    default:throw Error('Trace operation '+id)
  }
}

function guideFor(e,t){
  const values=[
    ['read',t('A saved plan contains one requested velocity per joint every 100 ms. The planner has already chosen visits and timing. Zero requests follow the last row.',
      '冻结计划每 100 毫秒为每个关节提供一个请求速度。各臂的顺序和时序已规划好。最后一行之后输入零速度。')],
    ['hold locked freeze',t('A first match reserves this target for one arm. The environment then requests zero joint speed for five steps. An arm moving too fast may drift out before it stops.',
      '一个目标首次命中后，环境把它分给一条臂，接下来五步请求零关节速度。速度太快的臂在停下前可能滑出容差。')],
    ['dock steer',t('Once all targets have an owner, the environment takes over an arm if every joint is less than 0.25 rad from home. It requests the remaining displacement divided by 0.1 s.',
      '所有目标分配后，当某条臂的七个关节回到距初始角度各小于 0.25 弧度的位置，环境接管，按剩余位移除以 0.1 秒请求速度。')],
    ['speed accel',t('The referee caps speed at 2.175 rad/s. The environment then caps each 100 ms change to 0.8 rad/s. These two limits apply in that order.',
      '评测器先把关节速度限制在 ±2.175 弧度/秒，环境再把每 100 毫秒的速度变化限制在 ±0.8 弧度/秒。')],
    ['delta joint coast',t('The seven joint angles change by velocity times 0.1 seconds. The simulator clips each angle to its joint range before MuJoCo evaluates the pose.',
      '七个关节按速度乘 0.1 秒更新角度。仿真器先按各自关节限位裁剪，再由 MuJoCo 计算姿态。')],
    ['hit',t('A tool tip must be within 25 mm of the point and within 15° of its target orientation. A nearby tool can still point the wrong way.',
      '末端要离目标点不超过 25 毫米，方向偏差也要在 15° 以内。位置再近，朝向错了也不能算命中。')],
    ['dwell',t('To earn a point, the same tip must stay within both limits for 500 ms. MuJoCo checks 100 samples per interval. A green target has passed all five intervals.',
      '同一个末端必须在两项容差内维持 500 毫秒才得分。每一段用 MuJoCo 检查 100 个采样点，连续五段通过后目标变绿。')],
    ['contact sweep stationary',t('The ordinary environment checks interval endpoints. The referee also interpolates joint angles and checks every moving interval at 1 ms. These checks run alongside the motion here.',
      '环境检查每段的终点。评测器还在发生运动的区间上插值，每毫秒检查一次接触。这里把这部分复核提前到各段进行。')],
    ['stop settle result',t('Finishing includes braking at home. With unreachable targets the environment can idle until timeout. The scored time counts motion, required holds and settling, and excludes planning and idle timeout.',
      '回家后还需要制动。目标不可达时，环境可能在原地等到超时。计分用时包含运动、必要驻留和制动，剔除事先规划及超时空等。')],
    ['wrist reach filter margin',t('The wrist has a fixed offset from the tool. Rotate that offset into the target pose and estimate base-to-wrist reach. Only distances below 902 mm enter the solver. Moving links get an initial 2 mm margin.',
      '腕部相对工具有固定偏移。按目标朝向旋转该偏移，估算基座到腕部的距离。只有小于 902 毫米才进入求解。运动连杆初始安全余量是 2 毫米。')],
    ['seed gap turn errors',t('The solver starts at the home angles. It divides position and orientation errors by 25 mm and 15° respectively. Both ratios must fall below 0.999 with no contact for this proposal to pass.',
      '求解从初始关节角出发，将位置与朝向误差分别除以 25 毫米和 15°。两项都低于 0.999 且无接触才算找到候选姿态。')],
    ['jac weight project',t('The Jacobian describes how each joint moves and rotates the tool. The short planner downweights rotation and shrinks the penalty for sliding along the tolerance boundary.',
      '雅可比矩阵表示每个关节对末端位置和方向的影响。短版降低旋转误差的权重，接近目标时也允许沿容差边界滑动。')],
    ['near normal',t('For a nearby target, MuJoCo checks contact. Each contact adds a row that favors motion along the separating normal.',
      '接近目标时用 MuJoCo 检查接触。每个接触会增加一行约束，推动机械臂沿分离法向移动。')],
    ['matrix box update',t('A damped 7 × 7 quadratic program proposes a change within joint limits. The largest component is capped at one radian. The next iteration tests the new posture.',
      '带阻尼的 7 × 7 二次规划在关节限位内提出调整，最大分量限制到一弧度。下一轮再测试新姿态。')],
    ['accept envelope coarse interior',t('A valid pose still needs a route. The first attempt takes a straight path in joint space from home. It checks for premature target claims and tests contacts every 5 ms. A blocked path may be repairable with a different bend or seed.',
      '可达姿态还需要一条路。首次尝试在关节空间从初始姿态走直线，检查是否提前命中其他目标，并每 5 毫秒查一次接触。改变弯曲量或初值后可能绕开障碍。')],
    ['time fraction interpolate forward',t('This file supplies joint angles at irregular time stamps. Each millisecond, find adjacent entries and interpolate q. Match arms by base position because the two file formats use different orderings.',
      '这里读取的是不等间隔的关节角。每毫秒查找相邻记录并对角度插值。两种文件的臂排序不同，需要按基座位置配对。')],
    ['mesh touch',t('The displayed contact is measured by the RoboBallet meshes in MuJoCo. Each 100 ms interval with any contact counts once. The marked point comes from the deepest contact at this millisecond.',
      '接触由 MuJoCo 中的 RoboBallet 网格检测。每个出现接触的 100 毫秒区间只计一次。标记点取自这一毫秒内最深的接触。')],
    ['nearby orient clock reached baseline',t('Each arm and point have a dwell clock. An interruption resets it. A 500 ms hold within both limits earns that point once, even if another arm visits later.',
      '每对机械臂与目标点分别计时，离开容差就清零。连续驻留 500 毫秒首次得分后，即使其他臂也来，该目标只记一次。')]
  ]
  return values.find(([keys])=>keys.split(' ').includes(e.id))?.[1]
}

function reveal(container,row,margin=6){
  if(!row||!row.offsetHeight)return
  const delta=row.getBoundingClientRect().top-container.getBoundingClientRect().top
  if(delta<margin||delta+row.offsetHeight>container.clientHeight-margin)
    container.scrollTop+=delta-Math.max(margin,container.clientHeight*.3)
}
export async function editor({panel,tr:t,signal,pretty},select,pause){
  const $=s=>panel.querySelector(s),scroll=$('.scrollcode'),listing=$('.listing')
  const raw=$('.rv-raw'),guide=$('.rv-guide'),src=$('.rv-raw pre'),chooser=$('.rv-rawbar select'),link=$('.rv-rawbar a')
  const lineNo=$('.watch span'),status=$('.watch output'),extra=$('.rv-location')
  const tabs=Array.from(panel.querySelectorAll('[data-version]'))
  const sources=await (await get('source.json',signal)).json()
  if(sources.sha!==pinned)throw Error('Unexpected version of eight-arms')
  const map=sources.files.map((f,i)=>({name:f.split('/').slice(-2).join('/'),url:project+f,path:'source/'+i+'.txt'}))
  for(const file of ['cell.mjs','proposal.mjs','reference.mjs'])map.push({name:file,url:implementation+file,path:file})
  const files=await Promise.all(map.map(async ({name,path},i)=>{
    chooser.add(new Option(name,String(i)))
    return (await (await get(path,signal)).text()).trimEnd().split('\n')
  }))
  let current,kind,policy,lines=[],ops=[],visited=[],values=[],mode='trace',pin=-1,seq=0,focus=-1,finish=false
  const names={'plan':t('Tick ','控制步 '),'proposal':t('IK step ','求解步 '),'reference':t('ms ','毫秒 ')}
  const trace=tracePanel(scroll,t,(_,idx)=>select(idx),{signal,python:true,activeCall:true,
    note:t('These calls ran in JavaScript and MuJoCo. Line numbers map them to the original Python. Repeated contact checks are grouped together.',
      '按执行顺序列出 JavaScript 与 MuJoCo 的操作。行号对应原始 Python，重复的接触检测合并显示。')})
  $('.exec-button').addEventListener('click',pause,{signal,capture:true})
  function rawView(i,line){
    const file=map[i]
    chooser.value=String(i)
    link.href=file.url+(line?'#L'+line:'')
    src.replaceChildren()
    const fragment=document.createDocumentFragment()
    let current
    files[i].forEach((s,j)=>{
      const r=tag(fragment,'span','rv-srcrow')
      tag(r,'i','',String(j+1));tag(r,'code','',s)
      if(j+1===line){r.classList.add('rv-hot');current=r}
    })
    src.append(fragment);scroll.scrollTop=0;reveal(scroll,current,60)
    text(lineNo,t('Source','源码'));text(status,file.name+(line?' · L'+line:''))
  }
  chooser.onchange=()=>rawView(Number(chooser.value))
  const explanation=()=>{
    guide.replaceChildren()
    const add=(title,body)=>{
      const section=tag(guide,'section')
      tag(section,'h4','',title);tag(section,'p','',body)
      return section
    }
    if(current){
      const [file,line]=refs[current.id]
      const selected=add(map[file].name+' · L'+line,guideFor(current,t))
      selected.classList.add('rv-hot')
      tag(selected,'code','',values[pin])
      const b=tag(selected,'button','',t('Open this line','查看本行原文'))
      b.onclick=()=>show('raw')
    }
    if(kind==='proposal'){
      add(t('One arm, one target','一条臂，一个点'),t(
        'Pick an arm and a target. The short planner tests wrist reach, up to 32 inverse kinematics updates and one route from home with all other arms parked. The first pose that meets both tolerances must also clear contact.',
        '选一条臂与一个目标。短版在其他臂保持初始姿态时检查腕部距离，最多求解 32 轮逆运动学，再尝试从家位到目标的一条路径。姿态要同时满足位置、方向容差并且无接触。'))
      add(t('Same target, different paths','同一目标，两条路径'),t(
        'In Cell 0, Panda 6 reaches T0 with a straight joint route. Panda 2 can place its tool at T0 too, but a collision blocks its first route. Switch to Meshes and tap Detail to inspect the rejected pose.',
        '在工位 0，Panda 6 可以沿关节空间直线抵达 T0。Panda 2 也能把末端放在 T0，但首次规划的路径发生了碰撞。切到碰撞网格，点“局部”可查看被拒绝的姿态。'))
      add(t('A search step is a candidate','每步是一个候选姿态'),t(
        'The orange arm shows the pose currently under test. A red marker shows overlap. A gold marker shows a small gap within the planning margin. Search can try infeasible poses. A successful first route appears as an orange tool path. Failure leaves other seeds and detours open. Coordinating several routes is a separate search.',
        '橙色机械臂展示正在测试的姿态。红圈表示穿透，金圈表示仍有间隙但已侵入规划预留的余量。求解时会试到不可行的位置。第一条路径通过后会出现橙色工具轨迹。失败后原规划器还可以换初值或绕行。多臂排程是另一层搜索。'))
    }else if(kind==='reference'){
      add(t('Two collision models','两套碰撞模型'),t(
        'The Eight Arms authors ran cuArms with its sphere model and report that all ten paths passed. This viewer runs their independent check in MuJoCo with RoboBallet collision meshes. Eight of those plans make contact under that check. Different geometry can change the verdict.',
        'Eight Arms 作者使用 cuArms 的自带球体模型，报告十条路径都通过了检测。这里执行作者的独立复核，使用 RoboBallet 在 MuJoCo 中的碰撞网格，十条中有八条出现接触。几何体不同会改变结论。'))
      add(t('Inspect a contact','定位接触'),t(
        'Cell 9 has the largest measured penetration. The jump uses the previously measured time, then computes the contact again in this browser. The illustrated shells differ from the collision meshes. Switch to collision geometry to see what MuJoCo tests.',
        '工位 9 测得最深的接触。跳转使用先前复测的时间，再由浏览器重新计算接触。渲染外壳和计算碰撞的模型不同。可切换到碰撞几何查看实际检测用的模型。'))
    }else{
      add(t('From commands to points','从速度指令到得分'),t(
        'Each arm must hold its tool at a target for half a second, within 25 mm and 15°. Gold means open, blue means holding, green means verified. A plan must also bring the arms home and avoid contact.',
        '每条机械臂需要将工具末端放在目标处，保持 0.5 秒，位置和朝向误差分别在 25 毫米、15° 内。金色待完成，蓝色驻留中，绿色已核验。计划还要让所有臂归位并避免接触。'))
      add(t('What the browser runs','浏览器运行了哪些部分'),t(
        'The authors’ saved joint speeds drive a fresh kinematic simulation. The browser applies limits, stops arms at targets, takes over the return home and checks all moving intervals. The original parallel planner chose the visit order offline. “Solve one” runs one deterministic proposal from the short planner here.',
        '作者保存的关节速度驱动新的运动学仿真。浏览器实施限幅、驻留、返程接管，并复核每个运动区间。访问顺序由原来的并行规划器离线决定。选“单点求解”可在线运行短版的一个确定性提案。'))
      add(t('Why two plans differ','两版计划为何不同'),t(
        'The full search schedules routes together, lets arms wait or reverse visits and retimes stops. The short program also searches for safe ways around obstacles but spends less code on scheduling. Compare the same cell and observe the final time, including braking.',
        '完整版对多条路径排程，允许机械臂等待、反向访问目标并调整停靠时刻。短版也会绕障，但排程更简化。切换同一工位的两种计划可对比包含制动的完成时间。'))
    }
    add(t('What changed after feedback','反馈后改了什么'),t(
      'The first agent-written planner passed the endpoint checks but made contact between poses. The repair task added 20 checks per step. Later revisions aimed for 2 mm clearance and checked the final plan every millisecond, including every required hold.',
      '智能体写出的初版规划器通过了端点检测，但在两个姿态之间发生碰撞。修复任务给每步增加了 20 次检查。后续版本以 2 毫米间隙为搜索目标，逐毫秒检查最终计划，包括每段驻留。'))
    const url=tag(guide,'a','',t('Read the planner development logs','查看规划器迭代记录')+' ↗')
    url.href=project+'reproduce/authoring/README.md';url.target='_blank';url.rel='noopener noreferrer'
    scroll.scrollTop=0
  }
  function describeLine(id){
    const [file,line,end]=refs[id]
    const rows=files[file].slice(line-1,end)
    const indent=Math.min(...rows.filter(s=>s.trim()).map(s=>s.search(/\S/)))
    return rows.map(s=>s.slice(indent)).join('\n')
  }
  function populate(nextKind){
    kind=nextKind
    listing.replaceChildren();scroll.scrollTop=0
    lines=rows[kind].split(' ').map((id,i)=>{
      const [file,start,end]=refs[id],statement=describeLine(id)
      const node=tag(listing,'div','ea-line')
      node.dataset.op=id
      const b=tag(node,'button','statement')
      tag(b,'b','',String(start))
      const body=tag(b,'span','ea-code')
      tag(body,'code').append(pretty(statement))
      tag(body,'output')
      b.title=map[file].name+' · L'+start+(end>start?'–'+end:'')+'\n'+statement
      b.onclick=()=>{
        pause()
        const n=ops.findLastIndex(op=>op.id===id)
        if(n>=0)select(n)
        else{show('raw');rawView(file,start)}
      }
      return node
    })
  }
  function paint(){
    trace.paint({trace:{seq,label:names[kind]+(kind==='plan'?seq:seq-1),ops,visited,complete:finish},line:pin,values},mode==='trace',lines,pin)
    if(mode!=='trace')return
    lines.forEach((r,i)=>{
      r.classList.toggle('on',i===pin)
      r.classList.toggle('ea-dim',values[i]==null)
      text(r.querySelector('output'),values[i]||'')
    })
    if(!trace.expanded)reveal(scroll,lines[pin])
    text(lineNo,current?'L'+refs[current.id][1]:t('Ready','就绪'))
    text(status,values[pin]||'')
    status.title=status.textContent
  }
  function show(next){
    mode=next
    if(mode!=='trace')trace.close()
    listing.hidden=mode!=='trace';guide.hidden=mode!=='guide';raw.hidden=mode!=='raw'
    for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.version===mode))
    text(extra,mode==='trace'?t('Explain','讲解'):t('Live trace','逐行执行'))
    scroll.scrollTop=0
    if(mode==='guide'){
      explanation()
      text(lineNo,t('Reading','查看'));text(status,current?refs[current.id][3]:policy)
    }
    paint()
    if(mode==='raw'){
      const [i,line]=current?refs[current.id]:[kind==='reference'?4:policy==='planner'?0:2,0]
      rawView(i,line)
    }
  }
  tabs.forEach(b=>b.onclick=()=>{pause();show(b.dataset.version)})
  extra.onclick=()=>{pause();show(mode==='trace'?'guide':'trace')}
  return {
    live(){trace.close();if(mode!=='trace')show('trace')},
    draw(k,plan,p,a,frame,stop,focusIndex){
      const reset=kind!==k
      if(reset)populate(k)
      policy=plan
      current=frame.visits[focusIndex]
      seq=frame.tick+(kind==='plan'?0:1)
      finish=stop===frame.visits.length-1
      const ids=rows[k].split(' ')
      visited=[];values=[]
      ops=frame.visits.slice(0,stop+1).map(e=>{
        const line=ids.indexOf(e.id),[file,sourceLine,,owner]=refs[e.id]
        const value=describe(e,p,a,t)
        visited[line]=seq;values[line]=value
        const n=e.id==='sweep'?e.n:e.id==='coarse'?e.coarse:e.id==='interior'?e.fine:0
        const calls=n?[{path:owner,n}]:undefined
        return {id:e.id,line,sourceLine,owner,value,calls}
      })
      pin=ops[focusIndex]?.line??-1
      if(pin>=0)values[pin]=ops[focusIndex].value
      $('.bench').dataset.line=current?.id||''
      if(reset)show('trace')
      else paint()
    }
  }
}
