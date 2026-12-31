import {entered,invoke} from '../calls.js';

// Only wrap live instances. Do not replace functions on a shared prototype.
// Each trial mj_step is counted, so long forward predictions need one row.
export function instrument(mj){
  const api=Object.create(mj);
  api.mj_step=(m,d)=>{
    entered(api.trial===d?'mj_step(trial)':'mj_step');
    return mj.mj_step(m,d);
  };
  api.mj_subtreeVel=(...args)=>invoke('mj_subtreeVel',()=>mj.mj_subtreeVel(...args));
  api.mj_copyState=(...args)=>invoke('mj_copyState',()=>mj.mj_copyState(...args));
  return api;
}
export function watch(live){
  const c=live.controller;
  function wrap(obj,method,label=method){
    if(!obj||typeof obj[method]!=='function')return;
    const fn=obj[method];
    obj[method]=function(...args){
      if(live.predicting)return fn.apply(this,args);
      return invoke(label,()=>fn.apply(this,args));
    };
  }
  for(const name of ['servo','push','fly','land','airborne'])wrap(c,name);
  wrap(c.track,'read','JointTrack.read');
  wrap(live.plane,'clearance','ContactPlane.clearance');
}
export function forecast(live,predict,a){
  live.predicting=true;
  try{return invoke('predict',()=>predict(a))}
  finally{live.predicting=false}
}
