import {init} from './engine.js';
let engine;
self.onmessage=async({data:job})=>{
  try{
    if(job.type==='boot'){
      engine=await init();
      const {text,data}=engine;
      postMessage({type:'ready',text,data});
    }else{
      const result=engine.run(job.task,job.name,job.mode,job.seed);
      postMessage({type:'result',seq:job.seq,result});
    }
  }catch(e){postMessage({type:'error',seq:job.seq,reason:e.message})}
};
