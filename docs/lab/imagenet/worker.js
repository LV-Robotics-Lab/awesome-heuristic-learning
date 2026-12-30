import {load,run,inspect} from './engine.js?v=views';

import {CallLog} from '../calls.js';
let net,loading,remaining,latest,loadCalls;
const log=new CallLog();
self.onmessage=async ({data:req})=>{
  const {session}=req;
  try{
    if(req.detail){
      if(session===latest&&net)postMessage({session,detail:inspect(net,req.label,req.word)});
      return;
    }
    if(req.image){
      latest=session;
      const cold=!net;
      if(!net){
        if(!loading){
          loadCalls=[];
          loading=(async()=>load(percent=>postMessage({session:latest,percent}),
            req.weights?await req.weights.arrayBuffer():null,
            name=>loadCalls.push({path:'load › '+name,n:1})))();
        }
        net=await loading;
      }
      if(latest!==session)return;
      remaining=run(net,req.image);
      postMessage({session,ev:{line:1,owner:cold?'load':'worker',calls:cold?loadCalls:null,cached:!cold}});
      return;
    }
    if(session!==latest||!remaining)return;
    const {value:ev,done}=log.next(remaining,'run');
    if(!done)postMessage({session,ev:{...ev,owner:log.owner||log.path,calls:log.calls}});
  }catch(e){
    loading=null;
    if(latest===session)postMessage({session,error:String(e)});
  }
};
