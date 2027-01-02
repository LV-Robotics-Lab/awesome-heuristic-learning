import {boot} from './runtime.js';
let trace,queue=[],image,offsets,n,index;
function compute(){
  const at=index++;
  const [dx,dy]=offsets[at];
  const data=JSON.parse(trace(n,image,JSON.stringify([[dx,dy]])))[0];
  const owner='phase'+n+'.py';
  data.forEach(([pos,fields,names],j)=>{
    const cycleEnd=j===data.length-1,site=pos===1?'observe.shift':owner;
    queue.push({pos,dx,dy,at,cycle:at+1,cycleEnd,last:cycleEnd&&index===offsets.length,
      owner:site,calls:names.map(k=>({path:site+' › '+k,n:1})),...fields,
      yieldFrame:at===0,delay:at===0?(cycleEnd?590:245):60});
  });
}
self.onmessage=async({data:{type,payload,seq,count,untilCycle}})=>{
  try{
    if(type==='boot'){
      const runtime=await boot();trace=runtime.trace;
      postMessage({type:'ready',info:{files:runtime.files}});return;
    }
    if(type==='start'){
      n=payload.n;image=JSON.stringify(Array.from(payload.pixels));offsets=payload.offsets;
      index=0;queue=[];
    }
    const batch=[];
    do{
      if(!queue.length&&index<offsets.length)compute();
      if(!queue.length)break;
      const e=queue.shift();batch.push(e);
      if(e.last||(untilCycle&&(e.cycleEnd||e.yieldFrame)))break;
    }while(batch.length<count);
    postMessage({type:'batch',seq,batch});
  }catch(error){postMessage({type:'error',seq,why:String(error)})}
};
