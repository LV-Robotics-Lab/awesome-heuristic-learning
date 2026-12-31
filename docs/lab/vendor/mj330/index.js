// Official CPU dynamics and MJCF compiler. One model per worker.
import MakeWorld from './scene.js?v=e1890acd';
import {sha,size} from './build.js?v=e1890acd';
import {exact} from '../../jepa2265/simulation.js';

export async function solver(signal){
  const result=await fetch(new URL('./engine.bin?v='+sha,import.meta.url),{signal});
  if(!result.ok)throw Error('MuJoCo package HTTP '+result.status);
  const wasmBinary=await exact(result.body.pipeThrough(new DecompressionStream('gzip')),size,sha);
  signal?.throwIfAborted();
  const module=await MakeWorld({wasmBinary});
  return compiler(module);
}

export function compiler(module){
  const {FS,world:e,UTF8ToString:decode}=module;
  if(typeof e.step1!=='function'||typeof e.step2!=='function')throw Error('MuJoCo 3.3.0 split-step API missing');
  const encode=str=>{
    const bytes=new TextEncoder().encode(str+'\0'),address=e.buffer(bytes.length);
    if(!address)throw Error('Out of memory');
    module.heap().set(bytes,address);
    return address;
  };
  const name=f=>i=>{const p=f(i);return p?decode(p):''};
  const identify=f=>s=>{
    const p=encode(s);
    try{return f(p)}finally{e.release(p)}
  };
  function load(path){
    const version=e.xml(encode(path));
    if(version!==330)throw Error('Cannot read MuJoCo 3.3.0 scene. '+decode(e.diagnosis()));
    const nq=e.nq(),nv=e.nv(),nu=e.nu(),ng=e.ngeom(),nb=e.nbody(),nj=e.njnt(),
      nm=e.nmesh(),ns=e.nsite(),nc=e.nmocap(),na=e.na(),neq=e.neq();
    const scratch=e.buffer((nv*6+nv*nv)*8);
    if(!scratch)throw Error('MuJoCo workspace allocation failed');
    const memory=e.memory.buffer;
    const f=(key,n)=>new Float64Array(memory,e[key](),n);
    const f32=(key,n)=>new Float32Array(memory,e[key](),n);
    const i32=(key,n)=>new Int32Array(memory,e[key](),n);
    const model={
      nq,nv,nu,na,neq,njnt:nj,nmocap:nc,nsite:ns,ngeom:ng,nmesh:nm,nbody:nb,
      opt:{timestep:e.dt()},qpos0:f('qpos0',nq),body_mass:f('body_mass',nb),
      body_pos:f('body_pos',nb*3),body_quat:f('body_quat',nb*4),
      site_size:f('site_size',ns*3),site_pos:f('site_pos',ns*3),site_type:i32('site_type',ns),
      site_rgba:f32('site_rgba',ns*4),eq_data:f('eq_data',neq*11),body_mocapid:i32('body_mocapid',nb),
      actuator_ctrlrange:f('actuator_ctrlrange',2*nu),actuator_trnid:i32('actuator_trnid',2*nu),
      jnt_range:f('jnt_range',nj*2),jnt_qposadr:i32('jnt_qposadr',nj),jnt_dofadr:i32('jnt_dofadr',nj),
      dof_frictionloss:f('dof_frictionloss',nv),dof_damping:f('dof_damping',nv),
      geom_size:f('geom_size',ng*3),geom_rgba:f32('geom_rgba',ng*4),
      geom_friction:f('geom_friction',ng*3),mat_rgba:f32('mat_rgba',e.nmat()*4),
      mesh_vert:f32('mesh_vert',e.nmeshvert()*3),mesh_face:i32('mesh_face',e.nmeshface()*3),
      geomName:name(e.geom_name),bodyName:name(e.body_name),siteName:name(e.name_site),
      jointName:name(e.name_joint),bodyID:identify(e.body_id),siteID:identify(e.site_id),jointID:identify(e.joint_id)
    };
    for(const key of ['geom_type','geom_group','geom_dataid','geom_matid','geom_bodyid','geom_priority',
        'geom_contype','geom_conaffinity'])model[key]=i32(key,ng);
    for(const key of ['mesh_vertadr','mesh_vertnum','mesh_faceadr','mesh_facenum'])model[key]=i32(key,nm);
    const data={qpos:f('qpos',nq),qvel:f('qvel',nv),qacc:f('qacc',nv),ctrl:f('ctrl',nu),act:f('act',na),
      xfrc_applied:f('xfrc_applied',6*nb),qfrc_applied:f('qfrc_applied',nv),
      qfrc_constraint:f('qfrc_constraint',nv),qfrc_bias:f('qfrc_bias',nv),
      actuator_force:f('actuator_force',nu),sensordata:f('sensordata',e.nsensordata()),
      xpos:f('xpos',3*nb),xquat:f('xquat',4*nb),xmat:f('xmat',9*nb),geom_xpos:f('sim_geom',3*ng),
      mocap_pos:f('mocap_pos',3*nc),mocap_quat:f('mocap_quat',4*nc),
      qacc_warmstart:f('qacc_warmstart',nv),site_xpos:f('site_xpos',3*ns),site_xmat:f('site_xmat',9*ns),
      get time(){return e.time()},set time(t){e.set_time(t)}};
    const renderState={time:NaN,qpos:f('draw_pos',nq),xpos:f('draw_xpos',3*nb),xmat:f('draw_xmat',9*nb),
      site_xpos:f('draw_site',3*ns),site_xmat:f('draw_site_mat',9*ns),
      geom_xpos:f('geom_xpos',3*ng),geom_xmat:f('geom_xmat',9*ng)};
    const jp=new Float64Array(memory,scratch,nv*3),jr=new Float64Array(memory,scratch+24*nv,nv*3);
    const full=new Float64Array(memory,scratch+48*nv,nv*nv);
    let closed=false;
    function close(){if(!closed){closed=true;e.release(scratch);e.close()}}
    model.delete=close;
    return {model,data,renderState,mj_resetData:e.reset,mj_forward:e.forward,mj_step:e.step,
      mj_step1:e.step1,mj_step2:e.step2,
      mj_fwdPosition(){e.draw(renderState.time)},mj_setConst:e.constant,warning:e.warning,contact:e.contact,
      jacSite(id){e.jac_site(jp.byteOffset,jr.byteOffset,id);return [jp,jr]},
      fullMass(){e.full_mass(full.byteOffset);return full},
      contacts(){
        const pairs=[];
        for(let i=0;i<e.ncon();i++)pairs.push([e.contact_geom(i,0),e.contact_geom(i,1),e.contact_dist(i)]);
        return pairs;
      },close};
  }
  return {FS,load};
}
