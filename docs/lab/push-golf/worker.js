import {controller} from './runtime.js';
const policy=new URL(location.href).searchParams.get('bytes');
let session,epoch=0;
const send=(kind,data={})=>postMessage({kind,epoch,...data});
self.onmessage=async({data:d})=>{
  try{
    if(d.kind==='load'){
      session=await controller(policy,stage=>send('progress',{stage}));
      send('ready',{source:session.sources,versions:session.versions,commit:session.commit});
    }else if(d.kind==='start'){
      epoch=d.epoch;
      send('events',{items:[session.reset(d.seed)]});
    }else if(d.kind==='trial'&&d.epoch===epoch){
      try{
        const pair=await session.trial(d.seed,d.index,d.target);
        send('trial',{ticket:d.ticket,pair,epoch:d.epoch});
      }catch(error){send('trial',{ticket:d.ticket,message:String(error.message||error),epoch:d.epoch})}
    }else if(d.kind==='advance'&&d.epoch===epoch){
      send('events',{items:[session.advance()]});
    }
  }catch(e){send('failure',{message:e.message||String(e)})}
};
