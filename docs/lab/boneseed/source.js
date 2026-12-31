import {verified} from '../upstream.js';
import {sha,files} from './pins.js';
import {instantiate} from './kernel.js';

const base='https://github.com/cr8br0ze/heuristic-humanoid';
export const url=base+'/tree/'+sha+'/G1-Boneseed-tracker';
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export async function read(name,signal){
  const hash=files[name];
  if(!hash)throw Error('Not a pinned asset');
  const r=await fetch(new URL(name+'?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error(name+' · HTTP '+r.status);
  const body=name.endsWith('.bin')?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
  return verified(await body.arrayBuffer(),hash);
}

export async function load(signal){
  const [wasm,model,goals]=await Promise.all(['engine.bin','model.bin','goals.bin'].map(n=>read(n,signal)));
  return {core:instantiate(wasm,model),sequence:new Float64Array(goals)};
}

export async function sources(signal){
  const pairs=await Promise.all(['g1.c','demo.py','controller.py'].map(async name=>{
    const link=base+'/blob/'+sha+'/G1-Boneseed-tracker/'+name;
    return [name,{text:decode(await read(name+'.txt',signal)),link}];
  }));
  return Object.fromEntries(pairs);
}
export async function assets(signal){
  const [description,buf]=await Promise.all(['scene.json','mesh.bin'].map(n=>read(n,signal)));
  return {scene:JSON.parse(decode(description)),buf};
}
