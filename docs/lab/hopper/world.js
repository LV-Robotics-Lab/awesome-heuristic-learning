import {world} from '../vendor/mj315/index.js';
import {nativeFMA} from '../vendor/fma.js';
import {verified} from '../upstream.js';
import {hashes} from './hashes.js';
import {sources} from './sources.js';

export function instantiate(engine,bytes){
  const mod=new WebAssembly.Module(engine);
  const imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const api=imports[module]??={};
    api[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  if(e.probe&&!nativeFMA(e.probe))return null;
  e._initialize();
  const mj=world(e,bytes,4002000);
  mj.renderState.xanchor=new Float64Array(e.memory.buffer,e.xanchor(),3*e.njnt());
  mj.begin=e.begin;
  mj.floorMask=e.floor_mask;
  mj.calls=e.calls;
  mj.uniform=e.uniform;
  return mj;
}

async function asset(key,signal){
  const r=await fetch(new URL(key+'.bin?v='+hashes[key].slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('MuJoCo '+key+' HTTP '+r.status);
  const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return verified(new Uint8Array(bytes),hashes[key]);
}

export async function hopperWorld(signal,scalar=false){
  if(sources.mjb!==hashes.model)throw Error('Hopper MJB mismatch');
  const useFast=!scalar&&nativeFMA();
  const [core,model]=await Promise.all([asset(useFast?'fused':'scalar',signal),asset('model',signal)]);
  return instantiate(core,model)??instantiate(await asset('scalar',signal),model);
}
