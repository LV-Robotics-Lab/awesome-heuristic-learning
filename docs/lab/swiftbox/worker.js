import {load,script,tree} from './source.js';
import {observe,event} from './engine.js';

let sources,run;
self.onmessage=async({data:{type,seq,payload,count}})=>{
  try{
    if(type==='boot'){
      sources=await load();
      const files={[script]:{text:sources.code,link:tree.replace('/tree/','/blob/')+'/'+script}};
      return postMessage({type:'ready',info:{files}});
    }
    if(type==='start')run=observe(sources,payload);
    if(type!=='start'&&type!=='next')return;
    const active=run,batch=[];
    while(batch.length<count){
      const stop=await active.next();
      if(active!==run||stop.done)return;
      batch.push(event(stop.value));
      if(stop.value.last)break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(err){postMessage({type:'error',seq,why:err.message})}
};
