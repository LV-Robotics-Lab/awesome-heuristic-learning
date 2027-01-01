import {original,verified} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {targetCodes} from '../inputs.js?v=dex';
import {repo,upstream,sha,first,total,valid} from './options.js';

const decoder=new TextDecoder('utf-8',{fatal:true});
async function local(file,digest,signal){
  const path=new URL(file+'?v='+digest.slice(0,12),import.meta.url);
  const r=await fetch(path,{signal});
  if(!r.ok)throw Error(file+' HTTP '+r.status);
  return verified(await r.arrayBuffer(),digest);
}
async function reference(signal){
  const spec={repo,sha:upstream,path:'unitree/365b.py',file:'365b.py.txt',digest:sha.base,signal,timeout:5500};
  try{return await original(spec)}
  catch(err){
    signal.throwIfAborted();
    const ctrl=new AbortController(),cancel=()=>ctrl.abort(),timeout=setTimeout(cancel,6500);
    signal.addEventListener('abort',cancel,{once:true});
    try{
      const url='https://api.github.com/repos/'+repo+'/contents/unitree/365b.py?ref='+upstream;
      const r=await fetch(url,{credentials:'omit',signal:ctrl.signal,referrerPolicy:'no-referrer',
        headers:{Accept:'application/vnd.github.raw+json'}});
      if(!r.ok)throw err;
      return await verified(await r.arrayBuffer(),sha.base);
    }finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
  }
}

// Nineteen doubles per drop, sampled by tools/pen/prepare.py::release.
// Integers here exceed uint32. Never truncate or wrap the seed.
export async function inputs(signal){
  const raw=await local('draws.bin',sha.draws,signal);
  if(raw.byteLength!==total*19*8)throw Error('Unexpected paired release table');
  const data=new DataView(raw);
  return seed=>{
    if(!valid(seed))throw new RangeError('Seed must be 11937686784–11937687807');
    const at=(n,len)=>Array.from({length:len},(_,k)=>data.getFloat64(((seed-first)*19+n+k)*8,true));
    return {q:at(0,7),offset:at(7,3),rotation:at(10,9)};
  };
}

export async function controller(cfg,signal,interpreter=runtime){
  const [py,source,bridge,oracle]=await Promise.all([
    interpreter(),cfg.base?reference(signal):local('policy.py.txt',sha.policy,signal),
    local('bridge.py.txt',sha.bridge,signal),local('motion_oracle.py.txt',sha.oracle,signal)
  ]);
  signal.throwIfAborted();
  if(source.byteLength!==(cfg.base?365:30019))throw Error('Wrong controller length');
  const raw=decoder.decode(source);
  if(cfg.base&&raw.split("'")[1]!==String.fromCodePoint(...targetCodes))throw Error('Wrong eight poses');
  py.FS.mkdirTree('/ws');
  py.FS.writeFile('/ws/'+(cfg.base?'365b.py':'policy.py'),new Uint8Array(source));
  py.FS.writeFile('/ws/motion_oracle.py',new Uint8Array(oracle));
  py.globals.set('_base',cfg.base);
  py.runPython(decoder.decode(bridge));
  const [stream,check,direct]=['stream','check','direct'].map(k=>py.globals.get(k));
  const tables=JSON.parse(py.runPython('json.dumps(tables,allow_nan=False)'));
  const version=py.globals.get('version');
  function copyRows(){
    const object=py.globals.get('commands');
    try{
      const view=object.getBuffer('f64');
      try{return view.data.slice()}finally{view.release()}
    }finally{object.destroy()}
  }
  return {raw,version,tables,oracle:decoder.decode(oracle),
    *run(eye){
      const gen=stream(JSON.stringify(eye));
      try{
        for(const text of gen){
          const event=JSON.parse(text);
          if(event.line===463||event.line===1)event.rows=copyRows();
          yield event;
        }
      }finally{gen.destroy()}
    },
    direct:()=>direct(),check:poses=>JSON.parse(check(poses)),
    close(){stream.destroy();check.destroy();direct.destroy()}
  };
}
