// MuJoCo 3.6.0 + libccd, built by tools/mj36/build.py. The solver is
// completely isolated from the renderer. A reset never reads a trajectory.
import {verified} from '../../upstream.js';

const assets={
  engine:'f8d94a26c8365350693a015f1017ac8495059b66f7e4557f4b416635095b9f8c',
  plan:'ea3b1c3054d4b8ead7d310bd6b098dc5f16a5ca8fd149c2bb58ea7473bc8108b',
  fused:'f2fa7f2d77c7762505c52a3f76fbb5e02c30da69a6c754853c7a6e1d0f6e2634',
  ant:'3b9409d382ce7f22507721d43af74533e4434ba0f45629879792a3cbca2ea147',
  cheetah:'ede3f1d183fd959d53ae32a562664b3b17f1603b85da7b64d727ecbb82067c3f'
};
async function binary(key,signal){
  if(!Object.hasOwn(assets,key))throw Error('Unknown physics asset');
  const res=await fetch(new URL('./'+key+'.bin?v='+assets[key].slice(0,10),import.meta.url),{signal});
  if(!res.ok)throw Error(key+' HTTP '+res.status);
  const bytes=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return verified(bytes,assets[key]);
}
export async function engine(scene,signal){
  const [wasm,model]=await Promise.all([binary('engine',signal),binary(scene,signal)]);
  return instantiate(wasm,model);
}
export async function planningWorld(signal,accelerate=true){
  const {nativeFMA}=await import('../fma.js');
  const kind=accelerate&&nativeFMA()?'fused':'plan';
  const [code,model]=await Promise.all([binary(kind,signal),binary('cheetah',signal)]);
  const data=instantiate(code,model);
  if(kind==='fused'&&!nativeFMA(data.probe))return planningWorld(signal,false);
  return data;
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
    math:{fma:e.dot_update,sin:e.phase_sin,cos:e.phase_cos,asin:e.pitch_angle,atan2:e.tilt_angle},
    get time(){return e.time()},
    reset:e.reset,forward:e.forward,step:e.step,post:e.post,imagine:e.imagine,probe:e.probe
  };
}
