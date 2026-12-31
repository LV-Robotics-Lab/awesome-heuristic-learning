import {verified} from '../../upstream.js';

export const pin='9ae18a8eebc8bdd60ec41d7883fb6c76f64fe474';
export const repo='baryon/heuristic-learning-lab';
export const scope='experiments/feedback/';
export const project='https://github.com/'+repo+'/tree/'+pin+'/'+scope;
const release=[1509,'00b8390ee7c8df0178972dadd4ac9e4fc9a681033833d2d4fc7123ac057b53fb'];
const url=name=>new URL(name,import.meta.url);
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);

async function get(address,stamp){
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),18000);
  try{
    const r=await fetch(address,{credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
    if(!r.ok)throw Error('HTTP '+r.status);
    const raw=await r.arrayBuffer();
    if(stamp){
      if(raw.byteLength!==stamp[0])throw Error('Size mismatch');
      await verified(raw,stamp[1]);
    }
    return new Uint8Array(raw);
  }finally{clearTimeout(timer)}
}
async function original(filename,stamp){
  const locs=['https://raw.githubusercontent.com/'+repo+'/'+pin+'/'+scope+filename,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+pin+'/'+scope+filename];
  let err;
  for(const address of locs){
    try{return [await get(address,stamp),address]}catch(e){err=e}
  }
  throw Error(filename+' · '+err.message);
}

export async function boot(progress=()=>{},instrumented=true){
  const info=JSON.parse(decode(await get(url('release.json'),release)));
  if(info.pin!==pin)throw Error('Missing source pin');
  const [archive,starts,core,bridge]=await Promise.all([
    get(url('gym.bin'),info.local['gym.bin']),
    get(url('starts.json'),info.local['starts.json']),
    get(url('core.py')).then(decode),
    instrumented?get(url('bridge.py')).then(decode):'']);
  let done=0;
  const count=Object.keys(info.source).length;
  progress({done,count});
  const sources=await Promise.all(Object.entries(info.source).map(async ([name,stamp])=>{
    const [b,source]=await original(name,stamp);
    progress({done:++done,count});
    return [name,b,source];
  }));
  progress('numpy');
  const {loadPyodide}=await import('../../pybot/python/pyodide.mjs');
  const py=await loadPyodide({indexURL:url('../../pybot/python/').href,packageBaseUrl:url('../../hlimage/wheels/').href,
    stdout:()=>{},stderr:()=>{}});
  await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
  progress('gymnasium');
  py.FS.writeFile('/gym.zip',archive);
  py.FS.writeFile('/starts.json',starts);
  for(const [n,b] of sources)py.FS.writeFile('/'+n.split('/').pop(),b);
  py.runPython("import sys\nsys.path.insert(0,'/gym.zip')\n"+core+'\n'+bridge);
  if(!instrumented)return {py,origins:Object.fromEntries(sources.map(([k,,v])=>[k,v]))};
  const run=py.globals.get('request');
  return {py,origins:Object.fromEntries(sources.map(([k,,v])=>[k,v])),
    request:msg=>JSON.parse(run(JSON.stringify(msg)))};
}
