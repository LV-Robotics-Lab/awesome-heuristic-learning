// Pinned evidence can be served by the offline archive. Never execute arbitrary responses.
export async function verified(bytes,digest){
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(actual!==digest)throw Error('Source digest mismatch');
  return bytes;
}
export async function original({repo,sha,path,file,digest,signal,timeout=8000}){
  const urls=['https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/'+path];
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    urls.unshift(new URL('../media/sources/'+file,import.meta.url));
  let last;
  for(const url of urls){
    if(signal.aborted)throw signal.reason;
    const ctrl=new AbortController(),stop=()=>ctrl.abort();
    const timer=setTimeout(stop,timeout);
    signal.addEventListener('abort',stop,{once:true});
    try{
      const r=await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error('HTTP '+r.status);
      const bytes=await r.arrayBuffer();
      return await verified(bytes,digest);
    }catch(e){last=e}
    finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
  }
  throw last;
}
