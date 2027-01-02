import {build} from './engine.js';
import {stops} from './guide.js';
let sim,seq,iterator;

function* run(config){
  const order=stops(config.version);
  let before=sim.reset(config);
  for(let cycle=1;cycle<=1800;cycle++){
    const r=sim.next(),post=r.snapshot;
    function event(n,owner,snapshot,calls=[],more={}){
      const pos=order.indexOf(n)+1;
      if(!pos)throw Error('Unexpected parking stop '+n);
      return {cycle,pos,n,owner,snapshot,calls,...more};
    }
    yield event(order[0],'act',before,[{path:'Env.observe',n:1}]);
    if(r.failure){
      yield event(order[1],'act',before,[],{failure:r.failure,last:true,cycleEnd:true});
      return;
    }
    const chain=['act',...r.chain.map(a=>a[0])].join(' › ');
    yield event(order[1],'act',before,[{path:chain,n:1}],{chain});
    yield event(r.chain.at(-1)[1],chain,before,r.calls,{action:r.action});
    const command={...before,steer:post.steer,gas:post.gas,brake:post.brake,gear:post.gear,shifts:post.shifts};
    yield event(231,'Env.step',command,[{path:'Env.step › Sedan.command',n:1}]);
    yield event(234,'Env.step',post,[{path:'Env.step › Sedan.tick › Synchronize',n:r.steps},
      {path:'Env.step › Sedan.tick › Advance',n:r.steps}],{steps:r.steps});
    const terminal=post.status!=='running';
    yield event(241,'Env.step',post,[{path:'Env.step › metrics',n:r.checks}],{checks:r.checks});
    yield event(252,'Env.step',post,[{path:'Env.step › Sedan.state',n:1}]);
    if(!['collision','error'].includes(post.status)){
      yield event(277,'Env.step',post,[],{cycleEnd:!terminal});
    }
    if(terminal){
      yield event(298,'Env.quality',post,[{path:'Env.quality',n:1}],{quality:r.quality,last:true,cycleEnd:true});
      return;
    }
    before=post;
  }
}
self.onmessage=async({data:d})=>{
  try{
    if(d.type==='boot'){
      sim=await build(d.payload.bytes);
      postMessage({type:'ready',info:{files:sim.files}});
      return;
    }
    if(d.type==='start'){seq=d.seq;iterator=run(d.payload)}
    if(seq!==d.seq||!iterator)return;
    const batch=[];
    for(let i=0;i<d.count;i++){
      const e=iterator.next().value;
      if(!e)throw Error('No parking event');
      batch.push(e);
      if(e.last){iterator=null;break}
      if(d.untilCycle&&e.cycleEnd)break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(e){postMessage({type:'error',why:String(e.message||e).slice(-470),seq:d.seq})}
};
