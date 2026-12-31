import {createWorld} from '../pixel/engine.js';
import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {verified} from '../upstream.js';

export const commit='27be6f38f7f6bae18d95d5cf1020db3eb769c311';
export const github='https://github.com/tantansir/policy-golf';
const local=file=>new URL(file,import.meta.url);
const name=path=>path.split('/').at(-1);
async function bytes(file) {
  const r=await fetch(local(file),{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('HTTP '+r.status+' · '+file);
  return r.arrayBuffer();
}
async function checked(file,[length,digest]){
  const data=await bytes(file);
  if(data.byteLength!==length)throw Error(file+' · size mismatch');
  return verified(data,digest);
}

export async function controller(policy,progress=()=>{}){
  const n=Number(policy);
  if(![257,283,360].includes(n))throw Error('Unknown controller');
  const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
  const rel=JSON.parse(decode(await checked('release.json',[1301,'6a99b3dac2294688159299e40040dba93ce0645bb7eac2a9cdc1c5df84830d1a'])));
  if(rel.pin!==commit)throw Error('Revision mismatch');
  const main=n===360?'tasks/pusht-pixels.py':n===257?'tasks/pusht.py':'tasks/extra/pusht_hold.py';
  if(rel.files[main][0]!==n)throw Error('Policy size');
  async function read(path){
    const filename=path.replace(/^tasks\//,'').replaceAll('/','-')+'.txt';
    const raw=await checked(filename,rel.files[path]);
    return {file:path,name:path.includes('/readable/')?'readable/'+name(path):name(path),body:decode(raw)};
  }
  async function evaluator(){
    const paths=n===283?[main]:[main,'common.py','tasks/readable/'+(n===360?'pusht-pixels':'pusht')+'.py'];
    const files=await Promise.all(paths.map(read));
    for(const file of n===283?['hold.py','try-target.py']:['try-target.py'])
      files.push({file,name:file,body:decode(await bytes(file)),local:true});
    return files;
  }
  const [sources,bridge,solver,py]=await Promise.all([evaluator(),bytes('bridge.py'),
    checked('world.wasm',[129563,'621053a56eaf942b0a24e75237188b5b752d41f5aa7b3c92e1e2902a3bb26d3e']),
    loadPyodide({indexURL:local('../pybot/python/').href,packageBaseUrl:local('../hlimage/wheels/').href,
                  stdout:()=>{},stderr:()=>{}})]);
  const world=await createWorld(solver);
  progress('packages');
  await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{},errorCallback:msg=>{throw Error(msg)}});
  progress('importing');
  py.FS.mkdirTree('/golf');
  py.FS.writeFile('/golf/size',String(n));
  for(const file of sources)if(!file.name.includes('/'))py.FS.writeFile('/golf/'+file.name,file.body);
  const versions=JSON.parse(py.runPython(decode(bridge),{filename:'/golf/bridge.py'}));
  let sensor=null,ticks=0;
  const io={reset:world.reset,state:world.state,step:(x,y)=>world.step(x,y),sensor:()=>sensor=world.sensor().slice()};
  world.afterTick=()=>{ticks++};
  const obj=py.globals.get('Session')(io),reset=obj.reset,advance=obj.advance,visits=obj.events;
  function packet(json){
    const e=JSON.parse(json);
    if(e.kind==='reset'||e.kind==='step'){
      e.state=Array.from(world.state());
      if(n===360){
        if(!sensor)throw Error('Missing observation');
        e.pixels=sensor;
      }
      sensor=null;
      e.ticks=ticks;
      if(e.kind==='reset')e.coverage=world.coverage();
      else if(ticks!==10)throw Error('Expected ten contact steps');
      ticks=0;
    }
    return e;
  }
  let twin,test;
  async function trial(seed,index,[x,y]){
    if(!twin){
      twin=await createWorld(solver);
      py.runPython(sources.find(f=>f.name==='try-target.py').body,{filename:'/golf/try-target.py'});
      test=py.globals.get('experiment');
    }
    const check=manual=>{
      const track=[];
      twin.afterTick=(t,v)=>{
        if(t===0)track.length=0;
        track.push([v[0],v[1]]);
      };
      let initial,image,i=0;
      const branch={reset:twin.reset,state:twin.state,sensor:twin.sensor,step:(a,b)=>{
        if(i++===index){
          initial=Array.from(twin.state());
          if(n===360)image=twin.sensor().slice();
        }
        return twin.step(a,b);
      }};
      const detail=JSON.parse(test(branch,visits,seed,index,x,y,manual));
      return {...detail,initial,image,track,state:Array.from(twin.state())};
    };
    return [check(false),check(true)];
  }
  return {versions,sources,commit,trial,reset(seed){ticks=0;return packet(reset(seed))},advance(){return packet(advance())}};
}
