// Only the simulator can see the global transform. The Python controller
// receives the same local joints, rates and gyroscope as the training world.
import load from '../vendor/mj316/init.js';
import {verified} from '../upstream.js';

const local=async(file,signal)=>{
  const response=await fetch(new URL(file,import.meta.url),{signal});
  if(!response.ok)throw Error(file+' · '+response.status);
  return response;
};
const inflate=stream=>new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const digest='00cd3bdaf33c0bb4ff86c66b7366cbc941bc641bca94e3ce5796046c3b38d872';
const read=(data,a,n)=>Array.from(data.subarray(a,a+n));
export async function archive(signal){
  const [meta,zip,shim,probes,solver]=await Promise.all([
    local('manifest.json',signal).then(r=>r.json()),
    local('s10.bin',signal).then(r=>r.arrayBuffer()).then(b=>verified(b,digest)),
    local('mujoco.py.txt',signal).then(r=>r.text()),
    local('probes.py.txt',signal).then(r=>r.text()),
    local('../vendor/mj316/mujoco.bin',signal).then(r=>inflate(r.body)).then(wasmBinary=>load({wasmBinary}))
  ]);
  if(solver.mj_versionString()!=='3.16.0')throw Error('MuJoCo version changed');
  if(zip.byteLength!==meta.size||meta.sha256!==digest)throw Error('S10 package changed');
  const data=await inflate(new Blob([zip]).stream()),decode=new TextDecoder(),source={},meshes=[];
  await Promise.all(Object.entries(meta.files).map(async([path,[start,length,hash]])=>{
    const bytes=new Uint8Array(data,start,length);
    await verified(bytes,hash);
    if(path.endsWith('.STL'))meshes.push([path.split('/').pop(),bytes]);
    else source[path]=decode.decode(bytes);
  }));
  if(meshes.length!==27)throw Error('Missing S10 mesh');
  return {meta,source,solver,meshes,shim,probes};
}

function buffer(proxy,fn){
  const view=proxy.getBuffer('f64');
  try{return fn(view.data)}finally{view.release()}
}
const wheels=[5,9,13,17];
export function world({solver:mj,meshes}){
  let m,d,render,topology;
  function compile(xml){
    d?.delete();d=null;
    render?.delete();render=null;
    m?.delete();m=null;
    const fs=new mj.MjVFS();
    try{
      for(const [name,data] of meshes)fs.addBuffer(name,data);
      // Only the filesystem path and compiler concurrency change.
      const mjcf=xml.replace(/meshdir="[^"]+"/,'usethread="false"').replaceAll('file="piper/','file="');
      fs.addBuffer('scene.xml',new TextEncoder().encode(mjcf));
      m=mj.MjModel.mj_loadXML('scene.xml',fs);
    }finally{fs.delete()}
    if(m.nu!==24||m.nq!==31||m.nv!==30||m.nbody!==31||m.nsensordata!==13)throw Error('Unexpected S10 model');
    d=new mj.MjData(m);
    render=new mj.MjData(m);
    const names=Array.from({length:m.nbody},(_,i)=>{
      const body=m.body(i);try{return body.name}finally{body.delete?.()}
    });
    const terrain=[];
    if(!topology)topology=[];
    const first=!topology.length;
    for(let g=0;g<m.ngeom;g++){
      const body=m.geom_bodyid[g],group=m.geom_group[g];
      if(group===3||m.geom_type[g]===0)continue;
      const shape={body,pos:read(m.geom_pos,3*g,3),quat:read(m.geom_quat,4*g,4)};
      if(!body){
        shape.half=read(m.geom_size,3*g,3);
        terrain.push(shape);continue;
      }
      if(!first)continue;
      const i=m.geom_dataid[g];
      if(i<0)throw Error('Expected an STL visual');
      const v=m.mesh_vertadr[i]*3,r=m.mesh_faceadr[i]*3;
      shape.position=new Float32Array(m.mesh_vert.subarray(v,v+m.mesh_vertnum[i]*3));
      shape.index=new Uint32Array(m.mesh_face.subarray(r,r+m.mesh_facenum[i]*3));
      shape.name=names[body];
      shape.color=read(m.mat_rgba,4*m.geom_matid[g],3);
      topology.push(shape);
    }
    if(topology.length!==27||wheels.some((i,j)=>names[i]!==['fl','fr','hl','hr'][j]+'_wheel'))
      throw Error('Body order changed');
    return JSON.stringify({names,terrain,actuator_trnid:[...m.actuator_trnid],jnt_qposadr:[...m.jnt_qposadr],
      jnt_dofadr:[...m.jnt_dofadr],actuator_ctrlrange:[...m.actuator_ctrlrange],geom_friction:[...m.geom_friction]});
  }
  function update(array){
    array.set(d.qpos);array.set(d.qvel,31);
    array.set(d.sensordata.subarray(10,13),85);
    array.set(d.xpos,88);
    array.set(d.xmat,181);
    array[460]=d.time;
  }
  const api={
    compile,reset(friction){
      mj.mj_resetData(m,d);
      buffer(friction,f=>m.geom_friction.set(f));
    },
    forward(proxy){
      buffer(proxy,a=>{
        d.qpos.set(a.subarray(0,31));d.qvel.set(a.subarray(31,61));
        mj.mj_forward(m,d);update(a);
      });
    },
    position(){mj.mj_fwdPosition(m,d)},
    velocity(){mj.mj_fwdVelocity(m,d)},
    sensor(proxy){mj.mj_sensorVel(m,d);buffer(proxy,a=>a.set(d.sensordata.subarray(10,13),85))},
    advance(proxy,n){
      buffer(proxy,a=>{
        d.ctrl.set(a.subarray(61,85));
        for(let i=0;i<n;i++)mj.mj_step(m,d);
        update(a);
      });
    }
  };
  function pose(){
    // Forward kinematics in a separate data object. Viewing the robot never
    // writes to a contact, the solver's warm start or the program's inputs.
    render.qpos.set(d.qpos);
    mj.mj_kinematics(m,render);
    const parts=new Float32Array(31*7);
    parts.set(render.xpos);
    parts.set(render.xquat,93);
    return parts;
  }
  return {api,pose,shapes:()=>topology, state:()=>[...d.qpos,...d.qvel,...d.ctrl,...d.sensordata.subarray(10,13)]};
}
