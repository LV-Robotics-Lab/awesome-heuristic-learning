import {createWorld} from '../pixel/engine.js';
import {loadPyodide} from '../pybot/python/pyodide.mjs';

export const commit='9b5017e0ac0fa9cf8ccd01a7db40249783275dad';
export const root='https://github.com/Chorispora/pusht-2kb/blob/'+commit+'/';
const files=[
  ['policy.py',2032,'e82c90c72d401e85890fcc26bee61ed7cefdc2953204225ad6da650b81a1efb5'],
  ['evaluate.py',4626,'cf697da60e5c40fb48ca36a9803785bca11186a457eb7c643255b83ce3aca73e']
];
const local=path=>new URL(path,import.meta.url).href;
async function checked(url,length,expected){
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(24000)});
  if(!r.ok||!r.body)throw Error('HTTP '+r.status+' · '+url);
  const bytes=new Uint8Array(length),reader=r.body.getReader();
  let k=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if(k+value.length>length){
      await reader.cancel();throw Error('Size · '+url);
    }
    bytes.set(value,k);k+=value.length;
  }
  if(k!==length)throw Error('Size · '+url);
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if(Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')!==expected)
    throw Error('SHA-256 · '+url);
  return bytes;
}

async function source([file,length,sha]){
  const url='https://raw.githubusercontent.com/Chorispora/pusht-2kb/'+commit+'/'+file;
  let bytes;
  try{
    bytes=await checked(url,length,sha);
  }catch(error){
    // One alternate transport for the exact same public revision. Do not
    // run either body when a source failed its size or integrity check.
    if(/^(SHA-256|Size)/.test(error.message))throw error;
    bytes=await checked('https://cdn.jsdelivr.net/gh/Chorispora/pusht-2kb@'+commit+'/'+file,length,sha);
  }
  return {file,name:file,body:new TextDecoder('utf-8',{fatal:true}).decode(bytes)};
}

async function python(progress){
  const py=await loadPyodide({indexURL:local('../pybot/python/'),
    packageBaseUrl:local('../hlimage/wheels/'),stdout:()=>{},stderr:()=>{}});
  progress('packages');
  await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{},
    errorCallback:message=>{throw Error(message)}});
  return py;
}

export async function controller(progress=()=>{}){
  const [py,sources,world,bridge]=await Promise.all([
    python(progress),Promise.all(files.map(source)),
    checked(local('../pixel/world.wasm'),129301,
      'd6281189fffa350fc724e0eb198d0d85de28726782bcb92176c3d534d8d43649').then(createWorld),
    fetch(local('./bridge.py')).then(r=>{if(!r.ok)throw Error('bridge.py · '+r.status);return r.text()})
  ]);
  progress('importing');
  py.FS.mkdirTree('/pusht');
  for(const {file,body} of sources)py.FS.writeFile('/pusht/'+file,body);
  const versions=JSON.parse(py.runPython(bridge,{filename:'/pusht/bridge.py'}));
  const instance=py.globals.get('Session')(world);
  const reset=instance.reset,advance=instance.advance;
  let ticks=0;
  world.afterTick=()=>{ticks++};
  function packet(json){
    const event=JSON.parse(json);
    if(event.kind!=='action'){
      event.state=Array.from(world.state());
      event.pixels=world.sensor().slice();
      event.ticks=ticks;
      if(event.kind==='reset')event.coverage=world.coverage();
      else if(ticks!==10)throw Error('Expected ten physics steps per command');
      ticks=0;
    }
    return event;
  }
  return {world,versions,sources,commit,
    reset(seed){ticks=0;return packet(reset(seed))},
    advance(){return packet(advance())}};
}
