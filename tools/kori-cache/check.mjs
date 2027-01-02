import {readFileSync} from 'node:fs';
import {parse} from '../../docs/lab/kori-cache/trace.js';
import {run} from '../../docs/lab/kori-cache/policy.js';
const reads=await parse(readFileSync(process.argv[2]));
const rows=[];
for(const slots of [500,1000,2000])for(const rule of ['decay','blend']){
  let x,hit,evicted,arc,rank,heat,slot;
  const storage=new Map(),baseline=new Map();
  function update(m,s,id,h,e){
    if(s<0||s>=slots)throw Error('invalid slot');
    if((m.get(s)??-1)!==(h?id:e))throw Error('wrong resident');
    m.set(s,id);
  }
  for(const op of run(reads,{slots,rule})){
    if(op.a){x=op.x;arc=op.a;evicted=-1}
    if(op.slot!==undefined)slot=op.slot;
    if(op.evicted!==undefined)evicted=op.evicted;
    if(op.hit!==undefined)hit=op.hit;
    if(op.rank!==undefined)rank=op.rank;
    if(op.heat!==undefined)heat=op.heat;
    if(!op.cycleEnd)continue;
    update(storage,slot,x,hit,evicted);
    update(baseline,arc.slot,x,arc.hit,arc.evicted);
    rows.push([slots,rule,x,+hit,evicted,heat,rank,+arc.hit,arc.evicted,arc.target]);
  }
}
console.log(JSON.stringify(rows));
