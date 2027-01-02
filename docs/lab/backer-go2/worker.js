import {init} from './engine.js';
import {episodes} from './trace.js';
import {lines} from './trace.js';
let task,seq,run;
function batch(req){
  if(req.type==='start'){
    const seed=req.payload.seed;
    if(!Number.isInteger(seed)||!((seed>=1000&&seed<=1099)||(seed>=2000&&seed<=2023)))throw Error('Unknown holdout seed');
    run?.return();run=episodes(task,seed);seq=req.seq;
  }
  if(seq!==req.seq||!run)return;
  const out=[];
  let cycles=0;
  for(let i=0;i<req.count;i++){
    const {done,value:e}=run.next();
    if(done)throw Error('Stopped before scoring');
    out.push(e);
    if(e.last){run.return();run=null;break}
    const line=lines[e.pos-1];
    if(line===389||line===395||(line===466&&e.frame.t===2)){e.yieldFrame=true;e.delay=340}
    if(!req.untilCycle)continue;
    if(e.yieldFrame)break;
    if(e.cycleEnd)cycles++;
    if(cycles>=req.cyclesPerFrame)break;
    if(cycles<req.cyclesPerFrame-1)continue;
    // Pause on an actually visited response instead of sampling every Nth line.
    const {pulse,t,drift,pose,dead}=e.frame;
    const focus=pulse&&t-pulse.t<.36?(dead!=null?116:168):dead!=null?150:Math.abs(drift)>.23?175:
      pose[3]>.55&&pose[3]<5.3?228:232;
    if(line===focus)break;
  }
  postMessage({type:'batch',seq,batch:out});
}
self.onmessage=async({data:r})=>{
  try{
    if(r.type==='boot'){
      task=await init();
      postMessage({type:'ready',info:{raw:task.raw,bodies:task.world.bodies()}});
    }else batch(r);
  }catch(e){postMessage({type:'error',seq:r.seq,why:String(e.message||e).slice(-325)})}
};
