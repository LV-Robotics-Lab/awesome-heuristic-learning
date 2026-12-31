import {verified} from '../upstream.js';
import {sha,revision} from './hashes.js';

export const root='https://github.com/nickfast2025/AlgoDig/blob/'+revision+'/digs/001-fisher/replication/';
export const text=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);

export async function read(name,signal,digest=sha[name]){
  if(!digest)throw Error('Missing integrity check for '+name);
  const url=new URL(name,import.meta.url);
  url.searchParams.set('v',digest.slice(0,12));
  const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  return new Uint8Array(await verified(await r.arrayBuffer(),digest));
}
