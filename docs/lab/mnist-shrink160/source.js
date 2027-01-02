import {verified} from '../upstream.js';
export const repo='saikhamhein/experiment-03-mnist-algorithm-engineering';
export const sha='ee0816dff0c12c7ba115923b4242d9f214018e8e';
export const tree='https://github.com/'+repo+'/tree/'+sha;
export const demo='saikhamhein/saikhamhein.github.io';
export const demoSHA='5f51f5d4ff656d6731ca6f8eb8e5d2df2d88d6fc';
const doc='posts/experiment-03-mnist-algorithm-engineering/index.html';
export const hashes={
  'demo/inference.cpp':'5abfc4a0d9d71c8a159d345fe68bfa98aafcee3e2c41dd175870a5ff692b16be',
  'primary.hpp':'ea39c6badc0c65fb3de0bda24268f0103d17d88f8034179c5887fd482cc1cd0b',
  'digit.hpp':'65184309485801dc9cd81d0b664fd0ee759e7046f68a143ce45060c078203da9',
  'stroke.hpp':'f8bbfce669a73a953fd2a965548901ac5f0101b53230e35fff1269c57c523fc1'
};
async function read(project,ref,path,hash){
  const urls=['https://api.github.com/repos/'+project+'/contents/'+path+'?ref='+ref,
    'https://raw.githubusercontent.com/'+project+'/'+ref+'/'+path,'https://cdn.jsdelivr.net/gh/'+project+'@'+ref+'/'+path];
  for(const [i,url] of urls.entries()){
    try{
      const resp=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)});
      if(!resp.ok)continue;
      const bytes=i?new Uint8Array(await resp.arrayBuffer()):Uint8Array.from(atob((await resp.json()).content),c=>c.charCodeAt(0));
      return new TextDecoder().decode(await verified(bytes,hash));
    }catch{}
  }
  throw Error('SHA-256 · '+path+' unavailable · '+ref.slice(0,8));
}
export async function load(){
  const [html,...sources]=await Promise.all([
    read(demo,demoSHA,doc,'a73cfd103e1454c27b800a8d9abb4739f722a75bbd1e875175f0fd20dc84914f'),
    ...Object.entries(hashes).map(async([name,digest])=>[name,{text:await read(repo,sha,name,digest),link:tree.replace('/tree/','/blob/')+'/'+name}])
  ]);
  // Only the binary is extracted. No scripts in the source document are run.
  const binary=html.match(/atob\('(AGFz[A-Za-z0-9+/=]+)'\)/)[1];
  return {files:Object.fromEntries(sources),wasm:Uint8Array.from(atob(binary),c=>c.charCodeAt(0))};
}
