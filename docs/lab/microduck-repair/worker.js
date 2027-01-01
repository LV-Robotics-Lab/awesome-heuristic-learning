import {engine} from './engine.js';

let ready,tracer,epoch;
onmessage=async({data:{kind,id,options,meshes,count}})=>{
  try{
    if(kind==='init'){
      if(ready)return;
      ready=engine(meshes);
      tracer=await ready;
      postMessage({kind:'ready'});
    }else if(kind==='start'){
      if(!tracer)return;
      epoch=id;
      postMessage({kind:'first',id,...tracer.start({...options,trace:true,audit:false})});
    }else if(kind==='more'&&epoch===id){
      postMessage({kind:'frames',id,...tracer.next(Math.min(12,count))});
    }
  }catch(e){postMessage({kind:'error',id,message:String(e).slice(0,1100)})}
};
