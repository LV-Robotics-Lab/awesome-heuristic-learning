import {controller} from './controller.js';

const signal=new AbortController().signal;
let engine,queue=Promise.resolve();
self.onmessage=({data})=>{
  queue=queue.then(async()=>{
    const {type,session}=data;
    if(type==='boot'){
      engine=await controller(signal);
      postMessage({type:'ready',sources:engine.sources,versions:engine.versions});
      return;
    }
    if(type==='start'){
      const state=await engine.start(data.clip,data.variant,data.labels);
      postMessage({type:'start',session,...state},[state.rgb.buffer,state.seed.buffer]);
      return;
    }
    if(type!=='step'&&type!=='frame')throw Error('Unknown operation');
    const events=[],transfer=[];
    let e;
    do{
      e=await engine.next();
      events.push(e);
      for(const a of [e.view,e.rgb,e.mask])if(a)transfer.push(a.buffer);
    }while(type==='frame'&&e.kind!=='previous');
    postMessage({type:'events',session,events},transfer);
  }).catch(error=>postMessage({type:'error',session:data.session,message:String(error?.message||error)}));
};
