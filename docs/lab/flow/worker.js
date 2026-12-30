import {Pair} from './engine.js';

const module=fetch(new URL('./mixing.wasm',import.meta.url)).then(async r=>{
  if(!r.ok)throw Error('Solver returned '+r.status);
  return WebAssembly.compile(await r.arrayBuffer());
});
let pair,session=0;
// Main thread only requests a new frame when the previous one has arrived.
self.onmessage=async ({data:q})=>{
  try{
    if(q.action==='reset'){
      session=q.session;
      const mod=await module;
      if(q.session!==session)return;
      pair=new Pair(mod,q.hold);
    }else{
      if(!pair||session!==q.session)return;
      if(q.action==='line')pair.line();
      if(q.action==='run')pair.advance(q.ms);
      if(q.action==='end'){
        const target=pair.paper.rewards.length+1;
        while(!pair.done&&pair.paper.rewards.length<target)pair.next();
      }
    }
    const s=pair.snapshot();
    postMessage({...s,session},s.fields.map(f=>f.dye.buffer));
  }catch(e){postMessage({session,error:String(e)})}
};
