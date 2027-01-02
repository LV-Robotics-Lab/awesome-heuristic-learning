import {bundle,scene} from './scene.js';
import {nativeFMA} from '../vendor/fma.js';
import {invoke} from '../calls.js';

const fused=[745888,'a7ae00385a4f18554fc50f5251a1c7bfc38131beba9563ab159349abaa86fdde'];
const scalar=[746968,'a1404a03321f979cd5347ef351fd12cad368768bf34f78fb8d6fff575bdb0ac0'];

export async function world(slot,signal,fast=nativeFMA(),shared){
  const [{meta,model,clouds},code]=await Promise.all([
    scene(slot,signal,shared),bundle(fast?'fused':'scalar',fast?fused:scalar,signal)
  ]);
  const mod=new WebAssembly.Module(code),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const ns=imports[module]??={};
    ns[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected engine call '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  if(fast&&!nativeFMA(e.probe))throw Error('FMA is unavailable');
  e._initialize();
  const start=e.buffer(model.length);
  if(!start)throw Error('Cannot allocate Sharpa scene');
  new Uint8Array(e.memory.buffer,start,model.length).set(model);
  if(e.open(start,model.length)!==3006000)throw Error('Expected MuJoCo 3.6.0');
  const buffer=e.memory.buffer;
  const f64=(key,n)=>new Float64Array(buffer,e[key](),n);
  const xyz=f64('geom_pos',3*e.ngeom()),rot=f64('geom_mat',9*e.ngeom());
  const cmd=f64('command',28),ctrl=f64('ctrl',22),rows=f64('contacts',128*12);
  const q=f64('qpos',36),ref=f64('ref',7),release=f64('release',7);
  // restart resolves the body id used by all three object pointers.
  release.set(meta.poses[0]);
  if(!e.restart())throw Error('Cannot initialize Sharpa object');
  const pos=f64('object_pos',3),quat=f64('object_rot',4),com=f64('object_com',3);
  const parts=new Set(meta.parts.map(p=>p[0]));
  let steps,table,missing,contacts,h,fz,touch,off,unloaded,status,fresh;
  function measure(){
    const n=e.measure(steps);
    if(n<0)throw Error('Invalid simulation at '+steps+' ms');
    fresh=true;table=!!e.table();h=e.height();fz=e.fz();
    contacts=[];
    for(let i=0;i<n*12;i+=12){
      const a=rows[i],b=rows[i+1];
      if(a===meta.table||b===meta.table||parts.has(a)===parts.has(b))continue;
      contacts.push({xyz:Array.from(rows.subarray(i+3,i+6)),fz:(parts.has(b)?1:-1)*rows[i+8]});
    }
    if(contacts.length)touch??=steps;
    if(!table){
      off??=steps;
      if(!contacts.length){missing++;unloaded??=steps}
    }
    status=h>=.2&&!table&&fz>0?'review':steps>=15000?'timeout':'running';
  }
  function reset(pose){
    release.set(meta.poses[pose-1]);
    if(!e.restart())throw Error('Invalid hand reset');
    steps=missing=0;touch=off=unloaded=null;
    measure();
    if(!table)throw Error('Missing initial support');
  }
  function accept(u){
    if(u.length!==28)throw Error('Expected a 28-component command');
    cmd.set(u);
    if(!invoke('Lift._validate',e.validate))throw Error('Out-of-range command');
    ctrl.set(cmd.subarray(6));
  }
  function visual(){
    const meshes={};
    for(const [key,[nv,nf]] of Object.entries(meta.meshes))meshes[key]={
      v:new Float32Array(buffer,e.verts(+key),nv*3).slice(),
      f:new Uint32Array(buffer,e.faces(+key),nf*3).slice()
    };
    return {shapes:meta.shapes,meshes,cube:meta.cube,originZ:meta.originZ,fast};
  }
  return {accept,reset,visual,meta,clouds,q,cmd,ref,pos,quat,com,
    state:()=>({status,h,table,fz,steps,contacts,touch,off,unloaded,missing,fresh}),
    frame:()=>({pos:Float32Array.from(xyz),rot:Float32Array.from(rot),xy:[0,0]}),
    time:e.time,wrist:e.wrist,measure,
    integrate(){e.step(1);steps++;fresh=false},
    forward:e.forward};
}
