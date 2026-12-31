// Derived from Copula Lab, 2026, MIT. See ../NOTICE.md.
// Recreate with tools/copula-stack/prepare.py.
import {invoke,nested} from '../../../calls.js'
import {Eye} from '../original/vision.js'
import {sideSlope} from '../original/letter-recovery.js'

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const home=m=>!m.queue.length&&['ready','return','recover','done'].includes(m.phase)

// Use a free part of the table if the target is itself on the pile.
// Reserve room for the other letters, including their final placements.
function temporarySpot(i,points,goals){
  const sign=points[i][0]<0?-1:1
  for(const side of [sign,-sign]){
    for(const x of [.20,.09,.25,.145,.025]){
      for(const y of [.018,.067,-.018]){
        const spot=[side*x,y]
        if([...points,...goals].every(p=>!p||distance(p,spot)>.097))return spot
      }
    }
  }
}

// When two pieces touch on the table, move the one that has farther
// to go first if its slot is free. This avoids pushing a nearly aligned
// neighbour off its mark when the fingers descend between the two.
function separateNeighbours(points,goals){
  const offset=points.map((p,i)=>distance(p,goals[i]))
  return points.findIndex((p,i)=>
    points.some((q,j)=>i!==j&&distance(p,q)<.09&&offset[j]>.006&&offset[i]>offset[j]+.015)&&
    points.every((q,j)=>i===j||distance(q,goals[i])>.076))
}

// Only plan with a clear view after the arm has returned. While the arm
// is moving it often hides its own target, so keep the in-flight track.
const P=[9,9,9,10,26,26], D=[.22,.28,.16,.03,.10,.045]
const F=[.0625,.0625,.0625,.125,.15,.15]
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])


export function* observe({top,left,right},log){
    if(!this.atHome){
      const ok=invoke('Eye.observe',()=>Eye.prototype.observe.call(this,top))||!!this.pick
      yield log('track',this.visible,.05)
      return ok
    }
    const m=this.policy
    this.lastView=this.frames+1
    if(this.pick){
      m.g=this.goals
      m.i=this.pick.i
      this.pick=null
    }
    this.xy.fill(0)
    this.rot.fill(0)
    yield log('clear',this.lastView,.085)
    const complete=invoke('Eye.observe',()=>Eye.prototype.observe.call(this,top))
    yield log('top',this.visible,.14)
    const points=this.xy
    if(!this.visible&&this.frames===1)return false
    const near=points.some((p,i)=>p&&points.some((q,j)=>q&&i!==j&&distance(p,q)<.076))
    yield log("near",[complete,near,this.miss?.count||0],.09)
    let upper
    if(!complete||near||this.miss){
      // The oblique RGB views are registered on the plane of a single
      // letter's tags. A shift of 6 mm corresponds to 10 mm of elevation.
      for(const [frame,sign] of [[left,-1],[right,1]]){
        if(!frame)continue
        this.side.xy.fill(0)
        invoke('Eye.observe',()=>this.side.observe(frame))
        const shifts=[]
        yield log('side',[sign,this.side.visible],.085)
        points.forEach((p,i)=>{
          const q=this.side.xy[i]
          if(!p||!q||Math.abs(p[1]-q[1])>.002)return
          const dz=sign*(p[0]-q[0])/sideSlope
          shifts.push({i,dx:(p[0]-q[0])*1000,dz:dz*1000})
          if(dz>.005&&dz<.026&&(!upper||dz>upper.dz))upper={i,dz}
        })
        yield log('parallax',[sign,shifts,upper],.14)
      }
    }
    const miss=this.miss,p=miss&&points[miss.i]
    if(miss&&(!p||distance(p,miss.p)>.005||Math.abs(this.rot[miss.i][0]-miss.cos)>.04))this.miss=null
    if((!complete&&!upper)||this.miss?.count>=2){
      this.waiting=this.miss?'Move the blocked letter to retry':'Separate the letters to reveal the dots'
      m.phase='recover'
      yield log('wait',this.waiting,.12,true)
      return true
    }
    this.waiting=null
    if(upper){
      const {i,dz}=upper
      const goal=this.goals[i]
      const park=points.some(p=>p&&distance(p,goal)<.076)
      yield log('upper',[i,dz,park],.25,true)
      const place=park?invoke('temporarySpot',()=>temporarySpot(i,points,this.goals)):goal
      yield log('dest',[i,place,park],.22)
      if(!place){this.waiting='Make room beside the letters';m.phase='recover';yield log('wait',this.waiting,.12,true);return true}
      this.pick={i,dz,park}
      m.g=[[place[0],place[1],...goal.slice(2)]]
      m.i=-1
      this.events.push(this.pick)
      yield log('pick',[i,dz],.20)
    }else{
      const i=invoke('separateNeighbours',()=>separateNeighbours(points,this.goals))
      yield log('separate',i,i>=0?.25:.06,i>=0)
      if(i>=0){
        this.pick={i,dz:0}
        m.g=[this.goals[i]]
        m.i=-1
        yield log('first',i,.10)
      }
    }
    return true
  }

function* step(q,v,p,M,log) {
    const s=this
    if(s.task=='j' && ['approach','lower','grasp'].includes(s.phase)
        && (dist(p[s.i],s.src)>.013 || (s.phase==='grasp'&&s.n===1&&q[s.arm*8+6]<.002))) {
      s.queue=[['recover',350,s.home[s.arm],.035]]
      if(s.phase!='approach') s.queue.unshift(['recover',200,s.above,.035])
      s.n=0
      yield log('retry',s.i,.21,true)
    }
    if(!s.queue.length && s.phase=='lift'){
      invoke('Policy.finish',()=>s.finish(p))
      yield log('transfer',s.queue[0][1],.15,true)
    }
    if(!s.queue.length && (s.i+1<s.g.length || s.task=='j')){
      invoke('Policy.plan',()=>s.plan(p,M))
      yield log('plan',[s.arm,s.queue.length],s.queue.length?.15:0,!!s.queue.length)
    }
    const old=s.q.slice()
    if(s.queue.length) {
      const [phase,n,d,f]=s.queue[0]
      if(!s.n) {
        s.start=old
        s.n=n
        yield log('begin',[phase,s.arm,n,f],phase==='recover'&&n===1?0:.13,n>1)
      }
      s.phase=phase
      const r=--s.n/n
      for(let j=0;j<2;j++) if(s.arm<0 || s.arm==j) {
        const target=s.arm<0?d[j]:d
        s.q[j]=target.map((a,k)=>a+(s.start[j][k]-a)*r*r*(3-2*r))
        s.f[j]=f
      }
      if(!s.n)s.queue.shift()
      yield log('smooth',[s.phase,s.n,r])
    } else s.phase='done'
    const ctrl=[]
    for(let j=0;j<2;j++) {
      s.q[j].forEach((a,k)=>{
        const u=(a-old[j][k])*500
        ctrl.push(a+P[k]*(a-q[8*j+k])+D[k]*(u-v[8*j+k])+F[k]*u)
      })
      ctrl.push(s.f[j])
    }
    yield log('feedback',[ctrl[0],ctrl[7]])
    return ctrl
  }
function* control(q,v,log){
    const m=this.policy
    if(this.waiting){
      // Keep the grippers open at home and recheck the image periodically.
      m.queue=[['recover',1,m.home,.035]]
      m.arm=-1
      yield log('hold',q[6])
    }
    if(m.phase==='grasp'&&m.n===1){
      const i=this.index
      if(q[8*m.arm+6]<.002){
        const count=this.miss?.i===i?this.miss.count+1:1
        this.miss={i,p:this.xy[i],cos:this.rot[i][0],count}
      }else this.miss=null
      yield log('finger',[i,q[8*m.arm+6],this.miss?.count||0],.20,true)
    }
    if(this.pick){
      const {i,dz}=this.pick
      const [x,y,z]=this.xy[i]
      yield log('correct',[i,z,dz])
      return yield* nested('Policy.step',step.call(m,q,v,[[x,y,z+dz]],[this.rot[i]],log))
    }
    return yield* nested('Policy.step',step.call(m,q,v,this.xy,this.rot,log))
  }
export function* advance(log,single){
    const ticks=1,initialCount=this.count
    const d=this.data,agent=this.policy
    for(let t=0;t<ticks;t++) {
      if(this.done) break
      if(this.count===this.auto) this.kick()
      if(this.blocks) {
        invoke('Simulation.disturb',()=>this.disturb())
        if(this.drag)yield log('push',[this.drag.i,...d.xfrc_applied.slice((19+this.drag.i)*6,(19+this.drag.i)*6+2)])
      }
      if(this.rgb) {
        const needed=invoke('needsFrame',()=>this.eye.needsFrame(this.count))
        yield log('need',[this.count,needed])
        if(needed){
          const pixels=invoke('readFrame',()=>this.readFrame())
          yield log('capture',single?1:pixels.left?3:1,this.count===0?.22:.035)
          let ok
          if(single){
            ok=invoke('agent.observe',()=>this.eye.observe(pixels))
            yield log('oldObservation',this.eye.visible,.09)
          }else ok=yield* nested('LetterEye.observe',observe.call(this.eye,pixels,log))
          if(!ok){
            this.failed='Markers obscured'
            yield log('reject',this.failed,.05,true)
            break
          }
        }
        // Only robot proprioception crosses this boundary. The object part
        // of qpos / qvel and all scored poses stay on the simulator side.
        const q=d.qpos.slice(0,16),v=d.qvel.slice(0,16)
        yield log('joints',[q[6],q[14]])
        let command
        if(single){
          const old=agent.phase
          const gap=this.eye.d.h>=0?q[this.eye.d.h*8+6]:0
          command=invoke('agent.control',()=>this.eye.control(q,v))
          const phase=agent.phase
          yield log('oldCommand',[old,phase,agent.i,gap],old!==phase?.18:0,old!==phase)
        }else command=yield* nested('LetterEye.control',control.call(this.eye,q,v,log))
        invoke('ctrl.set',()=>d.ctrl.set(command))
        yield log('write',[command[6],command[13]])
      } else d.ctrl.set(agent.step(d.qpos,d.qvel,this.p,this.M))
      invoke('mj_step',()=>this.mj.mj_step(this.model,d))
      this.count++
      if(this.count>=this.limit)this.failed="Time limit"
      this.time=d.time
      this.doneTicks=agent.phase==='done'?this.doneTicks+1:0
      if(!d.qpos.every(Number.isFinite)||!d.qvel.every(Number.isFinite)||!d.qacc.every(Number.isFinite))
        throw new Error('Non-finite physics state')
    }
    invoke('Simulation.advance(0)',()=>this.advance(0))
    if(this.count>initialCount)yield log('physics',[this.time,d.ncon,this.doneTicks],.002)
}
