// The original MuJoCo 3.4.0 dynamics. Render meshes and fixtures are
// independent of all traces and labels. See tools/jepalive/pack.py.
import {verified} from '../upstream.js';
import {nativeFMA} from '../vendor/fma.js';
const decoder=new TextDecoder();
const definitions={
  'engine.json':'663b8474d4f31c5a74fdbb4b4e501c7e27263f5b335c3835217d4ac931acb765',
  'scenes.json':'507671b40b30d4e75260a9d6157fc40dc49e88a5cad080076248ccc0cc3ca0bd'
};

export function reader(signal){
  return async name=>{
    const r=await fetch(new URL(name,import.meta.url),{signal});
    if(!r.ok)throw Error(name+' · HTTP '+r.status);
    return new Uint8Array(await r.arrayBuffer());
  };
}

function instantiate(wasm){
  const code=new WebAssembly.Module(wasm),imports={};
  for(const {module,name} of WebAssembly.Module.imports(code)){
    const imp=imports[module]??={};
    imp[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(code,imports).exports;
  e._initialize();
  return e;
}
function visualMeshes(buffer,info){
  const meshes={};
  let offset=0;
  for(const [k,size,n] of info.meshes){
    const v=new Float32Array(buffer,offset,size*3);
    offset+=size*12;
    const f=new Uint32Array(buffer,offset,n*3);
    offset+=n*12;
    meshes[k]={v,f};
  }
  if(offset!==buffer.byteLength)throw Error('PiPER visual layout');
  return meshes;
}

export async function dynamics(task,read){
  if(!['tracking','cube','jepa','marker'].includes(task))throw Error('Unknown task');
  const manifest=async path=>JSON.parse(decoder.decode(await verified(await read(path),definitions[path])));
  const [engine,scenes]=await Promise.all([manifest('engine.json'),manifest('scenes.json')]);
  async function inflate(key,info){
    const bytes=await read(key+'.bin');
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const data=await new Response(stream).arrayBuffer();
    if(info.bytes&&info.bytes!==data.byteLength)throw Error(key+' size');
    return verified(data,info.sha256);
  }
  async function open(useFMA){
    const key=useFMA?'fused':'engine';
    const e=instantiate(await inflate(key,{sha256:engine[key]}));
    return useFMA&&!nativeFMA(e.probe)?open(false):e;
  }
  const [spec,arms,e]=await Promise.all([
    inflate(task+'-view',scenes[task]).then(b=>JSON.parse(decoder.decode(b))),
    inflate('arms',scenes.arms),open(nativeFMA())
  ]);
  const bytes=await inflate(task,spec.solver);
  const p=e.alloc(bytes.byteLength);
  if(!p)throw Error('MuJoCo scene allocation');
  new Uint8Array(e.memory.buffer,p,bytes.byteLength).set(new Uint8Array(bytes));
  if(e.start(p,bytes.byteLength)!==340||e.dt()!==.001||e.nq()!==spec.nq||e.nu()!==14||e.ngeom()!==spec.ngeom)
    throw Error('Expected PiPER and MuJoCo 3.4.0');
  const vector=(name,n)=>new Float64Array(e.memory.buffer,e[name](),n);
  const model={...spec,ctrlrange:vector('bounds',28),mass:vector('mass',spec.body.length)};
  const data={
    qpos:vector('qpos',spec.nq),qvel:vector('qvel',spec.nv),ctrl:vector('ctrl',14),
    xpos:vector('xpos',3*spec.body.length),xmat:vector('xmat',9*spec.body.length),
    force:vector('xfrc_applied',6*spec.body.length),sites:vector('site_xpos',3*spec.sites.length),
    eye:vector('cam_xpos',3*spec.ncam),axis:vector('cam_xmat',9*spec.ncam),
    pos:vector('geom_xpos',3*spec.ngeom),rot:vector('geom_xmat',9*spec.ngeom),
    get time(){return e.elapsed()}
  };
  // The stock worker copies only qpos to a second MjData. Repeated paints
  // cannot advance physics or change the observation used by the policy.
  const renderState={time:-1,qpos:vector('qdraw',spec.nq),
    xpos:vector('pdraw',3*spec.ngeom),xmat:vector('rdraw',9*spec.ngeom)};
  const mj={renderState,mj_fwdPosition(){e.view()}};
  const visual={meshes:visualMeshes(arms,scenes.arms),shapes:spec.shapes};
  return {model,data,e,mj,visual};
}
