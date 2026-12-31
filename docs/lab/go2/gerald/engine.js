// The worker sees only a mode and seed. The published scores live on the UI
// thread and are never passed to the controller, physics or judge.
import {verified} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {createWorld} from './world.js';
import {pin} from './pin.js';

const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

export async function local(name,signal){
  const hash=pin.assets[name]||pin.files[name];
  if(!hash)throw Error('Unknown asset '+name);
  const path=pin.files[name]?'source/'+name+'.txt':name;
  const r=await fetch(new URL(path+'?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Missing '+path+' · '+r.status);
  const bytes=await verified(await r.arrayBuffer(),hash);
  return name.endsWith('.bin')?bytes:decode(bytes);
}

export async function init(signal,load=runtime){
  const paths=Object.keys(pin.files);
  const [py,world,xml,unitree,adapter,observer,texts]=await Promise.all([
    load(['numpy']),createWorld(signal),...['../go2.xml','unitree.xml','bridge.py','observe.py'].map(k=>local(k,signal)),
    Promise.all(paths.map(k=>local(k,signal)))
  ]);
  signal.throwIfAborted();
  const src=Object.fromEntries(paths.map((k,i)=>[k,texts[i]]));
  const official='/walk/third_party/unitree_mujoco/unitree_robots/go2';
  Object.assign(globalThis,{go2Compile:world.compile,go2Bind:world.bind,go2Step:world.step});
  py.FS.mkdirTree('/walk/exam/moxing');py.FS.mkdirTree(official+'/assets');
  py.FS.writeFile('/walk/exam/moxing/go2.xml',xml);
  py.FS.writeFile(official+'/go2.xml',unitree);
  py.FS.writeFile('/walk/zou4.py',src['zou4.py']);
  py.runPython(adapter);py.runPython(observer);
  const [install,start,resume]=['install','start','resume'].map(k=>py.globals.get(k));
  const info={...JSON.parse(install(JSON.stringify(src))),src,xml,unitree};
  install.destroy();
  const payload=c=>JSON.stringify([c.test,c.seed]);
  function run(config){
    start(payload(config));
    let pending=[],cursor=0,closed=false;
    return {
      requestStops(n){
        if(closed||cursor!==pending.length||!Number.isInteger(n)||n<1)throw Error('Invalid request');
        pending=JSON.parse(resume(n,n===128));cursor=0;
      },
      next(){
        if(closed)return {done:true};
        if(cursor===pending.length)this.requestStops(1);
        const e=pending[cursor++];
        if(e.op==='start'){
          e.model=world.model();
          e.body=world.pose(e.items[0]);
        }
        if(e.op==='settle'||e.op==='physics')e.body=world.pose(e.items[1]);
        if(e.last){
          e.steps=world.steps();
          closed=true;
        }
        return {value:e,done:false};
      },
      return(){closed=true;pending=[];return {done:true}}
    };
  }
  // Numerical checks can run the original, uninstrumented files and observe
  // MuJoCo after each call. Neither path accepts actions or stored states.
  function direct(config){
    const result=JSON.parse(start(payload(config),false));
    return {result,steps:world.steps()};
  }
  return {info,run,direct,xml:world.xml,observe:world.observe,dispose:world.dispose};
}
