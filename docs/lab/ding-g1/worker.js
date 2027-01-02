import {init} from './runtime.js';
import {spec} from './assets.js';
let task;
async function handle(r){
  if(r.type==='boot'){
    task=await init();
    const link='https://github.com/Darkness-hy/hl-g1-wbc/blob/'+spec.revision+'/';
    const files={};
    for(const name of [spec.policy,'sim_env.py','contract.py','evaluator.py']){
      files[name]={text:task.src[name],link:link+spec.track+'/'+(name===spec.policy?'':'benchmark/')+name};
    }
    postMessage({type:'ready',info:{files,bodies:task.w.meta.bodies,joints:task.w.meta.joints.slice(1)}});
    return;
  }
  if(r.type==='start')await task.setup(r.payload);
  const batch=task.next(r.untilCycle?40*r.cyclesPerFrame:r.count,r.untilCycle?r.cyclesPerFrame:0);
  postMessage({type:'batch',seq:r.seq,batch});
}
let chain=Promise.resolve();
self.onmessage=({data:r})=>{
  chain=chain.then(()=>handle(r)).catch(e=>postMessage({type:'error',seq:r.seq,why:String(e.message||e).slice(-310)}));
};
