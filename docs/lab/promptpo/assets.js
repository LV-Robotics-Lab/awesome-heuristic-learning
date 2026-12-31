import {verified} from '../upstream.js';
import {revision,locked,local} from './hashes.js';

export const upstream='https://github.com/Stephanehk/PromptPO';
export const project=upstream+'/blob/'+revision+'/';
export const gym='https://github.com/Farama-Foundation/Gymnasium/blob/v1.2.3/gymnasium/envs/mujoco/';
export const here='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/promptpo/';
export const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

async function bytes(url,signal,digest){
  const res=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('HTTP '+res.status);
  const b=await res.arrayBuffer();
  return new Uint8Array(digest?await verified(b,digest):b);
}
export async function asset(path,signal){
  const key=local[path];
  if(!key)throw Error('Unrecognized local asset');
  const p=new URL(path,import.meta.url);
  p.searchParams.set('v',key.slice(0,12));
  return bytes(p,signal,key);
}
export async function scenes(signal){
  return JSON.parse(text(await asset('scenes.json',signal)));
}

// Fetch only files listed by the fixed manifest. No upstream Python file is
// republished with the gallery. Both origins must supply exactly the same bytes.
export async function original(path,signal){
  if(!Object.hasOwn(locked,path))throw Error('Unknown PromptPO path');
  const from=['https://raw.githubusercontent.com/Stephanehk/PromptPO/'+revision+'/'+path,
              'https://cdn.jsdelivr.net/gh/Stephanehk/PromptPO@'+revision+'/'+path];
  let why;
  for(const url of from){
    signal.throwIfAborted();
    const abort=new AbortController(),stop=()=>abort.abort();
    signal.addEventListener('abort',stop,{once:true});
    const timer=setTimeout(stop,12000);
    try{return await bytes(url,abort.signal,locked[path])}
    catch(e){why=e.message}
    finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
  }
  throw Error('PromptPO · '+path+' · '+why);
}
