// MuJoCo 4.2 and Pyodide have separate heaps. Each MjData owns a matching native
// state, including the plant's solver warm start. Drawing uses a separate state.
import init from '../vendor/mj42/init.js';
import {asset} from '../walk977/world.js';
import {verified} from '../upstream.js';
import {spec} from './assets.js';

export async function file(key){
  const hash=spec.hashes[key];
  const url=new URL(key+(hash?'?v='+hash.slice(0,10):''),import.meta.url);
  const r=await fetch(url);
  if(!r.ok)throw Error('Missing '+key);
  const raw=await r.arrayBuffer();
  return new Uint8Array(hash?await verified(raw,hash):raw);
}
async function unpack(key){
  const data=await file(key);
  const r=new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')));
  return new Uint8Array(await r.arrayBuffer());
}
export async function world(){
  const [wasmBinary,xml,[config,stl],extra]=await Promise.all([
    unpack('../vendor/mj42/mujoco.bin'),file('model.xml'),asset('g1','model',spec.walk977.model),unpack('meshes.bin')
  ]);
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const vfs=new mj.MjVFS();
  let m;
  try{
    for(const [index,b] of [[config.files,stl],[spec.files,extra]]){
      let p=0;
      for(const [name,n] of index){
        const path=name.split('/').pop();
        if(b===extra||spec.shared.includes(path))vfs.addBuffer(path,b.subarray(p,p+n));
        p+=n;
      }
      if(p!==b.length)throw Error('Mesh layout mismatch');
    }
    m=mj.MjModel.from_xml_string(new TextDecoder().decode(xml),vfs);
  }finally{vfs.delete()}
  if(m.nq!==36||m.nv!==35||m.nu!==29||m.nmesh!==25||m.opt.timestep!==.001)throw Error('Unexpected Track C rig');
  const pos=new mj.DoubleBuffer(3*m.nv),rot=new mj.DoubleBuffer(3*m.nv),rne=new mj.DoubleBuffer(m.nv);
  const q4=new mj.DoubleBuffer(4),q3=new mj.DoubleBuffer(3),w6=new mj.DoubleBuffer(6);
  const names=(k,n)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+k].value,i)||'');
  const fields=['body_mass','geom_bodyid','geom_type','geom_pos','geom_size','dof_M0','jnt_dofadr','geom_margin',
    'jnt_qposadr','jnt_bodyid','actuator_trnid','geom_contype','geom_conaffinity','sensor_adr','sensor_dim'];
  const {nbody,nv,nq,nu,ngeom}=m;
  const shapes={qpos:[nq],qvel:[nv],ctrl:[nu],qacc:[nv],qacc_warmstart:[nv],xfrc_applied:[nbody,6],
    xpos:[nbody,3],xmat:[nbody,9],geom_xpos:[ngeom,3],geom_xmat:[ngeom,9],subtree_com:[nbody,3],
    subtree_linvel:[nbody,3],subtree_angmom:[nbody,3],sensordata:[m.nsensordata],actuator_force:[nu],
    margin:[ngeom],clock:[1],count:[1],contacts:[128,6],jac:[6,nv],scratch:[nv]};
  const slots={};
  let size=0;
  for(const [key,a] of Object.entries(shapes)){
    const n=a.reduce((a,b)=>a*b,1);
    slots[key]=[size,size+n];size+=n;
  }
  const meta={shapes,slots,size,nbody,nv,nq,nu,ngeom,arrays:Object.fromEntries(fields.map(k=>[k,Array.from(m[k])])),
    bodies:names('BODY',nbody),joints:names('JOINT',m.njnt),geoms:names('GEOM',ngeom),sensors:names('SENSOR',m.nsensor),
    sphere:mj.mjtGeom.mjGEOM_SPHERE.value,capsule:mj.mjtGeom.mjGEOM_CAPSULE.value,xbody:mj.mjtObj.mjOBJ_XBODY.value};
  const data=[],visual=new mj.MjData(m),margin0=m.geom_margin.slice();
  const nominalFriction=m.geom_friction.slice(),plantFriction=nominalFriction.slice();
  const log={};
  function reset(mu){
    for(const k in log)delete log[k];
    m.geom_margin.set(margin0);
    m.geom_friction.set(nominalFriction);
    for(let k=0;k<m.ngeom;k++)plantFriction[k*3]=mu;
    for(const d of data)d.delete();
    data.length=0;
  }
  function exec(i,op,buffer,arg=0){
    log[op]=(log[op]||0)+1;
    const py=buffer.getBuffer('f64');
    try{
      const a=py.data;
      if(a.length!==size)throw Error('Wrong Track C buffer length');
      const field=k=>a.subarray(...slots[k]);
      const take=(...keys)=>{for(const k of keys)a.set(d[k],slots[k][0])};
      const put=(...keys)=>{for(const k of keys)d[k].set(field(k))};
      const d=data[i]??(data[i]=new mj.MjData(m));
      function contacts(){
        if(d.ncon>128)throw Error('Unexpected contact count');
        a[slots.count[0]]=d.ncon;
        if(!d.ncon)return;
        const list=d.contact;
        try{
          for(let t=0;t<d.ncon;t++){
            const c=list.get(t),b=slots.contacts[0]+t*6;
            try{
              a[b]=c.geom1;a[b+1]=c.geom2;a[b+2]=c.dist;a.set(c.pos,b+3);
            }finally{c.delete()}
          }
        }finally{list.delete()}
      }
      const scratch=slots.scratch[0],j=slots.jac[0];
      switch(op){
        case 'mj_resetData':
          mj.mj_resetData(m,d);
          take('qpos','qvel','qacc','qacc_warmstart','ctrl','xfrc_applied');
          a[slots.clock[0]]=d.time;contacts();break;
        case 'mj_kinematics':
          put('qpos');mj.mj_kinematics(m,d);take('xpos','xmat','geom_xpos');break;
        case 'mj_comPos':
          mj.mj_comPos(m,d);take('subtree_com');break;
        case 'mj_comVel':
          put('qvel');mj.mj_comVel(m,d);break;
        case 'mj_subtreeVel':
          mj.mj_subtreeVel(m,d);take('subtree_linvel','subtree_angmom');break;
        case 'mj_jac':
          mj.mj_jac(m,d,pos,rot,a.subarray(scratch,scratch+3),arg);
          a.set(pos.GetView(),j);a.set(rot.GetView(),j+3*nv);break;
        case 'mj_jacSubtreeCom':
          mj.mj_jacSubtreeCom(m,d,pos,arg);a.set(pos.GetView(),j);break;
        case 'mj_rne':
          put('qacc');mj.mj_rne(m,d,arg,rne);a.set(rne.GetView(),scratch);break;
        case 'mju_mulQuat':
          mj.mju_mulQuat(q4,a.subarray(scratch,scratch+4),a.subarray(scratch+4,scratch+8));
          a.set(q4.GetView(),scratch);break;
        case 'mju_subQuat':
          mj.mju_subQuat(q3,a.subarray(scratch,scratch+4),a.subarray(scratch+4,scratch+8));
          a.set(q3.GetView(),scratch);break;
        case 'mj_forward':
          put('qpos','qvel','qacc_warmstart','ctrl','xfrc_applied');
          d.time=a[slots.clock[0]];
          m.geom_margin.set(field('margin'));
          m.geom_friction.set(arg?plantFriction:nominalFriction);
          mj.mj_forward(m,d);
          // The planner temporarily expands the hand contact margin in its own
          // nominal model. Avoid carrying that margin over to any plant step.
          m.geom_margin.set(margin0);
          take('xpos','xmat','geom_xpos','geom_xmat','sensordata','qacc_warmstart');
          contacts();break;
        case 'mj_step':
          m.geom_friction.set(plantFriction);
          put('ctrl','xfrc_applied');mj.mj_step(m,d);
          take('qpos','qvel','actuator_force','qacc_warmstart');
          a[slots.clock[0]]=d.time;contacts();break;
        case 'mj_contactForce':
          mj.mj_contactForce(m,d,arg,w6);a.set(w6.GetView(),scratch);break;
        case 'mj_objectVelocity':
          mj.mj_objectVelocity(m,d,meta.xbody,arg,w6,0);a.set(w6.GetView(),scratch);break;
        default:throw Error('Unexpected '+op);
      }
    }finally{py.release()}
  }
  function poses(q){
    visual.qpos.set(q);mj.mj_kinematics(m,visual);
    const value=new Float32Array(nbody*7);
    value.set(visual.xpos);value.set(visual.xquat,nbody*3);
    return value;
  }
  return {meta,exec,reset,poses,log};
}
