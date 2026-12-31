import {fixed,exact} from '../jepa2265/simulation.js';
import {verified} from '../upstream.js';

export const release='https://github.com/MineSunshineone/elf3-heuristic-learning';
export const revision='faccdd84fc9f02d219c40d15a6d1533c262bc2fa';
export const blob=path=>release+'/blob/'+revision+'/'+path;
export const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export async function manifest(signal){
  const raw=await fixed(new URL('./pins.json',import.meta.url),
    '9c9b2feefae129daeda3e165a9aee6998c533f0b3c5ce9056a0a7d3fd5a07cba',signal);
  return JSON.parse(raw);
}
export async function checked(files,signal){
  const spec=await manifest(signal),safe={};
  for(const [path,[size,digest]] of Object.entries(spec.files)){
    const bytes=files[path];
    if(!(bytes instanceof Uint8Array)||bytes.length!==size)throw Error('Unexpected file '+path);
    safe[path]=await verified(bytes,digest);
  }
  return safe;
}
export async function remote(signal,progress){
  const {repo,files}=await manifest(signal);
  const output={},paths=Object.keys(files);
  let cursor=0,count=0;
  async function get(){
    while(cursor<paths.length){
      const path=paths[cursor++],[size,sha]=files[path];
      const routes=[
        'https://raw.githubusercontent.com/'+repo+'/'+revision+'/'+path,
        'https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+revision
      ];
      let failed;
      for(const [i,url] of routes.entries()){
        signal.throwIfAborted();
        const ctrl=new AbortController(),cancel=()=>ctrl.abort();
        signal.addEventListener('abort',cancel,{once:true});
        const timer=setTimeout(cancel,12000);
        try{
          const r=await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer',
            headers:i?{Accept:'application/vnd.github.raw+json'}:{}});
          if(!r.ok||!r.body)throw Error('HTTP '+r.status);
          output[path]=await exact(r.body,size,sha);
          progress?.(++count,paths.length);
          break;
        }catch(e){failed=e}
        finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
      }
      if(!output[path])throw Error(path+' · '+failed.message);
    }
  }
  await Promise.all([get(),get()]);
  return output;
}
