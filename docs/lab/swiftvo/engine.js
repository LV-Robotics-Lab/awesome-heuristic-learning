import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {source,download,fileSHA,adapterSHA,size} from './pin.js';

async function fetchText(url,digest,signal,n){
  const reply=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(25000)]),
    credentials:'omit',referrerPolicy:'no-referrer'});
  if(!reply.ok)throw Error('Source HTTP '+reply.status);
  const bytes=new Uint8Array(await reply.arrayBuffer());
  if(n&&bytes.length!==n)throw Error('Source size');
  return new TextDecoder('utf8',{fatal:true}).decode(await verified(bytes,digest));
}
function validate({pixels,target}){
  if(!(pixels instanceof Uint8Array)||pixels.length%size||pixels.length<size||
    pixels.length>48*size||!Number.isInteger(target)||target< -1||target>=pixels.length/size)
    throw Error('Expected 1–48 RGB frames at 512 × 288');
}

// Retire any suspended Python stack before the next Agent touches its inputs.
function suspend(fn){
  let queue=Promise.resolve();
  return input=>{
    validate(input);
    let started=false,alive=true,resolve,reject,gate;
    return {
      next(){
        return new Promise((ok,bad)=>{
          resolve=ok;reject=bad;
          if(started){
            if(!gate)return bad(Error('Missing Python stop'));
            const release=gate;gate=null;release(true);return;
          }
          started=true;
          queue=queue.then(async()=>{
            if(!alive)return;
            globalThis.swiftGate=text=>new Promise(release=>{
              gate=release;
              resolve({value:JSON.parse(text),done:false});
            });
            try{
              const last=await fn.callPromising(input.pixels,input.target,true);
              if(alive)resolve({value:JSON.parse(last),done:false});
            }catch(err){if(alive)reject(err)}
            finally{gate=null;delete globalThis.swiftGate}
          });
        });
      },
      return(){alive=false;gate?.(false);return {done:true}}
    };
  };
}
function buffered(fn){
  return function* (input){
    validate(input);
    const steps=[];
    globalThis.swiftCollect=text=>steps.push(JSON.parse(text));
    try{steps.push(JSON.parse(fn(input.pixels,input.target,false)))}
    finally{delete globalThis.swiftCollect}
    yield*steps;
  };
}
export async function init(signal,{review=false}={}){
  const [py,program,observe]=await Promise.all([
    runtime(),fetchText(download,fileSHA,signal,9093),
    fetchText(new URL('./observe.py?v='+adapterSHA.slice(0,10),import.meta.url),adapterSHA,signal)
  ]);
  signal.throwIfAborted();
  py.runPython(observe);
  const install=py.globals.get('install'),fn=py.globals.get('trace');
  let versions;
  try{versions=JSON.parse(install(program))}finally{install.destroy()}
  const live=!review&&typeof WebAssembly.Suspending==='function'&&
    typeof WebAssembly.promising==='function'&&typeof fn.callPromising==='function';
  const files={'swiftvo.py':{text:program,link:source}};
  return {info:{live,files,...versions},run:live?suspend(fn):buffered(fn),review:buffered(fn)};
}
