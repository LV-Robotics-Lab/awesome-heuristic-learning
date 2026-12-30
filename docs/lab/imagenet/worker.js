import {load,run,inspect} from './engine.js';

let net,loading,remaining,latest;
self.onmessage=async ({data:req})=>{
  const {session}=req;
  try{
    if(req.detail){
      if(session===latest&&net)postMessage({session,detail:inspect(net,req.label,req.word)});
      return;
    }
    if(req.image){
      latest=session;
      if(!net){
        loading??=(async()=>load(percent=>postMessage({session:latest,percent}),
          req.weights?await req.weights.arrayBuffer():null))();
        net=await loading;
      }
      if(latest!==session)return;
      remaining=run(net,req.image);
      postMessage({session,ev:{line:1}});
      return;
    }
    if(session!==latest||!remaining)return;
    const {value:ev,done}=remaining.next();
    if(!done)postMessage({session,ev});
  }catch(e){
    loading=null;
    if(latest===session)postMessage({session,error:String(e)});
  }
};
