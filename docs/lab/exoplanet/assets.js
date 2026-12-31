import {verified} from '../upstream.js';
import {sha,commit,dataset} from './hashes.js';

export const repo='https://github.com/Joshwong1908/exoplanet-150b';
export const origin=repo+'/blob/'+commit+'/';
export const source='https://huggingface.co/datasets/bingbangboom/exoplanet-transit-detection/tree/'+dataset;
export const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export async function read(path,signal){
  if(!sha[path])throw Error('No hash for '+path);
  const url=new URL(path,import.meta.url);
  url.searchParams.set('v',sha[path].slice(0,12));
  const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error(path+' HTTP '+r.status);
  return new Uint8Array(await verified(await r.arrayBuffer(),sha[path]));
}
export async function catalogue(signal){
  const [meta,bytes]=await Promise.all(['stars.json','flux.bin'].map(k=>read(k,signal)));
  const flux=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  const stars=JSON.parse(text(meta)).map(([id,mission,period,duration,label],i)=>({
    id,mission,period,duration,label:!!label,
    // The model accepts only this Float32Array. The rest is display context.
    light:flux.subarray(i*684,(i+1)*684)
  }));
  if(stars.length!==1534||flux.length!==684*stars.length||!flux.every(Number.isFinite))
    throw Error('Invalid light curves');
  return stars;
}
