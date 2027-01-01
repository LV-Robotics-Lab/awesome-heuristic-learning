// These SHA-256 locks are checked before Python import and MJCF compilation.
import {verified} from '../upstream.js';
import init from '../vendor/mj41/init.js';
import {loadPy312} from '../py312.js';
const manifest='487a5ac7087238e5628043be65ea4e0dd30511914a82e819bc728c761f761f4d';
const engine='b4b59d8129e7435b1f756cbdd58b8b20bb52f79026efbb84866a18dc6483d42b';
const path=name=>new URL(name,import.meta.url);
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const cache=['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&
  !new URL(location.href).searchParams.has('network');

async function read(url,limit,signal){
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),25000);
  const stop=()=>c.abort();
  signal?.throwIfAborted();
  signal?.addEventListener('abort',stop,{once:true});
  try{
    const res=await fetch(url,{credentials:'omit',signal:c.signal,referrerPolicy:'no-referrer'});
    if(!res.ok)throw Error('HTTP '+res.status);
    const cap=Number(res.headers.get('content-length'));
    if(cap>limit+2048)throw Error('Unexpected file size');
    const bytes=new Uint8Array(await res.arrayBuffer());
    if(bytes.length>limit)throw Error('Unexpected response');
    return bytes;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
}
async function unpack(file,digest){
  const stream=new Blob([await read(path(file),3e6)]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await verified(await new Response(stream).arrayBuffer(),digest));
}

function upstreamUrls(files,name){
  const mesh=name.startsWith('vendor/microduck_rl/');
  const [repo,rev]=mesh?files.model:files.origin;
  const file=mesh?name.slice('vendor/microduck_rl/'.length):name;
  const urls=['https://raw.githubusercontent.com/'+repo+'/'+rev+'/'+file,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+rev+'/'+file];
  if(cache)urls.unshift(path('../../media/sources/kwduck/'+name+'.bin'));
  return urls;
}

export async function acquire(files,requested,progress=()=>{}){
  const entries=Object.entries(requested),out={},ctrl=new AbortController();
  let next=0,count=0;
  const task=async()=>{
    while(next<entries.length&&!ctrl.signal.aborted){
      const [name,[n,sha]]=entries[next++];
      let reason;
      for(const url of upstreamUrls(files,name)){
        try{
          const bytes=await read(url,n,ctrl.signal);
          if(bytes.length!==n)throw Error('Unexpected size');
          out[name]=await verified(bytes,sha);
          progress(++count,entries.length);
          break;
        }catch(e){reason=e}
      }
      if(!out[name]){
        ctrl.abort();
        throw Error(name+' · '+(reason?.message||'download'));
      }
    }
  };
  await Promise.all(Array.from({length:4},task));
  return out;
}
export async function load(status){
  const files=JSON.parse(decode(await verified(await read(path('files.json'),85000),manifest)));
  const [remote,deps,wasmBinary,bridge,engineAdapter]=await Promise.all([
    acquire(files,{...files.sim,...files.meshes},(n,total)=>status('inputs',n,total)),
    unpack('deps.bin',files.bundle[1]),unpack('../vendor/mj41/mujoco.bin',engine),
    read(path('bridge.py'),75000),read(path('mujoco.py'),75000)
  ]);
  const mj=await init({wasmBinary,print:()=>{},printErr:m=>console.warn(m)});
  if(mj.mj_versionString()!=='4.1.0')throw Error('Expected MuJoCo 4.1.0');
  const py=await loadPy312({progress:(n,total)=>status('python',n,total),stderr:t=>console.warn(t)});
  const source={};
  function install(name,bytes){
    const p='/duck/'+name;
    py.FS.mkdirTree(p.slice(0,p.lastIndexOf('/')));
    py.FS.writeFile(p,bytes);
  }
  let at=0;
  for(const [name,[n,digest]] of Object.entries(files.vendor)){
    const bytes=deps.subarray(at,at+n);at+=n;
    install(name,await verified(bytes,digest));
  }
  if(at!==deps.length)throw Error('Vendor layout');
  for(const name of Object.keys(files.sim)){
    install(name,remote[name]);
    if(['walk.py','sim/bench.py','sim/environment.py','sim/plant.py','sim/signals.py'].includes(name))
      source[name]=decode(remote[name]);
  }
  mj.FS.mkdir('/duck');mj.FS.mkdir('/duck/assets');
  for(const name of Object.keys(files.meshes))mj.FS.writeFile('/duck/assets/'+name.split('/').at(-1),remote[name]);
  install('mujoco.py',engineAdapter);
  install('bridge.py',bridge);
  return {mj,py,source,files,install};
}
