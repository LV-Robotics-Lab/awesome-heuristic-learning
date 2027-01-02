import init from '../vendor/mj42/init.js';
import {local} from './source.js';
export async function simulator(){
  const gz=await local('../vendor/mj42/mujoco.bin','4735b338cf1fe708e3ebe3d73c6d3b3d2b6d4e7f0054ad222b69db58c8a70c42');
  const wasmBinary=await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo 4.2.0 required');
  const vfs=new mj.MjVFS();
  const fields=['body_mass','body_ipos','body_inertia','dof_frictionloss','geom_friction','geom_size','geom_pos','geom_quat','geom_solref'];
  let m,d,visual,meta,steps=0;
  function compile(xml){
    if(m)return meta;
    m=mj.MjModel.from_xml_string(xml,vfs);
    d=new mj.MjData(m);visual=new mj.MjData(m);
    if(m.nq!==19||m.nv!==18||m.nu!==12||m.nbody!==14||m.opt.timestep!==.002)throw Error('Unexpected Go2 model');
    function names(count,type){
      return Array.from({length:count},(_,i)=>mj.mj_id2name(m,mj.mjtObj[type].value,i)||'');
    }
    const arrays=Object.fromEntries(fields.map(k=>[k,Array.from(m[k])]));
    meta=JSON.stringify({arrays,bodies:names(m.nbody,'mjOBJ_BODY'),geoms:names(m.ngeom,'mjOBJ_GEOM'),key:[...m.key_qpos]});
    return meta;
  }
  function step(op,arr){
    const buf=arr.getBuffer('f64');
    try{
      const a=buf.data;
      if(op===0){
        let i=67;
        for(const f of fields){
          const field=m[f];field.set(a.subarray(i,i+field.length));i+=field.length;
        }
        if(i!==a.length)throw Error('Wrong physics field count');
        mj.mj_resetDataKeyframe(m,d,0);mj.mj_setConst(m,d);steps=0;
      }else{
        d.qpos.set(a.subarray(0,19));d.qvel.set(a.subarray(19,37));
        if(op===1)mj.mj_forward(m,d);
        else {d.ctrl.set(a.subarray(55,67));mj.mj_step(m,d);steps++}
      }
      a.set(d.qpos);a.set(d.qvel,19);a.set(d.qacc,37);
    }finally{buf.release()}
  }
  function pose(qpos){
    visual.qpos.set(qpos);mj.mj_kinematics(m,visual);
    const p=new Float32Array(m.nbody*7);
    p.set(visual.xpos);p.set(visual.xquat,m.nbody*3);
    return p;
  }
  function slabs(){
    return JSON.parse(meta).geoms.flatMap((name,i)=>name.startsWith('step_')?[{
      pos:[...m.geom_pos.slice(i*3,i*3+3)],size:[...m.geom_size.slice(i*3,i*3+3)],
      quat:[...m.geom_quat.slice(i*4,i*4+4)]
    }]:[]);
  }
  return {compile,step,pose,slabs,bodies:()=>JSON.parse(meta).bodies,steps:()=>steps};
}
