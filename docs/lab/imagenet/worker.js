import {instantiate,begin,run,inspect,sizes,dictionaryBytes,bytes} from './engine.js?v=stream';
import {CallLog} from '../calls.js';

let preparing,net,job,remaining,latest,gate,finished;
const log=new CallLog();
const record=(calls,owner)=>name=>calls.push({path:owner+' › '+name,n:1});

async function open(weights,calls){
  const note=record(calls,'open');
  net=await instantiate(note);
  job=begin(net,received=>postMessage({session:latest,received}),weights,note);
}

// Switching a photo while the same checkpoint is in flight must never
// unpack twice or resume the outgoing photo's generator.
const checks={};
async function ensure(which,calls){
  if(!checks[which])checks[which]=job[which](record(calls,which));
  await checks[which];
}

self.onmessage=async ({data:req})=>{
  const {session}=req;
  try{
    if(req.detail){
      if(session===latest&&session===finished&&job?.verified)postMessage({session,detail:inspect(net,req.label,req.word)});
      return;
    }
    if(req.image){
      latest=session;remaining=null;gate=finished=null;
      const calls=[];
      if(!preparing)preparing=open(req.weights,calls);
      await preparing;
      if(latest!==session)return;
      remaining=run(net,req.image);
      postMessage({session,ev:{line:1,owner:calls.length?'open':'worker',calls,
        cached:job.verified,received:job.received}});
      return;
    }
    if(session!==latest||!remaining)return;
    const calls=[];
    if(gate){
      const dict=gate==='dictionary';
      if(dict?!job.ready:!job.verified)postMessage({session,pending:dict?4:7,
        received:job.received,total:dict?dictionaryBytes:bytes});
      await ensure(gate,calls);
      if(session!==latest)return;
      gate=null;
    }
    const {value:ev,done}=log.next(remaining,'run');
    if(done)return;
    // scale() consumes only RGB. The first learned projection is assign().
    // pool() uses the same dictionary. center() first reads the head.
    if(ev.line===3&&ev.k===sizes.length-1)gate='dictionary';
    if(ev.line===6)gate='head';
    if(ev.final)finished=session;
    postMessage({session,ev:{...ev,owner:log.owner||log.path,calls:calls.concat(log.calls||[])}});
  }catch(e){
    if(latest===session)postMessage({session,error:String(e)});
  }
};
