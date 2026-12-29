// MuJoCo 3.11.0 and a separately instantiated GNU libm with its own memory.
// Sources and build recipes are in tools/envpool.
import {hashes} from './build.js?v=gym11';
import {world} from '../mj315/index.js?v=gym11';
import {nativeFMA} from '../fma.js';
import {verified} from '../../upstream.js';

async function load(url,sha,signal){
  url.searchParams.set('v',sha.slice(0,12));
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error('MuJoCo asset HTTP '+r.status);
  const buf=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return verified(new Uint8Array(buf),sha);
}

export function engine(core,libm,scene){
  const library=new WebAssembly.Instance(libm).exports;
  if(library.probe&&!nativeFMA(library.probe))throw Error('FMA unavailable');
  library._initialize();
  const imports={};
  for(const {module,name} of WebAssembly.Module.imports(core)){
    const api=imports[module]??={};
    const f=name.startsWith('__wrap_')?library['g'+name.slice(7)]:null;
    api[name]=f??(name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected MuJoCo import '+name)});
  }
  const e=new WebAssembly.Instance(core,imports).exports;
  e._initialize();
  const mj=world(e,scene,3011000);
  const {gsin:sin,gcos:cos,gatan2:atan2,gasin:asin,gacos:acos,ghypot:hypot,glog:log}=library;
  mj.math={sin,cos,atan2,asin,acos,hypot,log,sat:e.sat,phase_sin:sin,phase_cos:cos,
    tilt_angle:atan2,bend_angle:acos,gap_length:hypot};
  mj.accelerated=!!library.probe;
  return mj;
}

export async function envWorld(key,digest,signal,scalar=false){
  const module=k=>load(new URL(k+'.bin',import.meta.url),hashes[k],signal).then(bytes=>WebAssembly.compile(bytes));
  const [core,libm,scene]=await Promise.all([
    module('engine'),module(!scalar&&nativeFMA()?'fused':'scalar'),
    load(new URL('../../envpool/'+key+'.bin',import.meta.url),digest,signal)
  ]);
  signal?.throwIfAborted();
  return engine(core,libm,scene);
}
