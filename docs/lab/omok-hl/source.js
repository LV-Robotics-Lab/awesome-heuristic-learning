import {verified} from '../upstream.js';

export const repo='sjjeong94/omok-hl',sha='cbdf3e07d179933817f3ad0f45649bf78c205257';
const path='players/pilot/round-005';
export const tree='https://github.com/'+repo+'/tree/'+sha+'/'+path;
export const hashes={
  'engine.py':'ddbd3436d5e8d32e56630e4f3987fce002bf52b5d63631db9ccf6bd74c95a386',
  'player.py':'bcd629a19a810f9ab2892ce4c4c7ef1aea4ae4c9db9ac302fe557983e739ffd9',
  'tables.json':'f3d6fcfc7fd2b6abf00856d781eb6dd29247b953bbe7a9a287fff0d0346a7ad0'
};
export async function file(name){
  const urls=['https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path+'/'+name,
    'https://api.github.com/repos/'+repo+'/contents/'+path+'/'+name+'?ref='+sha,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/'+path+'/'+name];
  for(const [i,url] of urls.entries()){
    const control=new AbortController();
    const timeout=setTimeout(()=>control.abort(),9000);
    try{
      const resp=await fetch(url,{signal:control.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!resp.ok)continue;
      const bytes=i===1?Uint8Array.from(atob((await resp.json()).content),s=>s.charCodeAt(0)):new Uint8Array(await resp.arrayBuffer());
      await verified(bytes,hashes[name]);
      return [name,{text:new TextDecoder().decode(bytes),link:tree.replace('/tree/','/blob/')+'/'+name}];
    }catch{ /* Try the next source with the same digest. */ }
    finally{clearTimeout(timeout)}
  }
  throw Error(name+' · '+sha.slice(0,8));
}
