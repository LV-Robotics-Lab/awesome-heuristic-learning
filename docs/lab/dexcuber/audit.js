// The live checks use the same engineering tolerances as cfop_hand/audit.py.
// They are independent of the pressure feedback. Nothing here changes d.
export function makeAudit(m,model,d,servo,meta,expected,observer) {
  const warn=new Set();
  const hinges=new Float64Array(6);
  const last=new Float64Array(d.qpos),err=new m.DoubleBuffer(model.nv);
  const lim=[],lo=model.jnt_range;
  for(let i=0;i<model.njnt;i++)if(model.jnt_limited[i]){
    lim.push([model.jnt_qposadr[i],lo[i*2],lo[i*2+1]]);
  }
  const force=Float64Array.from({length:52},(_,i)=>model.actuator_forcerange[2*i+1]);
  const dt=.001,deg=180/Math.PI;
  let stable=0,ticks=0,drift=0,other=0,maxForce=0,penetration=0,joint=0,block=0;
  let fault=null,limit=null;
  function firstLimit(kind,address,amount,step,key,phase){
    if(!limit)limit={kind,address,amount,i:step,key,phase,t:(ticks-meta.pregrip_ticks)*dt};
  }
  let speed=0,mismatch=0,done=0,stepError=0;
  function sample(active,settling,step,key,phase){
    ticks++;
    const a=d.qpos,v=d.qvel,u=d.actuator_force;
    if(!Number.isFinite(a[3])||Math.abs(d.time-.001*ticks)>1e-6)throw Error("Integrator halted");
    m.mj_differentiatePos(model,err,dt,last,a);
    const delta=err.GetView();
    for(let j=0;j<72;j++)mismatch=Math.max(mismatch,Math.abs(delta[j]-v[j]));
    last.set(a);
    for(let j=0;j<52;j++){
      maxForce=Math.max(maxForce,Math.abs(u[j])/force[j]);
      if(j%26>=6){
        const ratio=Math.abs(v[72+j])/meta.settings.V[j%26-6];
        speed=Math.max(speed,ratio);
        if(ratio>1.0001)firstLimit("speed",j,ratio,step,key,phase);
      }
    }
    for(let k=0;k<lim.length;k++){
      const r=lim[k],x=a[r[0]];
      const excess=Math.max(r[1]-x,x-r[2]);
      joint=Math.max(joint,excess);
      if(excess>1e-6)firstLimit("joint",r[0],excess,step,key,phase);
    }
    drift=Math.max(drift,a[0]*a[0]+a[1]*a[1]+a[2]*a[2]);
    let deltaH=0;
    for(let j=0;j<6;j++)if(j!==active)deltaH=Math.max(deltaH,Math.abs(a[7+j]-hinges[j]));
    other=Math.max(other,deltaH);
    if(settling){
      let w=1;
      for(let j=13;j<93;j+=4)w=Math.min(w,Math.abs(a[j]));
      stable=(w>=Math.cos(2.5/deg)&&deltaH*deg<=5)?stable+1:0;
    }
  }
  function check(i,tilt,landing=false){
    const r=observer.evaluate(d.qpos,expected[i],hinges,tilt);
    block=Math.max(block,r.block_deg);
    stepError=Math.max(stepError,r.hinge_deg);
    if(!r.ok){
      fault??={i,landing,stickersMatched:r.stickers===expected[i],block:r.block_deg,hinge:r.hinge_deg,body:r.frame_deg,t:(ticks-meta.pregrip_ticks)*dt};
      warn.add(landing?"missed_landing":"wrong_handoff");
    }
    if(landing&&r.ok)done++;
    return r;
  }
  function report(complete){
    const stats=servo.stats;
    const warnings=d.warning;
    for(let j=0;j<warnings.size();j++){
      const w=warnings.get(j);
      if(w.number)warn.add("physics_warning");
      w.delete();
    }
    // The warning vector is embedded in MjData. Only the copies returned by get() are owned.
    const cubeError=observer.evaluate(d.qpos,expected[expected.length-1],hinges,false);
    if(!complete||!cubeError.ok||done!==expected.length-1)warn.add("unsolved");
    if(stable<100)warn.add("not_settled");
    if(other*deg>=45)warn.add("unintended_turn");
    if(stats.lost)warn.add("lost_contact");
    penetration=Math.max(stats.depth,stats.handDepth)*1000;
    if(penetration>1.5)warn.add("penetration");
    if(mismatch>1e-6)warn.add("state_jump");
    if(joint>1e-6||speed>1.0001||maxForce>1.0001)warn.add("actuator_or_joint_limit");
    if(Math.sqrt(drift)>.025)warn.add("dropped");
    const metrics={peak_block_deg:block,peak_hinge_deg:stepError,peak_other_hinge_deg:other*deg,drift_mm:Math.sqrt(drift)*1000,
      penetration_mm:stats.depth*1000,hand_penetration_mm:stats.handDepth*1000,peak_contact_n:stats.peakN,contact_loss_samples:stats.lost,
      motor_limit_fraction:maxForce,finger_speed_fraction:speed,joint_violation_rad:joint,integrator_error:mismatch,
      settled_ms:stable,clipped_ms:stats.saturation};
    if(!Object.values(metrics).every(Number.isFinite))warn.add("non_finite");
    return {fault,limit,ok:warn.size===0,issues:[...warn],verified:done,settled_ms:stable,metrics};
  }
  return {sample,check,report,hinges,warn,free(){err.delete()}};
}
