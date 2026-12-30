// Same XML and 148 assets as the original One ball example, compiled against
// MuJoCo 4.2.0. The old MJB is only a compression dictionary. Never step it here.
import {world} from '../vendor/mj315/index.js';
import {scene,policy} from './model.js';
import {verified} from '../upstream.js';
import meta from './revo91-meta.js';
import engine from './revo91-hash.js';

async function unpack(path,digest,signal){
  const r=await fetch(new URL(path,import.meta.url),{signal});
  if(!r.ok)throw Error('Revo3 '+path+' HTTP '+r.status);
  const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return verified(new Uint8Array(bytes),digest);
}

async function binary(signal){
  const [old,out]=await Promise.all([
    scene(signal),unpack('./revo91.bin?v='+meta.delta.slice(0,12),meta.delta,signal)
  ]);
  signal?.throwIfAborted();
  const base=new Uint8Array(old);
  for(const [dst,src,n] of meta.spans){
    for(let j=0;j<n;j++)out[dst+j]^=base[src+j];
  }
  // Undo the byte shuffle and zigzag encoding of binary64 BVH coordinates.
  // Keep arithmetic on integers. Never re-round the coordinates as floats.
  const {boxes,count}=meta,src=new DataView(base.buffer,base.byteOffset),dest=new DataView(out.buffer);
  const delta=out.slice(boxes,boxes+4*count);
  for(let j=0;j<count;j++){
    const u=delta[j]|delta[j+count]<<8|delta[j+2*count]<<16|delta[j+3*count]<<24;
    const add=(u>>>1)^-(u&1),k=boxes+8*j;
    const low=src.getUint32(k-49,true)+add;
    dest.setUint32(k,low,true);
    dest.setUint32(k+4,src.getUint32(k-45,true)+Math.floor(low/4294967296),true);
  }
  return verified(out,meta.model);
}

export async function world91(signal){
  const [bytes,core,{math}]=await Promise.all([
    binary(signal),unpack('./revo91-engine.bin?v='+engine.slice(0,12),engine,signal),policy(signal)
  ]);
  signal?.throwIfAborted();
  const mod=await WebAssembly.compile(core),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const api=imports[module]??={};
    api[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  e._initialize();
  const mj=world(e,bytes,4002000),{model,data}=mj;
  if(model.nq!==28||model.nv!==27||model.nbody!==59||model.nu!==21||model.opt.timestep!==.002)
    throw Error('Unexpected Revo3 scene');
  model.qpos0=new Float64Array(e.memory.buffer,e.qpos0(),model.nq);
  data.cvel=new Float64Array(e.memory.buffer,e.cvel(),6*model.nbody);
  const ball=Array.from({length:model.nbody},(_,i)=>model.bodyName(i)).indexOf('ball');
  const geom=Array.from({length:model.ngeom},(_,i)=>model.geomName(i)).indexOf('ball_geom');
  if(ball<0||geom<0||model.geom_bodyid[geom]!==ball)throw Error('Missing ball');
  return {mj,model,data,math,ball,geom};
}
