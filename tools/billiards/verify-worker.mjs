// Only a group and seed enter the browser run. Validation compares results
// outside this worker after the last live step has completed.
import {controller} from '/lab/billiards/controller.js';

let c;
async function receive({group,seed,trace}){
  if(!c){
    c=await controller(new AbortController().signal,true);
    return {versions:c.versions};
  }
  const sample=await c.start(group,seed);
  const kinds=[],paths=new Set(),counts={};
  const detail={};
  let velocity,centers,step=0,peak=0,contacts=[],lowSteps=0,blocks=0;
  for(let i=0;i<650;i++){
    const size=trace?(step<3?1:72):18800;
    const e=c.next(size);
    if(e.kind!=='step'||kinds.at(-1)!=='step')kinds.push(e.kind);
    for(const [path] of e.calls)paths.add(path.join(' › '));
    for(const [key,n] of e.low)counts[key]=(counts[key]||0)+n;
    if(e.kind==='velocity')velocity=e.velocity;
    if(e.kind==='centers')centers=e.centers;
    if(e.kind==='step'){
      blocks++;
      if(e.step<=step||e.step>step+size||e.pose.steps!==e.step||Math.abs(e.pose.time-e.step*.0005)>1e-9)
        throw Error('Lost substep '+step+' → '+e.step);
      step=e.step;peak=e.peak;contacts=e.contacts;lowSteps+=e.low.find(([key])=>key==='mj_step')[1];
    }
    if(e.kind==='unreachable')throw Error('Unable to reach '+group+' '+seed);
    if(e.kind==='done'){
      if(step!==18800||lowSteps!==step||counts.mj_step!==step||sample.ngeom!==(group==='dense'?241:238))
        throw Error('Incomplete shot '+step+'/'+lowSteps);
      const out={group,seed,velocity,hit:e.hit,peak,sunk:e.sunk,ok:e.ok,step};
      if(trace){
        Object.assign(detail,{paths:[...paths],centers,contacts,blocks,kinds,counts,
          frames:c.sim.series.slice(),dropped:e.dropped,positions:e.positions,balls:sample.balls});
        out.detail=detail;
      }
      return out;
    }
  }
  throw Error('Worker exceeded shot budget');
}
self.onmessage=async({data})=>{
  try{
    const result=await receive(data),transfer=result.detail?[result.detail.frames.buffer]:[];
    postMessage({result},transfer);
  }catch(error){postMessage({error:String(error.message||error).slice(-1200)})}
};
