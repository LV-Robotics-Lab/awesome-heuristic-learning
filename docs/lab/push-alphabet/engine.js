import init from '../vendor/mujoco.js';

export async function engine(){
  const response=await fetch(new URL('../vendor/mujoco.bin',import.meta.url));
  if(!response.ok)throw Error('MuJoCo HTTP '+response.status);
  const wasmBinary=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='3.15.0')throw Error('MuJoCo 3.15.0 required');
  const models=[],states=[];
  let steps=0;
  function model(xml){
    const m=mj.MjModel.from_xml_string(xml);
    return [models.push(m)-1,m.nq,m.nv,m.nu,m.nmocap];
  }
  function joint(handle,key){
    const m=models[handle], id=mj.mj_name2id(m,mj.mjtObj.mjOBJ_JOINT.value,key);
    if(id<0)throw Error('Unknown joint '+key);
    return [id,m.jnt_qposadr[id],m.jnt_dofadr[id]];
  }
  function body(handle,key){
    const m=models[handle], id=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,key);
    if(id<0)throw Error('Unknown body '+key);
    return [id,m.body_mocapid[id]];
  }
  function allocate(handle,buf){
    const m=models[handle],d=new mj.MjData(m);
    const view=buf.getBuffer('f64');
    try{
      const a=view.data;
      a.set(d.qpos);
      a.set(d.qvel,m.nq);
      if(m.nu)a.set(d.ctrl,m.nq+m.nv);
      if(m.nmocap)a.set(d.mocap_pos,m.nq+m.nv+m.nu);
      return states.push(d)-1;
    }finally{view.release()}
  }
  function run(handle,data,buf,n){
    const m=models[handle],d=states[data],v=buf.getBuffer('f64');
    try {
      const a=v.data, q=m.nq, w=q+m.nv, u=w+m.nu;
      d.qpos.set(a.subarray(0,q));
      d.qvel.set(a.subarray(q,w));
      if(m.nu)d.ctrl.set(a.subarray(w,u));
      if(m.nmocap)d.mocap_pos.set(a.subarray(u));
      if(!n)mj.mj_forward(m,d);
      else{
        for(let j=0;j<n;j++)mj.mj_step(m,d);
        steps+=n;
      }
      a.set(d.qpos);
      a.set(d.qvel,q);
    }finally{v.release()}
  }
  function close(){
    for(const d of states)d.delete();
    for(const m of models)m.delete();
    states.length=models.length=0;
    steps=0;
  }
  return {model,body,joint,allocate,run,close,steps:()=>steps};
}
