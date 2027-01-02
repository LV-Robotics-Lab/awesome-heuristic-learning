import {verified} from '../upstream.js';
import {hashes} from './pins.js';

export const rev='28bf4b7198ba553fd94bdabe6a3511553e70a251';
export const repo='https://github.com/RunpeiDong/Simon-Heuristic-WBT';
async function read(name){
  const r=await fetch(new URL(name+'?v='+hashes[name].slice(0,10),import.meta.url));
  if(!r.ok)throw Error(name+' · HTTP '+r.status);
  const decoded=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return verified(decoded,hashes[name]);
}
export async function load(){
  const [code,inputs,source]=await Promise.all(['core.bin','inputs.bin','program.bin'].map(read));
  const module=await WebAssembly.compile(code);
  const imports={};
  for(const {module:lib,name} of WebAssembly.Module.imports(module)){
    const group=imports[lib]??={};
    group[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported simulator call '+name)};
  }
  return {
    files:JSON.parse(new TextDecoder().decode(source)),
    start(push=0){
      if(![0,-80,80].includes(push))throw Error('Invalid perturbation');
      const w=new WebAssembly.Instance(module,imports).exports;
      w._initialize();
      const p=w.alloc(inputs.byteLength);
      new Uint8Array(w.memory.buffer,p,inputs.byteLength).set(new Uint8Array(inputs));
      const ptr=w.init(p,inputs.byteLength);
      if(!ptr)throw Error('G1 plant could not initialize');
      const addr=new Uint32Array(w.memory.buffer,ptr,4);
      const values=(i,n)=>new Float64Array(w.memory.buffer,addr[i],n);
      const raw=values(2,106);
      function pose(){
        const left=new Float32Array(values(1,217)),right=new Float32Array(values(0,217));
        return {left,right,ref:left.subarray(7,10),angles:raw.slice(48,77),goal:raw.slice(77,106),
          errors:raw.slice(0,3),average:raw.slice(3,6),time:raw[18]};
      }
      return {
        initial:pose(),
        next(){
          const cycle=w.next(push);
          if(cycle<1||cycle>500)throw Error('Tracker stopped · '+cycle);
          const counts=new Int32Array(w.memory.buffer,addr[3],256);
          const names=['loop','f','run','tick','advance','footsteps','linearize','solve','mj_step','Sensors.read'];
          const calls=[];
          for(let z=0;z<counts.length;z++){
            if(!counts[z])continue;
            const i=z>>4,j=z%16;
            calls.push({parent:names[i],child:names[j],n:counts[z]});
          }
          return {cycle,snapshot:pose(),measure:raw.slice(6,19),ctrl:raw.slice(19,48),calls};
        }
      };
    }
  };
}
