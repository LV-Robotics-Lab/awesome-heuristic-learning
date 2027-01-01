import {sha256,openEngine} from '../engine.js?v=rounds1';
import {describe,decode,media,consume,code,project,revision} from './history.js?v=rounds1';

const local=name=>new URL(name,import.meta.url);
const opts=()=>({signal:AbortSignal.timeout(90000),credentials:'omit',referrerPolicy:'no-referrer'});

export async function database() {
  const r=await fetch(local('./catalog.json?v='+revision),opts());
  if(!r.ok)throw Error('catalog');
  const db=await r.json();
  if(db.revision!==revision)throw Error('revision');
  return db;
}
export async function binary(d){
  const res=await fetch(local('wasm/'+d.id+'.bin?v='+d.wasmHash.slice(0,16)),opts());
  if(!res.ok)throw Error('module');
  return consume(res.body.pipeThrough(new DecompressionStream('gzip')),d.module.length);
}
export async function source(d){
  for(const url of [code+d.path,'https://cdn.jsdelivr.net/gh/'+project+'@'+revision+'/go/'+d.path]){
    try{
      const r=await fetch(url,opts());
      if(!r.ok)continue;
      const s=await consume(r.body,d.module.bytes);
      if(await sha256(s)===d.module.sha)return new TextDecoder().decode(s);
    }catch{/* Both hosts serve the same version. */}
  }
  return '';
}
export async function loadData(d,update,file){
  if(!d.table)return null;
  const {archive,download,bytes}=d.table;
  const key=local('cache/'+archive);
  let cache;
  if(!file)try{
    cache=await caches.open('hl-go-archive-v1');
    const stored=await cache.match(key);
    if(stored){
      const hit=await consume(stored.body,download);
      if(await sha256(hit)===archive){
        update('unpack',0,bytes);
        return await decode(hit,d,n=>update('unpack',n,bytes));
      }
      await cache.delete(key);
    }
  }catch{/* Offline cache is optional. */}
  let data;
  if(file){
    if(file.size!==download&&file.size!==bytes)throw Error('weight');
    data=new Uint8Array(await file.arrayBuffer());
    if(file.size===bytes&&await sha256(data)===d.policyHash)return data;
  }else{
    update('fetch',0,download);
    const r=await fetch(media+d.file,opts());
    if(!r.ok)throw Error('download');
    data=await consume(r.body,download,n=>update('fetch',n,download));
  }
  update('unpack',0,bytes);
  const decoded=await decode(data,d,n=>update('unpack',n,bytes));
  if(cache&&!file){
    // Limit our cache. Loading all rounds must not evict hundreds of MB of
    // unrelated site data. Each entry is checked again before use.
    try{
      const keys=await cache.keys();
      while(keys.length>2)await cache.delete(keys.shift());
      await cache.put(key,new Response(data));
    }catch{/* May be denied in private windows. */}
  }
  return decoded;
}
export async function engine(db,v,n,update=()=>{},file){
  const d=describe(db,v,n);
  const [wasm,bytes]=await Promise.all([binary(d),loadData(d,update,file)]);
  update('load',d.policySize,d.policySize);
  return openEngine(wasm,bytes,d);
}
