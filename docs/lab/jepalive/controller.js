import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {verified} from '../upstream.js';
import {entered} from '../calls.js';
export const pin='4a611fdd5a1fe1f1a2d8d29bc0f31a300db659f5';
export const source='https://github.com/ZhiyaoWen999/intact-zero-5kb/blob/'+pin+'/policy.py';
export const trinkle='https://github.com/CoreSheep/trinkle/blob/24434c9422efdefc18ead442fdd9e61434a1cbd8/trinkle/tasks/tabletop/tracking.py';
const files={
  'policy.py':{bytes:4430,sha:'02ed572c1cc00cc78d08e3285ffa4f50e856b7d0dc5f6357c21efe87ff8e0b1f'},
  'tracking.csv':{bytes:4345,sha:'a8e0d9d7e9649c3aa0b90b5c6680c013e9febdca9971c48d769fe91999753f32'}
};
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
async function exact(r,info){
  if(!r.ok||!r.body)throw Error('Source HTTP '+r.status);
  const stream=r.body.getReader(),out=new Uint8Array(info.bytes);
  let at=0;
  for(;;){
    const {value,done}=await stream.read();
    if(done)break;
    if(at+value.length>out.length){await stream.cancel();throw Error('Oversized PiPER input')}
    out.set(value,at);at+=value.length;
  }
  if(at!==out.length)throw Error('Truncated PiPER input');
  return verified(out,info.sha);
}

// Neither the file names nor the two source hashes come from the URL.
// Read only the pinned program and, for tracking, the external force input.
async function upstream(name,signal){
  if(!Object.hasOwn(files,name))throw Error('Unknown PiPER file');
  const repo='ZhiyaoWen999/intact-zero-5kb';
  const urls=['https://raw.githubusercontent.com/'+repo+'/'+pin+'/'+name,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+pin+'/'+name];
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    urls.unshift(new URL('../../media/sources/intact-'+name,import.meta.url));
  let last;
  for(const url of urls){
    signal.throwIfAborted();
    try{
      const s=AbortSignal.any([signal,AbortSignal.timeout(9000)]);
      return await exact(await fetch(url,{signal:s,credentials:'omit',referrerPolicy:'no-referrer'}),files[name]);
    }catch(error){last=error}
  }
  throw last;
}

async function runtime(){
  const silent=()=>{};
  const py=await loadPyodide({
    indexURL:new URL('../pybot/python/',import.meta.url).href,
    packageBaseUrl:new URL('../hlimage/wheels/',import.meta.url).href,
    stdout:silent,stderr:silent
  });
  await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:silent,
    errorCallback:m=>{throw Error(m)}});
  return py;
}
export async function controller(task,read,signal,paired=null){
  const [py,policy,tracking,force,bridge]=await Promise.all([
    runtime(),paired?paired.bytes:upstream('policy.py',signal),
    read('tracking.py').then(b=>verified(b,'4dc256d095458e9324d03fbf083a57735b7d8c111c27314f7400fc768fcb6fe1')),
    task==='tracking'?upstream('tracking.csv',signal):null,
    read('bridge.py?v=swap1').then(b=>verified(b,'7a19b7444b4fe5dd76b70500c06c9bd63b3258f820cd2dc7c9b37d6319da9e0d'))
  ]);
  signal.throwIfAborted();
  py.FS.mkdirTree('/piper');
  if(paired)py.FS.writeFile('/piper/paired','1');
  py.FS.writeFile('/piper/policy.py',policy);
  py.FS.writeFile('/piper/tracking.py',tracking);
  globalThis.piper_enter=entered;
  py.runPython(decode(bridge));
  const reset=py.globals.get('reset'),pull=py.globals.get('pull');
  const trace=force&&decode(force).trim().split(/\r?\n/).slice(1).map(row=>row.split(',').map(Number));
  if(trace&&(trace.length!==128||trace.some(row=>row.length!==5||!row.every(Number.isFinite))))
    throw Error('Unexpected force input');
  return {
    code:decode(policy),tracking:decode(tracking),trace,source:paired?.source||source,
    reset(reactive,seed,shifted,home){return JSON.parse(reset(task,reactive,seed,shifted,home))},
    pull(frame){return JSON.parse(frame?pull(frame):pull())},
    dispose(){reset.destroy();pull.destroy();delete globalThis.piper_enter}
  };
}
