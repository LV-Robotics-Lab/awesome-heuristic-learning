// Make It Miss © 2026 Misakago and contributors, Apache-2.0 (see LICENSE.txt, NOTICE.txt).
// Modified for this gallery. Local imports, optional software camera and live generator stops replace archive capture.
import {invoke} from '../calls.js'

import {Sensor} from './sensor.js'
import {CpuSensor} from './cpu.js'
const xyz=(a,i)=>[a[i],a[i+1],a[i+2]]

/** MuJoCo's null mj_id2name result is not a string in C. Read the model
 * name table directly so anonymous decorative geoms always keep name "". */
export function describe(mj,m,dt){
  const names=m.names
  const decoder=new TextDecoder()
  const name=(i)=>i<0?'':decoder.decode(names.subarray(i,names.indexOf(0,i)))
  const bodies=Array.from({length:m.nbody},(_,i)=>name(m.name_bodyadr[i]))
  const types={0:'plane',2:'sphere',3:'capsule',4:'ellipsoid',5:'cylinder',6:'box'}
  const geoms=Array.from({length:m.ngeom},(_,i)=>{
    const type=types[m.geom_type[i]]
    if(!type)throw Error('Unsupported MuJoCo primitive '+m.geom_type[i])
    const index=m.geom_matid[i],raw=m.geom_rgba.subarray(i*4,i*4+4)
    const rgba=Array.from(index>=0&&raw[0]===.5&&raw[1]===.5&&raw[2]===.5&&raw[3]===1
      ?m.mat_rgba.subarray(index*4,index*4+4):raw)
    const [w,x,y,z]=m.geom_quat.subarray(i*4,i*4+4)
    const mat=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
      2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
      2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]
    return {body:m.geom_bodyid[i],name:name(m.name_geomadr[i]),type,size:xyz(m.geom_size,3*i),
      pos:xyz(m.geom_pos,3*i),mat,rgba}
  })
  return {bodies,geoms,timestep:dt,mujoco:mj.mj_versionString(),frames:0,frames_sha256:'',meta:{}}
}

export {WIDTH,HEIGHT} from './sensor.js'
export const HOME=[[.245,.16,.17,0,.106,0],[0,.196,.020,0,.106,0]]
const channels=[[0,1,2,3,5,4,4],[0,1,2,3,4,4]]

// Python's round ties to even. The servo uses tick counts, never wall time.
function round(x){
  const n=Math.floor(x)
  return x-n===.5?n+n%2:Math.round(x)
}

export function createLive(mj,xml,options={}){

  const m=mj.MjModel.from_xml_string(xml)
  try{
    const d=new mj.MjData(m)
    try{return new Live(mj,m,d,options)}
    catch(e){d.delete();throw e}
  }catch(e){m.delete();throw e}
}

/** Host-side state. Give the policy access only to see and move.
 * No object coordinates are set during initialization or control. */
export class Live{
  dt
  start
  camera
  sensor
  get cameraBackend(){return this.sensor instanceof CpuSensor?'software':'webgl2'}
  header
  observed=-1
  targets=HOME.map(row=>[...row])
  stride
  disposed=false
  constructor(mj,m,d,options){
    this.mj=mj;this.m=m;this.d=d;this.options=options
    const opt=m.opt
    this.dt=opt.timestep
    opt.delete()
    this.stride=round(.01/this.dt)
    this.camera=mj.mj_name2id(m,mj.mjtObj.mjOBJ_CAMERA.value,'overhead')
    if(this.camera<0||m.nu!==13||this.stride<1)throw Error('Expected the five-task arm model and overhead camera')
    const i=this.camera*3,[dx,dy]=options.cameraXY??[0,0]
    m.cam_pos[i]+=dx;m.cam_pos[i+1]+=dy
    if(options.cameraYaw){
      const q=this.camera*4,a=options.cameraYaw/2,c=Math.cos(a),s=Math.sin(a)
      const [w,x,y,z]=m.cam_quat.subarray(q,q+4)
      m.cam_quat.set([c*w-s*z,c*x-s*y,c*y+s*x,c*z+s*w],q)
    }
    const vis=m.vis,head=vis.headlight
    for(let i=0;i<3;i++){
      head.ambient[i]*=options.ambient??1
      m.light_diffuse[i]*=options.light??1
    }
    head.delete();vis.delete()
    for(let i=0,n=round(.12/this.dt);i<n;i++)mj.mj_step(m,d)
    mj.mj_forward(m,d)
    this.start=d.time
    this.header=describe(mj,m,this.dt)

  }

  get elapsed(){return this.d.time-this.start}

  /** Embind contact handles are valid only for this callback. */
  contacts(visit){
    const {d}=this
    if(!d.ncon)return
    const list=d.contact
    try{
      for(let i=0;i<d.ncon;i++){
        const c=list.get(i)
        try{visit(c,i)}finally{c.delete()}
      }
    }finally{list.delete()}
  }

          notify(){
    if(this.observed===this.d.time)return
    this.observed=this.d.time
    // Keep the same pre-integration body transforms that Python exposes
    // after mj_step. Extra mj_forward calls would change the next solve.

    this.options.observe?.(this)
  }

  see=()=>{
    if(this.disposed)throw Error('Disposed simulation')
    if(!this.sensor){
      // Decide once, before any pixels or actions exist. Never retry a miss
      // or replace a camera during an episode.
      const {m,d,camera,header,options:{canvas}}=this
      if(!this.options.software&&(canvas||typeof OffscreenCanvas!=='undefined')){
        try{this.sensor=new Sensor(m,d,header,camera,canvas)}
        catch(error){
          if(canvas||!(error instanceof Error)||!/webgl|context/i.test(error.message))throw error
        }
      }
      this.sensor??=new CpuSensor(m,d,header,camera)
    }
    return invoke(this.cameraBackend==='software'?'CpuSensor.read':'Sensor.read',()=>this.sensor.read())
  };

  *move(arm,x,y,z,yaw,gap,seconds,roll=0){
    if(this.disposed)throw Error('Disposed simulation')
    if((arm!==0&&arm!==1)||![x,y,z,yaw,gap,seconds,roll].every(Number.isFinite))
      throw RangeError('Invalid arm or non-finite target')
    if(x<-.36||x>.36||y<-.29||y>.33||z<0||z>.36)throw RangeError('Outside workspace')
    if(gap<0||gap>.124||seconds<=0||Math.abs(yaw)>2*Math.PI||Math.abs(roll)>Math.PI/2+1e-8||arm&&roll!==0)
      throw RangeError('Target outside actuator limits')
    if(this.elapsed+seconds>45+1e-7)throw RangeError('Virtual time budget exceeded')
    const {m,d,mj}=this
    const n=Math.max(1,round(seconds/this.dt)),home=HOME[arm],from=this.targets[arm]
    const end=[x,y,z,yaw,gap,roll],order=channels[arm],offset=arm?7:0
    this.notify()
    for(let i=1;i<=n;i++){
      const t=i/n,w=t*t*t*(10+t*(-15+6*t)),ctrl=d.ctrl
      for(let j=0;j<order.length;j++){
        const k=order[j]
        ctrl[offset+j]=((from[k]-home[k])+(end[k]-from[k])*w)*(k===4?.5:1)
      }
      invoke('mj_step',()=>mj.mj_step(m,d))
      this.options.guard?.(this)
      if(i%this.stride===0){this.notify();yield [i,n]}
    }
    this.notify()
    this.targets[arm]=end
    if(n%this.stride)yield [n,n]
  }

  *settle(seconds=.6){
    if(this.disposed||!Number.isFinite(seconds)||seconds<0||seconds>45)throw RangeError('Invalid settling interval')
    const {mj,m,d}=this
    for(let i=0,n=round(seconds/.01);i<n;i++){
      for(let j=0;j<this.stride;j++){
        invoke('mj_step',()=>mj.mj_step(m,d))
        this.options.guard?.(this)
      }
      this.notify()
      yield [i+1,n]
    }
  }

  dispose(){
    if(this.disposed)return
    this.disposed=true
    this.sensor?.dispose()
    this.d.delete();this.m.delete()
  }
}
