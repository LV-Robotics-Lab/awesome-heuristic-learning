// Physics, scoring and evidence are kept outside the Python actor.
import {invoke} from '../../calls.js';
import {verified,original} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {models} from '../models.js';
import {hashes} from './assets.js';

export const repo='chivee/ppl-heustic',sha='74dd99b516dc1cbbe134bd480b8494e970176bf6';
export const tree='https://github.com/'+repo+'/blob/'+sha+'/';
export const controllerFiles={
  'inertia/policy.py':'38bbee27edd10683393bd8eb0d5953f0b91fbadaf4be6d9fc7ffd97c8cc63be8',
  'inertia/posterior.py':'6d050e82af40506812e5b5e31b47185355d14b7a3538fefb5d5855c510492961',
  'inertia/settings.py':'47980a0785495f6c7bf81b9c8feeb7e4277c5308cad779e2089240c65900a0fe',
  'direct/policy.py':'6a2e606ac00568767cdca7222c3881e47b7936917b835a0d1350368cf1f03b52',
  'direct/settings.py':'9721cdfeb674a0fba6b988a8f127443f36cbf18ca347f8488ab90fb5e033e9d3',
  'inertia/world.py':'ed7b3ef0ac49017f04a26cefdaa61ba837f3df9498c00b274ea0497cba87ba86',
  'review/torso.py':'d142c9d37b2b2450334f297922c49093581882acf8e7239f46e468d2a95b4a89',
  'review/walker.py':'10178915bfa683819b04d7769ce7141624ab37e9c016483ac4e1db5b415538e7',
  'adaptive.py':'8cf70385d3fb161060612c75d03682817538a988bd04901f4ec035d094d047f9'
};
const decoder=new TextDecoder('utf-8',{fatal:true});
export const methods=['adaptive','raw','threshold','fixed'];
const words=bytes=>decoder.decode(bytes);
async function asset(name,signal,digest=hashes[name]){
  if(!digest)throw Error('Unknown Walker2d asset');
  const response=await fetch(new URL(name+'?v='+digest.slice(0,12),import.meta.url),{signal});
  if(!response.ok)throw Error(name+' HTTP '+response.status);
  const bytes=await verified(new Uint8Array(await response.arrayBuffer()),digest);
  if(!name.endsWith('.bin'))return words(bytes);
  return new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function checked(path,digest,signal) {
  try{
    return await original({repo,sha,path,file:'walker2d/'+path,digest,signal});
  }catch(e){
    // Same immutable blob when the two raw-file CDNs are inaccessible.
    signal.throwIfAborted();
    const r=await fetch('https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha,
      {headers:{Accept:'application/vnd.github.raw+json'},signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!r.ok)throw e;
    return verified(await r.arrayBuffer(),digest);
  }
}

async function files(signal){
  const originals=await Promise.all(Object.entries(controllerFiles).map(async ([name,digest])=>
    [name,words(await checked(name,digest,signal))]));
  return Object.fromEntries([...originals,['walker.py',await asset('../walker.py.txt',signal,models.walker.program)]]);
}

export function simulation(module,scene){
  const imports={};
  for(const {module:key,name} of WebAssembly.Module.imports(module)){
    const group=imports[key]??={};
    group[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(module,imports).exports;
  e._initialize();
  const ptr=e.buffer(scene.byteLength);
  if(!ptr)throw Error('MJB buffer unavailable');
  new Uint8Array(e.memory.buffer,ptr,scene.byteLength).set(new Uint8Array(scene));
  if(e.open(ptr,scene.byteLength)!==3006000||!e.prepare())throw Error('Invalid Walker2d-v5 model or engine');
  const read=(name,n)=>new Float64Array(e.memory.buffer,e[name](),n);
  const data={qpos:read('qpos',9),qvel:read('qvel',9),ctrl:read('ctrl',6),get time(){return e.time()}};
  const renderState={qpos:read('view_qpos',9),xpos:read('geom_xyz',24),xmat:read('geom_mat',72),
    xanchor:read('anchors',27),time:NaN};
  const mj={renderState,mj_fwdPosition:e.render};
  const model={opt:{timestep:.002},body_mass:read('body_mass',8),body_inertia:read('body_inertia',24)};
  const {qpos:q,qvel:v,ctrl}=data;
  const obs=new Float64Array(17),bytes=new Uint8Array(obs.buffer);
  let spec,steps,score,ratio,finished,healthy,speed,reward;
  function start(condition,initial){
    spec=condition;
    e.scale_bodies(1);e.reset();
    for(let i=0;i<9;i++){q[i]+=initial[i];v[i]+=initial[9+i]}
    e.forward();
    steps=score=speed=reward=0;ratio=1;finished=false;healthy=true;
  }
  function change(){
    invoke('scale_bodies',()=>{
      // The binding makes one mj_setConst call on its own scratch data.
      invoke('mj_setConst',()=>e.scale_bodies(spec.mass));
    });
    invoke('mj_forward',()=>e.forward());
    ratio=spec.mass;
  }
  function observe(){
    obs.set(q.subarray(1));
    for(let i=0;i<9;i++)obs[8+i]=Math.max(-10,Math.min(10,v[i]));
    return bytes;
  }
  function integrate(){
    const x=q[0];
    invoke('mj_step',()=>e.step(4));
    invoke('mj_rnePostConstraint',()=>e.post());
    speed=(q[0]-x)/.008;
    return speed;
  }
  function evaluate(){
    healthy=q[1]>.8&&q[1]<2&&Math.abs(q[2])<1;
    let cost=0;
    for(const a of ctrl)cost+=a*a;
    reward=speed+Number(healthy)-.001*cost;
    score+=reward;
    if(!Number.isFinite(score))throw Error('Non-finite Walker2d return');
    finished=++steps>=1000||!healthy;
    return finished;
  }
  const state=()=>({steps,score,ratio,finished,healthy,speed,reward});
  function paired(spec,onStep){
    const through=(obj,fn)=>{
      const arr=obj.getBuffer('f64');
      try{return fn(arr.data)}finally{arr.release()}
    };
    return {
      start:initial=>through(initial,v=>start(spec,v)),
      sense(t){if(t===spec.onset)change();return observe()},
      sample:t=>[-1,10,50,100,200,400].includes(t-spec.onset),
      apply(action){
        through(action,v=>ctrl.set(v));integrate();
        const stop=evaluate();
        onStep?.(steps,ctrl,q);
        return stop;
      }
    };
  }
  return {mj,model,data,start,change,observe,integrate,evaluate,state,paired};
}

export async function open(signal){
  const [py,code,bridge,wasm,model,j]=await Promise.all([
    runtime(),files(signal),asset('bridge.py',signal),asset('engine.bin',signal).then(b=>WebAssembly.compile(b)),
    asset('scene.bin',signal),asset('scene.json',signal)
  ]);
  signal.throwIfAborted();
  for(const folder of ['','/inertia','/direct','/review'])py.FS.mkdir('/walker'+folder);
  for(const [path,text] of Object.entries(code))py.FS.writeFile('/walker/'+path,text);
  py.runPython(bridge,{filename:'bridge.py'});
  const [start,step,run]=['begin','advance','paired'].map(key=>py.globals.get(key));
  const world=simulation(wasm,model);
  let alternate;
  function begin(method,spec){
    const noise=JSON.parse(start(method,spec.seed,spec.sigma));
    world.start(spec,noise);
  }
  function* control(t){
    let input=invoke('observe',()=>world.observe());
    for(;;){
      const stop=JSON.parse(step(input,t));
      yield stop;
      if(stop[0]==='command')return stop[1];
      input=undefined;
    }
  }
  function compare(spec,which=methods,onStep){
    alternate??=simulation(wasm,model);
    return Object.fromEntries(which.map(method=>{
      const history=JSON.parse(run(method,spec.seed,spec.sigma,alternate.paired(spec,onStep?.bind(null,method))));
      return [method,{...alternate.state(),history}];
    }));
  }
  return {begin,control,compare,world,code,visual:JSON.parse(j)};
}
export async function reference(signal){return JSON.parse(await asset('results.json',signal))}
