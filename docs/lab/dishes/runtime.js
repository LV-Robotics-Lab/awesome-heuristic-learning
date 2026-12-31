import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {verified} from '../upstream.js';
import makeWorld from './mj331/scene.js';
import {sha, size} from './mj331/build.js';
import {bridge} from './bridge.js';
const url=path=>new URL(path,import.meta.url).href;
const bytes=async (path,timeout=45000)=>{
  const r=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return new Uint8Array(await r.arrayBuffer());
};
const text=bytes=>new TextDecoder().decode(bytes);
const local=async p=>text(await bytes(url(p)));
async function author(info,progress){
  const raw=`https://raw.githubusercontent.com/${info.repo}/${info.commit}/${info.root}/`;
  const mirror=`https://cdn.jsdelivr.net/gh/${info.repo}@${info.commit}/${info.root}/`;
  const files={},pending=Object.entries(info.files);
  let n=0;
  async function collect(){
    while(pending.length){
      const [key,rec]=pending.shift();
      let why;
      for(const root of [raw,mirror]){
        try{
          const b=await bytes(root+key,20000);
          if(b.length!==rec.size)throw Error('Unexpected size');
          files[key]=await verified(b,rec.sha256);
          break;
        }catch(e){why=e}
      }
      if(!files[key])throw Error(key+' · '+why.message);
      progress('sources',++n);
    }
  }
  await Promise.all([collect(),collect(),collect()]);
  return files;
}
async function python(){
  const py=await loadPyodide({indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/'),
    stdout:()=>{},stderr:()=>{}});
  await py.loadPackage(['numpy','scipy'],{checkIntegrity:true,
    messageCallback:()=>{},errorCallback:s=>{throw Error(s)}});
  return py;
}
async function engine(){
  const stream=new Response(await bytes(url('./mj331/engine.bin'))).body.pipeThrough(new DecompressionStream('gzip'));
  const wasmBinary=new Uint8Array(await new Response(stream).arrayBuffer());
  if(wasmBinary.length!==size)throw Error('MuJoCo length');
  return makeWorld({wasmBinary:await verified(wasmBinary,sha),print:()=>{},printErr:()=>{}});
}
function mirror(source, target, dir){
  target.mkdirTree(dir);
  for(const key of source.readdir(dir)){
    if(key==='.'||key==='..')continue;
    const path=dir+'/'+key;
    if(source.isDir(source.stat(path).mode))mirror(source,target,path);
    else target.writeFile(path,source.readFile(path));
  }
}
export async function load(progress=()=>{}){
  const info=JSON.parse(await local('./sources.json'));
  const [py,mj,files,g1,hands,bindings,controller,metrics]=await Promise.all([
    python().then(x=>{progress("python");return x}),engine().then(x=>{progress("wasm");return x}),author(info,progress),
    bytes(info.wheel.url,90000).then(b=>verified(b,info.wheel.sha256)).then(x=>{progress("g1");return x}).catch(e=>{throw Error('mjlab 1.6.0 · '+e.message)}),
    bytes(url('./hands.zip')).then(b=>verified(b,info.hands.sha256)),
    local('./bindings.py'),local('./controller.py'),local('./metrics.py')
  ]);
  progress('model');
  // All code, model bytes and packages are now local. No further network
  // access is required by the isolated worker for this run or any reset.
  for (const key of ['fetch','XMLHttpRequest','WebSocket','EventSource','WebTransport','Worker','SharedWorker','importScripts'])
    Object.defineProperty(globalThis,key,{value:undefined,writable:false,configurable:false});
  const world=bridge(mj);
  py.registerJsModule('wash_engine',world.api);
  for(const folder of ['src','inputs','results'])py.FS.mkdirTree('/task/'+folder);
  for(const [key,b] of Object.entries(files))py.FS.writeFile('/task/'+key,b);
  py.FS.writeFile('/g1.whl',g1);
  py.FS.writeFile('/hands.zip',hands);
  py.runPython(bindings,{filename:'/bindings.py'});
  mirror(py.FS,mj.FS,'/assets');
  py.runPython(metrics,{filename:'/metrics.py'});
  py.runPython(controller,{filename:'/controller.py'});
  const sources=Object.fromEntries(Object.entries(files).map(([key,b])=>[key,text(b)]));
  return {py,world,sources,info};
}
