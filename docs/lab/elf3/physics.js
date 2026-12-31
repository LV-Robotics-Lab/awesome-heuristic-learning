// A synchronous bridge between the two separate WebAssembly memories.
// Only arrays accessed by the original evaluator cross the boundary.
// All integration, constraint solves and contact wrenches stay in MuJoCo.
import init from '../vendor/mj311full/init.js';
import {exact} from '../jepa2265/simulation.js';

export async function engine(signal){
  const url=new URL('../vendor/mj311full/mujoco.bin',import.meta.url);
  const response=await fetch(url,{signal});
  if(!response.ok||!response.body)throw Error('ELF3 MuJoCo HTTP '+response.status);
  const bytes=await exact(response.body.pipeThrough(new DecompressionStream('gzip')),
    10117577,'1e3ba4ae1f4dfb4f918314dc472b253d5a00ed61abd59a5a91f6994c882ad560');
  const mj=await init({wasmBinary:bytes.buffer});
  if(mj.mj_versionString()!=='3.11.0')throw Error('Expected MuJoCo 3.11.0');
  return mj;
}

const editable=['body_mass','body_inertia','body_ipos','geom_quat','geom_friction','geom_pos',
  'geom_sameframe','dof_damping','dof_frictionloss','actuator_ctrlrange','jnt_actfrcrange'];
const readOnly=['geom_bodyid','geom_size','geom_priority','jnt_range','actuator_gear','actuator_trnid'];
const fromBytes=bytes=>new TextDecoder().decode(bytes);
export function plant(mj,py,xml,onstep){
  const model=mj.MjModel.from_xml_string(xml),data=new mj.MjData(model);
  const m=model,d=data;
  if(m.nq!==38||m.nv!==37||m.nu!==31||m.ngeom!==77||m.nbody!==33||m.nsensordata!==10||m.njnt!==32)
    throw Error('Unexpected ELF3 body layout');
  const names=kind=>Array.from(m['name_'+kind+'adr'],i=>fromBytes(m.names.subarray(i,m.names.indexOf(0,i))));
  const field=(n,fn,property)=>Array.from({length:n},(_,i)=>{
    const accessor=fn(i);
    try{return accessor[property]}finally{accessor.delete()}
  });
  const cfg={nq:m.nq,nu:m.nu,nv:m.nv,ncam:m.ncam,nsensor:m.nsensor,nbody:m.nbody,ngeom:m.ngeom,
    opt:{integrator:m.opt.integrator,timestep:m.opt.timestep,disableflags:m.opt.disableflags,cone:m.opt.cone},
    geoms:names('geom'),joints:names('jnt'),bodies:names('body'),sensors:names('sensor'),
    sensor_adr:Array.from(m.sensor_adr),sensor_dim:Array.from(m.sensor_dim),
    jnt_limited:field(m.njnt,i=>m.jnt(i),'limited'),
    actuator_ctrllimited:field(m.nu,i=>m.actuator(i),'ctrllimited')};
  // The Embind 3.11.0 bulk bool array lacks a memory_view<bool> binding.
  // The pinned file uses autolimits and explicit actuatorfrcrange on each
  // hinge. Check this against the compiler's actual non-degenerate ranges.
  if(/autolimits\s*=\s*["']false|actuatorfrclimited\s*=/.test(xml)||
      (xml.match(/\bactuatorfrcrange\s*=/g)||[]).length!==31)throw Error('Unexpected joint force limits');
  cfg.jnt_actfrclimited=Array.from({length:m.njnt},(_,i)=>m.jnt_actfrcrange[2*i+1]>m.jnt_actfrcrange[2*i]);
  for(const k of [...editable,...readOnly])cfg[k]=Array.from(m[k]);
  const q=new mj.DoubleBuffer(4),wrench=new mj.DoubleBuffer(6);
  const mem=(address,n)=>new Float64Array(py._module.HEAPU8.buffer,address,n);
  // Python allocates each array once and supplies its current heap address.
  let addresses;
  const pull=k=>{const a=d[k];mem(addresses[k],a.length).set(a)};
  const push=k=>{const a=d[k];a.set(mem(addresses[k],a.length))};
  const position=['xpos','xmat','geom_xpos','geom_xmat','sensordata'];
  function contacts(){
    if(d.ncon>256)throw Error('Contact buffer exhausted');
    const a=new Int32Array(py._module.HEAPU8.buffer,addresses.contact,512);
    const cs=d.contact;
    for(let i=0;i<d.ncon;i++){
      const c=cs.get(i);
      a.set(c.geom,2*i);
      c.delete();
    }
    cs.delete();
    return d.ncon;
  }
  function contact(index){
    const cs=d.contact,c=cs.get(index);
    try{return JSON.stringify([Array.from(c.pos),Array.from(c.frame)])}finally{c.delete();cs.delete()}
  }
  const api={
    layout:()=>JSON.stringify(cfg),
    bind:args=>{addresses=JSON.parse(args)},
    config:args=>{
      const cfg=JSON.parse(args);
      m.opt.disableflags=cfg.disableflags;m.opt.timestep=cfg.timestep;
      for(const k of editable)m[k].set(cfg[k]);
      mj.mj_setConst(m,d);
    },
    reset:()=>{mj.mj_resetData(m,d);pull('qpos');pull('qvel');pull('ctrl');pull('xfrc_applied')},
    forward:()=>{
      push('qpos');push('qvel');push('ctrl');push('xfrc_applied');mj.mj_forward(m,d);
      for(const k of position)pull(k);
      return contacts();
    },
    before:()=>{
      // Controls.key('M') writes the sole and floor coefficients directly.
      m.geom_friction.set(mem(addresses.mu,m.geom_friction.length));
      mj.mj_step1(m,d);
      for(const k of position)pull(k);
      return contacts();
    },
    after:()=>{
      push('ctrl');push('xfrc_applied');mj.mj_step2(m,d);
      pull('qpos');pull('qvel');pull('sensordata');
      onstep?.(d);
    },
    external:()=>{mj.mj_rnePostConstraint(m,d);pull('cfrc_ext')},
    contact,
    force:(index,out)=>{mj.mj_contactForce(m,d,index,wrench);mem(out,6).set(wrench.GetView())},
    angles:(result,addr,order)=>{mj.mju_euler2Quat(q,Array.from(mem(addr,3)),order);mem(result,4).set(q.GetView())},
    product:(result,a,b)=>{
      mj.mju_mulQuat(q,Array.from(mem(a,4)),Array.from(mem(b,4)));mem(result,4).set(q.GetView());
    }
  };
  const close=()=>{wrench.delete();q.delete();data.delete();model.delete()};
  return {mj,model,data,cfg,api,close};
}
