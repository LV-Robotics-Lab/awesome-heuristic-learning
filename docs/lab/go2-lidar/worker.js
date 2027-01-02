import {engine} from './engine.js';

let sim,stream;
const scan='main › AvoidLong::scan',update='main › AvoidLong::update',policy='main › Policy::step';
function path(pos,caller){
  if(pos===127)return caller+' › AvoidLong::stop';
  if(pos===78)return 'main › sense_body › mj_ray';
  if(pos===96)return 'main › mj_step';
  if(pos===79||pos>=143&&pos<257)return scan;
  if(pos===81||pos>=257&&pos<300)return update;
  if(pos===84||pos>300)return policy;
  return 'main';
}

function* trace(index){
  sim.reset(index);
  let prior=null;
  while(sim.tick<sim.total){
    // Simulate all 500 Hz updates. Display every tenth tick plus the final tick.
    const f=sim.step(sim.tick%10===0||sim.tick===sim.total-1);
    if(!f)continue;
    const ops=f.ops;delete f.ops;
    let caller='main',option=-1;
    for(let i=0;i<ops.length;i++){
      const o=ops[i];
      if(o.pos===78)caller=scan;
      if(o.pos===79||o.pos===76)caller=update;
      if(o.pos===211)option++;
      const full=path(o.pos,caller);
      const e={...o,cycle:f.tick,option,owner:full,calls:[{path:full,n:o.pos===78?f.rays:1}]};
      if(!i){
        // Send a scan only once. The UI keeps it fixed in the world until
        // another scan arrives, including after the sensor goes blind.
        if(prior===f.scan)delete f.scan;else prior=f.scan;
        e.frame=f;
      }
      yield e;
    }
    yield {cycle:f.tick,pos:96,owner:'main',calls:[{path:path(96),n:1}],
      cycleEnd:true,last:f.last,a:f.now+.002,b:f.end[3],z:f.pass};
  }
}

self.onmessage=async({data:{type,payload,count,untilCycle,seq}})=>{
  try{
    if(type==='boot'){
      sim=await engine();postMessage({type:'ready',info:sim.info});return;
    }
    if(type==='start')stream=trace(payload.index);
    const batch=[];
    while(batch.length<count){
      const e=stream.next().value;
      batch.push(e);
      if(e.last||(untilCycle&&e.cycleEnd))break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(e){postMessage({type:'error',seq,why:e.message})}
};
