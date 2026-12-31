import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {verified} from '../upstream.js';
import {sources,sha256} from './release.js';

async function obtain(){
  let last;
  for(const path of sources){
    try{
      const r=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(16000)});
      if(!r.ok)throw Error('HTTP '+r.status);
      const bytes=new Uint8Array(await r.arrayBuffer());
      if(bytes.length!==979)throw Error('Expected a 979 B response');
      return {source:path,bytes:await verified(bytes,sha256)};
    }catch(e){last=e}
  }
  throw Error('mnist980_hog.py · '+last?.message);
}

export async function boot(progress=()=>{}){
  const url=path=>new URL(path,import.meta.url).href;
  const [raw,py,observer]=await Promise.all([
    obtain(),
    loadPyodide({indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/'),
      stdout:()=>{},stderr:()=>{}}).then(async py=>{
      progress('packages');
      await py.loadPackage(['numpy','scipy'],{checkIntegrity:true,
        messageCallback:()=>{},errorCallback:s=>{throw Error(s)}});
      return py;
    }),
    fetch(url('./observer.py')).then(r=>{if(!r.ok)throw Error('observer.py');return r.text()})
  ]);
  progress('verify');
  // All the verified function needs now is NumPy and SciPy. Drop worker network
  // entry points before execution and before the caller can supply local pixels.
  for(const name of ['fetch','XMLHttpRequest','WebSocket','EventSource','WebTransport','Worker','SharedWorker','importScripts'])
    Object.defineProperty(globalThis,name,{value:undefined,writable:false,configurable:false});
  py.FS.writeFile('/hog.py',raw.bytes);
  py.runPython(observer);
  const info=JSON.parse(py.runPython("load(open('/hog.py','rb').read())"));
  return {py,info:{...info,...raw}};
}
