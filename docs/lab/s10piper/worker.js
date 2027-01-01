// Each entry is a stop in the suspended Python routine. Structured clone
// preserves sharing of the pose between statements within each batch.
import {init} from './engine.js';

let engine;
self.onmessage=async({data:{type,seq,payload,count,untilCycle,cyclesPerFrame}})=>{
  try{
    if(type==='boot'){
      engine=await init(undefined,payload);
      postMessage({type:'ready',info:engine.info});
      return;
    }
    const terrain=type==='start'?engine.start(payload):null;
    const batch=[];
    let cycles=0;
    for(let n=0;n<count;n++){
      const e=engine.advance();
      if(terrain&&n===0)e.terrain=terrain;
      batch.push(e);
      if(e.last||untilCycle&&e.cycleEnd&&++cycles>=cyclesPerFrame)break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(error){
    postMessage({type:'error',seq,why:error?.message||String(error)});
  }
};
