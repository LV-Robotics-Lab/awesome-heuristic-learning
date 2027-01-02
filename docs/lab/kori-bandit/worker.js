import {init} from './engine.js';

let task,session;
self.onmessage=async({data:r})=>{
  try{
    if(r.type==='boot'){
      task=await init();
      postMessage({type:'ready',text:task.text,archive:task.archive});
      return;
    }
    if(r.type==='start'){
      task.start(r.problem,r.seed);
      session=r.session;
    }
    if(session!==r.session)return;
    const {index,players}=task.seek(r.target,r.stop,r.side);
    postMessage({type:'step',index,players,session,request:r.request});
  }catch(e){postMessage({type:'error',session:r.session,why:e.message})}
};
