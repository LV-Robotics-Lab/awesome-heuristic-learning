// Same empty MuJoCo models as runtime35._terrain, compiled ahead of time.
// The controller sees no rendering state, score, expected actions or trajectory.
import {world,solver} from '../vendor/mj315/index.js';
import {load} from './assets.js';

export async function simulator(signal,{arm=true,fused=true}={}) {
  const [e,...models]=await Promise.all([solver(signal,fused),
    ...[0,15,30,45].map(h=>load('step-'+h+'.bin',signal))]);
  if(arm)e.arm64_dot();
  let state,prev,steps=0,pulses=0,watch;
  function select(rise) {
    const src=models[rise/15];
    if(!src)throw Error('No Go2 model for '+rise+' mm');
    if(prev!==rise){
      state?.model.delete();
      state=world(e,src);
      prev=rise;
    }
    const m=state.model;
    if(m.nq!==19||m.nv!==18||m.nu!==12||m.nbody!==18||m.opt.timestep!==.002||
       e.nsensordata()!==52||m.bodyName(1)!=='base_link')throw Error('Go2 model mismatch');
    return JSON.stringify({geoms:Array.from({length:m.ngeom},(_,i)=>m.geomName(i)),
      friction:[...m.geom_friction]});
  }
  function advance(start,buffer,fric) {
    const view=buffer.getBuffer('f64');
    try{
      const a=view.data,d=state.data;
      if(start){
        steps=pulses=0;
        state.mj_resetData();
        const f=fric.getBuffer('f64');
        try{state.model.geom_friction.set(f.data)}finally{f.release()}
        d.qpos.set(a.subarray(0,19));d.qvel.set(a.subarray(19,37));
        state.mj_forward();
      }else{
        d.ctrl.set(a.subarray(37,49));d.xfrc_applied[7]=a[49];
        state.mj_step();steps++;if(a[49])pulses++;
      }
      a.set(d.qpos);a.set(d.qvel,19);
      // mj_step leaves the IMU at its native sample time. Do not call
      // mj_forward between steps to update sensors for the viewer.
      a[50]=d.time;a.set(d.sensordata.subarray(36,43),51);
      const n=e.ncon();if(60+2*n>a.length)throw Error('Go2 contact capacity');
      a[58]=n;a[59]=e.warning();
      for(let i=0;i<n;i++){
        a[60+i*2]=e.contact_geom(i,0);
        a[61+i*2]=e.contact_geom(i,1);
      }
      watch?.(steps,a);
    }finally{view.release()}
  }
  return {select,advance,observe:fn=>{watch=fn},counts:()=>({steps,pulses}),
    dispose:()=>state?.model.delete(),fused:!!e.probe};
}
