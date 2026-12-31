import {controller} from './runtime.js';

let session,epoch=0;
function emit(kind,data={}){
  postMessage({kind,epoch,...data});
}

self.onmessage=async ({data:d})=>{
  try{
    if(d.kind==='load'){
      session=await controller(stage=>emit('progress',{stage}));
      emit('ready',{source:session.sources,commit:session.commit,versions:session.versions});
    }else if(d.kind==='start'){
      epoch=d.epoch;
      emit('events',{items:[session.reset(d.seed)]});
    }else if(d.kind==='advance'&&d.epoch===epoch){
      emit('events',{items:[session.advance()]});
    }
  }catch(e){
    emit('failure',{message:e.message||String(e)});
  }
};
