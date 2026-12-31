import {verified} from '../upstream.js';

export const pin='27be6f38f7f6bae18d95d5cf1020db3eb769c311';
const rel=[1257,'fc32367a8d07ce08205481d75c0daa93b382114d7d9c86ca3883340f0a5d17ec'];
const url=name=>new URL(name,import.meta.url);
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
async function file(name,expected) {
  const r=await fetch(url(name),{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('HTTP '+r.status+' · '+name);
  const bytes=await r.arrayBuffer();
  if(expected){
    if(bytes.byteLength!==expected[0])throw Error(name+' · size mismatch');
    await verified(bytes,expected[1]);
  }
  return new Uint8Array(bytes);
}

export async function open(progress=()=>{},compat=false){
  const [release,bridge]=await Promise.all([
    file('release.json',rel).then(b=>JSON.parse(decode(b))),
    file('bridge.py').then(decode)
  ]);
  if(release.pin!==pin)throw Error('Policy Golf pin mismatch');
  const items=Object.entries(release.files).filter(([n])=>!n.startsWith('LICENSE'));
  const original=await Promise.all(items.map(async ([name,stamp])=>[name==="gym.bin"?"gym.zip":name,await file(name,stamp)]));
  let py;
  if(compat){
    const {loadPy312}=await import('../py312.js');
    py=await loadPy312({progress:(loaded,total)=>progress({loaded,total})});
  }else{
    const {loadPyodide}=await import('../pybot/python/pyodide.mjs');
    py=await loadPyodide({indexURL:url('../pybot/python/').href,packageBaseUrl:url('../hlimage/wheels/').href,
                          stdout:()=>{},stderr:()=>{}});
    progress('numpy');
    await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
  }
  for(const [name,bytes] of original)py.FS.writeFile('/'+name,bytes);
  progress('gymnasium');
  py.runPython("import sys\nsys.path.insert(0,'/gym.zip')\n"+bridge);
  const run=py.globals.get('request');
  return msg=>JSON.parse(run(JSON.stringify(msg)));
}
