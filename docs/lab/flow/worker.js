import {Pair} from './engine.js?v=paths';
import {Experiment,readRelease} from './dynamics.js?v=paths';

async function mixing(){
  const r=await fetch(new URL('./mixing.wasm',import.meta.url));
  if(!r.ok)throw Error('Solver returned '+r.status);
  return WebAssembly.compile(await r.arrayBuffer());
}
let pair,session=0,solver,initial;
// A worker belongs to one environment. Load only its initial condition or solver.
self.onmessage=async ({data:q})=>{
  try{
    const fluid=q.fluid||'mixing';
    const mix=fluid==='mixing';
    if(q.action==='reset'){
      session=q.session;
      if(mix)solver??=mixing();
      if(fluid==='sloshing'||fluid==='film')initial??=readRelease(fluid);
      const data=await (mix?solver:initial);
      if(q.session!==session)return;
      pair=mix?new Pair(data,q.hold):new Experiment(fluid,data,q.seed,q.reference);
    }else{
      if(!pair||session!==q.session)return;
      if(q.action==='line')pair.line();
      if(q.action==='run')pair.advance(q.ms);
      if(q.action==='end'){
        if(mix){
          const target=pair.paper.rewards.length+1;
          while(!pair.done&&pair.paper.rewards.length<target)pair.next();
        }else pair.finishBatch();
      }
    }
    const s=pair.snapshot();
    postMessage({...s,session},mix?s.fields.map(f=>f.dye.buffer):[]);
  }catch(e){postMessage({session:q.session,error:String(e)})}
};
