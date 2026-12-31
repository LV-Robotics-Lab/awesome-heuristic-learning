import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';
import {pinsHash} from './references.js';

const utf8=new TextDecoder('utf-8',{fatal:true});
async function local(path,digest,signal){
  const r=await fetch(new URL(path+'?v='+digest.slice(0,10),import.meta.url),{signal});
  if(!r.ok)throw Error('Missing PenLogic adapter '+path);
  return new Uint8Array(await verified(await r.arrayBuffer(),digest));
}
export async function loadFile(meta,key,prefix,signal){
  const path=prefix+key;
  const bytes=await original({repo:meta.repo,sha:meta.sha,path,digest:meta.files[key],
    file:'penlogic/'+path,signal,timeout:16000});
  return new Uint8Array(bytes);
}
export async function install(signal,test=false){
  const pins=JSON.parse(utf8.decode(await local('pins.json',pinsHash,signal)));
  const adapter=test?'score.py':'observe.py';
  const paths=Object.keys(pins.program.files).filter(path=>path!==(test?'puzzle.txt':'baseline.json'));
  const [py,code,extra]=await Promise.all([
    runtime([]),Promise.all(paths.map(path=>loadFile(pins.program,path,'',signal))),
    local(adapter,pins.adapters[adapter],signal)
  ]);
  signal.throwIfAborted();
  py.FS.mkdirTree('/pen');
  const src={};
  paths.forEach((path,i)=>{
    py.FS.writeFile('/pen/'+path,code[i]);
    if(!test&&!path.endsWith('.json'))src[path]=utf8.decode(code[i]);
  });
  py.runPython("import sys\nsys.path.insert(0,'/pen')");
  py.runPython(utf8.decode(extra));
  return {py,src,pins};
}

// JSPI keeps the actual CPython frame suspended until the next worker request.
// The shared iterator contract doesn't await return(), so drain a cancelled
// call before starting a new one in this same interpreter.
function suspended(fn){
  let previous=Promise.resolve();
  return ({key,mode})=>{
    let live=true,started=false,release,waiter;
    function deliver(data){waiter?.resolve({done:false,value:JSON.parse(data)})}
    const abort=()=>{live=false;release?.(false)};
    return {
      next(){
        return new Promise((resolve,reject)=>{
          waiter={resolve,reject};
          if(started){release(true);return}
          started=true;
          previous=previous.then(async()=>{
            if(!live)return;
            globalThis.penGate=text=>new Promise(wake=>{release=wake;deliver(text)});
            try{
              const last=await fn.callPromising(key,mode,-1);
              if(live)deliver(last);
            }catch(err){waiter.reject(err)}
            finally{delete globalThis.penGate;release=null}
          });
        });
      },
      return(){abort();return {done:true}}
    };
  };
}

export async function init(signal){
  const {py,src}=await install(signal);
  const step=py.globals.get('trace_one');
  const jspi=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function'&&typeof step.callPromising==='function';
  const info={...JSON.parse(py.runPython('describe()')),src,jspi};
  // Engines without JSPI rerun this short deterministic question only up to
  // the requested event. The tracer interrupts the original function there.
  function* prefix({key,mode}){
    for(let i=1;i<=128;i++){
      const event=JSON.parse(step(key,mode,i));
      yield event;
      if(event.last)return;
    }
  }
  return {info,run:jspi?suspended(step):prefix};
}
