import {original,verified} from '../../upstream.js';

export const repo='oceanhao/card';
export const sha='1bd4738723f0e2b2f6e1296b828c0fba04c1b4ba';
export const tree='https://github.com/'+repo+'/blob/'+sha+'/humanoid/';
export const policies={score:'policy.py',balance:'balance.py',handstand:'handstand.py'};
export const digests={
  'policy.py':'bffcae803d90c5d00dc2569dbb6711992e646fba9a458d3ff55b2a8373bb6dea',
  'balance.py':'9c96850cd60091537d652a9dab7101bdc0fce86c95fb396b6e8778c3de6749a4',
  'handstand.py':'a7c15f4612f3933b326624d3e1d49207b00bcadbfdf11133a23e17908b1395c4',
  'engine/humanoid.mjb':'b379afd7042205ea881a8e110842019af205d2a0038ce1babeb10cfeb30b8ecf',
  'engine/mj332.bin':'39e4919ae4494fe97396e9397bd1f96b611ce40bfbb385d9a4992ae6c016ef30',
  'assets/episode.worker.js':'fafc5c27c159baa4e01cad8ad3fe2f8456e13f4341d28a85196d9b2d28576932'
};
const decoder=new TextDecoder();
export async function read(name,signal){
  if(!Object.hasOwn(digests,name))throw Error('Unexpected CARD asset');
  const path='humanoid/'+name,digest=digests[name];
  // Immutable pinned assets can be reused across policy switches. Verify
  // cached bytes against the same digest used for network responses.
  const key=new URL('./asset/'+digest,import.meta.url).href;
  let cache;
  try{
    cache=await globalThis.caches?.open('card-humanoid-v1');
    const hit=await cache?.match(key);
    if(hit)return await verified(await hit.arrayBuffer(),digest);
  }catch{}
  let bytes;
  try{
    bytes=await original({repo,sha,path,file:'card/'+path,digest,signal,timeout:2700});
  }catch(error){
    if(signal.aborted)throw error;
    // Pinned GitHub blob, including cases where the raw CDN has no cached entry.
    const response=await fetch('https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha,
      {signal,headers:{Accept:'application/vnd.github.raw+json'},credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('Cannot load CARD '+name+' ('+response.status+')');
    bytes=await verified(await response.arrayBuffer(),digest);
  }
  try{await cache?.put(key,new Response(bytes))}catch{}
  return bytes;
}
async function unzip(bytes){
  const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

// Only numeric literals in the pinned worker are used, never its JavaScript.
// Parsing avoids shipping a copied inverted pose or silently substituting a
// standing start. Bounds are in [lo,hi] order for 17 hinge joints.
export function inverted(source){
  const block=source.match(/,Ot=(\[[^\]]+\]),Pt=(\[[^\]]+\]),jt=(\[[^\]]+\]),Wt=([^,]+),fe=(\[[^\]]+\]),\$t=(\[\[.*?\]\])/);
  if(!block)throw Error('CARD handstand constants not found');
  function values(part,n){
    const v=block[part].replace(/[\[\]]/g,'').split(',').map(Number);
    if(v.length!==n||!v.every(Number.isFinite))throw Error('Invalid handstand inputs');
    return v;
  }
  return {pose:values(1,24),joint:values(2,11),shift:values(3,11),
    height:values(4,1)[0],quat:values(5,4),bounds:values(6,34)};
}

export async function resources(mode,signal){
  if(!Object.hasOwn(policies,mode))throw Error('Unknown CARD controller');
  const [model,engine,program,pose]=await Promise.all([
    read('engine/humanoid.mjb',signal).then(unzip),
    read('engine/mj332.bin',signal).then(unzip).then(b=>WebAssembly.compile(b)),
    read(policies[mode],signal).then(b=>decoder.decode(b)),
    mode==='handstand'?read('assets/episode.worker.js',signal).then(b=>inverted(decoder.decode(b))):null
  ]);
  return {model,engine,program,pose};
}
