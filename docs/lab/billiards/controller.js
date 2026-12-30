import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';
import {upstream,local,repository,revision,meshes} from './manifest.js';
import {camera} from './sensor.js';
import {engine,world} from './world.js';

const decode=a=>new TextDecoder('utf-8',{fatal:true}).decode(a);
async function resources(signal){
  const fetchLocal=async([name,digest])=>{
    const r=await fetch(new URL(name+'?v='+digest.slice(0,12),import.meta.url),{signal});
    if(!r.ok)throw Error(name+' HTTP '+r.status);
    return [name,new Uint8Array(await verified(await r.arrayBuffer(),digest))];
  };
  const fetchCode=async([path,digest])=>{
    const bytes=await original({repo:repository,sha:revision,path,file:'billiards/'+path,digest,signal});
    return [path,new Uint8Array(bytes)];
  };
  return Object.fromEntries(await Promise.all([
    ...Object.entries(local).map(fetchLocal),...Object.entries(upstream).map(fetchCode)
  ]));
}

export async function controller(signal,validation=false){
  const [mj,py,files]=await Promise.all([
    engine(),runtime(['numpy','opencv-python','scipy']),resources(signal)
  ]);
  signal.throwIfAborted();
  const index=JSON.parse(decode(files['rgb.json']));
  const read=await camera(index,files['rgb.bin']);
  const sim=world(mj,files['panda/collision.bin'],meshes,validation);
  for(const key of ['model','body','reset','command'])globalThis['bill_'+key]=sim[key];
  const sources={};
  for(const dir of ['/game','/game/env','/game/env/panda'])py.FS.mkdir(dir);
  for(const name of Object.keys(upstream)){
    py.FS.writeFile('/game/'+name,files[name]);sources[name]=decode(files[name]);
  }
  py.FS.writeFile('/game/env/panda/panda.xml',files['panda/panda.xml']);
  py.FS.writeFile('/game/mj.py',files['mj.py']);
  py.runPython(decode(files['bridge.py']));
  const versions=JSON.parse(py.runPython('setup()'));
  versions.mujoco=mj.mj_versionString();
  const begin=py.globals.get('begin'),advance=py.globals.get('advance');
  return {sim,sources,versions,read,
    async start(group,seed){
      const rgb=await read(group,seed);
      signal.throwIfAborted();
      const data=JSON.parse(begin(group,seed,rgb));
      return {group,seed,rgb,...data,pose:sim.pose(),scene:sim.scene,low:sim.log()};
    },
    next(batch=1){
      const e=JSON.parse(advance(batch));
      if(['ready','step','done'].includes(e.kind))e.pose=sim.pose();
      e.low=sim.log();
      return e;
    },
    close(){sim.close();begin.destroy();advance.destroy()}
  };
}
