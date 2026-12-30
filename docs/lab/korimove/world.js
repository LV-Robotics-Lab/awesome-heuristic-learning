// Browser adaptation of Gymnasium Swimmer-v5 and dm_control Quadruped Run.
// Copyright 2017, 2019 The dm_control Authors. Apache 2.0. See NOTICE.md
// for attribution, the Gymnasium MIT license and the model changes.
import {assets} from './assets.js';
import {exact} from '../jepa2265/simulation.js';
import {invoke} from '../calls.js';

// dm_control.utils.rewards.tolerance with a linear tail and no upper bound.
function linear(x,lo,margin,value){
  if(x>=lo)return 1;
  const p=(lo-x)/margin*(1-value);
  return Math.abs(p)<1?1-p:0;
}

export async function world(mj,kind,signal){
  if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo 4.2.0 required');
  const dog=kind==='quad',record=assets.models[kind];
  const r=await fetch(new URL(kind+'.bin',import.meta.url),{signal});
  if(!r.ok)throw Error(kind+' HTTP '+r.status);
  const bytes=await exact(r.body.pipeThrough(new DecompressionStream('gzip')),record.bytes,record.digest);
  const path='/move.mjb',vfs=new mj.MjVFS();
  let m;
  mj.FS.writeFile(path,bytes);
  try{m=mj.MjModel.from_binary_path(path,vfs)}
  finally{mj.FS.unlink(path);vfs.delete()}
  if(['nq','nv','nu','ngeom'].some(k=>m[k]!==record[k])||m.opt.timestep!==record.step)
    throw Error('Changed model dimensions');
  const d=new mj.MjData(m);
  const dt=4*record.step;
  let x0,y0,stats;
  const up=()=>d.xmat[17];
  const vx=()=>d.sensordata[6];
  const history=[];
  function reset(seed){
    if(dog){
      const v=assets.normals[seed];
      if(!v)throw Error('Unknown quadruped seed');
      // Match the two-lane reduction in the arm64 NumPy reference.
      const [a,b,c,e]=v.map(x=>x*x),norm=Math.sqrt((a+c)+(b+e));
      const rotation=v.map(x=>x/norm);
      // dm_control.suite.quadruped._find_non_contacting_height. Advance
      // z by repeated addition so the accepted floating point height agrees.
      const saved=m.opt.disableflags;
      try{
        m.opt.disableflags=saved|mj.mjtDisableBit.mjDSBL_ACTUATION.value;
        let z=0;
        for(;;){
          mj.mj_resetData(m,d);
          mj.mj_forward(m,d);
          d.qpos.set([0,0,z,...rotation]);
          mj.mj_forward(m,d);
          if(!d.ncon)break;
          z+=.01;
          if(z>100)throw Error('No free drop height');
        }
        mj.mj_forward(m,d);
      }finally{m.opt.disableflags=saved}
    }else{
      const samples=assets.uniforms[seed];
      if(!samples)throw Error('Unknown swimmer seed');
      // For the generator's 53-bit lattice u−0.5 is exact. Multiplication
      // then rounds once, matching the reference fused u*0.2−0.1.
      const draws=samples.map(u=>(u-.5)*.2);
      mj.mj_resetData(m,d);
      d.qpos.set(draws.slice(0,5));
      d.qvel.set(draws.slice(5));
      mj.mj_forward(m,d);
    }
    x0=d.qpos[0]; y0=d.qpos[1]; history.length=0;
    stats=dog?{score:0,steps:0,dx:0,initial_up:up(),rolls:0,
      end_up:0,end_speed:0,forward_m:0,acquired_s:-1,path_m:0,
      before_up:null,before_speed:null,release_up:null,remaining_return:0,regain_s:-1}:
      {score:0,dx:0,dy:0,max_drift:0};
  }
  function observe(){
    return dog?Float64Array.of(up(),...d.sensordata.subarray(0,6)):
      Float64Array.of(...d.qpos.subarray(2),...d.qvel);
  }
  function integrate(action){
    const x=d.qpos[0],y=d.qpos[1];
    d.ctrl.set(action);
    if(dog){
      // Control Suite legacy_step with four internal steps. The preceding
      // forward or step1 already prepared phase one of the Euler step.
      invoke('mj_step2',()=>mj.mj_step2(m,d));
      for(let i=1;i<4;i++)invoke('mj_step',()=>mj.mj_step(m,d));
      invoke('mj_step1',()=>mj.mj_step1(m,d));
    }else{
      for(let i=0;i<4;i++)invoke('mj_step',()=>mj.mj_step(m,d));
      invoke('mj_rnePostConstraint',()=>mj.mj_rnePostConstraint(m,d));
    }
    return [d.qpos[0]-x,d.qpos[1]-y];
  }
  function score(step,delta,rolls){
    stats.dx=d.qpos[0]-x0;
    if(!dog){
      const a=d.ctrl;
      const r=delta[0]/dt-.0001*(a[0]*a[0]+a[1]*a[1]);
      stats.score+=r;
      stats.dy=d.qpos[1]-y0;
      stats.max_drift=Math.max(stats.max_drift,Math.abs(stats.dy));
      return r;
    }
    const u=up(),v=vx(),r=linear(u,1,2,0)*linear(v,5,5,.5);
    stats.score+=r;
    stats.steps=step;
    stats.rolls=rolls;
    stats.path_m+=Math.hypot(...delta);
    stats.forward_m+=v*dt;
    history.push([u,v]);
    // Diagnostic windows include only observations already in hand. The
    // reported time is the start of the qualifying window, as in trial2.
    if(step===500){stats.before_up=u;stats.before_speed=v}
    if(step===540)stats.release_up=u;
    if(step>540)stats.remaining_return+=r;
    if(step>=30&&stats.acquired_s<0&&history.slice(-30).filter(([a,b])=>a>.8&&b>0).length>=28)
      stats.acquired_s=(step-30)*dt;
    if(step>=590&&stats.regain_s<0&&history.slice(-50).filter(([a,b])=>a>.8&&b>1).length>=46)
      stats.regain_s=(step-589)*dt;
    if(step===1000){
      const tail=history.slice(-100);
      stats.end_up=tail.reduce((s,x)=>s+x[0],0)/100;
      stats.end_speed=tail.reduce((s,x)=>s+x[1],0)/100;
    }
    return r;
  }
  function destroy(){d.delete();m.delete()}
  return {m,d,dt,reset,observe,integrate,score,up,vx,destroy,get stats(){return stats}};
}
