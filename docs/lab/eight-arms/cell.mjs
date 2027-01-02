// Research/evaluation only for the NVIDIA benchmark. See data/LICENSE.txt.
// Environment port from RoboBallet and robotlearning1234/eight-arms. See NOTICE.txt.
const f=Math.fround, clip=(v,lo,hi)=>Math.min(hi,Math.max(lo,v)), absMax=a=>a.reduce((n,v)=>Math.max(n,Math.abs(v)),0)
export const hashes=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')

export async function assets(key,read) {
  const p=JSON.parse(new TextDecoder().decode(await read(key+'.bin')))
  const [base,delta]=await Promise.all([read(p.model),p.patch?read(key+'.diff'):null])
  const model=base.slice()
  if(delta){
    if(delta.length!==p.patch[1]-p.patch[0])throw Error('Invalid scene delta')
    for(let i=0;i<delta.length;i++)model[i+p.patch[0]]^=delta[i]
  }
  if(await hashes(model)!==p.hash)throw Error('Invalid cell model')
  p.key=key
  return {model,p}
}

export function cell(module,{model,p}){
  const imports={env:{},wasi_snapshot_preview1:{}}
  for(const {module:group,name} of WebAssembly.Module.imports(module)){
    imports[group][name]=()=>{
      if(name==='proc_exit'||group==='env'&&name!=='mjp_pluginCount')throw Error('MuJoCo '+name)
      return 0
    }
  }
  const api=new WebAssembly.Instance(module,imports).exports
  api._initialize()
  const ptr=api.buffer(model.length)
  new Uint8Array(api.memory.buffer,ptr,model.length).set(model)
  if(api.start(ptr,model.length)!==334)throw Error('MuJoCo 3.3.4 could not open this cell')
  const buf=api.memory.buffer, f64=(name,n)=>new Float64Array(buf,api[name](),n)
  f64('pos',p.mocap_pos.length*3).set(p.mocap_pos.flat())
  f64('quat',p.mocap_quat.length*4).set(p.mocap_quat.flat())
  const q=f64('q',p.qpos.length)
  function pose(vals){q.set(vals);api.kin()}
  pose(p.qpos)
  return {api,p,pose,q,site:f64('site',p.nsite*3),basis:f64('basis',p.nsite*9),
    x:f64('x',3*p.names.length),rot:f64('rot',9*p.names.length),
    anchors:f64('anchors',3*q.length),scratch:f64('scratch',256)}
}

export function restart(world,policy) {
  const {p,pose}=world
  const tape=new Float32Array(Uint8Array.from(atob(p.tapes[policy]),c=>c.charCodeAt(0)).buffer)
  const width=p.arms.length*7
  pose(p.qpos)
  const hit=p.owners.map(a=>a<0?-1:0)
  return {world,p,policy,tape,width,commands:tape.length/width,wait:p.wait.slice(),owner:p.owners.slice(),
    q:new Float64Array(p.qpos),v:new Float32Array(width),hit,valid:hit.map(()=>false),failed:hit.map(()=>false),
    k:0,tick:0,settles:0,stopping:false,done:false,contacts:0,fine:0,depth:0,samples:0,
    lastMotion:0,visits:[],accepted:0}
}

function difference(p,q,home){
  const d=new Float64Array(p.arms.length*7)
  p.qadr.forEach((row,a)=>row.forEach((id,j)=>{d[7*a+j]=home[a][j]-q[id]}))
  return d
}

// The official referee runs these checks after the episode. Moving them into each
// corresponding 100 ms interval makes their progress inspectable with no lookahead.
function inspect(s,from,to,braking,call) {
  const {world:{api,scratch,pose},p}=s
  scratch.set(from);scratch.set(to,from.length)
  const held=[]
  if(!braking)s.hit.forEach((k,i)=>{
    if(k<0||k===s.k||s.k>k+p.dwell_steps)return
    const loc=2*from.length+13*held.length
    scratch.set([p.tip[s.owner[i]],...p.target_pos[i],...p.target_rot[i].flat()],loc)
    held.push(i)
  })
  const mask=api.sweep(held.length,+braking,p.pos_tol,p.ang_tol)
  for(let j=0;j<held.length;j++){
    const i=held[j]
    if(mask & (1<<j))s.failed[i]=true
    if(!s.failed[i]&&s.k===s.hit[i]+p.dwell_steps){s.valid[i]=true;s.accepted++}
  }
  if(held.length)call('dwell',{held,mask,completed:s.accepted})
  const n=scratch[240]
  if(scratch[239]<=0)s.fine++
  s.samples+=n;s.depth=Math.min(s.depth,scratch[239])
  call(n?'sweep':'stationary',{n,intersections:s.fine})
  pose(to)
}

function score(s,call) {
  const {p,wait,owner,hit,world:{basis,site}}=s
  const claimed=[],closest=p.arms.map(()=>({t:-1,r:Infinity,cos:0}))
  let tests=0
  for(let t=0;t<owner.length;t++){
    if(owner[t]!==-1)continue
    const rot=p.target_rot[t],pos=p.target_pos[t]
    for(let a=0;a<wait.length;a++){
      if(wait[a])continue
      const i=p.tip[a]
      const r=Math.hypot(pos[0]-site[3*i],pos[1]-site[3*i+1],pos[2]-site[3*i+2])
      if(r>=closest[a].r&&r>p.pos_tol)continue
      let z=0
      for(let j=0;j<9;j++)z+=rot[Math.floor(j/3)][j%3]*basis[9*i+j]
      const cos=(z-1)*.5
      if(r<closest[a].r)closest[a]={t,r,cos}
      tests++
      if(r<=p.pos_tol&&cos>=Math.cos(p.ang_tol)) {
        hit[t]=s.k;owner[t]=a;wait[a]=p.dwell_steps
        claimed.push({a,t,r,cos})
        break
      }
    }
  }
  if(tests)call('hit',{closest,claimed})
  if(claimed.length)call('freeze',{claimed})
  s.nearest=closest;s.claimed=claimed
}

// Each event records a branch actually taken. The UI can inspect any arm in a
// single tick without re-evaluating the instruction under a later observation.
export function advance(s){
  if(s.done)return s
  const {p,width,tape,k,wait,owner,world:{pose,api}}=s
  const visits=s.visits=[]
  const call=(id,data)=>visits.push({id,...data})
  const from=s.q, oldV=s.v, next=from.slice()
  s.prev=from
  s.tick++
  if(s.stopping){
    const home=difference(p,from,p.home),dv=p.amax*p.dt
    const v=home.map((u,j)=>clip(clip(u/p.dt,-p.vmax,p.vmax),oldV[j]-dv,oldV[j]+dv))
    call('settle',{v})
    p.qadr.forEach((row,a)=>row.forEach((id,j)=>{next[id]+=v[7*a+j]*p.dt}))
    s.v=v;s.q=next;s.settles++
    call('coast',{q:next})
    inspect(s,from,next,true,call)
  }else{
    const input=k<s.commands?tape.slice(k*width,(k+1)*width):new Float32Array(width)
    const requested=input.slice(),held=wait.slice(),autopark=wait.map(()=>false)
    call('read',{input,k,fallback:k>=s.commands})
    wait.forEach((n,a)=>{if(n){requested.fill(0,7*a,7*a+7);wait[a]--}})
    call('hold',{held})
    if(held.some(Boolean))call('locked',{held})
    if(owner.every(a=>a>=0)){
      const d=difference(p,from,p.docking)
      for(let a=0;a<wait.length;a++){
        if(absMax(d.subarray(7*a,7*a+7))>=p.threshold)continue
        autopark[a]=true
        for(let j=7*a;j<7*a+7;j++)requested[j]=d[j]/p.dt
      }
      call('dock',{autopark,d,requested})
      if(autopark.some(Boolean))call('steer',{autopark,d,requested})
    }
    s.input=input;s.requested=requested;s.autopark=autopark;s.held=held
    const dv=f(p.amax*p.dt)
    const bounded=requested.map(u=>clip(u,-f(p.vmax),f(p.vmax)))
    call('speed',{requested,bounded})
    const v=bounded.map((u,j)=>clip(u,f(oldV[j]-dv),f(oldV[j]+dv)))
    call('accel',{v,requested,oldV})
    const delta=v.map(u=>u*f(p.dt))
    call('delta',{delta})
    p.qadr.forEach((row,a)=>row.forEach((id,j)=>{
      next[id]=clip(f(f(from[id])+delta[7*a+j]),p.limits[0][a][j],p.limits[1][a][j])
    }))
    pose(next);call('joint',{q:next})
    const n=api.contact()
    call('contact',{n})
    // None of the 50 pinned runs needs the simulator's random rollback branch.
    // Refuse to score an unexpected collision rather than invent a new trajectory.
    if(n)throw Error('Unexpected coarse contact at step '+(k+1))
    s.k++
    s.q=next;s.v=v
    if(absMax(v)>1e-6)s.lastMotion=s.k
    score(s,call)
    inspect(s,from,next,false,call)
    const parked=absMax(difference(p,next,p.docking))<1e-3
    s.stopping=s.k===p.max_steps || (parked&&owner.every(a=>a>=0)&&!wait.some(Boolean))
    call('stop',{parked,terminal:s.stopping})
    if(s.stopping)s.err=absMax(difference(p,next,p.home))
  }
  if(s.stopping){
    s.done=s.err>1e-3 || (absMax(difference(p,next,p.home))<=1e-3 && absMax(s.v)<=p.amax*p.dt*1.001)
    if(s.done){
      const last=Math.max(0,...s.hit.filter((_,i)=>s.valid[i]))
      const frames=Math.max(s.lastMotion,last+(s.accepted?p.dwell_steps:0))+s.settles
      s.report={solved:s.accepted,targets:owner.length,home:s.err<1e-3,home_error:s.err,
        makespan_s:+(frames*p.dt).toFixed(3),episode_s:+(s.k*p.dt).toFixed(3),
        last_solve_s:+(last*p.dt).toFixed(3),collisions:s.contacts,fine_steps:s.fine,
        deepest_mm:+(-s.depth*1000).toFixed(2),missed:owner.flatMap((_,i)=>s.valid[i]?[]:[i])}
      call('result',s.report)
    }
  }
  return s
}
