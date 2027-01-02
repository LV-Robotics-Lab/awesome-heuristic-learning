import {verified} from '../upstream.js';
import {instrument} from './instrument.js';
import {build} from './compile.js';

const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const url=f=>new URL(f,import.meta.url).href;
const owner='nanodo2026/muse-rover-heuristic-learning';
async function local(file){
  const r=await fetch(url(file),{credentials:'omit'});
  if(!r.ok)throw Error('Missing '+file+' ('+r.status+')');
  return r;
}
async function obtain(list,sha){
  let issue='';
  for(const src of list){
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),17000);
    try{
      const r=await fetch(src,{signal:c.signal,credentials:'omit',cache:'force-cache',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error('HTTP '+r.status);
      if(src.startsWith('https://api.github.com/')){
        const {content}=await r.json();
        const buf=Uint8Array.from(atob(content),x=>x.charCodeAt(0));
        return new Uint8Array(await verified(buf,sha));
      }
      return new Uint8Array(await verified(await r.arrayBuffer(),sha));
    }catch(err){issue=err.message}finally{clearTimeout(timer)}
  }
  throw Error(list[0].split('/').at(-1)+' · '+issue);
}

async function toolchain(pins,progress){
  let count=0;
  const tools={};
  await Promise.all(Object.keys(pins.assets).map(async key=>{
    const [sha,size]=pins.assets[key];
    const f='go/'+key+'.bin';
    const bytes=await (await local(f)).arrayBuffer();
    if(bytes.byteLength!==size)throw Error('Incomplete '+f);
    await verified(bytes,sha);
    progress('tool',count+=size);
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    tools[key]=new Uint8Array(await new Response(stream).arrayBuffer());
  }));
  return tools;
}
export async function prepare(progress,supplied){
  const pins=await (await local('pins.json')).json();
  const source={},entries=Object.entries(pins.files),sha=pins.rev;
  let count=0;
  progress('source',0);
  const reads=await Promise.all(entries.map(async([name,digest])=>{
    const localFile=supplied?.find(f=>f.name===name.split('/')[1]);
    const bytes=localFile?await verified(await localFile.arrayBuffer(),digest):await obtain([
      'https://raw.githubusercontent.com/'+owner+'/'+sha+'/'+name,
      'https://cdn.jsdelivr.net/gh/'+owner+'@'+sha+'/'+name,
      'https://api.github.com/repos/'+owner+'/contents/'+name+'?ref='+sha
    ],digest);
    progress('source',++count);
    return decode(bytes);
  }));
  entries.forEach(([name],i)=>source[name]=reads[i]);
  const files={...source};
  for(const [k,digest] of Object.entries(pins.local)){
    const name=k.split('/')[1]+'.txt';
    source[k]=decode(await verified(await (await local(name)).arrayBuffer(),digest));
  }
  let cache,bytes;
  const id=url('private-build/'+pins.output);
  try{
    cache=await caches.open('ahl-rover-build-v1');
    const hit=await cache.match(id);
    if(hit)bytes=new Uint8Array(await verified(await hit.arrayBuffer(),pins.output));
  }catch{}
  if(!bytes){
    progress('tool',0);
    const tools=await toolchain(pins,progress);
    bytes=await build(tools,instrument(source),progress);
    await verified(bytes,pins.output);
    try{
      await cache?.put(id,new Response(bytes));
      for(const r of await cache?.keys()||[])if(r.url!==id)await cache.delete(r);
    }catch{}
  }else progress('cached');
  return {module:await WebAssembly.compile(bytes),files,sha,hash:pins.output};
}
