export const repo='wangmiaowei/cloth-simulator';
export const sha='cb88cce524efeb30e4745c81e8b0b16449cbf0de';
export const tree='https://github.com/'+repo+'/tree/'+sha;
export const hashes={
  'example.py':'760c933724934514b7d731e4f119d80b1586b405c4117954b4d59d4402b69169',
  'rule.py':'ff4b378e10f76834946e2adce29565579d87b22ea02233e718c8d899b803f63c',
  'index.html':'00fae9075221ffb68d4ae3f6ae128178a7a3bd002605a69ad245cc2cea423082'
};
export async function file(name){
  const urls=['https://api.github.com/repos/'+repo+'/contents/'+name+'?ref='+sha,
    'https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+name,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/'+name];
  const {verified}=await import('../upstream.js');
  for(const [i,url] of urls.entries()){
    const control=new AbortController();
    const timer=setTimeout(()=>control.abort(),9000);
    try{
      const resp=await fetch(url,{signal:control.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!resp.ok)continue;
      const bytes=i===0?Uint8Array.from(atob((await resp.json()).content),s=>s.charCodeAt(0)):new Uint8Array(await resp.arrayBuffer());
      await verified(bytes,hashes[name]);
      return [name,{text:new TextDecoder().decode(bytes),link:tree.replace('/tree/','/blob/')+'/'+name}];
    }catch{}finally{clearTimeout(timer)}
  }
  throw Error('Could not verify '+name+' · '+sha.slice(0,8));
}
