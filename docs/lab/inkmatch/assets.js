import {archives,digests,omni,revision} from './hashes.js';
import {verified} from '../upstream.js';

export const project='https://github.com/ArtificialZeng/InkMatch/tree/'+revision;
export const original=project.replace('/tree/','/blob/')+'/';
export const repo='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/inkmatch/';
export const dataset='https://github.com/brendenlake/omniglot/tree/'+omni;
export const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

async function get(url,digest,signal){
  const res=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('HTTP '+res.status);
  return new Uint8Array(await verified(await res.arrayBuffer(),digest));
}
export function local(name,signal){
  if(!Object.hasOwn(digests,name))throw Error('Unknown asset '+name);
  const u=new URL(name,import.meta.url),key=digests[name];
  u.searchParams.set('v',key.slice(0,12));
  return get(u,key,signal);
}
export async function index(name,signal){
  const raw=await local(name+'.bin',signal);
  const out=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(out).json();
}
export const archiveKey=suite=>suite==='official'?'episodes.zip':'omni_eval.zip';

// Reject large or unrelated files before allocating a buffer. Only the release
// digest can authorize bytes to cross the reader's ZIP decoder boundary.
export async function fromFile(name,file){
  if(file.size!==(name==='episodes.zip'?352787:6462886))throw Error('Unexpected archive size');
  return new Uint8Array(await verified(await file.arrayBuffer(),archives[name][1]));
}
export async function archive(name,signal){
  if(!Object.hasOwn(archives,name))throw Error('Unknown image bank');
  const [path,digest]=archives[name];
  const urls=[
    'https://raw.githubusercontent.com/brendenlake/omniglot/'+omni+'/'+path,
    'https://cdn.jsdelivr.net/gh/brendenlake/omniglot@'+omni+'/'+path
  ];
  let why;
  for(const url of urls){
    signal.throwIfAborted();
    const task=new AbortController(),stop=()=>task.abort();
    signal.addEventListener('abort',stop,{once:true});
    const timeout=setTimeout(stop,30000);
    try{return await get(url,digest,task.signal)}
    catch(e){why=e.message}
    finally{clearTimeout(timeout);signal.removeEventListener('abort',stop)}
  }
  throw Error('Omniglot · '+name+' · '+why);
}
