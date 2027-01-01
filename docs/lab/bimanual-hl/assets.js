import {verified,original} from '../upstream.js';
import {upstream} from './sources.js';

export const here=path=>new URL(path,import.meta.url);
export const github='https://github.com/'+upstream.repo+'/blob/'+upstream.rev+'/';
export const text=buf=>new TextDecoder('utf-8',{fatal:true}).decode(buf);
export async function read(name,meta,signal){
  const res=await fetch(here(name),{signal});
  if(!res.ok)throw Error(name+' · HTTP '+res.status);
  if(!meta)return res.text();
  const data=new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(data.byteLength!==meta.size)throw Error('Length mismatch · '+name);
  return verified(data,meta.sha??meta.digest);
}
export async function programs(signal,rect=false,turbo=false){
  const bundle=JSON.parse(text(await read('sources.bin',upstream,signal)));
  if(Object.keys(bundle).length!==upstream.count)throw Error('Unexpected source count');
  const result={};
  for(const [name,text] of Object.entries(bundle))result[name]={title:name,text,link:github+name};
  for(const file of ['mujoco.py','engine.py',...(rect?['rect413.py']:[]),...(turbo?['jpeg.py']:[])]){
    const path=file+'.txt';
    result[file]={title:file,text:await read(path,null,signal),link:here(path).href,archive:true};
  }
  return result;
}

// The hardware branch takes only frozen, hashed inputs. No device requests.
export async function trialSources(ledger=false){
  return ledger?{...upstream.files,...(await import('./ledger.js')).files}:upstream.files;
}
export async function receive(signal,progress=()=>{},ledger=false){
  const data={},all=Object.entries(await trialSources(ledger)),pending=[...all];
  const missing=()=>all.filter(([k])=>!data[k]);
  const tell=()=>progress(all.length-missing().length,all.length);
  async function next(){
    while(pending.length){
      signal.throwIfAborted();
      const [name,f]=pending.shift(),path=upstream.trial+'/'+name;
      try{
        const raw=await original({repo:upstream.repo,sha:upstream.rev,path,file:'bimanual-hl/'+path,
          digest:f.sha,signal,timeout:20000});
        if(raw.byteLength!==f.bytes)throw Error('Length mismatch · '+path);
        data[name]=new Uint8Array(raw);
        tell();
      }catch{signal.throwIfAborted()}
    }
  }
  if(!ledger)await Promise.all([next(),next(),next()]);
  return {data,missing,ledger,async add(files){
    for(const f of files){
      signal.throwIfAborted();
      const matches=missing().filter(([,m])=>m.bytes===f.size);
      if(!matches.length)continue;
      const b=new Uint8Array(await f.arrayBuffer());
      for(const [name,m] of matches){
        try{data[name]=new Uint8Array(await verified(b,m.sha));break}catch{}
      }
    }
    return !missing().length;
  }};
}
