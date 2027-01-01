import {create} from './session.js';

let stage,active=0;
async function receive(msg){
  const {type,id}=msg;
  if(type==='load'){
    stage=await create({
      meshes:msg.meshes,
      onPhase:phase=>postMessage({id,phase}),
      signal:new AbortController().signal
    });
    postMessage({id,meta:stage.meta});
    return;
  }
  if(type==='start'){
    active=id;
    await stage.reset(msg.name,msg.pair);
    postMessage({id,ready:true,...stage.inspect()});
    return;
  }
  if(active!==id)return;
  const batch=stage.batch(msg);
  postMessage({id,...batch,...stage.inspect()});
}

// Keep command order even across the first import and browser model creation.
let queue=Promise.resolve();
self.onmessage=({data})=>{
  queue=queue.then(()=>receive(data)).catch(e=>
    postMessage({id:data.id,error:String(e),detail:String(e.stack||'')}));
};
