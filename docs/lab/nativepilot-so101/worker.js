import {load} from './engine.js';

let world,seq,iter;
function* episode(seed){
  world.begin(seed,seed!==0);
  const root='run_so101_episode',policy=root+' › so101_policy',ik=policy+' › ik_step_topdown';
  const call=(path,n=1)=>({path,n});
  let stage=0;
  while(true){
    const burst=world.tick();
    let goal=null,score=null;
    for(const e of burst){
      const {pos,v}=e;
      e.owner=pos>=16&&pos<=19?ik:pos>=7&&pos<=20?policy:root;
      const calls=e.calls=[];
      if(pos===1){
        calls.push(call(root+' › mj_resetData'));
        if(seed)calls.push(call(root+' › randu',6),call('randu › lcg',6));
      }
      if(pos===2)calls.push(call(root+' › mj_forward'));
      if(pos===3)stage=v[0];
      if(pos===4)calls.push(call(root+' › mj_jacSite'));
      if(pos===5&&seed)calls.push(call(root+' › randu',3),call('randu › lcg',3));
      if(pos===6)score=v;
      if(pos===7)calls.push(call(policy),call(policy+' › radial_unit',2));
      if(pos>=9&&pos<=15){
        goal=v;
        if(pos<=10)calls.push(call(policy+' › dist_to'));
      }
      if(pos===16)calls.push(call(ik));
      if(pos===19)calls.push(call(ik+' › clamp',5));
      if(pos===21)calls.push(call(root+' › SafetyGuard::apply'));
      if(pos===23)calls.push(call(root+' › mj_step',20));
      e.stage=stage;e.goal=goal;e.score=score;
      yield e;
      if(e.last)return;
    }
  }
}

self.onmessage=async({data:d})=>{
  try{
    if(d.type==='boot'){
      world=await load();
      postMessage({type:'ready',info:{files:world.files,scene:world.scene()}});
      return;
    }
    if(d.type==='start'){seq=d.seq;iter=episode(d.payload.seed)}
    if(d.seq!==seq||!iter)return;
    const batch=[];
    for(let i=0;i<(d.untilCycle?26:d.count);i++){
      const e=iter.next().value;
      if(!e)throw Error('Unexpected end of episode');
      batch.push(e);
      if(e.last){iter=null;break}
      if(d.untilCycle&&e.cycleEnd)break;
    }
    postMessage({type:'batch',batch,seq});
  }catch(e){postMessage({type:'error',why:e.message,seq:d.seq})}
};
