import {verified} from '../upstream.js';

export const repo='pyromind-dynamics/Zero_NN_CasP_Humanoid_Precision_Assembly';
export const revision='05cd97ac77634673080d6328b039ccd1db4db752';
export const home='https://github.com/'+repo;
export const link=home+'/blob/'+revision+'/';
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
async function check(b,[size,digest]){
  if(!b||b.byteLength!==size)throw Error('Unexpected source length');
  return new Uint8Array(await verified(b,digest));
}
async function local(path){
  const r=await fetch(new URL(path,import.meta.url));
  if(!r.ok)throw Error('Missing '+path);
  return new Uint8Array(await r.arrayBuffer());
}
async function gunzip(raw,limit){
  const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const data=[];let n=0;
  for(;;){
    const {value:v,done}=await stream.read();
    if(done)break;
    if((n+=v.byteLength)>limit){await stream.cancel();throw Error('Archive too large')}
    data.push(v);
  }
  return new Uint8Array(await new Blob(data).arrayBuffer());
}
// Only use tar entries matching the published allowlist. Never extract files
// to disk, interpolate a URL from an entry, or trust an unverified program.
async function fromArchive(file,files){
  if(file.size>48*1024*1024)throw Error('Not the pinned archive');
  const body=await gunzip(file,140*1024*1024),members=new Map();
  const text=(k,len)=>decode(body.subarray(k,k+len)).split('\0')[0];
  for(let pos=0;pos+512<=body.length;){
    const prefix=text(pos+345,155);
    const raw=(prefix?prefix+'/':'')+text(pos,100);
    if(!raw)break;
    const n=parseInt(text(pos+124,12),8);
    if(!Number.isSafeInteger(n)||n<0||pos+512+n>body.length)throw Error('Invalid tar');
    const key=raw.slice(raw.indexOf('/')+1);
    if((!body[pos+156]||body[pos+156]===48)&&Object.hasOwn(files,key)){
      members.set(key,await check(body.slice(pos+512,pos+512+n),files[key]));
    }
    pos+=512+Math.ceil(n/512)*512;
  }
  if(members.size!==Object.keys(files).length)throw Error('Archive incomplete');
  return members;
}
async function fromAuthor(files,signal,progress){
  const index=Object.keys(files),all=new Map(),bytesTotal=index.reduce((s,k)=>s+files[k][0],0);
  let cache,cursor=0,bytes=0,failed=0;
  try{cache=await caches.open('cruzr-'+revision)}catch{}
  const base=['https://raw.githubusercontent.com/'+repo+'/'+revision+'/',
              'https://cdn.jsdelivr.net/gh/'+repo+'@'+revision+'/'];
  async function task(){
    while(cursor<index.length&&!signal.aborted){
      const k=index[cursor++],id=base[0]+k;
      let value;
      if(cache)try{
        const hit=await cache.match(id);
        if(hit)value=await check(await hit.arrayBuffer(),files[k]);
      }catch{}
      if(!value){
        for(const [attempt,prefix] of [...base,base[0]].entries()){
          signal.throwIfAborted();
          try{
            const timeout=AbortSignal.timeout(Math.max(attempt===2?45000:12000,files[k][0]/(attempt===2?60:200)));
            const r=await fetch(prefix+k,{signal:AbortSignal.any([signal,timeout]),credentials:'omit',referrerPolicy:'no-referrer'});
            if(!r.ok)continue;
            value=await check(await r.arrayBuffer(),files[k]);
            if(cache)try{await cache.put(id,new Response(value))}catch{}
            break;
          }catch{}
        }
      }
      if(!value){
        if(++failed>=5)throw Error('Five files unavailable');
        continue;
      }
      all.set(k,value);bytes+=value.length;
      if(!signal.aborted)progress({stage:'assets',n:all.size,total:index.length,bytes,bytesTotal});
    }
  }
  await Promise.all(Array.from({length:5},task));
  signal.throwIfAborted();
  if(all.size!==index.length)throw Error('Incomplete origin');
  return all;
}
async function assets(files,channel,progress){
  const abort=new AbortController();
  let receive;
  const archive=new Promise(resolve=>{receive=resolve});
  const bc=typeof BroadcastChannel==='function'&&channel?new BroadcastChannel(channel):null;
  if(bc)bc.onmessage=async e=>{
    try{const data=await fromArchive(e.data,files);receive(data)}
    catch{progress({stage:'invalid'})}
  };
  try{
    bc?.postMessage('ready');
    const online=fromAuthor(files,abort.signal,progress).catch(e=>{
      if(!bc)throw e;
      abort.abort();progress({stage:'offline'});return archive;
    });
    return await Promise.race([online,archive]);
  }finally{bc?.close();abort.abort()}
}
function caseXml(xml,manifest){
  const {edits,weld}=manifest;
  let modified=0;
  const text=xml.replace(/<(?:body|geom)\s[^>]+>/g,tag=>{
    const name=tag.match(/\bname="([^"]+)"/)?.[1];
    if(!Object.hasOwn(edits,name))return tag;
    modified++;
    for(const [k,v] of Object.entries(edits[name])){
      const reg=new RegExp('\\s'+k+'="[^"]*"');
      tag=reg.test(tag)?tag.replace(reg,' '+k+'="'+v+'"'):tag.replace(/(\/?\>)$/,' '+k+'="'+v+'"$1');
    }
    return tag;
  });
  if(modified!==Object.keys(edits).length)throw Error('Unexpected fixture layout');
  const fields=Object.entries(weld).map(([k,v])=>k+'="'+v+'"').join(' ');
  return text.replace('</mujoco>','<size memory="64M"/></mujoco>').replace('</equality>','<weld '+fields+'/></equality>').replace(/file="[^"]*\/([^"/]+)"/g,'file="$1"');
}
export async function inputs(channel,progress=()=>{}){
  const spec=JSON.parse(decode(await local('assets.json')));
  if(spec.repo!==repo||spec.revision!==revision)throw Error('Unexpected revision');
  const [sources,states,z,wasmBinary,bridge]=await Promise.all([
    assets(spec.files,channel,progress),
    local('states.bin').then(b=>check(b,spec.states)).then(b=>gunzip(b,spec.count*spec.stride*8)),
    local('inputs.bin').then(b=>check(b,spec.inputs)).then(b=>gunzip(b,2**21)),
    local('../vendor/mj42/mujoco.bin').then(b=>gunzip(b,12*1024*1024)),local('bridge.py')
  ]);
  const files={},vfs=new Map();
  for(const k of Object.keys(spec.files)){
    const name=k.split('/').pop(),data=sources.get(k);
    if(k.endsWith('.py'))files[name]={text:decode(data),link:link+k};
    else if(k!==spec.scene)vfs.set(name,data);
  }
  const xml=caseXml(decode(sources.get(spec.scene)),spec);
  return {spec,states:new Float64Array(states.buffer),z:JSON.parse(decode(z)),wasmBinary,files,vfs,xml,bridge:decode(bridge)};
}
