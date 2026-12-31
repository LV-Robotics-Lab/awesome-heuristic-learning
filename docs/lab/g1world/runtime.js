import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {verified} from '../upstream.js';
import makeWorld from './mj332/scene.js';
import {sha,size} from './mj332/build.js';
import {bridge} from './bridge.js';

const url=p=>new URL(p,import.meta.url).href;
const decode=b=>new TextDecoder().decode(b);
async function bytes(target,timeout=65000){
  const res=await fetch(target,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)});
  if(!res.ok)throw Object.assign(Error('HTTP '+res.status),{status:res.status});
  return new Uint8Array(await res.arrayBuffer())
}
async function text(p){return decode(await bytes(url(p)))}
async function engine(){
  const packed=await bytes(url('./mj332/engine.bin'));
  const stream=new Response(packed).body.pipeThrough(new DecompressionStream('gzip'));
  const b=new Uint8Array(await new Response(stream).arrayBuffer());
  if(b.length!==size)throw Error('MuJoCo byte count changed');
  return makeWorld({wasmBinary:await verified(b,sha),print:()=>{},printErr:()=>{}})
}
async function python(){
  const py=await loadPyodide({indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/'),
    stdout:()=>{},stderr:()=>{}});
  await py.loadPackage(['numpy','scipy'],{checkIntegrity:true,messageCallback:()=>{},
    errorCallback:s=>{throw Error(s)}});
  return py
}
async function readFile(pin,name){
  const key=pin.files[name],u='https://raw.githubusercontent.com/'+pin.repo+'/'+pin.sha+'/'+name;
  let b;
  for(let i=0;i<3;i++){
    try{b=await bytes(u,95000);break}
    catch(e){
      if(i===2||e.status<500)throw Error(name+' · '+e.message);
      await new Promise(resolve=>setTimeout(resolve,(i+1)*950));
    }
  }
  if(b.length!==key.size)throw Error('File length changed · '+name);
  try{return await verified(b,key.sha256)}catch{throw Error('SHA-256 · '+name)}
}
async function takeFiles(manifest,py,mj,progress){
  const sources={},pending=[];
  let total=0,done=0,loaded=0;
  for(const [role,pin] of Object.entries(manifest)){
    for(const [name,desc] of Object.entries(pin.files)){
      if(desc.use==='evidence')continue;
      pending.push({role,pin,name});
      total+=desc.size;
    }
  }
  const count=pending.length;
  async function one(){
    while(pending.length){
      const {role,pin,name}=pending.shift();
      const b=await readFile(pin,name);
      const path='/task/'+(role==='code'?'':'upstream/')+name;
      if(name.startsWith('assets/')){
        mj.FS.mkdirTree('/task/upstream/assets');
        mj.FS.writeFile(path,b,{canOwn:true})
      }else {
        py.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
        py.FS.writeFile(path,b);
        if(role==='code')sources[name]=decode(b);
      }
      loaded+=b.length;
      progress('source',{loaded,total,done:++done,count})
    }
  }
  await Promise.all([one(),one(),one(),one()]);
  return sources
}

export async function load(progress=()=>{}){
  progress('libraries');
  const [manifest,py,mj,bindings,driver]=await Promise.all([
    text('./sources.json').then(JSON.parse),python(),engine(),text('./bindings.py'),text('./driver.py')]);
  const sources=await takeFiles(manifest,py,mj,progress);
  for(const name of ['fetch','XMLHttpRequest','WebSocket','EventSource','WebTransport','Worker','SharedWorker','importScripts'])
    Object.defineProperty(globalThis,name,{value:undefined,writable:false,configurable:false});
  const world=bridge(mj);
  py.registerJsModule('g1engine',world.api);
  py.runPython(bindings,{filename:'/bindings.py'});
  py.runPython(driver,{filename:'/driver.py'});
  return {py,world,sources,manifest}
}
