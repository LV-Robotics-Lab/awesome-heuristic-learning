import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {sha,pinsHash} from './pin.js';

const decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data);
async function asset(path,digest,signal,plain=null){
  const url=new URL(path+'?v='+digest.slice(0,12),import.meta.url);
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error('RUHL · '+path+' HTTP '+r.status);
  let bytes=new Uint8Array(await r.arrayBuffer());
  if(plain){
    if(bytes[0]===31&&bytes[1]===139){
      await verified(bytes,digest);
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    }
    digest=plain;
  }
  return decode(await verified(bytes,digest));
}
export async function install(signal){
  const pins=JSON.parse(await asset('pins.json',pinsHash,signal));
  if(sha!==pins.sha)throw Error('RUHL revision');
  const [py,packed,observer]=await Promise.all([
    runtime(['numpy','opencv-python','scipy']),
    asset('ruhl.json.gz',pins.source,signal,pins.json),asset('observe.py',pins.adapter,signal)
  ]);
  signal.throwIfAborted();
  const source=JSON.parse(packed);
  py.FS.mkdirTree('/lab/RUHL');
  for(const [name,text]of Object.entries(source))py.FS.writeFile('/lab/RUHL/'+name,text);
  py.runPython("import sys\nsys.path.insert(0, '/lab')");
  py.runPython(observer);
  const versions=JSON.parse(py.runPython('version()'));
  return {py,source,versions};
}

function validate({kind,direction}){
  if(!['phone','display','cup','handle','clear','contrast','dish','lift'].includes(kind)||Math.abs(direction)!==1)
    throw Error('RUHL fixture');
}
// Retire any suspended Python stack before the next test starts.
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
            globalThis.ruhlGate=text=>new Promise(release=>{
              gate=release;
              resolve({value:JSON.parse(text),done:false});
            });
            try{
              const last=await fn.callPromising(input.kind,input.direction,true);
              if(alive)resolve({value:JSON.parse(last),done:false});
            }catch(err){if(alive)reject(err)}
            finally{gate=null;delete globalThis.ruhlGate}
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
    globalThis.ruhlCollect=text=>steps.push(JSON.parse(text));
    try{steps.push(JSON.parse(fn(input.kind,input.direction,false)))}
    finally{delete globalThis.ruhlCollect}
    yield*steps;
  };
}

export async function init(signal,{review=false}={}){
  const {py,source,versions}=await install(signal);
  const fn=py.globals.get('browser');
  const live=!review&&typeof WebAssembly.Suspending==='function'&&
    typeof WebAssembly.promising==='function'&&typeof fn.callPromising==='function';
  const files={};
  const base='https://github.com/xwzhang221/RUHL/blob/'+sha+'/XPolicyLab/policy/RUHL/';
  for(const name of ['dynamic_mem.py','arm.py','motion.py','test_r36_conveyor.py','test_w5_dynmem.py',
        'test_r14_dynmem.py','test_engine.py','eyes.py','policy.py','vision.py','regions.py','skills.py']){
    files[name]={text:source[name],link:base+name};
  }
  return {info:{live,files,...versions},run:live?suspend(fn):buffered(fn),review:buffered(fn)};
}
