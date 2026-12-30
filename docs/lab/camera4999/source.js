import {runtime} from '../jepa2265/source.js';
import {exact} from '../jepa2265/simulation.js';
import {entered} from '../calls.js';
import {camera} from './camera.js';
import manifest from './manifest.js';

const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const root='https://github.com/weivwang/camera-only-arms/blob/'+manifest.commit+'/';
const arena=['episode','robot','scene','tasks'];

async function bytes(name,signal){
  const shared=name==='meshes.bin';
  const [size,sha]=shared?[manifest.mesh.size,manifest.mesh.sha]:manifest.files[name];
  const url=new URL((shared?'../jepa2265/':'./')+name+'?v='+sha.slice(0,12),import.meta.url);
  const r=await fetch(url,{signal});
  if(!r.ok||!r.body)throw Error(name+' HTTP '+r.status);
  const stream=name.endsWith('.bin')?r.body.pipeThrough(new DecompressionStream('gzip')):r.body;
  return exact(stream,size,sha);
}

function loadWorld(mj,state,triangles,scene){
  const meshes={};
  let at=0;
  for(const [index,n,k] of manifest.mesh.parts){
    const v=new Float32Array(triangles.buffer,at,n*3);at+=12*n;
    const f=new Uint32Array(triangles.buffer,at,k*3);at+=12*k;
    meshes[index]={v,f};
  }
  if(at!==triangles.length)throw Error('PiPER mesh layout');
  const end=4+new DataView(state.buffer).getUint32(0,true);
  const meta=JSON.parse(decode(state.subarray(4,end)));
  if(meta.scene!==scene)throw Error('Workcell mismatch');
  const path='/camera4999.mjb',vfs=new mj.MjVFS();
  let m;
  mj.FS.writeFile(path,state.subarray(end));
  try{m=mj.MjModel.from_binary_path(path,vfs)}
  finally{mj.FS.unlink(path);vfs.delete()}
  if(!m||m.nu!==14||m.opt.timestep!==.001||m.ncam!==3||mj.mj_versionString()!=='4.2.0')
    throw Error('Expected the 4.2.0 PiPER 1 kHz scene');
  const d=new mj.MjData(m),view=new mj.MjData(m);
  const id=mj.mj_name2id(m,mj.mjtObj.mjOBJ_CAMERA.value,'top');
  const sensor=camera({model:m,data:d,visual:{meshes,shapes:meta.shapes},id});
  // The viewer follows geom transforms in a fresh MjData. Never call
  // mj_forward on the active data to draw a spectator frame.
  const renderState={time:-1,get qpos(){return view.qpos},
    get xpos(){return view.geom_xpos},get xmat(){return view.geom_xmat}};
  const renderer={renderState,mj_fwdPosition(){mj.mj_fwdPosition(m,view)}};
  const visual={meshes,shapes:meta.shapes.map(s=>s.type===0?
    {...s,type:6,size:[s.size[0],s.size[1],.000001]}:s)};
  function colors(){
    for(const s of visual.shapes){
      if(s.type!==7)s.color=Array.from(m.geom_rgba.subarray(s.i*4,s.i*4+4));
    }
  }
  return {model:m,data:d,sensor,renderer,visual,colors,dispose(){sensor.dispose();view.delete();d.delete();m.delete()}};
}

const mutable=['geom_rgba','geom_friction','body_mass','body_inertia','light_pos','light_diffuse',
               'cam_pos','cam_quat','dof_frictionloss'];
function describe(mj,m,scene){
  const index={};
  for(const [kind,n] of Object.entries({body:m.nbody,geom:m.ngeom,joint:m.njnt,site:m.nsite,
    actuator:m.nu,camera:m.ncam,light:m.nlight})){
    const dict=index[kind]={};
    for(let i=0;i<n;i++){
      const name=mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+kind.toUpperCase()].value,i);
      if(name)dict[name]=i;
    }
  }
  const arrays={},cols={geom_rgba:4,geom_friction:3,body_inertia:3,light_pos:3,light_diffuse:3,
                       cam_pos:3,cam_quat:4,jnt_range:2};
  for(const k of [...mutable,'body_rootid','body_parentid','geom_bodyid','dof_bodyid','jnt_type',
                   'dof_jntid','jnt_qposadr','jnt_dofadr','jnt_range','qpos0']){
    const a=m[k];
    arrays[k]=[cols[k]||0,a instanceof Float32Array?'f4':a instanceof Float64Array?'f8':'i4',Array.from(a)];
  }
  const h=m.vis.headlight,head={ambient:Array.from(h.ambient),diffuse:Array.from(h.diffuse)};
  return {scene,nv:m.nv,nbody:m.nbody,index,arrays,head,dt:m.opt.timestep};
}

function copy(out,a){
  const buf=a.getBuffer();
  try{
    if(out.length!==buf.data.length)throw Error('Unexpected Python array length');
    out.set(buf.data);
  }finally{buf.release()}
}

function bind(py,mj,sim,scene,bridge){
  const {model:m,data:d,sensor}=sim;
  const info=describe(mj,m,scene);
  const scratch=new mj.MjData(m),xyz=new mj.DoubleBuffer(3*m.nv),rot=new mj.DoubleBuffer(3*m.nv);
  const jac=new Float64Array(6*m.nv),kin=new Float64Array(12*m.nsite);
  const q=new mj.DoubleBuffer(4),v=new mj.DoubleBuffer(3),matrix=new mj.DoubleBuffer(9);
  const n=2+m.nq+m.nv+12*(m.nbody+m.nsite);
  let pack=new Float64Array(n+3*100),shot=null,push=null,serial=0;
  function sync(){
    const size=n+3*d.ncon;
    if(pack.length<size)pack=new Float64Array(size);
    pack[0]=d.time;pack[1]=0;
    const warnings=d.warning;
    for(let i=0;i<warnings.size();i++){
      const w=warnings.get(i);
      try{pack[1]+=w.number}finally{w.delete()}
    }
    let start=2;
    for(const field of [d.qpos,d.qvel,d.xpos,d.xmat,d.site_xpos,d.site_xmat]){
      pack.set(field,start);start+=field.length;
    }
    const contacts=d.contact;
    try{
      for(let i=0;i<contacts.size();i++){
        const c=contacts.get(i);
        try{pack[start++]=c.geom[0];pack[start++]=c.geom[1];pack[start++]=c.dist}
        finally{c.delete()}
      }
    }finally{contacts.delete()}
    if(start!==size)throw Error('Contact synchronization');
    return pack.subarray(0,start);
  }
  const api={
    c49_enter:entered,
    c49_constants(...params){
      for(const [i,k] of mutable.entries())copy(m[k],params[i]);
      copy(m.vis.headlight.ambient,params.at(-2));
      copy(m.vis.headlight.diffuse,params.at(-1));
      mj.mj_setConst(m,d);
    },
    c49_reset(){mj.mj_resetData(m,d)},
    c49_forward(pos,ctrl){copy(d.qpos,pos);copy(d.ctrl,ctrl);mj.mj_forward(m,d);return sync()},
    c49_step(steps,vel,ctrl){
      if(steps!==20)throw Error('Expected twenty 1 ms physics steps');
      copy(d.ctrl,ctrl);copy(d.qvel,vel);
      for(let i=0;i<steps;i++)mj.mj_step(m,d);
      return sync();
    },
    c49_velocities(a){copy(d.qvel,a)},
    c49_control(a){copy(d.ctrl,a)},
    c49_camera(which){
      if(which!=='top')throw Error('Unexpected camera');
      return sensor.observe();
    },
    c49_seen(image){
      const rgb=new Uint8Array(640*480*3);
      copy(rgb,image);
      shot={rgb,serial:++serial,at:d.time-.6};
    },
    c49_push(name,x,y,z,spin){
      const i=3*info.index.body[name];
      push={name,x,y,z,spin,at:d.time-.6,origin:Array.from(d.xpos.subarray(i,i+2))};
    },
    c49_kin(...pos){
      scratch.qpos.set(pos);
      mj.mj_kinematics(m,scratch);
      kin.set(scratch.site_xpos);
      kin.set(scratch.site_xmat,3*m.nsite);
      return kin;
    },
    c49_com(){mj.mj_comPos(m,scratch)},
    c49_jac(id){
      mj.mj_jacSite(m,scratch,xyz,rot,id);
      jac.set(xyz.GetView());jac.set(rot.GetView(),3*m.nv);
      return jac;
    },
    c49_quat(...a){mj.mju_mat2Quat(q,Float64Array.from(a));return q.GetView().slice()},
    c49_vel(dt,...a){mj.mju_quat2Vel(v,Float64Array.from(a),dt);return v.GetView().slice()},
    c49_axis(angle,...a){mj.mju_axisAngle2Quat(q,Float64Array.from(a),angle);return q.GetView().slice()},
    c49_mat(...a){mj.mju_quat2Mat(matrix,Float64Array.from(a));return matrix.GetView().slice()},
    c49_mul(...a){
      mj.mju_mulQuat(q,Float64Array.from(a.slice(0,4)),Float64Array.from(a.slice(4)));
      return q.GetView().slice();
    }
  };
  Object.assign(globalThis,api);
  py.runPython(bridge);
  const [build,reset,resume]=['prepare','reset','resume'].map(k=>py.globals.get(k));
  build(JSON.stringify(info));
  return {
    py,info,
    reset(task,seed,direct=false){
      if(!Number.isInteger(seed)||seed<500||seed>=1000)throw Error('Unknown camera test seed');
      if((task==='letters_push'?'letters':task)!==scene)throw Error('Wrong camera scene');
      shot=push=null;serial=0;
      const start=JSON.parse(reset(task,seed,direct));
      sim.colors();
      return start;
    },
    next(){return JSON.parse(resume())},
    shot:()=>shot,push:()=>push,
    dispose(){
      for(const x of [build,reset,resume])x.destroy();
      for(const x of [q,v,matrix,xyz,rot,scratch])x.delete();
      for(const k of Object.keys(api))delete globalThis[k];
    }
  };
}

export async function prepare(mj,task,signal){
  const scene=task==='letters_push'?'letters':task;
  if(!['cube','letters','markers','earbuds'].includes(scene))throw Error('Invalid camera task');
  const [py,source,bridge,state,mesh,...libs]=await Promise.all([
    runtime(),...['policy.py.txt','bridge.py',scene+'.bin','meshes.bin',...arena.map(k=>k+'.py.txt')]
      .map(name=>bytes(name,signal))
  ]);
  signal?.throwIfAborted();
  py.FS.writeFile('/policy.py',source);
  py.FS.mkdir('/arena');
  py.FS.writeFile('/arena/__init__.py','');
  arena.forEach((k,i)=>py.FS.writeFile('/arena/'+k+'.py',libs[i]));
  const sim=loadWorld(mj,state,mesh,scene);
  const driver=bind(py,mj,sim,scene,decode(bridge));
  return {...sim,driver,source:root+'policy.py',raw:decode(source),dispose(){driver.dispose();sim.dispose()}};
}
