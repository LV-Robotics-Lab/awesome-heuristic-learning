// MuJoCo 3.6.0 + libccd, built by tools/mj36/build.py. The solver is
// completely isolated from the renderer. A reset never reads a trajectory.
import {verified} from '../../upstream.js';

const assets={
  engine:'8ba321e468e411e1ff0e59a08f8ba7dc1e1252e6f49cb53cd2700dc71842c9eb',
  cheetah:'ede3f1d183fd959d53ae32a562664b3b17f1603b85da7b64d727ecbb82067c3f'
};
async function binary(key,signal){
  if(!Object.hasOwn(assets,key))throw Error('Unknown physics asset');
  const res=await fetch(new URL('./'+key+'.bin',import.meta.url),{signal});
  if(!res.ok)throw Error(key+' HTTP '+res.status);
  const bytes=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return verified(bytes,assets[key]);
}
export async function engine(scene,signal){
  const [wasm,model]=await Promise.all([binary('engine',signal),binary(scene,signal)]);
  return instantiate(wasm,model);
}
export function instantiate(wasm,model){
  const mod=new WebAssembly.Module(wasm),imports={};
  // Static, in-memory models only. Fail immediately on file access, threading
  // or plugins, none of which the two benchmark scenes require.
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const imp=imports[module]??={};
    imp[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  e._initialize();
  const at=e.buffer(model.byteLength);
  if(!at)throw Error('MuJoCo allocation failed');
  new Uint8Array(e.memory.buffer,at,model.byteLength).set(new Uint8Array(model));
  if(e.open(at,model.byteLength)!==3006000)throw Error('Unable to open MuJoCo 3.6.0 scene');
  const view=(key,n)=>new Float64Array(e.memory.buffer,e[key](),n);
  return {
    qpos:view('qpos',e.nq()),qvel:view('qvel',e.nv()),ctrl:view('ctrl',e.nu()),
    xpos:view('xpos',3*e.nbody()),cfrc_ext:view('cfrc_ext',6*e.nbody()),
    get time(){return e.time()},
    reset:e.reset,forward:e.forward,step:e.step,post:e.post
  };
}
