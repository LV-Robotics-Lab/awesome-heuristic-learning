import {layouts} from './layouts.js?v=layouts';

export function edition(task,seed){
  for(const [set,seeds] of Object.entries(layouts.seeds)){
    if(set==='pair'&&task!=='disturb')continue;
    const i=seeds.indexOf(seed);
    if(i>=0)return {set,key:task+'-'+set+'-'+Math.floor(i/layouts.size),index:i%layouts.size};
  }
  return null;
}
export async function batch(key,signal){
  const digest=layouts.hash[key];
  if(!digest)throw Error('Unknown scene batch');
  const response=await fetch(new URL('./layouts/'+key+'.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('Layout data HTTP '+response.status);
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const hex=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  if(hex!==digest)throw Error('Layout data changed');
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function layout(task,seed,signal){
  const {key,index}=edition(task,seed);
  const spec=(await batch(key,signal))[index];
  if(spec.seed!==seed||spec.task!==task)throw Error('Unexpected scene');
  return spec;
}
