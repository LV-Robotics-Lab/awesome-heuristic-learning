
import {verified,original} from '../upstream.js';
import {runtime} from '../jepa2265/source.js';
import {pinned} from './pin.js';
import {go2World} from './world.js';

const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);

export async function local(name,signal){
  const hash=pinned.local[name];
  const response=await fetch(new URL(name+'?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!response.ok)throw Error('Missing Go2 asset '+name);
  return decode(await verified(await response.arrayBuffer(),hash));
}

async function source(path,signal){
  const {repo,sha}=pinned,digest=pinned.files[path];
  const bytes=await original({repo,sha,path,digest,file:'go2/'+path,signal,timeout:16000});
  return [path,decode(bytes)];
}

export async function init(signal,load=runtime){
  const [py,world,files,xml,bridge,watch]=await Promise.all([
    load(['numpy']),go2World(signal),Promise.all(Object.keys(pinned.files).map(f=>source(f,signal))),
    ...['go2.xml','bridge.py','observe.py'].map(file=>local(file,signal))
  ]);
  signal.throwIfAborted();
  const all=Object.fromEntries(files);
  const src=Object.fromEntries(files.filter(([file])=>file.endsWith('.py')));
  globalThis.goModel=world.compile;
  globalThis.goExecute=world.execute;
  py.FS.mkdirTree('/go2/model');
  py.FS.writeFile('/go2/model/go2.xml',xml);
  py.runPython(bridge);
  py.runPython(watch);
  const [install,start,next,reference]=['install','traced_start','traced_next','direct_result'].map(fn=>py.globals.get(fn));
  const raw=install(JSON.stringify(src),all['results/draw.json'],all['results/offset-draw.json']);
  install.destroy();
  const info={...JSON.parse(raw),src,xml,bodies:world.bodies()};
  for(const row of Object.values(info.releases))row.body=world.pose(row.q);
  function run(config){
    world.begin(true);start(JSON.stringify(config));
    let pending=[],closed=false;
    return {
      requestStops(n){
        if(closed||pending.length||!Number.isInteger(n)||n<1)throw Error('Invalid step request');
        // The shared worker asks for up to 128 stops in continuous playback.
        // Stop at an actual decision or every fifth tick, whichever comes first.
        pending=JSON.parse(next(n,n===128));
      },
      next(){
        if(closed)return {done:true};
        if(!pending.length)this.requestStops(1);
        const e=pending.shift();
        if(e.op==='reset'||e.op==='advance')e.body=world.nextFrame();
        if(e.last){
          Object.assign(e,world.counts());
          if(e.steps!==5000)throw Error('Incomplete physics');
          closed=true;
        }
        return {value:e,done:false};
      },
      return(){pending=[];closed=true;return {done:true}}
    };
  }
  // Used only by the command-line comparison. It runs the same original source
  // without any pauses, selectors, or access to the reference results.
  function direct(config){
    world.begin(false);
    const result=JSON.parse(reference(JSON.stringify(config)));
    return {...result,...world.counts()};
  }
  return {info,run,direct};
}
