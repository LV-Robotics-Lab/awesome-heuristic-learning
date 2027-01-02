// run.py baseline_one, using the supplied cuArms time stamps and RoboBallet meshes.
// This is the published comparison check. It does not run cuArms or test its spheres.
import {hashes} from './cell.mjs'

export async function decode(bytes,descriptor){
  if(await hashes(bytes)!==descriptor.sha)throw Error('Invalid cuArms input')
  const rows=bytes.length/(57*8),raw=new Uint8Array(bytes.length)
  for(let i=0;i<456;i++)for(let j=0;j<rows;j++)raw[j*456+i]=bytes[i*rows+j]
  const wire=new Float64Array(raw.buffer)
  return {start:wire.slice(50,57),samples:wire.subarray(57),bases:descriptor.bases}
}

export function restartReference(world,source){
  const {p,pose,x}=world
  pose(p.qpos)
  const r=p.arms.map(name=>3*p.names.indexOf(name))
  const order=source.bases.map(([a,b,c])=>{
    const ds=r.map(j=>Math.hypot(x[j]-a,x[j+1]-b,x[j+2]-c))
    return ds.indexOf(Math.min(...ds))
  })
  if(new Set(order).size!==8)throw Error('Mismatched robot bases')
  const {samples}=source
  const finish=samples[samples.length-57]
  return {world,p,order,samples,start:source.start,finish,stop:Math.floor((finish+1e-9)/.001),
    at:-1,knots:samples.length/57,k:1,q:new Float64Array(p.qpos),
    contactBins:new Set(),depth:0,peak:null,contacts:0,samplesNear:0,accepted:0,
    hold:new Float64Array(320).fill(-.001),owner:new Int8Array(40).fill(-1),
    valid:new Uint8Array(40),current:null,done:false,visits:[]}
}

export function millisecond(s,trace=true){
  if(s.done)return
  const {p,samples:plan,world:{pose,site,basis,api,scratch},hold,owner,order}=s
  const time=++s.at*.001
  const calls=trace?[]:null
  while(plan[s.k*57]<=time&&s.k<s.knots-1)s.k++
  const k=s.k,prev=(k-1)*57
  calls?.push({id:'time',k,time})
  const f=Math.max(0,Math.min(1,(time-plan[prev])/Math.max(1e-9,plan[prev+57]-plan[prev])))
  calls?.push({id:'fraction',f})
  for(let i=0;i<8;i++){
    const row=p.qadr[order[i]]
    for(let j=0;j<7;j++){
      const at=prev+1+i*7+j
      s.q[row[j]]=plan[at]*(1-f)+plan[at+57]*f
    }
  }
  calls?.push({id:'interpolate',q:s.q,order})
  pose(s.q)
  calls?.push({id:'forward',tip:Array.from(p.tip,i=>Array.from(site.subarray(3*i,3*i+3)))})
  const n=api.contact(),depth=api.impact()
  s.current=null;s.dist=depth
  calls?.push({id:'mesh',n,depth})
  if(depth<=0){
    const bin=Math.trunc(time/.1)
    s.contacts++;s.contactBins.add(bin)
    const ids=Array.from(scratch.slice(0,2))
    const point=Array.from(scratch.slice(2,5)),normal=Array.from(scratch.slice(5,8))
    s.current={ids,point,normal,depth,at:s.at}
    if(depth<s.depth||!s.peak){s.peak=s.current;s.depth=depth}
    calls?.push({id:'touch',bin,ids,point})
  }
  const threshold=1+2*Math.cos(p.ang_tol)
  const current=new Int8Array(40).fill(-1)
  let count=0,oriented=0,held=0
  for(let a=0;a<8;a++){
    const i=p.tip[a],x=site[3*i],y=site[3*i+1],z=site[3*i+2]
    for(let t=0;t<40;t++){
      const m=40*a+t,pos=p.target_pos[t],dx=x-pos[0],dy=y-pos[1],dz=z-pos[2]
      if(dx*dx+dy*dy+dz*dz>=p.pos_tol*p.pos_tol){hold[m]=-.001;continue}
      count++
      const rot=p.target_rot[t]
      let cos=0
      for(let j=0;j<9;j++)cos+=rot[Math.floor(j/3)][j%3]*basis[i*9+j]
      if(cos<=threshold){hold[m]=-.001;continue}
      oriented++
      hold[m]+=.001
      current[t]=a
      if(hold[m]>=.4995&&!s.valid[t]){
        s.valid[t]=1;owner[t]=a
        s.accepted++;held++
      }
    }
  }
  for(let t=0;t<40;t++)if(!s.valid[t])owner[t]=current[t]
  calls?.push({id:'nearby',count},{id:'orient',oriented},{id:'clock',hold},{id:'reached',held,n:s.accepted})
  s.done=s.at>=s.stop
  if(s.done){
    let err=0
    for(const start of [0,plan.length-57]){
      for(let i=0;i<56;i++)err=Math.max(err,Math.abs(plan[start+1+i]-s.start[i%7]))
    }
    s.report={episode:Number(p.key.slice(6)),solved:s.accepted,home:err<.001,
      makespan_s:+s.finish.toFixed(2),steps_with_contact:s.contactBins.size,deepest_mm:+(-s.depth*1000).toFixed(2)}
    calls?.push({id:'baseline',...s.report})
  }
  if(trace)s.visits=calls
}
