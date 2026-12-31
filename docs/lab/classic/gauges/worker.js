import {boot} from './runtime.js';
let live,packet;

function think(){
  // Stop at the actual return of decide, before Gymnasium steps. This is a
  // group of ordinary Call operations. The other lane is still independent.
  let left=512;
  do{
    packet=live.request({kind:'call'});
    const active=packet.lanes.find(x=>x.name===packet.focus);
    if(packet.done||active.answer!==null)return packet;
  }while(--left>0);
  throw Error('Decision exceeded its operation budget');
}
self.onmessage=async({data:{id,cmd}})=>{
  try{
    if(!live)live=await boot(stage=>postMessage({id,stage}));
    packet=cmd.kind==='think'?think():live.request(cmd);
    postMessage({id,result:packet});
  }catch(e){postMessage({id,error:String(e.message||e)})}
};
