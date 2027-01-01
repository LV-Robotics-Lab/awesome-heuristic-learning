import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';
import {repo,sha,rejected,originals,files} from './manifest.js';
import {world} from './world.js';

const decoder=new TextDecoder('utf-8',{fatal:true});
export async function assets(signal){
  const raw=Object.create(null);
  for(const [path,digest] of Object.entries(originals)){
    const bytes=await original({repo,sha,path,digest,file:'twintable/'+path,signal,timeout:15000});
    raw[path]=new Uint8Array(bytes);
  }
  const resolved=decoder.decode(raw['policy.py']),a='x,y,44,6,';
  const buffer=new TextEncoder().encode(resolved.replace(a+'185,-pi/2',a+'120,-pi/2'));
  raw['old.py']=await verified(buffer,rejected);
  for(const [path,digest] of Object.entries(files)){
    const r=await fetch(new URL('./'+path+'?v='+digest.slice(0,12),import.meta.url),{signal});
    if(!r.ok)throw Error('Bridge HTTP '+r.status);
    raw[path]=new Uint8Array(await verified(await r.arrayBuffer(),digest));
  }
  return raw;
}

export async function control(mj,signal,probe=null,supplied=null){
  const [loaded,py]=await Promise.all([supplied||assets(signal),runtime()]);
  signal.throwIfAborted();
  const sim=world(mj,probe),calls=[];
  Object.assign(globalThis,{tt_model:sim.model,tt_reset:sim.reset,tt_sync:sim.sync,
    tt_call:name=>{calls.push(name)},tt_frame:sim.cameraFrame,tt_gain:sim.gainFrame,tt_masks:sim.maskFrame});
  py.FS.mkdir('/twin');
  for(const [name,v] of Object.entries(loaded))py.FS.writeFile('/twin/'+name.replace(/\.txt$/,''),v);
  py.runPython(decoder.decode(loaded['bridge.py.txt']));
  const [reset,advance,paired]=['begin','advance','fixed_inputs'].map(k=>py.globals.get(k));
  const versions=JSON.parse(py.runPython("json.dumps([sys.version.split()[0],np.__version__])"));
  const sources=Object.fromEntries(Object.keys(loaded).filter(k=>k.endsWith('.py')).map(
    k=>[k,decoder.decode(loaded[k])]));
  return {sim,versions,sources,calls,
    begin({task,seed,shift,revision}){calls.length=0;return JSON.parse(reset(task,seed,shift,revision))},
    advance(){return JSON.parse(advance())},
    same(kind,images){
      if(!probe)throw Error('Test-only comparison');
      const a=paired(kind,images),x=a.getBuffer('f64');
      try{return x.data.slice()}finally{x.release();a.destroy()}
    },
    dispose(){
      reset.destroy();advance.destroy();paired.destroy();sim.close();
      for(const k of ['model','reset','sync','frame','gain','call'])delete globalThis['tt_'+k];
    }};
}
