import {verified} from '../upstream.js';

export const repo='NJU-SOARLAB/HeurSwiftBox';
export const sha='671481abc5e2ea23ee1617f33453f9ac7ffc7848';
export const tree='https://github.com/'+repo+'/tree/'+sha;
export const script='web/runtime.js',kernel='build/swiftbox.wasm',weights='models/swiftbox.sbx';
export const hashes={
  [script]:'5713cf7634fb39188d6c389f16c1a79b9caf93fa249bc5169e05e9954fcd5fe5',
  [kernel]:'7878713505001c0fb46d54d0f5c8b05435493be1be35c169bc0e2b384c299eb5',
  [weights]:'f4dcbdb98391199532854d0e344f6709a57527bda59cc38f959eb7005ee0ad8e'
};
export const samples={
  'cyclist.webp':'1c88aae40c800bb250c708f70942d9faff8569209aea70876413884d1ccb7e88',
  'cat.png':'596aa1e7cb875eb79f437e310381d26b338a81c2da23439704a73c4651e8c4bb'
};
export async function sample(key,signal){
  const name=key==='cat'?'cat.png':'cyclist.webp';
  const res=await fetch(new URL('./'+name,import.meta.url),{signal});
  return new Blob([await verified(new Uint8Array(await res.arrayBuffer()),samples[name])]);
}
async function pinned(path){
  const urls=['https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha,
    'https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/'+path];
  for(const [i,url] of urls.entries()){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);
    try{
      const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
      if(!res.ok)continue;
      const bytes=i?new Uint8Array(await res.arrayBuffer()):Uint8Array.from(atob((await res.json()).content),c=>c.charCodeAt(0));
      return await verified(bytes,hashes[path]);
    }catch{}finally{clearTimeout(timer)}
  }
  throw Error('SHA-256 · '+path+' unavailable · '+sha.slice(0,8));
}
export async function load(){
  const [raw,wasm,model]=await Promise.all([script,kernel,weights].map(pinned));
  return {code:new TextDecoder().decode(raw),wasm,model};
}
