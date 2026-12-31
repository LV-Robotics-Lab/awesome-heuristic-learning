// Optional historical Python / NumPy pair. Call once in a fresh **dedicated
// worker**. The normal site runtime and local wheel cache are unaffected.
import {verified} from './upstream.js';

const base='https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
const wheel='numpy-1.26.4-cp312-cp312-pyodide_2024_0_wasm32.whl';
const assets={
  'pyodide.mjs':[13779,'7f24c6655a79eacf0061d3d4e6a60dc0b1938812d15c52d7ff8b37d9e0689e51'],
  'pyodide.asm.js':[1229099,'919560652ed3dad3707cb3a394785da1e046fb13dc0defa162058ff230cb7eed'],
  'pyodide.asm.wasm':[10088051,'b7e66a19427a55010ac3367c1b6c64b893f9826f783412945fdf0c3337f3bc94'],
  'pyodide-lock.json':[106335,'cd50b49de944c579045e122fe8628b31f9ce446379f032f36c05e273d38766e0'],
  'python_stdlib.zip':[2341872,'72894522b791858b9d613ac786b951d8b5094035dcf376313ea24a466810f336'],
  [wheel]:[11959269,'4a2f5303a88a0747c5e6c80701e0ff4ff5667e487c0c9f9c73875e4d88f4cf9a']
};
export const downloadSize=Object.values(assets).reduce((n,[length])=>n+length,0);
const mime=name=>name.endsWith('.wasm')?'application/wasm':
  name.endsWith('js')?'text/javascript':name.endsWith('json')?'application/json':'application/octet-stream';

async function read(name){
  const [length,hash]=assets[name];
  const urls=[base+name,base.replace('//cdn.','//gcore.')+name,
              base.replace('//cdn.','//fastly.')+name];
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    urls.unshift(new URL('../media/sources/pyodide-0.26.4/'+name,import.meta.url).href);
  let failure;
  for(const url of urls){
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),35000);
    try{
      const r=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error('HTTP '+r.status);
      const bytes=await r.arrayBuffer();
      if(bytes.byteLength!==length)throw Error('Unexpected size');
      return new Blob([await verified(bytes,hash)],{type:mime(name)});
    }catch(e){failure=e}
    finally{clearTimeout(timer)}
  }
  throw Error(name+': '+(failure?.message||failure));
}

async function moduleFrom(blob){
  const url=URL.createObjectURL(blob);
  try{return await import(url)}finally{URL.revokeObjectURL(url)}
}

export async function loadPy312({progress=()=>{},stdout=()=>{},stderr=()=>{}}={}){
  if(typeof DedicatedWorkerGlobalScope==='undefined'||!(self instanceof DedicatedWorkerGlobalScope)||
      typeof self._createPyodideModule==='function')throw Error('A new dedicated worker is required');
  let got=0;
  const map=new Map();
  await Promise.all(Object.keys(assets).map(async name=>{
    const b=await read(name);
    map.set(base+name,b);
    got+=b.size;
    progress(got,downloadSize);
  }));
  // Pyodide 0.26 concatenates indexURL and asset names internally. Give only
  // this worker verified in-memory bytes during bootstrap, never a second fetch.
  const previous=self.fetch;
  try{
    self.fetch=async input=>{
      const key=input instanceof Request?input.url:String(input);
      const payload=map.get(key);
      if(!payload)throw Error('Unexpected Python dependency');
      return new Response(payload);
    };
    await moduleFrom(map.get(base+'pyodide.asm.js'));
    const {loadPyodide,version}=await moduleFrom(map.get(base+'pyodide.mjs'));
    if(version!=='0.26.4')throw Error('Pyodide version mismatch');
    const py=await loadPyodide({indexURL:base,stdout,stderr});
    await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
    py.runPython("import sys,numpy\nassert sys.version_info[:3]==(3,12,1) and numpy.__version__=='1.26.4'");
    return py;
  }finally{self.fetch=previous;map.clear()}
}
