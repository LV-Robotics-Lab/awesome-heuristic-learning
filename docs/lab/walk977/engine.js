import {runtime} from '../jepa2265/source.js';
import {original,verified} from '../upstream.js';
import {makeWorld} from './world.js';
import {pinned} from './pin.js';

const decode=buffer=>new TextDecoder('utf8',{fatal:true}).decode(buffer);
export async function local(key,signal){
  const hash=pinned.local[key];
  const r=await fetch(new URL(key+'?v='+hash.slice(0,10),import.meta.url),{signal});
  if(!r.ok)throw Error('Missing local asset '+key);
  return decode(await verified(await r.arrayBuffer(),hash));
}
async function remote(path,signal){
  const {repo,sha,files}=pinned;
  const bytes=await original({repo,sha,path,file:'walk977/'+path,digest:files[path],signal,timeout:16000});
  if(path==='walk.py'&&bytes.byteLength!==977)throw Error('Unexpected program size');
  return [path,decode(bytes)];
}

export async function init(signal,load=runtime){
  const [py,world,bridge,watch,models,files]=await Promise.all([
    load(['numpy']),makeWorld(signal),
    ...['bridge.py','observe.py','models.json'].map(k=>local(k,signal)),
    Promise.all(Object.keys(pinned.files).map(k=>remote(k,signal)))
  ]);
  signal.throwIfAborted();
  const src=Object.fromEntries(files),spec=JSON.parse(models);
  globalThis.morphExec=world.exec;
  globalThis.morphReset=world.reset;
  py.runPython(bridge);
  py.runPython(watch);
  const [prepare,setup,advance,rawState]=['prepare','setup','advance','raw_state'].map(n=>py.globals.get(n));
  prepare(JSON.stringify(src));prepare.destroy();
  const info={src,spec,python:py.runPython('sys.version.split()[0]'),numpy:py.runPython('np.__version__')};
  async function start(config){
    const {robot,shove,seconds}=config;
    if(!Object.hasOwn(spec,robot)||!Number.isFinite(seconds)||seconds<=0||seconds>20||
       !Number.isFinite(shove)||shove<0||shove>1.5)throw Error('Episode settings');
    const worldInfo=await world.load(robot,spec[robot]);
    signal.throwIfAborted();
    const params=JSON.parse(setup(JSON.stringify(worldInfo),JSON.stringify({robot,shove,seconds})));
    return {...params,parents:worldInfo.parents,bodies:worldInfo.bodies,joints:worldInfo.joints,body:world.pose()};
  }
  function next(cycles=1,one=false,push=false){
    if(!Number.isInteger(cycles)||cycles<1||cycles>256)throw Error('Invalid step count');
    const [rows,last]=JSON.parse(advance(cycles,one,push));
    for(const row of rows)if(row[0]==='advance'){
      const body=world.frame();
      if(!body)throw Error('Missing pose');
      row.push(body);
    }
    return {rows,last,...world.counts()};
  }
  return {info,start,next,observe:world.observe,state:()=>JSON.parse(rawState())};
}
