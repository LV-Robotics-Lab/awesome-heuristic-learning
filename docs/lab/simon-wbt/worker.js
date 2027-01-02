import {load} from './core.js';

let core,seq,iter;
function* run({push}){
  const plant=core.start(push);
  let before=plant.initial;
  while(true){
    const {cycle,snapshot,measure,ctrl,calls}=plant.next();
    const command={...before,ctrl};
    snapshot.ctrl=ctrl;
    const final=cycle===500;
    function event(pos,state,owner,tree=[],extra={}){
      return {cycle,pos,snapshot:state,owner,calls:tree,measure,...extra};
    }
    const chain=(parent,child)=>calls.filter(c=>c.parent===parent&&(!child||child===c.child))
      .map(c=>({path:c.parent+' › '+c.child,n:c.n}));
    const call=chain('loop','f'),plan=chain('loop','run');
    const forecast=calls.filter(c=>c.parent!=='loop'&&c.parent!=='f')
      .map(c=>({path:c.parent+' › '+c.child,n:c.n}));
    yield event(1,before,'minimal_loop');
    yield event(2,before,'minimal_loop');
    yield event(3,before,'Controller.act');
    yield event(4,before,'Controller.act',[...call,...chain('f')]);
    yield event(5,before,'Planner.act',[...plan,...forecast],{advance:forecast.filter(c=>c.path.endsWith(' › advance')).reduce((s,c)=>s+c.n,0)});
    yield event(6,command,'minimal_loop');
    yield event(7,snapshot,'minimal_loop',[...chain('loop','mj_step'),...chain('loop','Sensors.read')]);
    yield event(8,snapshot,'minimal_loop');
    yield event(9,snapshot,'minimal_loop',[],{cycleEnd:!final});
    if(final){
      yield event(10,snapshot,'minimal_loop',[],{last:true,cycleEnd:true});
      return;
    }
    before=snapshot;
  }
}
self.onmessage=async({data:d})=>{
  try{
    if(d.type==='boot'){
      core=await load();postMessage({type:'ready',info:{files:core.files}});return;
    }
    if(d.type==='start'){seq=d.seq;iter=run(d.payload)}
    if(d.seq!==seq||!iter)return;
    const batch=[];
    for(let k=0;k<d.count;k++){
      const e=iter.next().value;
      if(!e)throw Error('Missing tracker event');
      batch.push(e);
      if(e.last){iter=null;break}
      if(d.untilCycle&&e.cycleEnd)break;
    }
    postMessage({type:'batch',batch,seq});
  }catch(e){postMessage({type:'error',why:String(e.message||e),seq:d.seq})}
};
