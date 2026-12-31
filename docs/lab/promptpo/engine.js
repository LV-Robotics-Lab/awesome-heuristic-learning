import {runtime} from '../jepa2265/source.js';
import {scenes,text,asset,original,project,gym,here} from './assets.js';
import {create} from './world.js';

function makeRunner(py,model,info){
  const begin=py.globals.get('begin'),collect=py.globals.get('collect');
  const shared=Object.fromEntries(Object.entries(info.sites).map(([kind,pos])=>[pos,{kind,pos,name:kind,end:pos}]));
  const tables={};
  for(const [key,policy] of Object.entries(info.policies))
    tables[key]={...Object.fromEntries(policy.map(s=>[s.pos,s])),...shared};
  return function run({rep,seed}){
    if(![1,5].includes(rep)||!Number.isInteger(seed)||seed<0||seed>63)throw Error('Expected round 1/5 and seed 0–63');
    begin(rep,seed,true);
    const sites=tables[rep];
    let remaining=1;
    function *events(){
      for(;;){
        const {cycle,events:rows,done}=JSON.parse(collect(Math.max(1,remaining)));
        remaining-=rows.length;
        for(const [pos,number,stack,owner,record] of rows){
          const site=sites[pos];
          if(!site)throw Error('Missing Python location '+pos);
          const calls=[];
          for(const trace of stack){
            const path=trace.join(' › ');
            if(calls.at(-1)?.path===path)calls.at(-1).n++;
            else calls.push({path,n:1});
          }
          const cycleEnd=site.kind==='total';
          const row={...site,cycle,cycleEnd,calls,owner:owner.join(' › '),number,last:done&&cycleEnd};
          if(record)row.record=record;
          if(site.kind==='reset'||site.kind==='step'){
            row.pose=model.pose();
            row.time=model.time;row.contacts=model.contacts;
          }
          yield row;
          if(row.last)return;
        }
      }
    }
    const iter=events();
    iter.requestStops=count=>remaining=count;
    return iter;
  };
}

export async function open(signal,key,arm=false){
  const all=await scenes(signal);
  if(!Object.hasOwn(all,key))throw Error('Unknown PromptPO environment');
  if(arm&&key!=='ant'&&key!=='cheetah')throw Error('Alternative phase functions are available only for Ant and HalfCheetah');
  const meta={...all[key],arm},files={},blobs={};
  async function pinned(name,path){
    const b=await original(path,signal);
    const file=path.split('/').at(-1);
    if(b.length!==meta.sizes[name])throw Error('Unexpected source size');
    blobs[file]=b;files[file]={text:text(b),link:project+path};
  }
  async function local(file,path,link){
    const b=await asset(path,signal);
    blobs[path]=b;files[file]={text:text(b),link};
  }
  const [py,model]=await Promise.all([
    runtime(),create(meta,signal),
    ...Object.entries(meta.programs).map(([name,path])=>pinned(name,path)),
    local('bridge.py','bridge.py',here+'bridge.py'),
    arm&&local('phase.py','phase.py',here+'phase.py'),
    local(meta.gym,'gym/'+meta.gym+'.txt',gym+meta.gym),
    local('mujoco_env.py','gym/mujoco_env.py.txt',gym+'mujoco_env.py'),
    local(meta.xml,'gym/'+meta.xml+'.txt',gym+'assets/'+meta.xml)
  ]);
  signal.throwIfAborted();
  globalThis.pp_world=model.exposed;
  py.FS.mkdir('/pp');py.FS.mkdir('/pp/gym');
  for(const [path,b] of Object.entries(blobs))py.FS.writeFile('/pp/'+path,b);
  py.runPython(files['bridge.py'].text,{filename:'bridge.py'});
  const load=py.globals.get('load');
  const info={...JSON.parse(load(JSON.stringify(meta))),meta,files};
  load.destroy();
  const driver={info,run:makeRunner(py,model,info)};
  return {driver,py,model};
}
export async function init(signal,opts){
  const {key,arm}=typeof opts==='string'?{key:opts}:opts;
  return (await open(signal,key,arm)).driver;
}
