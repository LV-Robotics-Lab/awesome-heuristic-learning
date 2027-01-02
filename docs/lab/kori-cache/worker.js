import {run} from './policy.js';
import {load,parse} from './trace.js';
const project='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/cache/';
let reads,it,seq,markers;
async function boot(){
  const raw={};
  const initial=load().catch(()=>null);
  await Promise.all(['v2.hpp','blend.hpp','cache.cpp'].map(async name=>{
    const r=await fetch(new URL(name+'.txt',import.meta.url));
    if(!r.ok)throw Error(name+' '+r.status);
    raw[name]={text:await r.text(),link:project+name};
  }));
  reads=await initial;
  postMessage({type:'ready',info:{raw,available:!!reads}});
}
function focus(e){
  if(e.pos===1){markers.arc=e.a.hit;markers.key=e.x}
  if(e.pos===3){
    markers.hit=e.hit;
    if(e.hit!==markers.arc&&!markers.split){markers.split=e.cycle;markers.slow=e.cycle}
  }
  if(e.pos===6&&!markers.eviction){markers.eviction=e.cycle;markers.slow=e.cycle}
  if(e.pos===5&&!markers.ghost){markers.ghost=e.cycle;markers.slow=e.cycle}
  if(e.w>0&&!markers.mix){markers.mix=e.cycle;markers.slow=e.cycle}
  if(e.cycle===3||markers.slow===e.cycle){
    if(e.cycleEnd)return 820;
    if(e.pos===3||e.pos===5||e.pos===6||e.credit||e.w)return 340;
  }
  if(e.cycle<3&&e.cycleEnd)return 330;
  return 0;
}
function advance(req){
  if(req.type==='start'){
    seq=req.seq;
    if(!reads)throw Error('Glimpse required');
    it=run(reads,req.payload);markers={};
  }
  if(!it||seq!==req.seq)return;
  const batch=[];
  let frames=0;
  for(let i=0;i<req.count;i++){
    const e=it.next().value;
    batch.push(e);
    const delay=focus(e);
    if(delay){e.delay=delay;e.yieldFrame=true}
    if(e.last){it=null;break}
    if(req.untilCycle&&(delay||(e.cycleEnd&&++frames>=req.cyclesPerFrame)))break;
  }
  postMessage({type:'batch',seq,batch});
}
self.onmessage=async({data:req})=>{
  try{
    if(req.type==='boot')return await boot();
    if(req.type==='check'){
      try{reads=req.payload?await parse(req.payload):await load()}catch{reads=null}
      postMessage({type:'check',value:!!reads});return;
    }
    advance(req);
  }catch(e){postMessage({type:'error',seq:req.seq,why:e.message})}
};
