import {asset} from './archive.js';
import {verified} from '../upstream.js';
import {decode} from '../vendor/mj315/compact.js';
import {world,nativeFMA} from '../vendor/mj315/index.js?v=contacts';
import {buffer} from '../novak101/models.js?v=foam1';
import {hashes} from './mj/build.js';

async function binary(path,signal){
  const b=await asset(path,signal);
  const stream=new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function instance(signal,fast){
  const k=fast&&nativeFMA()?'fused':'scalar';
  const b=await verified(await binary('mj/'+k+'.bin',signal),hashes[k]);
  const mod=await WebAssembly.compile(b);
  const imports={};
  for(const {name,module} of WebAssembly.Module.imports(mod)){
    const target=imports[module]??={};
    target[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported MuJoCo import '+name)};
  }
  const api=new WebAssembly.Instance(mod,imports).exports;
  if(k==='fused'&&api.probe(1+2**-27,1-2**-27,-1)!==-(2**-54))return instance(signal,false);
  api._initialize();
  api.arm64_dot();
  return api;
}

function sceneData(m,e,meta){
  const meshes=[],parts=[];
  const positions=new Float64Array(e.memory.buffer,e.geom_pos(),3*m.ngeom);
  const orientations=new Float64Array(e.memory.buffer,e.geom_quat(),4*m.ngeom);
  for(let i=0;i<m.ngeom;i++){
    if(m.geom_group[i]===3)continue;
    const mat=m.geom_matid[i],slot=mat<0?i:mat;
    const color=(mat<0?m.geom_rgba:m.mat_rgba).slice(slot*4,slot*4+4);
    if(color[3]===0)continue;
    parts.push({id:i,name:m.geomName(i),type:m.geom_type[i],body:m.geom_bodyid[i],size:m.geom_size.slice(i*3,i*3+3),
      mesh:m.geom_dataid[i],pos:positions.slice(i*3,i*3+3),quat:orientations.slice(i*4,i*4+4),color});
  }
  for(const i of new Set(parts.filter(g=>g.type===7).map(g=>g.mesh))){
    const at=m.mesh_vertadr[i]*3,face=m.mesh_faceadr[i]*3;
    meshes[i]={v:m.mesh_vert.slice(at,at+m.mesh_vertnum[i]*3),f:Uint32Array.from(m.mesh_face.subarray(face,face+m.mesh_facenum[i]*3))};
  }
  return {meshes,parts,names:meta.bodies};
}

export async function physics(signal,fast=true){
  const [em,source,payload]=await Promise.all([
    instance(signal,fast),asset('model.json',signal),binary('hand.bin',signal)
  ]);
  const all=JSON.parse(new TextDecoder().decode(source));
  const {archive,packed,...meta}=all;
  const model=await verified(decode(payload,archive),archive.model);
  const capacity=160,at=em.buffer(11*capacity*8);
  const view=(name,n)=>new Float64Array(em.memory.buffer,em[name](),n);
  let capture=null,worldState,d,f,pen,tip=meta.sites.indexOf('pen_tip'),steps=0,scene;
  function start(mass,hand,table,paper){
    if(!(mass>=.02&&mass<=.03&&hand>=.5&&hand<=1.2&&table>=.45&&table<=.75&&paper>=.3&&paper<=.5))
      throw Error('Physical constants outside the reviewed range');
    worldState?.model.delete();
    worldState=world(em,model);
    const m=worldState.model;
    d=worldState.data;
    if(m.nbody!==meta.bodies.length||m.ngeom!==meta.geoms.length||m.opt.timestep!==.002||tip<0)
      throw Error('Unexpected Panda model');
    if(!scene)scene=sceneData(m,em,meta);
    pen=em.ink_ready(mass,hand,table,paper);
    if(pen<0||pen!==meta.bodies.indexOf('pen'))throw Error('Marker binding mismatch');
    f={forces:view('actuator_forcerange',46),bias:view('qfrc_bias',23),torque:view('qfrc_actuator',23),
      tip:view('site_xpos',meta.sites.length*3).subarray(tip*3,tip*3+3),
      camera:view('cam_xpos',9),axes:view('cam_xmat',27),positions:view('ink_pos',m.nbody*3),
      angles:view('ink_quat',m.nbody*4)};
    steps=0;
  }
  function step(buf,op){
    buffer(buf,a=>{
      // Keep the original ordering. In particular, a step updates derived
      // positions before it integrates. Refreshing them here would alter ink.
      if(op===0)em.ink_key();
      else if(op===1){
        d.qpos.set(a.subarray(0,30));
        em.ink_time(a[202]);em.forward();
      }else if(op===2){
        d.ctrl.set(a.subarray(59,82));f.forces.set(a.subarray(82,96),0);
        em.step();steps++;
        if(capture)capture(frame());
      }else throw Error('Unknown solver operation');
      a.set(d.qpos,0);a.set(d.qvel,30);
      a.set(d.ctrl,59);a.set(f.bias,96);a.set(f.torque,119);
      a.set(d.xpos.subarray(3*pen,3*pen+3),142);a.set(d.xmat.subarray(9*pen,9*pen+9),145);
      a.set(f.tip,154);a.set(f.camera,157);a.set(f.axes,166);
      a[202]=em.time();a[203]=em.warning();
      const n=em.ink_contacts(at,capacity,pen);
      if(n<0)throw Error('Unexpected contact count');
      a[204]=n;
      if(n)a.set(new Float64Array(em.memory.buffer,at,11*n),205);
    });
  }
  function frame(){
    const render=worldState.renderState;
    render.qpos.set(d.qpos);em.draw(em.time());
    const q=new Float32Array(f.positions.length+f.angles.length);
    q.set(f.positions);q.set(f.angles,f.positions.length);return q;
  }
  return {host:{start,step,ray:em.ink_ray,rotate:em.ink_rot,align:em.ink_align},meta,frame,record(fn){capture=fn},get scene(){return scene},
    get steps(){return steps},accelerated:!!em.probe};
}
