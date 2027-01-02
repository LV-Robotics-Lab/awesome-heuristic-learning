import {restart,advance} from './cell.mjs'
import {candidates,sample} from './proposal.mjs'
import {restartReference,millisecond} from './reference.mjs'

export const refMode='cuarms',ikMode='proposal'
const active=(ops,ids)=>{for(const id of ids){const n=ops.findLastIndex(e=>e.id===id);if(n>=0)return n}return ops.length-1}
const tips=w=>w.p.tip.map(i=>Array.from(w.site.slice(i*3,i*3+3)))
const pose=(p,a,q)=>{const copy=p.qpos.slice();copy.splice(p.qadr[a][0],7,...q);return copy}

function tracePlan(world,policy,meta){
  const s=restart(world,policy),frames=[]
  const capture=()=>{
    const visits=s.visits
    const op=active(visits,['result','coast',...(s.stopping?['stop']:[]),'freeze','dock','dwell','joint'])
    const last=frames.at(-1)
    const before=last&&{q:last.q,v:last.v,owner:last.owner,failed:last.failed,valid:last.valid,accepted:last.accepted,
      seconds:last.seconds,wait:last.wait,samples:last.samples,contacts:last.contacts,autopark:last.autopark}
    const scene={q:s.q,owner:s.owner.slice(),failed:s.failed.slice(),valid:s.valid.slice(),accepted:s.accepted,seconds:s.tick*s.p.dt}
    const frame={...scene,before,visits,op,tip:tips(world),tick:s.tick,held:s.held||[],autopark:s.autopark||[],
      commands:s.commands,wait:s.wait.slice(),v:s.v,claimed:s.claimed||[],nearest:s.nearest||[],contacts:s.fine,
      samples:s.samples,lastMotion:s.lastMotion,report:s.report,done:s.done,settles:s.settles}
    frames.push(frame)
  }
  capture()
  return {
    period:100,delta:1,kind:'plan',
    // The slider uses the length of a verified run. All transitions, scores and
    // the end condition come from the current run.
    get limit(){return s.done?s.tick:Math.max(meta.ticks[policy],s.tick+1)},
    at(i){
      while(s.tick<i&&!s.done){advance(s);capture()}
      return frames[Math.min(i,s.tick)]
    },
    trail(i,a){return frames.slice(Math.max(0,i-8),i).map(frame=>frame.tip[a])},
    fragment(frame,n){
      const prev=frame.before
      if(!prev||n===frame.visits.length-1)return frame
      const ran=id=>frame.visits.some((e,i)=>e.id===id&&i<=n)
      const shown={...frame,...prev}
      if(ran('accel')||ran('settle'))shown.v=frame.v
      if(ran('dock'))shown.autopark=frame.autopark
      if(ran('locked'))shown.wait=prev.wait.map(steps=>Math.max(0,steps-1))
      if(ran('joint')||ran('coast')){
        shown.q=frame.q
        shown.seconds=frame.seconds
      }
      if(ran('freeze')){
        shown.owner=frame.owner
        shown.wait=frame.wait
      }
      if(ran('dwell')){
        shown.valid=frame.valid
        shown.failed=frame.failed
        shown.accepted=frame.accepted
      }
      if(ran('sweep')){
        shown.contacts=frame.contacts
        shown.samples=frame.samples
      }
      return shown
    }
  }
}

function reference(world,source){
  let s=restartReference(world,source)
  const checkpoints=new Map(),batch=250
  const save=()=>({...s,hold:s.hold.slice(),q:s.q.slice(),valid:s.valid.slice(),owner:s.owner.slice(),contactBins:new Set(s.contactBins)})
  let before
  function at(index){
    const i=Math.min(index,s.stop)
    if(i<s.at){
      const saved=checkpoints.get(Math.floor(i/batch)*batch)
      // Restore the beginning of a block. Re-evaluate its first sample as
      // well so there are fresh line values even at an exact checkpoint.
      if(saved){s=saved;s=save()}
      else s=restartReference(world,source)
    }
    while(s.at<i){
      if((s.at+1)%batch===0)checkpoints.set(s.at+1,save())
      if(s.at+1===i)before={
        q:s.q.slice(),owner:s.owner.slice(),valid:s.valid.slice(),current:s.current,
        seconds:Math.max(0,s.at)*.001,accepted:s.accepted,contactMS:s.contacts,
        depth:s.depth,contacts:s.contactBins.size
      }
      millisecond(s,s.at+1===i)
    }
    const op=active(s.visits,['baseline','touch','reached','interpolate'])
    return {before,tick:s.at,seconds:s.at*.001,visits:s.visits,op:s.current||s.done||s.visits.at(-1)?.held?op:2,
      q:s.q,valid:s.valid,owner:s.owner,accepted:s.accepted,contacts:s.contactBins.size,contactMS:s.contacts,
      current:s.current,peak:s.peak,depth:s.depth,report:s.report,done:s.done}
  }
  return {
    limit:s.stop,delta:1,period:1,kind:'reference',at,
    trail(){return []},
    fragment(frame,n){
      if(n===frame.visits.length-1)return frame
      const prev=frame.before
      if(n<2)return {...frame,...prev}
      const shown={...frame,...prev,q:frame.q,seconds:frame.seconds,current:null}
      if(n>=4)shown.current=frame.current
      if(n>=5)Object.assign(shown,{contacts:frame.contacts,contactMS:frame.contactMS,depth:frame.depth})
      if(frame.visits.slice(0,n+1).some(e=>e.id==='reached')){
        Object.assign(shown,{owner:frame.owner,valid:frame.valid,accepted:frame.accepted})
      }
      return shown
    }
  }
}

function preview(world,t,a,sieve){
  const {p}=world
  const probe=sample(world,sieve,t,a)
  const goal={t,a,dist:probe.dist}
  const frames=[{tick:0,q:p.qpos,visits:probe.begin,op:probe.begin.length-1,goal}]
  for(const i of probe.iterations){
    const visits=i.visits
    const op=active(visits,['interior','coarse','accept','normal','box','turn'])
    const q=pose(p,a,i.q)
    frames.push({tick:frames.length,q,visits,op,goal,i})
  }
  const last=frames.at(-1)
  last.done=true;last.reason=probe.reason
  // A returned route contains the home pose and the solved pose. The orange
  // polyline below only connects the tool poses on that verified route.
  const path=probe.path?.map(q=>{
    world.pose(pose(p,a,q));return Array.from(world.site.slice(3*p.tip[a],3*p.tip[a]+3))
  })
  world.pose(p.qpos)
  return {
    limit:frames.length-1,delta:1,period:440,kind:'proposal',probe,
    at(i){return frames[i]},
    trail(i,a,n){return frames[i].done&&path&&n===frames[i].visits.length-1?path:[]},
    fragment(frame,n){
      if(frame.done&&probe.blocked){
        const blocked=frame.visits.findIndex(e=>e.reason)
        if(blocked>=0&&n>=blocked)return {...frame,q:pose(p,a,probe.blocked),blocked:true,current:probe.impact}
      }
      if(frame.i?.impact&&frame.visits.slice(0,n+1).some(e=>e.id==='near'))return {...frame,current:frame.i.impact}
      return frame
    }
  }
}
export function timeline({world,policy,meta,source,t,a,sieve}){
  return policy===ikMode?preview(world,t,a,sieve||candidates(world)):
    policy===refMode?reference(world,source):tracePlan(world,policy,meta)
}
