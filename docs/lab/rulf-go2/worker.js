import {init} from './engine.js';
import {positions} from './operations.js';

let driver,current,id;
self.onmessage=async({data:{type,seq,payload,count,untilCycle,cyclesPerFrame}})=>{
  try{
    if(type==='boot'){
      driver=await init(new AbortController().signal);
      postMessage({type:'ready',info:driver.info});
      return;
    }
    if(type==='start'){
      id=seq;
      current=driver.run(payload);
    }
    if(!current||id!==seq||!['start','next'].includes(type))return;
    const batch=current.batch(count,untilCycle?cyclesPerFrame:0);
    for(const e of batch){
      if(!positions[e.op])throw Error('Unknown controller event '+e.op);
      e.pos=positions[e.op];
    }
    postMessage({type:'batch',seq,batch});
    if(batch.at(-1)?.last)current=null;
  }catch(err){
    current=null;
    postMessage({type:'error',seq,why:err.message});
  }
};
