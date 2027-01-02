import {exact} from '../jepa2265/simulation.js';
import {verified} from '../upstream.js';
import {rev} from './pin.js';
export const repo='DesertsP/microduck_hl',home='https://github.com/'+repo+'/tree/'+rev;
const path='policies/night01_main/constants.bin',blob='ea9f5c4287d9e353faafb452b943203413f67ddf';
export const link='https://github.com/'+repo+'/blob/'+rev+'/'+path,size=30700520;
const sha='3e701ad5608849635a665de130975db33573feb67e2eaabb2c196a6f5af3d437';
export async function local(file,pin,signal){
  const r=await fetch(new URL(file+'?v='+pin[1].slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error(file+' · HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),...pin);
}
export function validate(bytes){
  if(bytes.length!==size)throw Error('Incorrect Microduck parameter size');
  return verified(bytes,sha);
}
export async function download(signal){
  const cache=await globalThis.caches?.open('microduck-hl-v1').catch(()=>null);
  const key=new URL('./'+sha,import.meta.url).href;
  if(cache)try{
    const r=await cache.match(key);
    if(r)return await exact(r.body,size,sha);
  }catch{}
  const headers={Accept:'application/vnd.github.raw+json'};
  for(const [url,request] of [
    ['https://raw.githubusercontent.com/'+repo+'/'+rev+'/'+path,{}],
    ['https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+rev,headers],
    ['https://api.github.com/repos/'+repo+'/git/blobs/'+blob,headers]
  ]){
    signal.throwIfAborted();
    try{
      const r=await fetch(url,{headers:request,credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([signal,AbortSignal.timeout(40000)])});
      if(!r.ok)continue;
      const bytes=await exact(r.body,size,sha);
      if(cache)await cache.put(key,new Response(bytes)).catch(()=>{});
      return bytes;
    }catch{}
  }
  throw Error('Could not verify constants.bin');
}
