import {original,verified} from '../upstream.js';

export const repo='oceanhao/card';
export const sha='1bd4738723f0e2b2f6e1296b828c0fba04c1b4ba';
export const root='https://github.com/'+repo+'/blob/'+sha+'/rocket-chairs/';
export const digests={
  'rocket-chairs/policy.js':'b2857d7bfec855867601400d1cf6c8a28f50aaf6215b4e2172bb0e63ac68a814',
  'rocket-chairs/policy.py':'f2114f6c8d55c62c2ed3cf7b22159bde374982b7179a38dbdf14886d74a3dcff',
  'rocket-chairs/arena.bin':'557758121882a3584472a83da8bacfd05cb7ddb759a11e1bc7bd9e6de65cea62',
  'inhand/mj332.bin':'1d2e4b2b91cd02cebefc204f21bfe11fd06a876120051503745fb8503a4f8efe'
};
async function bytes(path,signal){
  if(!Object.hasOwn(digests,path))throw Error('Unknown rocket input');
  const digest=digests[path];
  const key=new URL('./asset/'+digest,import.meta.url).href;
  let cache,data;
  try{
    cache=await globalThis.caches?.open('card-rockets-v1');
    const hit=await cache?.match(key);
    if(hit)return await verified(await hit.arrayBuffer(),digest);
  }catch{}
  try{
    data=await original({repo,sha,path,file:'card/'+path,digest,signal,timeout:2700});
  }catch(error){
    if(signal.aborted)throw error;
    const r=await fetch('https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha,
      {headers:{Accept:'application/vnd.github.raw+json'},credentials:'omit',referrerPolicy:'no-referrer',signal});
    if(!r.ok)throw Error('Cannot fetch '+path+' ('+r.status+')');
    data=await verified(await r.arrayBuffer(),digest);
  }
  try{await cache?.put(key,new Response(data))}catch{}
  return data;
}
async function unpack(buf){
  const data=new Response(buf).body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(data).arrayBuffer();
}
export async function resources(signal){
  const decode=v=>new TextDecoder().decode(v);
  const [js,py,arena,engine]=await Promise.all([
    bytes('rocket-chairs/policy.js',signal).then(decode),
    bytes('rocket-chairs/policy.py',signal).then(decode),
    bytes('rocket-chairs/arena.bin',signal).then(unpack),
    bytes('inhand/mj332.bin',signal).then(unpack).then(v=>WebAssembly.compile(v))
  ]);
  return {js,py,arena,engine};
}
