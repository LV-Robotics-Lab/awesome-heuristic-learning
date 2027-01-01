import {build} from './engine.js';
let driver,iterator,session,chain=Promise.resolve();

async function handle({type,seq,payload,count,untilCycle,cyclesPerFrame}){
  if(type==='boot'&&!driver){
    driver=await build(new AbortController().signal,payload.bytes);
    postMessage({type:'ready',info:driver.info});
    return;
  }
  if(!driver)return;
  if(type==='start'){
    session=seq;
    iterator?.return?.();
    iterator=driver.run(payload);
  }
  if(!iterator||session!==seq||!['start','next'].includes(type))return;
  const batch=[];
  // Choose the last physical snapshot within a display budget. Real
  // intermediate stops are kept for stepping, scrubbing and call inspection.
  let cycles=0;
  for(let i=0;i<Math.min(untilCycle?41:1024,count);i++){
    const e=iterator.next().value;
    if(!e)throw Error('Unexpected end of handwriting trial');
    batch.push(e);
    if(e.last){iterator.return();iterator=null;break}
    if(untilCycle&&(e.yieldFrame||(e.cycleEnd&&++cycles>=cyclesPerFrame)))break;
  }
  postMessage({type:'batch',seq,batch});
}
self.onmessage=({data})=>{
  chain=chain.then(()=>handle(data)).catch(e=>{
    postMessage({type:'error',seq:data.seq,why:String(e.message||e).slice(0,1150)});
  });
};
