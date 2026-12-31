import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {solver} from '../vendor/mj315/index.js';
import {verified} from '../upstream.js';
import {physics} from './physics.js';

const local=p=>new URL(p,import.meta.url).href;
const text=b=>new TextDecoder().decode(b);
async function read(path,expected){
  const r=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  const b=new Uint8Array(await r.arrayBuffer());
  if(expected){
    if(b.length!==expected.bytes)throw Error('Unexpected length');
    await verified(b,expected.sha256);
  }
  return b;
}
async function gunzip(file,metadata){
  const zip=await read(local(file),metadata);
  const stream=new Response(zip).body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function originals(info,progress){
  const pending=Object.keys(info.files).filter(k=>k==='LICENSE'||k.endsWith('.py'));
  const bases=['https://raw.githubusercontent.com/'+info.repo+'/'+info.commit+'/',
    'https://cdn.jsdelivr.net/gh/'+info.repo+'@'+info.commit+'/'];
  const files={};
  let n=0;
  async function next(){
    while(pending.length){
      const path=pending.shift();
      let error;
      for(const base of bases){
        try {files[path]=await read(base+path,info.files[path]);break}
        catch(e){error=e}
      }
      if(!files[path])throw Error(path+' · '+String(error));
      progress('source',++n);
    }
  }
  await Promise.all([next(),next(),next()]);
  return files;
}
async function python(){
  const py=await loadPyodide({indexURL:local('../pybot/python/'),
    packageBaseUrl:local('../hlimage/wheels/'),stdout:()=>{},stderr:()=>{}});
  const opt={checkIntegrity:true,messageCallback:()=>{},errorCallback:e=>{throw Error(e)}};
  await py.loadPackage(['numpy','scipy','opencv-python'],opt);
  const wheel='shapely-2.1.2-cp314-cp314-pyemscripten_2026_0_wasm32.whl';
  const meta={bytes:851981,sha256:'0c2dec4d6d251e53007db02416d0163e272a161dbb9248d31a841032098e75a3'};
  const data=await read('https://cdn.jsdelivr.net/pyodide/v314.0.8/full/'+wheel,meta);
  const net=globalThis.fetch;
  try{
    globalThis.fetch=(url,...args)=>{
      if(String(url?.url||url).endsWith('/'+wheel))return Promise.resolve(new Response(data));
      return net(url,...args);
    };
    await py.loadPackage('shapely',opt);
  }finally{globalThis.fetch=net}
  return py;
}
async function models(spec){
  const all=await gunzip('./scene.bin',spec.model);
  if(all.length!==spec.mjb*(Object.keys(spec.variants).length+1))throw Error('Invalid scene storage');
  const base=all.subarray(0,spec.mjb),variants=new Map([['main',base]]);
  for(const [seed,{index,hash}] of Object.entries(spec.variants)){
    const bytes=all.subarray(index*spec.mjb,(index+1)*spec.mjb);
    for(let i=0;i<bytes.length;i++)bytes[i]^=base[i];
    variants.set(seed,await verified(bytes,hash));
  }
  return variants;
}
async function tables(spec){
  const data=await gunzip('./predict.bin',spec.predictions);
  const files={};
  let offset=0;
  for(const row of spec.library){
    const a=new Uint8Array(row.bytes);
    for(let i=0;i<8;i++)for(let k=i;k<a.length;k+=8)a[k]=data[offset++];
    files[row.glyph+'.npy']=await verified(a,row.sha256);
  }
  if(offset!==data.length)throw Error('Unexpected data after last push');
  return files;
}
export async function load(progress=()=>{}){
  const [source,scene]=await Promise.all(['./sources.json','./scene.json'].map(p=>read(local(p))));
  const info=JSON.parse(text(source)),spec=JSON.parse(text(scene));
  if(spec.commit!==info.commit)throw Error('Mixed revisions');
  const [py,e,files,variants,library,bindings,driver]=await Promise.all([
    python().then(x=>{progress('python');return x}),solver(),originals(info,progress),
    models(spec),tables(spec).then(x=>{progress('library');return x}),
    read(local('./bindings.py')),read(local('./driver.py'))
  ]);
  progress('bind');
  // Close the worker's network surface before importing the checked sources.
  for(const key of ['fetch','XMLHttpRequest','WebSocket','EventSource','WebTransport','Worker',
    'SharedWorker','importScripts'])Object.defineProperty(globalThis,key,{value:undefined,writable:false,configurable:false});
  const live=physics(e,spec,variants);
  py.registerJsModule('push_engine',live.api);
  py.FS.mkdirTree('/task/experiments');
  py.FS.mkdirTree('/tables');
  py.FS.writeFile('/scene.json',scene);
  for(const [path,b] of Object.entries(files))py.FS.writeFile('/task/'+path,b);
  for(const [path,b] of Object.entries(library))py.FS.writeFile('/tables/'+path,b);
  py.runPython(text(bindings),{filename:'/bindings.py'});
  py.runPython(text(driver),{filename:'/driver.py'});
  const sourceText=Object.fromEntries(Object.entries(files).map(([path,b])=>[path,text(b)]));
  return {py,live,sourceText,info};
}
