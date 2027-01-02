// Port of planner_short/policy.py at 519ad92. The first start (home) and
// the first route (zero bend) are deterministic. No parallel tour search.
// See NOTICE.txt and data/LICENSE.txt.
const clip=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
const vec=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const norm=a=>Math.hypot(...a),absMax=a=>a.reduce((m,x)=>Math.max(m,Math.abs(x)),0)
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const move=(world,a,q)=>{world.q.set(q,world.p.qadr[a][0]);world.api.kin()}

export function candidates(w){
  const {p,pose,anchors,site,basis}=w
  pose(p.qpos)
  const local=p.tip.map((tip,a)=>{
    const wrist=vec(3,j=>anchors[p.qadr[a][6]*3+j]-site[tip*3+j])
    return vec(3,j=>dot(wrist,vec(3,k=>basis[9*tip+3*k+j])))
  })
  const dist=p.target_pos.map((pos,t)=>p.arms.map((arm,a)=>{
    const off=vec(3,j=>pos[j]+dot(local[a],p.target_rot[t][j]))
    return norm(off.map((v,j)=>v-anchors[p.qadr[a][0]*3+j]))
  }))
  return {dist,local}
}

// Shortest rotation vector of R_goal R_toolᵀ, with normalized quaternion.
function rotvec(goal,R){
  const m=goal.map(row=>vec(3,j=>dot(row,R.subarray(3*j,3*j+3))))
  const diag=[m[0][0],m[1][1],m[2][2]]
  const trace=diag[0]+diag[1]+diag[2]
  const i=[...diag,trace].indexOf(Math.max(...diag,trace))
  let q=[]
  if(i===3)q=[m[2][1]-m[1][2],m[0][2]-m[2][0],m[1][0]-m[0][1],1+trace]
  else{
    const j=(i+1)%3,k=(i+2)%3
    q[i]=1-trace+2*m[i][i];q[j]=m[i][j]+m[j][i];q[k]=m[i][k]+m[k][i];q[3]=m[k][j]-m[j][k]
  }
  const r=norm(q.slice(0,3))
  const scale=r>1e-12?2*Math.atan2(r,Math.abs(q[3]))/r:2/norm(q)
  return q.slice(0,3).map(x=>x*(q[3]<0?-scale:scale))
}

// The route routine fixes bend=0 on its first attempt. Retain the envelope
// calculation, the guard against incidentally claiming a different target,
// and 19 interior collision checks per leg of the path.
function encounter(w){
  // Read the contact that MuJoCo just returned. A positive gap can stop
  // this proposal within the planning margin, without actual penetration.
  const depth=w.api.impact(),s=w.scratch
  return {depth,ids:Array.from(s.slice(0,2)),point:Array.from(s.slice(2,5)),normal:Array.from(s.slice(5,8))}
}
function firstRoute(w,a,x,y,emit){
  const {p,api,site,basis}=w
  const tip=p.tip[a], span=y.map((v,j)=>v-x[j])
  let speed,reach=0
  for(let n=1;n<=54;n++){
    speed=vec(n,i=>Math.min(Math.min(i+1,n-i)*p.amax*p.dt,p.vmax)*p.dt*.9999)
    reach=speed.reduce((s,z)=>s+z,0)
    if(reach>=absMax(span))break
  }
  const ratio=span.map(d=>d/reach),line=[],bow=[]
  let run=0,offset=0
  speed.forEach((v,i)=>{
    run+=v
    offset+=clip(.07999*((speed.length-1)/2-i),-v,v)
    line.push(x.map((x0,j)=>x0+run*ratio[j]))
    bow.push(ratio.map(r=>offset*(1-Math.abs(r))))
  })
  const bend=x.map((_,j)=>{
    const lo=Math.max(-1,...line.map((row,i)=>(p.lower[a][j]-row[j])/Math.max(1e-10,bow[i][j])))
    const hi=Math.min(1,...line.map((row,i)=>(p.upper[a][j]-row[j])/Math.max(1e-10,bow[i][j])))
    return clip(0,lo,hi)
  })
  const path=[x,...line.map((row,i)=>row.map((v,j)=>v+bow[i][j]*bend[j]))]
  path[path.length-1]=y
  emit('envelope',{length:path.length,reach})
  let coarse=0,fine=0
  for(let i=path.length-2;i>0;i--){
    move(w,a,path[i]);coarse++
    const c=api.contact()
    let reason=c?'contact':null,early=-1
    if(!c)for(let t=0;t<p.target_pos.length;t++){
      const d=p.target_pos[t].map((v,j)=>site[3*tip+j]-v)
      if(dot(d,d)>=(p.pos_tol+.00002)**2)continue
      let trace=0
      for(let k=0;k<9;k++)trace+=p.target_rot[t][Math.floor(k/3)][k%3]*basis[9*tip+k]
      if(trace>2.9317){early=t;reason='early';break}
    }
    if(reason){
      const impact=c?encounter(w):null
      emit('coarse',{coarse,reason,impact,early})
      return {coarse,fine,path:null,reason,blocked:path[i],at:i,impact,early}
    }
  }
  emit('coarse',{coarse})
  for(let j=1;j<20;j++){
    for(let i=1;i<path.length;i++){
      const q=path[i-1].map((x0,k)=>x0+(path[i][k]-x0)*j/20)
      move(w,a,q);fine++
      if(api.contact()&&api.depth()<1){
        const impact=encounter(w)
        emit('interior',{fine,reason:'interior',impact})
        return {coarse,fine,path:null,reason:'interior',blocked:q,at:i-1+j/20,impact}
      }
    }
  }
  emit('interior',{fine})
  return {coarse,fine,path,reason:'pass'}
}

export function sample(w,sieve,t,a){
  const {p,api,scratch,basis,site,pose}=w
  const siteid=p.tip[a],col=p.qadr[a][0]
  const dist=sieve.dist[t][a]
  const iterations=[],begin=[]
  const result={t,a,dist,iterations,begin,solved:false,reason:'reach',path:null}
  const home=p.qadr[a].map(i=>p.qpos[i])
  pose(p.qpos)
  try{
    let margin=api.margin(.002)
    while(api.contact()&&margin>1e-5)margin=api.margin(margin/2)
    result.margin=margin
    begin.push({id:'wrist',local:sieve.local[a]},{id:'reach',dist},{id:'margin',margin},{id:'filter',dist})
    if(dist>=.902)return result
    let q=home
    for(let k=0;k<32;k++){
      const visits=[],emit=(id,data={})=>visits.push({id,...data})
      const it={q,k,visits}
      iterations.push(it)
      move(w,a,q)
      emit('seed',{q})
      const gap=vec(3,j=>p.target_pos[t][j]-site[3*siteid+j])
      const turn=rotvec(p.target_rot[t],basis.subarray(siteid*9,siteid*9+9))
      it.metres=norm(gap);it.angle=norm(turn)
      const x=it.metres/p.pos_tol,y=it.angle/p.ang_tol
      emit('gap',{gap});emit('turn',{turn});emit('errors',{x,y})
      api.jacobian(col,siteid)
      const J=vec(6,i=>Array.from(scratch.slice(7*i,7*i+7),x=>i>=3?x*.15:x))
      emit('jac',{max:absMax(J.flat())})
      const err=[...gap.map(v=>v*Math.max(.001,1-.992/(x+1e-8))),...turn.map(v=>v*Math.max(.001,1-.992/(y+1e-8))*.15)]
      emit('weight',{norm:norm(err)})
      if(Math.max(x,y)<2){
        for(const [r,v] of [[0,gap],[3,turn]]){
          const proj=vec(7,j=>dot(v,vec(3,i=>J[r+i][j]))/(dot(v,v)+1e-12))
          for(let i=0;i<3;i++)for(let j=0;j<7;j++){
            const f=v[i]*proj[j]
            J[r+i][j]=f+(J[r+i][j]-f)*.19
          }
        }
        emit('project')
        const contacts=api.contact()
        it.contacts=contacts
        if(contacts)it.impact=encounter(w)
        emit('near',{contacts})
        if(!contacts&&Math.max(x,y)<.999){
          result.solved=true
          emit('accept',{q})
          Object.assign(result,firstRoute(w,a,home,q,emit))
          return result
        }
        for(let c=0;c<contacts;c++){
          const d=api.normal(col,c)
          J.push(Array.from(scratch.slice(0,7)))
          err.push(.0012+margin-d)
          emit('normal',{d})
        }
      }
      for(let i=0;i<7;i++){
        for(let j=0;j<7;j++)scratch[i*7+j]=J.reduce((s,row)=>s+row[i]*row[j],0)+(i===j?.0005:0)
        scratch[49+i]=-J.reduce((s,row,k)=>s+row[i]*err[k],0)
        scratch[56+i]=p.lower[a][i]-q[i]
        scratch[63+i]=p.upper[a][i]-q[i]
      }
      emit('matrix',{rows:J.length})
      const free=api.box()
      const step=Array.from(scratch.slice(70,77)),scale=Math.max(1,absMax(step))
      emit('box',{free,step})
      q=q.map((v,j)=>v+step[j]/scale)
      emit('update',{scale,q})
    }
    result.reason='budget'
    return result
  }finally{
    api.margin(0);pose(p.qpos)
  }
}
